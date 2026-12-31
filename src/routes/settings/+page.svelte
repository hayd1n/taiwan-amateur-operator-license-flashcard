<script lang="ts">
	import { resolve } from '$app/paths';
	import BackupPanel from '#lib/components/BackupPanel.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import ThemePicker from '#lib/components/ThemePicker.svelte';
	import { BANK_EDITION, BANK_REVISIONS, BANK_SIZES } from '#lib/data/banks.js';
	import { LEVELS, LEVEL_NAMES } from '#lib/domain/rules.js';
</script>

<svelte:head><title>設定｜臺灣業餘無線電閃卡</title></svelte:head>

<PageHeader back={resolve('/')} backLabel="回首頁" />

<main class="page pt-6 pb-12">
	<h1 class="text-3xl font-semibold tracking-tight">設定</h1>

	<section class="mt-8 rise" style:--i={1}>
		<h2 class="mb-3 font-medium">外觀</h2>
		<ThemePicker />
	</section>

	<section class="mt-10 rise" style:--i={2}>
		<h2 class="mb-3 font-medium">紀錄與備份</h2>
		<BackupPanel />
	</section>

	<section class="mt-10 rise" style:--i={3}>
		<h2 class="mb-3 font-medium">題庫</h2>
		<p class="text-sm leading-relaxed text-muted-foreground">
			國家通訊傳播委員會公布之業餘無線電人員資格測試題庫，{BANK_EDITION}。
		</p>
		<ul class="mt-3 divide-y rounded-2xl border bg-card px-4 text-sm">
			{#each LEVELS as level (level)}
				<li class="flex items-center gap-4 py-3">
					<span class="font-medium">{LEVEL_NAMES[level]}</span>
					<span class="text-muted-foreground tabular-nums">{BANK_SIZES[level]} 題</span>
					<span class="ml-auto text-muted-foreground tabular-nums">
						{BANK_REVISIONS[level]}修正
					</span>
				</li>
			{/each}
		</ul>
	</section>

	<section class="mt-10 rise" style:--i={4}>
		<h2 class="mb-3 font-medium">關於</h2>
		<p class="text-sm leading-relaxed text-muted-foreground">
			本工具僅供練習，與國家通訊傳播委員會無隸屬關係，考試規定以官方公告為準。
		</p>
		<p class="mt-3 text-sm leading-relaxed text-muted-foreground">
			題庫整理參考
			<a class="underline underline-offset-4" href="https://github.com/billxu0521/radio_test">
				billxu0521/radio_test
			</a>
			與
			<a
				class="underline underline-offset-4"
				href="https://github.com/Misawai/TW-HAM-radio-test-questions"
			>
				Misawai
			</a>。
		</p>
		<div class="mt-8 text-center text-sm">
			<p class="font-medium">臺灣業餘無線電閃卡</p>
			<a
				class="mt-1 inline-block text-xs wrap-anywhere text-muted-foreground underline underline-offset-4"
				href="https://github.com/hayd1n/taiwan-amateur-operator-license-flashcard"
				target="_blank"
			>
				hayd1n/taiwan-amateur-operator-license-flashcard
			</a>
			<p class="mt-4 text-muted-foreground">
				Made with <span class="text-destructive">♥&#xFE0E;</span> by
				<a class="underline underline-offset-4" href="https://github.com/hayd1n" target="_blank">
					Hayden
				</a>
			</p>
		</div>
	</section>
</main>
