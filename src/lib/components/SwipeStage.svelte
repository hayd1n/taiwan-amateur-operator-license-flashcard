<script lang="ts" generics="Key extends string | number">
	import type { Snippet } from 'svelte';
	import { Spring, prefersReducedMotion } from 'svelte/motion';
	import { slideFade } from '#lib/motion/index.js';

	interface Props {
		key: Key;
		/** 1 往後、-1 往前；決定進出方向。 */
		direction: 1 | -1;
		canPrevious: boolean;
		canNext: boolean;
		onprevious: () => void;
		onnext: () => void;
		children: Snippet;
	}
	let { key, direction, canPrevious, canNext, onprevious, onnext, children }: Props = $props();

	const START = 10;
	const offset = new Spring(0, { stiffness: 0.25, damping: 0.8 });
	let gesture: { id: number; x: number; y: number; time: number; active: boolean } | null = null;

	function down(event: PointerEvent) {
		// 滑鼠保留給文字選取，只有觸控才跟手。
		if (event.pointerType === 'mouse' || !event.isPrimary) return;
		gesture = {
			id: event.pointerId,
			x: event.clientX,
			y: event.clientY,
			time: event.timeStamp,
			active: false
		};
	}

	function move(event: PointerEvent) {
		if (gesture?.id !== event.pointerId) return;
		const dx = event.clientX - gesture.x;
		if (!gesture.active) {
			if (Math.abs(dx) < START) return;
			if (Math.abs(dx) < Math.abs(event.clientY - gesture.y)) {
				gesture = null;
				return;
			}
			gesture.active = true;
			// 取得指標後，放開時不會誤觸底下的選項。
			(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		}
		const blocked = dx > 0 ? !canPrevious : !canNext;
		const travel = dx - Math.sign(dx) * START;
		if (!prefersReducedMotion.current) {
			void offset.set(blocked ? travel * 0.2 : travel, { instant: true });
		}
	}

	function up(event: PointerEvent) {
		if (gesture?.id !== event.pointerId) return;
		const { x, time, active } = gesture;
		gesture = null;
		if (!active) return;
		const dx = event.clientX - x;
		const speed = Math.abs(dx) / Math.max(event.timeStamp - time, 1);
		const commit = Math.abs(dx) > 90 || (Math.abs(dx) > 30 && speed > 0.4);
		if (commit && dx > 0 && canPrevious) onprevious();
		else if (commit && dx < 0 && canNext) onnext();
		else void offset.set(0);
	}

	function cancel() {
		gesture = null;
		void offset.set(0);
	}

	/** 離場從手指放開的位置接續，新題目從原點進場。 */
	function leave(node: HTMLElement) {
		const from = offset.current;
		void offset.set(0, { instant: true });
		node.style.translate = `${from}px 0`;
		return slideFade(node, { x: -direction * 56 });
	}
</script>

<div
	class="grid touch-pan-y overflow-x-clip"
	role="presentation"
	onpointerdown={down}
	onpointermove={move}
	onpointerup={up}
	onpointercancel={cancel}
>
	<div class="grid min-w-0 [grid-area:1/1]" style:transform="translate3d({offset.current}px,0,0)">
		{#key key}
			<div
				class="min-w-0 [grid-area:1/1]"
				in:slideFade={{ x: direction * 56 }}
				out:leave
				onoutrostart={(event) => {
					event.currentTarget.inert = true;
				}}
			>
				{@render children()}
			</div>
		{/key}
	</div>
</div>
