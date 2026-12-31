import { describe, expect, it } from 'vitest';
import class1 from '#lib/data/class1.json';
import class2 from '#lib/data/class2.json';
import class3 from '#lib/data/class3.json';
import figures from '#lib/data/figures.json';
import { BANK_SIZES } from '#lib/data/banks.js';
import {
	createFreeSession,
	freeProgress,
	migrateFreeSession,
	nextUnanswered
} from './free-session';
import { migrateMistakes, sortForReview, updateMistake, type Mistake } from './mistakes';
import { drawPaper, scoreAnswers } from './paper';
import {
	createPaper,
	finishPaperAt,
	isExpired,
	ranOutOfTime,
	scorePaper,
	weakestSection
} from './paper-session';
import { shuffle } from './random';
import { EXAM_RULES, SECTIONS, isPassing } from './rules';
import type { Level, QuestionBank } from './types';

const banks = { 1: class1, 2: class2, 3: class3 } as unknown as Record<Level, QuestionBank>;
const levels: Level[] = [1, 2, 3];

/** 可重現的亂數。 */
function seeded(seed: number) {
	return () => {
		seed = (seed * 1664525 + 1013904223) % 4294967296;
		return seed / 4294967296;
	};
}

describe.each(levels)('%i 等題庫', (level) => {
	const bank = banks[level];

	it('題數、選項與圖片完整', () => {
		expect(bank.questions).toHaveLength(BANK_SIZES[level]);
		expect(new Set(bank.questions.map((q) => q.id)).size).toBe(BANK_SIZES[level]);
		for (const q of bank.questions) {
			expect(q.options, q.id).toHaveLength(4);
			expect(
				q.options.every((o) => o.length > 0 && !o.includes('題庫')),
				q.id
			).toBe(true);
			expect([0, 1, 2, 3], q.id).toContain(q.answer);
			if (q.figure) expect(figures, q.id).toHaveProperty(q.figure);
		}
		expect(bank.questions.filter((q) => q.figure)).toHaveLength({ 1: 31, 2: 5, 3: 12 }[level]);
	});

	it('依配額抽題且不重複', () => {
		const paper = drawPaper(level, bank.questions, seeded(level));
		const { quota, total } = EXAM_RULES[level];
		expect(paper).toHaveLength(total);
		expect(new Set(paper.map((q) => q.id)).size).toBe(total);
		for (const s of SECTIONS) expect(paper.filter((q) => q.section === s)).toHaveLength(quota[s]);
	});

	it('及格邊界', () => {
		const { pass } = EXAM_RULES[level];
		const paper = drawPaper(level, bank.questions, seeded(9));
		const answers = Object.fromEntries(paper.slice(0, pass).map((q) => [q.id, q.answer]));
		const score = scoreAnswers(paper, answers);
		expect(score.correct).toBe({ 1: 40, 2: 32, 3: 25 }[level]);
		expect(score.unanswered).toBe(paper.length - pass);
		expect(isPassing(level, score.correct)).toBe(true);
		expect(isPassing(level, score.correct - 1)).toBe(false);
	});
});

it('洗牌保留全部項目且不修改輸入', () => {
	const input = Array.from({ length: 50 }, (_, i) => i);
	const output = shuffle(input, seeded(1));
	expect(input[0]).toBe(0);
	expect(output).not.toEqual(input);
	expect([...output].sort((a, b) => a - b)).toEqual(input);
});

describe('錯題', () => {
	const q = { id: '3-law-001', hash: 'h' };

	it('答對未錯過的題目不產生紀錄', () => {
		expect(updateMistake(undefined, q, 3, true, 1)).toBeUndefined();
	});

	it('連續答對兩次移出，再錯則重新加入', () => {
		let m = updateMistake(undefined, q, 3, false, 1);
		m = updateMistake(m, q, 3, true, 2);
		expect(m?.mastered).toBe(0);
		m = updateMistake(m, q, 3, true, 3);
		expect(m?.mastered).toBe(1);
		m = updateMistake(m, q, 3, false, 4);
		expect(m).toMatchObject({ mastered: 0, wrongCount: 2, correctStreak: 0 });
	});

	it('排序並排除已精熟', () => {
		const make = (questionId: string, o: Partial<Mistake>): Mistake => ({
			questionId,
			level: 3,
			hash: '',
			wrongCount: 1,
			correctStreak: 0,
			lastSeenAt: 5,
			mastered: 0,
			...o
		});
		const sorted = sortForReview([
			make('streak', { correctStreak: 1 }),
			make('old', { lastSeenAt: 1 }),
			make('done', { mastered: 1 }),
			make('often', { wrongCount: 3 })
		]);
		expect(sorted.map((m) => m.questionId)).toEqual(['often', 'old', 'streak']);
	});
});

describe('自由模式', () => {
	const bank = banks[3];

	it('每題出現一次，並計算進度', () => {
		const session = createFreeSession(bank, 0, seeded(2));
		expect(new Set(session.order).size).toBe(570);
		const [a, b] = session.order.map((id) => bank.questions.find((q) => q.id === id)!);
		session.answers = { [a.id]: a.answer, [b.id]: (b.answer + 1) % 4 };
		expect(freeProgress(session, bank)).toEqual({
			answered: 2,
			correct: 1,
			total: 570,
			complete: false
		});
		expect(nextUnanswered(session, 0)).toBe(2);
		expect(nextUnanswered(session, 569)).toBe(2);
	});

	it('題庫改版時保留未變動題目的進度', () => {
		const session = createFreeSession(bank, 0, seeded(3));
		const [kept, changed, current] = session.order;
		session.answers = { [kept]: 1, [changed]: 2 };
		session.cursor = 2;
		const next: QuestionBank = {
			...bank,
			version: 'next',
			questions: bank.questions.map((q) => (q.id === changed ? { ...q, hash: 'new' } : q))
		};
		const migrated = migrateFreeSession(session, next, 1, seeded(4));
		expect(migrated.answers).toEqual({ [kept]: 1 });
		expect(migrated.order[migrated.cursor]).toBe(current);
		expect(migrated.order.at(-1)).toBe(changed);
		expect(new Set(migrated.order).size).toBe(570);
	});
});

describe('試卷', () => {
	const bank = banks[3];

	it('只有模擬模式有期限，結束時間不超過期限', () => {
		expect(createPaper('practice', bank, 0, seeded(5)).endsAt).toBeUndefined();
		const exam = createPaper('exam', bank, 1000, seeded(5));
		const end = 1000 + 40 * 60_000;
		expect(exam.endsAt).toBe(end);
		expect([isExpired(exam, end - 1), isExpired(exam, end)]).toEqual([false, true]);
		expect(ranOutOfTime(finishPaperAt(exam, end - 1))).toBe(false);
		expect(finishPaperAt(exam, end + 9999).finishedAt).toBe(end);
		expect(ranOutOfTime(finishPaperAt(exam, end + 9999))).toBe(true);
	});

	it('找出最弱的題組', () => {
		const paper = createPaper('practice', bank, 0, seeded(6));
		paper.answers = Object.fromEntries(paper.questions.map((q) => [q.id, q.answer]));
		expect(weakestSection(scorePaper(paper))).toBeNull();
		const systems = paper.questions.filter((q) => q.section === 'system');
		const law = paper.questions.find((q) => q.section === 'law')!;
		for (const q of [law, systems[0], systems[1]]) paper.answers[q.id] = (q.answer + 1) % 4;
		expect(weakestSection(scorePaper(paper))).toBe('system');
	});
});

it('題庫改版時，錯題跟著內容相同的題目，其餘移除', () => {
	const [same, renumbered, changed, target] = banks[3].questions;
	const record = (q: { id: string; hash: string }) => updateMistake(undefined, q, 3, false, 1)!;
	const mistakes = [same, renumbered, changed].map(record);
	expect(migrateMistakes(mistakes, banks[3].questions)).toBe(mistakes);

	const next = [same, { ...renumbered, id: target.id }, { ...changed, hash: 'new' }];
	expect(migrateMistakes(mistakes, next).map((m) => [m.questionId, m.hash])).toEqual([
		[same.id, same.hash],
		[target.id, renumbered.hash]
	]);
});
