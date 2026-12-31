<script lang="ts">
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import { resolve } from '$app/paths';
	import type { Level } from '#lib/domain/types.js';
	import { Button } from './ui/button/index.js';

	let { level }: { level: Level } = $props();
</script>

<main class="page rise py-24 text-center">
	<CircleCheck class="mx-auto size-12 text-primary" strokeWidth={1.5} aria-hidden="true" />
	<h1 class="mt-5 text-xl font-semibold">沒有待複習的錯題</h1>
	<p class="mt-2 text-muted-foreground">各模式答錯的題目會自動收錄到這裡。</p>
	<Button
		href={resolve('/[level]/practice', { level: String(level) })}
		class="mt-8 h-12 press rounded-xl px-6 text-base"
	>
		前往練習模式
	</Button>
</main>
