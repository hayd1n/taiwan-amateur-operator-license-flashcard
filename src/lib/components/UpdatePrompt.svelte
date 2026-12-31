<script lang="ts">
	import { page } from '$app/state';
	import { useRegisterSW } from 'virtual:pwa-register/svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { slideFade } from '#lib/motion/index.js';

	const { needRefresh, updateServiceWorker } = useRegisterSW();
</script>

<!-- 模擬考進行中不打擾。 -->
{#if $needRefresh && page.route.id !== '/[level]/exam'}
	<div
		role="status"
		in:slideFade={{ x: 0 }}
		out:slideFade={{ x: 0 }}
		class="fixed inset-x-4 top-[calc(env(safe-area-inset-top)+4rem)] z-40 mx-auto flex max-w-sm items-center gap-2 rounded-xl border bg-popover p-2 pl-4 text-sm shadow-lg"
	>
		<span class="flex-1">有新版本可以使用</span>
		<Button variant="ghost" onclick={() => needRefresh.set(false)}>稍後</Button>
		<Button onclick={() => updateServiceWorker()}>更新</Button>
	</div>
{/if}
