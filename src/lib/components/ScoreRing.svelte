<script lang="ts">
	import { onMount } from 'svelte';
	import { Tween, prefersReducedMotion } from 'svelte/motion';
	import { DURATION, softOut } from '#lib/motion/index.js';

	interface Props {
		value: number;
		total: number;
		/** 及格題數。有值時顯示答對題數並標出及格線，否則顯示答對率。 */
		pass?: number;
	}
	let { value, total, pass }: Props = $props();

	const ratio = $derived(total ? value / total : 0);
	const shown = new Tween(0, { duration: DURATION.celebrate, easing: softOut });
	onMount(() => {
		void shown.set(ratio, prefersReducedMotion.current ? { duration: 0 } : undefined);
	});
	const label = $derived(
		pass === undefined
			? `答對率 ${Math.round(ratio * 100)}%`
			: `答對 ${value} 題，共 ${total} 題，及格為 ${pass} 題`
	);
</script>

<div class="relative mx-auto size-44" role="img" aria-label={label}>
	<svg viewBox="0 0 100 100" class="size-full -rotate-90" aria-hidden="true">
		<circle cx="50" cy="50" r="44" fill="none" stroke="var(--muted)" stroke-width="7" />
		<circle
			cx="50"
			cy="50"
			r="44"
			fill="none"
			stroke="var(--primary)"
			stroke-width="7"
			stroke-linecap={shown.current > 0 ? 'round' : 'butt'}
			pathLength="100"
			stroke-dasharray="100"
			stroke-dashoffset={100 - shown.current * 100}
		/>
		{#if pass !== undefined}
			<line
				x1="89"
				x2="99"
				y1="50"
				y2="50"
				stroke="var(--foreground)"
				stroke-width="1.5"
				stroke-linecap="round"
				transform="rotate({(pass / total) * 360} 50 50)"
			/>
		{/if}
	</svg>
	<div class="absolute inset-0 grid place-items-center" aria-hidden="true">
		<span class="text-4xl font-semibold tabular-nums">
			{#if pass === undefined}
				{Math.round(shown.current * 100)}<span class="text-xl text-muted-foreground">%</span>
			{:else}
				{Math.round(shown.current * total)}<span class="text-xl text-muted-foreground">
					{` / ${total}`}
				</span>
			{/if}
		</span>
	</div>
</div>
