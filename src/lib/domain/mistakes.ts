import type { Level } from './types';

/** 連續答對幾次即移出待複習。 */
export const MASTERY_STREAK = 2;

export interface Mistake {
	questionId: string;
	level: Level;
	hash: string;
	wrongCount: number;
	correctStreak: number;
	lastSeenAt: number;
	/** 0／1 而非布林，因為 IndexedDB 不能以布林值建立索引。 */
	mastered: 0 | 1;
}

/** 依作答結果更新錯題。從未答錯的題目答對時不產生紀錄。 */
export function updateMistake(
	current: Mistake | undefined,
	question: { id: string; hash: string },
	level: Level,
	correct: boolean,
	now: number
): Mistake | undefined {
	if (!correct) {
		return {
			questionId: question.id,
			level,
			hash: question.hash,
			wrongCount: (current?.wrongCount ?? 0) + 1,
			correctStreak: 0,
			lastSeenAt: now,
			mastered: 0
		};
	}
	if (!current) return undefined;
	const correctStreak = current.correctStreak + 1;
	return {
		...current,
		correctStreak,
		lastSeenAt: now,
		mastered: current.mastered || correctStreak >= MASTERY_STREAK ? 1 : 0
	};
}

/** 答錯多、連對少、較久沒看的優先。 */
export function sortForReview(mistakes: readonly Mistake[]): Mistake[] {
	return mistakes
		.filter((m) => !m.mastered)
		.sort(
			(a, b) =>
				b.wrongCount - a.wrongCount ||
				a.correctStreak - b.correctStreak ||
				a.lastSeenAt - b.lastSeenAt
		);
}
