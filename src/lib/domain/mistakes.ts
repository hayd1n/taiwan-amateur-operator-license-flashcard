import type { Level, Question } from './types';

/** 連續答對幾次即移出待複習。 */
export const MASTERY_STREAK = 2;

/** 每輪複習的題數上限，讓一輪能在短時間內完成。 */
export const REVIEW_ROUND_SIZE = 20;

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

/**
 * 題庫改版後，以雜湊找回內容相同的題目（即使題號改變），移除已變動或刪除的題目。
 * 沒有需要調整的紀錄時，原樣回傳輸入。
 */
export function migrateMistakes(mistakes: Mistake[], questions: readonly Question[]): Mistake[] {
	const byId = new Map(questions.map((q) => [q.id, q]));
	const valid = mistakes.filter((m) => byId.get(m.questionId)?.hash === m.hash);
	if (valid.length === mistakes.length) return mistakes;

	const result = new Map(valid.map((m) => [m.questionId, m]));
	const byHash = new Map(questions.map((q) => [q.hash, q.id]));
	for (const mistake of mistakes) {
		const id = byHash.get(mistake.hash);
		if (id && !result.has(id) && !valid.includes(mistake)) {
			result.set(id, { ...mistake, questionId: id });
		}
	}
	return [...result.values()];
}
