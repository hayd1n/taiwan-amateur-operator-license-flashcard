/** 回傳 [0, 1) 的亂數；由外部傳入以便測試。 */
export type Random = () => number;

/** Fisher–Yates，不修改輸入。 */
export function shuffle<T>(items: readonly T[], random: Random = Math.random): T[] {
	const result = [...items];
	for (let i = result.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[result[i], result[j]] = [result[j], result[i]];
	}
	return result;
}
