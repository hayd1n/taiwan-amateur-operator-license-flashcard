<script lang="ts">
	interface Props {
		value: number;
		max: number;
		label: string;
	}
	let { value, max, label }: Props = $props();
	const ratio = $derived(max > 0 ? value / max : 0);
</script>

<div
	role="progressbar"
	aria-label={label}
	aria-valuemin={0}
	aria-valuemax={max}
	aria-valuenow={value}
	class="h-1 w-full overflow-hidden rounded-full bg-muted"
>
	<div
		class="h-full w-full origin-left rounded-full bg-primary transition-transform duration-300 ease-out-soft motion-reduce:transition-none"
		style:transform="scaleX({ratio})"
	></div>
</div>
