<script lang="ts">
	import PaperView from '#lib/components/PaperView.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<PaperView level={data.level} mode="practice" />
