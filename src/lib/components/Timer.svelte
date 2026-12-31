<script lang="ts">
	import { onMount } from 'svelte';
	import { cn } from '#lib/utils.js';

	interface Props {
		/** 以結束時間計算，切到背景或重新整理都不會失準。 */
		endsAt: number;
		onexpire: () => void;
		/** 只顯示文字，不隨剩餘時間改變樣式。 */
		plain?: boolean;
	}
	let { endsAt, onexpire, plain = false }: Props = $props();

	const read = () => Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
	let seconds = $state(read());
	const text = $derived(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
	const stage = $derived(plain || seconds > 300 ? 'calm' : seconds > 60 ? 'soon' : 'last');

	onMount(() => {
		let expired = false;
		const tick = () => {
			seconds = read();
			if (seconds > 0 || expired) return;
			expired = true;
			onexpire();
		};
		const timer = setInterval(tick, 250);
		document.addEventListener('visibilitychange', tick);
		tick();
		return () => {
			clearInterval(timer);
			document.removeEventListener('visibilitychange', tick);
		};
	});
</script>

<span
	role="timer"
	aria-label="剩餘時間"
	class={cn(
		'tabular-nums',
		!plain && 'rounded-full px-2.5 py-1 transition-colors duration-300',
		stage === 'soon' && 'bg-secondary font-semibold text-foreground',
		stage === 'last' && 'bg-primary font-semibold text-primary-foreground'
	)}
>
	{text}
</span>
{#if !plain}
	<span class="sr-only" aria-live="polite">
		{stage === 'soon' ? '剩下不到 5 分鐘' : stage === 'last' ? '剩下不到 1 分鐘' : ''}
	</span>
{/if}
