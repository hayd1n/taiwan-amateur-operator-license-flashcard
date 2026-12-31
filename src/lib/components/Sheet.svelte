<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cn } from '#lib/utils.js';

	interface Props {
		open: boolean;
		label: string;
		/** 標題列，也是下拉關閉的把手。 */
		header: Snippet;
		children: Snippet;
		footer?: Snippet;
		/** 自動彈出時，焦點放在面板本身，不強調任何按鈕。 */
		unprompted?: boolean;
	}
	let { open = $bindable(), label, header, children, footer, unprompted }: Props = $props();

	let dialog = $state<HTMLDialogElement>();
	$effect(() => {
		if (!dialog || open === dialog.open) return;
		if (open) {
			drag = 0;
			dialog.showModal();
			if (unprompted) dialog.focus();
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

<!-- 從底部滑出的面板；可下拉、點選背景或按 Esc 關閉。 -->
<dialog
	bind:this={dialog}
	aria-label={label}
	tabindex="-1"
	onclose={() => (open = false)}
	onclick={(event) => event.target === dialog && (open = false)}
	onkeydown={(event) => event.stopPropagation()}
	class={cn(
		'sheet fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-none w-full max-w-160 bg-transparent text-popover-foreground outline-none',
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
			{@render header()}
		</div>
		<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-5">
			{@render children()}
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
