import { cubicOut } from 'svelte/easing';
import { prefersReducedMotion } from 'svelte/motion';
import type { TransitionConfig } from 'svelte/transition';

/** 動畫時間（毫秒）。CSS 端的曲線定義在 layout.css。 */
export const DURATION = { quick: 120, base: 220, slow: 300, celebrate: 900 } as const;

/** 與 CSS --ease-out-soft 接近的緩出曲線。 */
export function softOut(t: number): number {
	return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

interface SlideParams {
	/** 水平位移（px），正值代表右側。 */
	x: number;
	duration?: number;
}

/** 換題用的短距離滑動加淡化；減少動態效果時只保留淡化。 */
export function slideFade(
	_node: Element,
	{ x, duration = DURATION.base }: SlideParams
): TransitionConfig {
	const reduced = prefersReducedMotion.current;
	return {
		duration: reduced ? DURATION.quick : duration,
		easing: cubicOut,
		css: (t, u) => (reduced ? `opacity:${t}` : `opacity:${t};transform:translate3d(${u * x}px,0,0)`)
	};
}
