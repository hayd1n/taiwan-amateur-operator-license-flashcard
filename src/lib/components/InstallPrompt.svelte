<script lang="ts">
	import Share from '@lucide/svelte/icons/share';
	import SquarePlus from '@lucide/svelte/icons/square-plus';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { isInstalled, manualInstall, type ManualInstall } from '#lib/install.js';
	import InstallArt from './InstallArt.svelte';
	import Sheet from './Sheet.svelte';
	import { Button } from './ui/button/index.js';

	const SEEN_KEY = 'install-prompt-seen';

	let guide = $state<'native' | ManualInstall | null>(null);
	let open = $state(false);
	let touch = $state(false);
	/** 只在選單頁面提示，不打斷作答。 */
	const allowed = $derived(page.route.id === '/' || page.route.id === '/[level]');

	const title = $derived(
		guide === 'mac-safari' ? '加入 Dock' : touch ? '安裝到主畫面' : '安裝到桌面'
	);

	onMount(() => {
		try {
			if (isInstalled() || localStorage.getItem(SEEN_KEY)) return;
		} catch {
			// 無法記住是否看過時不提示，避免每次開啟都出現。
			return;
		}
		touch = matchMedia('(pointer: coarse)').matches;
		guide = manualInstall(navigator.userAgent, navigator.maxTouchPoints);
		// 事件可能早於元件載入，因此由 app.html 先攔下。
		const ready = () => {
			if (window.installPromptEvent) guide = 'native';
		};
		const installed = () => {
			open = false;
			guide = null;
		};
		ready();
		window.addEventListener('installpromptready', ready);
		window.addEventListener('appinstalled', installed);
		return () => {
			window.removeEventListener('installpromptready', ready);
			window.removeEventListener('appinstalled', installed);
		};
	});

	let shown = false;
	$effect(() => {
		if (!allowed) open = false;
		if (!allowed || !guide || shown) return;
		// 等頁面進場動畫結束再出現。
		const timer = setTimeout(() => {
			shown = true;
			open = true;
			localStorage.setItem(SEEN_KEY, '1');
		}, 900);
		return () => clearTimeout(timer);
	});

	async function install() {
		const event = window.installPromptEvent;
		window.installPromptEvent = undefined;
		open = false;
		await event?.prompt();
	}
</script>

{#if guide}
	<Sheet bind:open label={title} unprompted>
		{#snippet header()}
			<div class="pt-6 [@media(max-height:40rem)]:pt-4">
				{#if open}<InstallArt />{/if}
			</div>
		{/snippet}

		<div class="text-center">
			<h2 class="text-xl font-semibold">{title}</h2>
			<p class="mt-1.5 text-muted-foreground">像 App 一樣開啟，沒有網路也能練習。</p>
		</div>

		{#if guide !== 'native'}
			<ol class="mx-auto mt-4 grid max-w-72 gap-2">
				<li class="flex items-center gap-3 rounded-xl bg-muted px-4 py-2.5">
					<Share class="size-5 shrink-0 text-primary" aria-hidden="true" />
					開啟瀏覽器的「分享」
				</li>
				<li class="flex items-center gap-3 rounded-xl bg-muted px-4 py-2.5">
					<SquarePlus class="size-5 shrink-0 text-primary" aria-hidden="true" />
					選擇「{guide === 'ios' ? '加入主畫面' : '加入 Dock'}」
				</li>
			</ol>
		{/if}
		{#if guide === 'ios'}
			<p class="mx-auto mt-3 max-w-72 text-sm leading-relaxed text-muted-foreground">
				請先安裝再練習：瀏覽器裡的紀錄可能被 iOS 清除，也不會帶到主畫面 App。
			</p>
		{/if}

		{#snippet footer()}
			{#if guide === 'native'}
				<div class="grid grid-cols-2 gap-3">
					<Button
						variant="secondary"
						class="h-12 press rounded-xl text-base"
						onclick={() => (open = false)}
					>
						稍後
					</Button>
					<Button class="h-12 press rounded-xl text-base" onclick={install}>安裝</Button>
				</div>
			{:else}
				<Button class="h-12 w-full press rounded-xl text-base" onclick={() => (open = false)}>
					知道了
				</Button>
			{/if}
		{/snippet}
	</Sheet>
{/if}
