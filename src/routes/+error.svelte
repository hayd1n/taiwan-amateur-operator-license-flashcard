<script lang="ts">
	import Compass from '@lucide/svelte/icons/compass';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { Button } from '#lib/components/ui/button/index.js';

	const missing = $derived(page.status === 404);
	const title = $derived(missing ? '找不到這個頁面' : '發生錯誤');
</script>

<svelte:head><title>{title}｜臺灣業餘無線電閃卡</title></svelte:head>

<main class="page rise py-24 text-center">
	<Compass class="mx-auto size-12 text-primary" strokeWidth={1.5} aria-hidden="true" />
	<h1 class="mt-5 text-xl font-semibold">{title}</h1>
	<p class="mt-2 text-muted-foreground">
		{missing ? '網址可能有誤，或頁面已經移除。' : '請重新整理，或回到首頁再試一次。'}
	</p>
	<Button href={resolve('/')} class="mt-8 h-12 press rounded-xl px-6 text-base">回到首頁</Button>
</main>
