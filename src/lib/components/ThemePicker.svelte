<script lang="ts">
	import Monitor from '@lucide/svelte/icons/monitor';
	import Moon from '@lucide/svelte/icons/moon';
	import Sun from '@lucide/svelte/icons/sun';
	import { onMount } from 'svelte';
	import { setMode, userPrefersMode } from 'mode-watcher';

	const options = [
		{ value: 'system', label: '跟隨系統', icon: Monitor },
		{ value: 'light', label: '淺色', icon: Sun },
		{ value: 'dark', label: '深色', icon: Moon }
	] as const;

	// 預先產生的 HTML 不知道使用者的選擇，載入後才標示。
	let mounted = $state(false);
	onMount(() => (mounted = true));
	const selected = $derived(
		mounted ? options.findIndex((o) => o.value === userPrefersMode.current) : 0
	);
</script>

<div
	role="radiogroup"
	aria-label="外觀"
	class="relative grid grid-cols-3 rounded-xl bg-muted p-1 text-sm"
>
	<span
		aria-hidden="true"
		class="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-lg bg-card shadow-sm transition-transform duration-300 ease-out-soft motion-reduce:transition-none dark:bg-input"
		style:transform="translateX({selected * 100}%)"
	></span>
	{#each options as { value, label, icon: Icon }, index (value)}
		<label
			class="relative flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg text-muted-foreground transition-colors duration-200 has-checked:text-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
		>
			<input
				type="radio"
				name="theme"
				{value}
				checked={selected === index}
				onchange={() => setMode(value)}
				class="sr-only"
			/>
			<Icon class="size-4" />{label}
		</label>
	{/each}
</div>
