import { shuffle, type Random } from './random';
import { EXAM_RULES, SECTIONS } from './rules';
import type { Level, Question, Section } from './types';

/** 依考試配額抽一份試卷，題組依官方順序排列。練習與模擬模式共用。 */
export function drawPaper(
	level: Level,
	questions: readonly Question[],
	random: Random = Math.random
): Question[] {
	const { quota } = EXAM_RULES[level];
	return SECTIONS.flatMap((section) => {
		const pool = questions.filter((q) => q.section === section);
		if (pool.length < quota[section]) throw new Error(`${section} 題數不足`);
		return shuffle(pool, random).slice(0, quota[section]);
	});
}

export interface Tally {
	correct: number;
	wrong: number;
	unanswered: number;
}

export interface Score extends Tally {
	total: number;
	sections: Record<Section, Tally>;
}

export type Answers = Record<string, number>;

export function scoreAnswers(questions: readonly Question[], answers: Answers): Score {
	const empty = (): Tally => ({ correct: 0, wrong: 0, unanswered: 0 });
	const sections = Object.fromEntries(SECTIONS.map((s) => [s, empty()])) as Record<Section, Tally>;
	const sum = empty();
	for (const question of questions) {
		const chosen = answers[question.id];
		const key: keyof Tally =
			chosen === undefined ? 'unanswered' : chosen === question.answer ? 'correct' : 'wrong';
		sections[question.section][key]++;
		sum[key]++;
	}
	return { ...sum, total: questions.length, sections };
}
