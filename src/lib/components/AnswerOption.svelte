<script lang="ts">
	import { cn } from '#lib/utils.js';

	export type OptionState = 'idle' | 'selected' | 'correct' | 'wrong' | 'dimmed';

	interface Props {
		index: number;
		text: string;
		state: OptionState;
		chosen: boolean;
		/** 剛作答才播放描繪動畫；回看舊題時直接顯示結果。 */
		animate: boolean;
		onselect: () => void;
	}
	let { index, text, state, chosen, animate, onselect }: Props = $props();
	const locked = $derived(state !== 'idle' && state !== 'selected');
</script>

<button
	type="button"
	aria-disabled={locked}
	aria-pressed={chosen}
	onclick={() => !locked && onselect()}
	class={cn(
		'flex min-h-14 w-full press items-center gap-3.5 rounded-xl border bg-card px-4 py-3.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
		state === 'idle' && 'cursor-pointer hover:border-primary/40 hover:bg-accent/50',
		state === 'selected' && 'cursor-pointer border-primary bg-primary/8',
		locked && 'cursor-default active:scale-100!',
		state === 'correct' && 'border-success/50 bg-success/10',
		state === 'wrong' && 'border-destructive/45 bg-destructive/8',
		state === 'wrong' && animate && 'nudge',
		state === 'dimmed' && 'opacity-70'
	)}
>
	<span
		class={cn(
			'grid size-7 shrink-0 place-items-center rounded-full bg-muted text-sm font-medium text-muted-foreground tabular-nums transition-colors duration-200',
			state === 'selected' && 'bg-primary text-primary-foreground',
			state === 'correct' && 'bg-success text-background',
			state === 'wrong' && 'bg-destructive text-background'
		)}
	>
		{#if state === 'correct' || state === 'wrong'}
			<svg
				viewBox="0 0 24 24"
				class={cn('size-4', animate && 'draw')}
				fill="none"
				stroke="currentColor"
				stroke-width="3"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			>
				{#if state === 'correct'}
					<path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5" />
				{:else}
					<path pathLength="1" d="M7 7l10 10M17 7L7 17" />
				{/if}
			</svg>
		{:else}
			{index + 1}
		{/if}
	</span>
	<span class="min-w-0 flex-1 text-[1.0625rem] leading-relaxed wrap-anywhere">{text}</span>
	{#if state === 'correct' || state === 'wrong'}
		<span
			class={cn(
				'shrink-0 text-sm font-medium',
				state === 'correct' ? 'text-success' : 'text-destructive',
				animate && 'appear'
			)}
		>
			{state === 'correct' ? (chosen ? '答對了' : '正確答案') : '你的選擇'}
		</span>
	{/if}
</button>

<style>
	.draw path {
		stroke-dasharray: 1;
		animation: draw 250ms var(--ease-out-soft) 60ms both;
	}
	.appear {
		animation: appear 220ms ease-out 80ms both;
	}
	.nudge {
		animation: nudge 240ms ease-out;
	}
	@keyframes draw {
		from {
			stroke-dashoffset: 1;
		}
		to {
			stroke-dashoffset: 0;
		}
	}
	@keyframes appear {
		from {
			opacity: 0;
		}
	}
	@keyframes nudge {
		35% {
			translate: 3px 0;
		}
		70% {
			translate: -2px 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.draw path,
		.nudge {
			animation: none;
		}
	}
</style>
