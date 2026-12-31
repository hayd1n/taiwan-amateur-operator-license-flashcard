import { drawPaper, scoreAnswers, type Answers, type Score } from './paper';
import type { Random } from './random';
import { EXAM_RULES, SECTIONS } from './rules';
import type { Level, Question, QuestionBank, Section } from './types';

export type PaperMode = 'practice' | 'exam';

export const PAPER_MODES: readonly PaperMode[] = ['practice', 'exam'];
export const PAPER_MODE_NAMES: Record<PaperMode, string> = {
	practice: '練習模式',
	exam: '模擬模式'
};

/** 練習與模擬共用的一份試卷。每個等級的每種模式只保留最近一份。 */
export interface PaperSession {
	/** 換新試卷後，用來拒絕其他分頁對舊試卷的寫入。 */
	id: string;
	mode: PaperMode;
	level: Level;
	/** 存下完整題目，題庫改版不影響進行中的試卷與既有結果。 */
	questions: Question[];
	answers: Answers;
	flagged: string[];
	cursor: number;
	startedAt: number;
	updatedAt: number;
	/** 只有模擬模式才有。 */
	endsAt?: number;
	finishedAt?: number;
}

export function createPaper(
	mode: PaperMode,
	bank: QuestionBank,
	now: number,
	random: Random = Math.random
): PaperSession {
	return {
		id: `${now}-${random().toString(36).slice(2)}`,
		mode,
		level: bank.level,
		questions: drawPaper(bank.level, bank.questions, random),
		answers: {},
		flagged: [],
		cursor: 0,
		startedAt: now,
		updatedAt: now,
		...(mode === 'exam' && { endsAt: now + EXAM_RULES[bank.level].minutes * 60_000 })
	};
}

export function isExpired(paper: PaperSession, now: number): boolean {
	return paper.endsAt !== undefined && now >= paper.endsAt;
}

/** 結束時間不超過考試期限，因此事後結算的逾時試卷也以期限為準。 */
export function finishPaperAt(paper: PaperSession, now: number): PaperSession {
	return { ...paper, finishedAt: Math.min(now, paper.endsAt ?? now) };
}

export function ranOutOfTime(paper: PaperSession): boolean {
	return paper.finishedAt !== undefined && paper.finishedAt === paper.endsAt;
}

export function answeredCount(paper: PaperSession): number {
	return Object.keys(paper.answers).length;
}

export function scorePaper(paper: PaperSession): Score {
	return scoreAnswers(paper.questions, paper.answers);
}

/** 答對率最低的題組；同率時取失分較多者，全對則為 null。 */
export function weakestSection(score: Score): Section | null {
	const lost = (s: Section) => score.sections[s].wrong + score.sections[s].unanswered;
	const rate = (s: Section) => {
		const { correct } = score.sections[s];
		return correct / (correct + lost(s));
	};
	return (
		SECTIONS.filter((s) => lost(s) > 0).sort((a, b) => rate(a) - rate(b) || lost(b) - lost(a))[0] ??
		null
	);
}
