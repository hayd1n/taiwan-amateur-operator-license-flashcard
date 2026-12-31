<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Flag from '@lucide/svelte/icons/flag';
	import X from '@lucide/svelte/icons/x';
	import type { Snippet } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { SECTIONS, SECTION_NAMES } from '#lib/domain/rules.js';
	import type { Question } from '#lib/domain/types.js';
	import type { CellState } from '#lib/paper-trainer.svelte.js';
	import { cn } from '#lib/utils.js';
	import Sheet from './Sheet.svelte';

	interface Props {
		open: boolean;
		questions: readonly Question[];
		cells: readonly CellState[];
		flagged: readonly string[];
		cursor: number;
		onselect: (index: number) => void;
		footer?: Snippet;
	}
	let { open = $bindable(), questions, cells, flagged, cursor, onselect, footer }: Props = $props();

	const STATE_NAMES: Record<CellState, string> = {
		unanswered: '未作答',
		answered: '已作答',
		correct: '答對',
		wrong: '答錯'
	};
	const groups = $derived(
		SECTIONS.map((section) => ({
			section,
			items: questions.flatMap((q, index) => (q.section === section ? [{ id: q.id, index }] : []))
		})).filter((group) => group.items.length > 0)
	);
	const summary = $derived(
		(['correct', 'wrong', 'answered', 'unanswered'] as const)
			.map((state) => ({ state, count: cells.filter((c) => c === state).length }))
			.filter(({ count }) => count > 0)
	);
</script>

<Sheet bind:open label="答題卡" {footer}>
	{#snippet header()}
		<div class="mt-2 flex items-center justify-between">
			<div>
				<h2 class="text-lg font-semibold">答題卡</h2>
				<p class="text-sm text-muted-foreground tabular-nums">
					{summary.map(({ state, count }) => `${STATE_NAMES[state]} ${count}`).join('・')}
				</p>
			</div>
			<Button
				variant="ghost"
				size="icon"
				aria-label="關閉答題卡"
				class="-mr-2 size-11"
				onclick={() => (open = false)}
			>
				<X class="size-5" />
			</Button>
		</div>
	{/snippet}

	{#each groups as { section, items } (section)}
		<h3 class="mb-2 text-sm text-muted-foreground not-first:mt-5">{SECTION_NAMES[section]}</h3>
		<ul class="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2">
			{#each items as { id, index } (id)}
				{const state = $derived(cells[index])}
				{const marked = $derived(flagged.includes(id))}
				<li>
					<button
						type="button"
						aria-label="第 {index + 1} 題，{STATE_NAMES[state]}{marked ? '，已標記' : ''}"
						aria-current={index === cursor ? 'true' : undefined}
						onclick={() => {
							onselect(index);
							open = false;
						}}
						class={cn(
							'relative grid h-12 w-full press cursor-pointer place-items-center rounded-lg border text-[0.9375rem] font-medium tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
							state === 'unanswered' && 'text-muted-foreground',
							state === 'answered' && 'border-transparent bg-primary text-primary-foreground',
							state === 'correct' && 'border-success/40 bg-success/10 text-success',
							state === 'wrong' && 'border-destructive/40 bg-destructive/8 text-destructive',
							index === cursor && 'ring-2 ring-foreground/70 ring-offset-2 ring-offset-popover'
						)}
					>
						{index + 1}
						{#if state === 'correct'}
							<Check class="absolute right-1 bottom-1 size-3" strokeWidth={3} />
						{:else if state === 'wrong'}
							<X class="absolute right-1 bottom-1 size-3" strokeWidth={3} />
						{/if}
						{#if marked}
							<Flag class="absolute top-1 right-1 size-3 fill-current" />
						{/if}
					</button>
				</li>
			{/each}
		</ul>
	{/each}
</Sheet>
