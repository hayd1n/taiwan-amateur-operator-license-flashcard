import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import class3 from '#lib/data/class3.json';
import type { OptionIndex, QuestionBank } from '#lib/domain/types.js';
import {
	TrainerDatabase,
	countMistakes,
	finishPaper,
	loadMistakes,
	recordFreeAnswer,
	recordPaperAnswer,
	recordReviewAnswer,
	removeMistake,
	restoreMistake,
	resumeFreeSession,
	resumePaper,
	saveFreeCursor,
	savePaperView,
	startFreeSession,
	startPaper
} from './index';

const bank = class3 as unknown as QuestionBank;
let database: TrainerDatabase;
let run = 0;

beforeEach(() => {
	database = new TrainerDatabase(`test-${run++}`);
});

afterEach(() => {
	vi.useRealTimers();
});

it('恢復題序、位置與答案', async () => {
	expect(await resumeFreeSession(bank, database)).toBeUndefined();
	const session = await startFreeSession(bank, database);
	const question = bank.questions.find((q) => q.id === session.order[0])!;
	await recordFreeAnswer(3, question, question.answer, database);
	await saveFreeCursor(3, 1, database);

	const resumed = await resumeFreeSession(bank, database);
	expect(resumed?.order).toEqual(session.order);
	expect(resumed?.cursor).toBe(1);
	expect(resumed?.answers).toEqual({ [question.id]: question.answer });
	expect(await countMistakes(3, database)).toBe(0);
});

it('同一題連點只記錄第一次；重新開始不清除錯題', async () => {
	await startFreeSession(bank, database);
	const question = bank.questions[0];
	const wrong = ((question.answer + 1) % 4) as OptionIndex;
	const results = await Promise.all([
		recordFreeAnswer(3, question, wrong, database),
		recordFreeAnswer(3, question, wrong, database),
		recordFreeAnswer(3, question, question.answer, database)
	]);
	expect(results).toEqual([true, false, false]);
	expect((await database.mistakes.get(question.id))?.wrongCount).toBe(1);

	const fresh = await startFreeSession(bank, database);
	expect(fresh.answers).toEqual({});
	expect(await countMistakes(3, database)).toBe(1);
	expect(await countMistakes(2, database)).toBe(0);
});

const wrongOf = (answer: OptionIndex) => ((answer + 1) % 4) as OptionIndex;

it('練習：每題只能作答一次，答錯立即收錄，未作答不收錄', async () => {
	const paper = await startPaper('practice', bank, database);
	const [first, second] = paper.questions;
	expect(await recordPaperAnswer(paper, first, wrongOf(first.answer), database)).toBe(true);
	expect(await recordPaperAnswer(paper, first, first.answer, database)).toBe(false);
	await savePaperView(paper, { cursor: 1 }, database);
	expect(await countMistakes(3, database)).toBe(1);

	const resumed = await resumePaper('practice', 3, database);
	expect(resumed?.questions).toEqual(paper.questions);
	expect(resumed?.cursor).toBe(1);

	await finishPaper(paper, database);
	expect(await countMistakes(3, database)).toBe(1);
	expect(await recordPaperAnswer(paper, second, second.answer, database)).toBe(false);
});

it('模擬：可以改答案，交卷時才收錄錯題，且只結算一次', async () => {
	const paper = await startPaper('exam', bank, database);
	const [first, second] = paper.questions;
	await recordPaperAnswer(paper, first, wrongOf(first.answer), database);
	await recordPaperAnswer(paper, first, first.answer, database);
	await recordPaperAnswer(paper, second, wrongOf(second.answer), database);
	expect(await countMistakes(3, database)).toBe(0);
	// 進行中再按開始，不會丟掉原本的試卷。
	expect((await startPaper('exam', bank, database)).id).toBe(paper.id);

	await Promise.all([finishPaper(paper, database), finishPaper(paper, database)]);
	expect(await database.mistakes.toCollection().primaryKeys()).toEqual([second.id]);
	expect((await database.mistakes.get(second.id))?.wrongCount).toBe(1);

	const next = await startPaper('exam', bank, database);
	expect(next.id).not.toBe(paper.id);
	expect(await recordPaperAnswer(paper, first, first.answer, database)).toBe(false);
	expect(await finishPaper(paper, database)).toBeUndefined();
});

it('模擬：離開期間逾時，下次開啟以期限結算', async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	const paper = await startPaper('exam', bank, database);
	const [first, second] = paper.questions;
	await recordPaperAnswer(paper, first, wrongOf(first.answer), database);
	vi.setSystemTime(paper.endsAt! + 3_600_000);
	expect(await recordPaperAnswer(paper, second, second.answer, database)).toBe(false);
	const settled = await resumePaper('exam', 3, database);
	expect(settled?.finishedAt).toBe(paper.endsAt);
	expect(settled?.answers).toEqual({ [first.id]: wrongOf(first.answer) });
	expect(await countMistakes(3, database)).toBe(1);
});

it('複習：連續答對兩次移出但保留紀錄，再錯則重新加入', async () => {
	const question = bank.questions[0];
	const answer = (choice: OptionIndex) => recordReviewAnswer(3, question, choice, database);
	await answer(wrongOf(question.answer));
	await answer(question.answer);
	expect(await countMistakes(3, database)).toBe(1);
	await answer(question.answer);
	expect(await countMistakes(3, database)).toBe(0);
	expect(await loadMistakes(bank, database)).toMatchObject([{ mastered: 1, wrongCount: 1 }]);
	await answer(wrongOf(question.answer));
	expect(await loadMistakes(bank, database)).toMatchObject([{ mastered: 0, wrongCount: 2 }]);
});

it('移除與復原錯題；題庫改版會寫回資料庫', async () => {
	const [a, b] = bank.questions;
	for (const q of [a, b]) await recordReviewAnswer(3, q, wrongOf(q.answer), database);
	const saved = (await database.mistakes.get(a.id))!;
	await removeMistake(a.id, database);
	expect(await countMistakes(3, database)).toBe(1);
	await restoreMistake(saved, database);
	expect(await database.mistakes.get(a.id)).toEqual(saved);

	const next = { ...bank, questions: bank.questions.filter((q) => q.id !== a.id) };
	expect((await loadMistakes(next, database)).map((m) => m.questionId)).toEqual([b.id]);
	expect(await countMistakes(3, database)).toBe(1);
});
