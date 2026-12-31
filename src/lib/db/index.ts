import Dexie, { type Table } from 'dexie';
import { migrateMistakes, updateMistake, type Mistake } from '#lib/domain/mistakes.js';
import {
	createFreeSession,
	migrateFreeSession,
	type FreeSession
} from '#lib/domain/free-session.js';
import {
	createPaper,
	finishPaperAt,
	isExpired,
	type PaperMode,
	type PaperSession
} from '#lib/domain/paper-session.js';
import type { Level, OptionIndex, Question, QuestionBank } from '#lib/domain/types.js';

export class TrainerDatabase extends Dexie {
	freeSessions!: Table<FreeSession, Level>;
	mistakes!: Table<Mistake, string>;
	papers!: Table<PaperSession, [PaperMode, Level]>;

	constructor(name = 'ham-license-trainer') {
		super(name);
		this.version(1).stores({
			freeSessions: 'level',
			mistakes: 'questionId, [level+mastered]'
		});
		this.version(2).stores({ papers: '[mode+level]' });
	}
}

export const db = new TrainerDatabase();

/** 取出上次進度；題庫改版時自動轉換並存回。 */
export async function resumeFreeSession(
	bank: QuestionBank,
	database = db
): Promise<FreeSession | undefined> {
	return database.transaction('rw', database.freeSessions, async () => {
		const saved = await database.freeSessions.get(bank.level);
		if (!saved || saved.bankVersion === bank.version) return saved;
		const migrated = migrateFreeSession(saved, bank, Date.now());
		await database.freeSessions.put(migrated);
		return migrated;
	});
}

/** 建立新的一輪，取代舊進度；錯題本不受影響。 */
export async function startFreeSession(bank: QuestionBank, database = db): Promise<FreeSession> {
	const session = createFreeSession(bank, Date.now());
	await database.freeSessions.put(session);
	return session;
}

/** 須在包含 mistakes 的交易中呼叫。 */
async function trackMistake(
	database: TrainerDatabase,
	level: Level,
	question: Question,
	choice: number,
	now: number
) {
	const current = await database.mistakes.get(question.id);
	const next = updateMistake(current, question, level, choice === question.answer, now);
	if (next) await database.mistakes.put(next);
}

/**
 * 記錄作答，並在同一個交易中更新錯題本。
 * 同一題只有第一次作答有效，回傳是否寫入。
 */
export async function recordFreeAnswer(
	level: Level,
	question: Question,
	choice: OptionIndex,
	database = db
): Promise<boolean> {
	return database.transaction('rw', database.freeSessions, database.mistakes, async () => {
		const session = await database.freeSessions.get(level);
		if (!session || session.answers[question.id] !== undefined) return false;
		const now = Date.now();
		session.answers[question.id] = choice;
		session.updatedAt = now;
		await database.freeSessions.put(session);

		await trackMistake(database, level, question, choice, now);
		return true;
	});
}

export async function saveFreeCursor(level: Level, cursor: number, database = db): Promise<void> {
	await database.freeSessions.update(level, { cursor, updatedAt: Date.now() });
}

export async function countMistakes(level: Level, database = db): Promise<number> {
	return database.mistakes.where('[level+mastered]').equals([level, 0]).count();
}

type PaperRef = Pick<PaperSession, 'id' | 'mode' | 'level'>;

/** 取出仍可作答的試卷；已換新、已結束或逾時則沒有。須在交易中呼叫。 */
async function openPaper(database: TrainerDatabase, ref: PaperRef, now: number) {
	const paper = await database.papers.get([ref.mode, ref.level]);
	if (!paper || paper.id !== ref.id || paper.finishedAt !== undefined) return undefined;
	return isExpired(paper, now) ? undefined : paper;
}

/** 結束試卷。模擬模式在這時才把作答結果計入錯題本。須在交易中呼叫。 */
async function settle(database: TrainerDatabase, paper: PaperSession, now: number) {
	const finished = finishPaperAt(paper, now);
	await database.papers.put(finished);
	if (paper.mode === 'exam') {
		for (const question of paper.questions) {
			const choice = paper.answers[question.id];
			if (choice === undefined) continue;
			await trackMistake(database, paper.level, question, choice, finished.finishedAt!);
		}
	}
	return finished;
}

/** 所有試卷；順便結算離開期間逾時的模擬考。 */
export async function loadPapers(database = db): Promise<PaperSession[]> {
	return database.transaction('rw', database.papers, database.mistakes, async () => {
		const now = Date.now();
		const papers = await database.papers.toArray();
		const result: PaperSession[] = [];
		for (const paper of papers) {
			const overdue = paper.finishedAt === undefined && isExpired(paper, now);
			result.push(overdue ? await settle(database, paper, now) : paper);
		}
		return result;
	});
}

export async function resumePaper(
	mode: PaperMode,
	level: Level,
	database = db
): Promise<PaperSession | undefined> {
	return (await loadPapers(database)).find((p) => p.mode === mode && p.level === level);
}

/** 抽一份新試卷並取代上一份。進行中的模擬考不會被取代，直接回傳原試卷。 */
export async function startPaper(
	mode: PaperMode,
	bank: QuestionBank,
	database = db
): Promise<PaperSession> {
	return database.transaction('rw', database.papers, database.mistakes, async () => {
		const now = Date.now();
		const current = await database.papers.get([mode, bank.level]);
		if (mode === 'exam' && current && current.finishedAt === undefined) {
			if (!isExpired(current, now)) return current;
			await settle(database, current, now);
		}
		const paper = createPaper(mode, bank, now);
		await database.papers.put(paper);
		return paper;
	});
}

/**
 * 記錄試卷作答，回傳是否寫入。
 * 練習模式每題只能作答一次，並立即更新錯題本；模擬模式交卷前可以改答案。
 */
export async function recordPaperAnswer(
	ref: PaperRef,
	question: Question,
	choice: OptionIndex,
	database = db
): Promise<boolean> {
	return database.transaction('rw', database.papers, database.mistakes, async () => {
		const now = Date.now();
		const paper = await openPaper(database, ref, now);
		if (!paper) return false;
		if (paper.mode === 'practice' && paper.answers[question.id] !== undefined) return false;
		paper.answers[question.id] = choice;
		paper.updatedAt = now;
		await database.papers.put(paper);
		if (paper.mode === 'practice') {
			await trackMistake(database, paper.level, question, choice, now);
		}
		return true;
	});
}

export async function savePaperView(
	ref: PaperRef,
	changes: Partial<Pick<PaperSession, 'cursor' | 'flagged'>>,
	database = db
): Promise<void> {
	await database.transaction('rw', database.papers, async () => {
		const paper = await openPaper(database, ref, Date.now());
		if (paper) await database.papers.put({ ...paper, ...changes });
	});
}

/** 交卷；重複呼叫只結算一次。試卷已被新的取代時沒有回傳值。 */
export async function finishPaper(ref: PaperRef, database = db): Promise<PaperSession | undefined> {
	return database.transaction('rw', database.papers, database.mistakes, async () => {
		const paper = await database.papers.get([ref.mode, ref.level]);
		if (!paper || paper.id !== ref.id) return undefined;
		return paper.finishedAt === undefined ? settle(database, paper, Date.now()) : paper;
	});
}

/** 該等級的所有錯題紀錄，包含已移出待複習的；題庫改版時自動轉換並存回。 */
export async function loadMistakes(bank: QuestionBank, database = db): Promise<Mistake[]> {
	return database.transaction('rw', database.mistakes, async () => {
		const saved = await database.mistakes
			.where('[level+mastered]')
			.anyOf([bank.level, 0], [bank.level, 1])
			.toArray();
		const migrated = migrateMistakes(saved, bank.questions);
		if (migrated !== saved) {
			await database.mistakes.bulkDelete(saved.map((m) => m.questionId));
			await database.mistakes.bulkPut(migrated);
		}
		return migrated;
	});
}

/** 記錄複習時的作答；答錯過的題目連續答對達標後移出待複習。 */
export async function recordReviewAnswer(
	level: Level,
	question: Question,
	choice: OptionIndex,
	database = db
): Promise<void> {
	await database.transaction('rw', database.mistakes, () =>
		trackMistake(database, level, question, choice, Date.now())
	);
}

export async function removeMistake(questionId: string, database = db): Promise<void> {
	await database.mistakes.delete(questionId);
}

/** 復原剛移除的紀錄；期間若又答錯而產生新紀錄，保留新的。 */
export async function restoreMistake(mistake: Mistake, database = db): Promise<void> {
	await database.transaction('rw', database.mistakes, async () => {
		if (!(await database.mistakes.get(mistake.questionId))) await database.mistakes.put(mistake);
	});
}
