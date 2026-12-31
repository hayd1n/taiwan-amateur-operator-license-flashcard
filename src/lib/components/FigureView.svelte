<script lang="ts">
	import Maximize from '@lucide/svelte/icons/maximize-2';
	import X from '@lucide/svelte/icons/x';
	import { asset } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import { FIGURE_SIZES } from '#lib/data/banks.js';

	let { name }: { name: string } = $props();
	const size = $derived(FIGURE_SIZES[name]);
	const src = $derived(asset(`figures/${name}.png` as Parameters<typeof asset>[0]));
	let dialog = $state<HTMLDialogElement>();
</script>

<figure class="mt-5">
	<button
		type="button"
		onclick={() => dialog?.showModal()}
		aria-label="放大圖 {name}"
		class="relative block w-full press cursor-zoom-in rounded-xl border bg-plate p-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
	>
		<img
			{src}
			width={size.width}
			height={size.height}
			alt="圖 {name}"
			draggable="false"
			class="mx-auto h-auto max-h-[42vh] w-full object-contain mix-blend-multiply"
			style:max-width="{Math.max(size.width, 480)}px"
		/>
		<Maximize class="absolute right-2.5 bottom-2.5 size-4 text-black/45" aria-hidden="true" />
	</button>
</figure>

<!-- 放大檢視：以高度為準，寬度超出時可左右捲動。 -->
<dialog
	bind:this={dialog}
	aria-label="圖 {name}"
	onclick={(event) => event.target === dialog && dialog.close()}
	onkeydown={(event) => event.stopPropagation()}
	onpointerdown={(event) => event.stopPropagation()}
	class="zoom m-auto max-h-none w-fit max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl bg-plate text-black shadow-2xl"
>
	<div class="flex items-center justify-between py-1.5 pr-1.5 pl-4">
		<span class="text-sm font-medium">圖 {name}</span>
		<Button
			variant="ghost"
			size="icon"
			aria-label="關閉"
			class="size-11 text-black hover:bg-black/5 hover:text-black"
			onclick={() => dialog?.close()}
		>
			<X class="size-5" />
		</Button>
	</div>
	<div class="overflow-x-auto overscroll-contain px-3 pb-4">
		<img
			{src}
			width={size.width}
			height={size.height}
			alt=""
			class="h-[min(60dvh,36rem)] w-auto max-w-none mix-blend-multiply"
		/>
	</div>
</dialog>

<style>
	.zoom,
	.zoom::backdrop {
		opacity: 0;
		transition:
			opacity 200ms var(--ease-out-soft),
			scale 260ms var(--ease-out-soft),
			display 260ms allow-discrete,
			overlay 260ms allow-discrete;
	}
	.zoom {
		scale: 0.95;
	}
	.zoom::backdrop {
		background: rgb(0 0 0 / 0.55);
	}
	.zoom[open],
	.zoom[open]::backdrop {
		opacity: 1;
		scale: 1;
	}
	@starting-style {
		.zoom[open],
		.zoom[open]::backdrop {
			opacity: 0;
		}
		.zoom[open] {
			scale: 0.95;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.zoom {
			scale: none;
		}
	}
</style>
