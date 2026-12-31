<!-- 及格時從圓環散開一次的小光點；減少動態效果時不顯示。 -->
<div class="burst" aria-hidden="true">
	{#each { length: 16 }, i (i)}
		<span style:--angle="{i * 22.5}deg" style:--far={i % 2 ? 1 : 0.8}></span>
	{/each}
</div>

<style>
	.burst {
		position: absolute;
		inset: 50% auto auto 50%;
		pointer-events: none;
	}
	span {
		position: absolute;
		width: 0.45rem;
		height: 0.45rem;
		margin: -0.225rem;
		border-radius: 50%;
		background: var(--primary);
		opacity: 0;
		transform: rotate(var(--angle)) translateX(5.75rem);
		animation: burst 700ms var(--ease-out-soft) 300ms;
	}
	@keyframes burst {
		0% {
			opacity: 0;
			transform: rotate(var(--angle)) translateX(5.25rem) scale(0.4);
		}
		25% {
			opacity: 0.9;
		}
		100% {
			opacity: 0;
			transform: rotate(var(--angle)) translateX(calc(5.75rem + 2.25rem * var(--far))) scale(0.7);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.burst {
			display: none;
		}
	}
</style>
