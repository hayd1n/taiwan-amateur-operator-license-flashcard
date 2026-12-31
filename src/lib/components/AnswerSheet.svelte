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

	let dialog = $state<HTMLDialogElement>();
	$effect(() => {
		if (!dialog || open === dialog.open) return;
		if (open) {
			drag = 0;
			dialog.showModal();
		} else dialog.close();
	});

	// 從標題列下拉關閉。
	let drag = $state(0);
	let gesture = $state.raw<{ id: number; y: number; time: number } | null>(null);
	function down(event: PointerEvent) {
		if (!event.isPrimary || (event.target as Element).closest('button')) return;
		gesture = { id: event.pointerId, y: event.clientY, time: event.timeStamp };
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	}
	function move(event: PointerEvent) {
		if (gesture?.id === event.pointerId) drag = Math.max(0, event.clientY - gesture.y);
	}
	function up(event: PointerEvent) {
		if (gesture?.id !== event.pointerId) return;
		const speed = drag / Math.max(event.timeStamp - gesture.time, 1);
		gesture = null;
		if (drag > 110 || (drag > 30 && speed > 0.5)) open = false;
		else drag = 0;
	}
	function cancel() {
		gesture = null;
		drag = 0;
	}
</script>

<dialog
	bind:this={dialog}
	aria-label="答題卡"
	onclose={() => (open = false)}
	onclick={(event) => event.target === dialog && (open = false)}
	onkeydown={(event) => event.stopPropagation()}
	class={cn(
		'sheet fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-none w-full max-w-160 bg-transparent text-popover-foreground',
		gesture && 'dragging'
	)}
	style:--drag="{drag}px"
>
	<div class="flex max-h-[82dvh] flex-col rounded-t-2xl bg-popover shadow-2xl">
		<div
			role="presentation"
			class="shrink-0 cursor-grab touch-none px-5 pt-2.5 select-none active:cursor-grabbing"
			onpointerdown={down}
			onpointermove={move}
			onpointerup={up}
			onpointercancel={cancel}
		>
			<div class="mx-auto h-1 w-9 rounded-full bg-muted-foreground/35" aria-hidden="true"></div>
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
		</div>

		<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-5">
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
		</div>

		{#if footer}
			<div class="shrink-0 border-t px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
				{@render footer()}
			</div>
		{/if}
	</div>
</dialog>

<style>
	.sheet {
		overflow: visible;
		translate: 0 calc(100% + 1rem);
		transition:
			translate 260ms var(--ease-out-soft),
			display 260ms allow-discrete,
			overlay 260ms allow-discrete;
	}
	/* 彈簧超出時補住底部，不露出背後的畫面。 */
	.sheet::after {
		content: '';
		position: absolute;
		inset: 100% 0 auto;
		height: 4rem;
		background: var(--popover);
	}
	.sheet[open] {
		translate: 0 var(--drag);
		transition-duration: 480ms;
		transition-timing-function: var(--ease-spring);
	}
	.sheet.dragging {
		transition: none;
	}
	.sheet::backdrop {
		background: rgb(0 0 0 / 0.45);
		opacity: 0;
		transition:
			opacity 220ms ease-out,
			display 260ms allow-discrete,
			overlay 260ms allow-discrete;
	}
	.sheet[open]::backdrop {
		opacity: 1;
	}
	@starting-style {
		.sheet[open] {
			translate: 0 calc(100% + 1rem);
		}
		.sheet[open]::backdrop {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.sheet {
			translate: 0 0;
			opacity: 0;
			transition:
				opacity 120ms ease-out,
				display 120ms allow-discrete,
				overlay 120ms allow-discrete;
		}
		.sheet[open] {
			opacity: 1;
			transition-duration: 120ms;
		}
		@starting-style {
			.sheet[open] {
				translate: 0 0;
				opacity: 0;
			}
		}
	}
</style>
