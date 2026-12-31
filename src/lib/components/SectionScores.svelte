<script lang="ts">
	import type { Score } from '#lib/domain/paper.js';
	import { SECTIONS, SECTION_NAMES } from '#lib/domain/rules.js';
	import ProgressBar from './ProgressBar.svelte';

	let { score }: { score: Score } = $props();
</script>

<dl class="grid gap-4">
	{#each SECTIONS as section (section)}
		{const tally = $derived(score.sections[section])}
		{const count = $derived(tally.correct + tally.wrong + tally.unanswered)}
		<div>
			<div class="mb-2 flex justify-between text-sm">
				<dt>{SECTION_NAMES[section]}</dt>
				<dd class="text-muted-foreground tabular-nums">{tally.correct} / {count}</dd>
			</div>
			<ProgressBar value={tally.correct} max={count} label={SECTION_NAMES[section]} />
		</div>
	{/each}
</dl>
