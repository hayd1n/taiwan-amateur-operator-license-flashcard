<script lang="ts">
	import { asset } from '$app/paths';
</script>

<!-- 圖示落入主畫面的空位，只播放一次；減少動態效果時直接淡入。 -->
<div
	class="relative mx-auto grid w-56 grid-cols-4 gap-3 rounded-2xl bg-muted p-4"
	aria-hidden="true"
>
	{#each { length: 8 }, i (i)}
		{#if i === 5}
			<div class="slot relative rounded-[0.6rem]">
				<img src={asset('icon.svg')} alt="" class="icon size-full rounded-[0.6rem]" />
			</div>
		{:else}
			<div
				class={[
					'aspect-square rounded-[0.6rem] bg-foreground/8',
					// 矮螢幕只留一列，讓說明文字完整顯示。
					i < 4 && '[@media(max-height:40rem)]:hidden'
				]}
			></div>
		{/if}
	{/each}
</div>

<style>
	.slot::before {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		border: 2px solid var(--primary);
		opacity: 0;
		animation: ripple 700ms var(--ease-out-soft) 850ms;
	}
	.icon {
		position: relative;
		animation:
			drop 620ms var(--ease-spring) 450ms backwards,
			appear 160ms ease-out 450ms backwards;
	}
	@keyframes drop {
		from {
			transform: translateY(-4.5rem) scale(1.7);
		}
	}
	@keyframes appear {
		from {
			opacity: 0;
		}
	}
	@keyframes ripple {
		from {
			opacity: 0.7;
		}
		to {
			opacity: 0;
			transform: scale(1.6);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.icon {
			animation: appear 120ms ease-out backwards;
		}
		.slot::before {
			animation: none;
		}
	}
</style>
