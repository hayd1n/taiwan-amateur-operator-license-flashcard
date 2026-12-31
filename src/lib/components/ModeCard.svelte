<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		description: string;
		/** 進場順序。 */
		order: number;
		/** 進度讀取完成前先隱藏按鈕，避免文字跳動。 */
		ready: boolean;
		children?: Snippet;
		actions?: Snippet;
	}
	let { title, description, order, ready, children, actions }: Props = $props();
</script>

<section class="rise rounded-2xl border bg-card p-5" style:--i={order}>
	<h2 class="text-lg font-semibold">{title}</h2>
	<p class="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
	{@render children?.()}
	{#if actions}<div
			class={['mt-5 flex gap-2 transition-opacity duration-200', !ready && 'opacity-0']}
		>
			{@render actions()}
		</div>{/if}
</section>
