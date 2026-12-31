<script lang="ts">
	import { resolve } from '$app/paths';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import ThemePicker from '#lib/components/ThemePicker.svelte';
	import { BANK_SIZES } from '#lib/data/banks.js';
	import { LEVELS, LEVEL_NAMES } from '#lib/domain/rules.js';
</script>

<svelte:head><title>設定｜業餘無線電練習</title></svelte:head>

<PageHeader back={resolve('/')} backLabel="回首頁" />

<main class="page pt-6 pb-12">
	<h1 class="text-3xl font-semibold tracking-tight">設定</h1>

	<section class="mt-8 rise" style:--i={1}>
		<h2 class="mb-3 font-medium">外觀</h2>
		<ThemePicker />
	</section>

	<section class="mt-10 rise" style:--i={2}>
		<h2 class="mb-3 font-medium">題庫</h2>
		<p class="text-sm leading-relaxed text-muted-foreground">
			國家通訊傳播委員會公布之業餘無線電人員資格測試題庫，民國 115 年 8 月四版。{LEVELS.map(
				(level) => `${LEVEL_NAMES[level]} ${BANK_SIZES[level]} 題`
			).join('、')}。
		</p>
	</section>

	<section class="mt-10 rise" style:--i={3}>
		<h2 class="mb-3 font-medium">關於</h2>
		<p class="text-sm leading-relaxed text-muted-foreground">
			作答紀錄只存在這個裝置。本工具僅供練習，與國家通訊傳播委員會無隸屬關係，考試規定以官方公告為準。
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
	</section>
</main>
