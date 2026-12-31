<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Settings from '@lucide/svelte/icons/settings-2';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import ProgressBar from '#lib/components/ProgressBar.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { BANK_SIZES } from '#lib/data/banks.js';
	import { db, loadPapers } from '#lib/db/index.js';
	import type { FreeSession } from '#lib/domain/free-session.js';
	import { PAPER_MODE_NAMES, answeredCount, type PaperSession } from '#lib/domain/paper-session.js';
	import { LEVELS, LEVEL_NAMES } from '#lib/domain/rules.js';

	let sessions = $state.raw<FreeSession[]>([]);
	let papers = $state.raw<PaperSession[]>([]);
	onMount(async () => {
		[sessions, papers] = await Promise.all([
			db.freeSessions.toArray().catch(() => []),
			loadPapers().catch(() => [])
		]);
	});

	const answeredOf = (session?: FreeSession) => Object.keys(session?.answers ?? {}).length;

	/** 可以直接接續的項目：進行中的模擬考優先，其餘取最近作答的。 */
	const latest = $derived(
		[
			...sessions
				.filter((s) => answeredOf(s) > 0 && answeredOf(s) < s.order.length)
				.map(({ level, updatedAt }) => ({
					updatedAt,
					running: false,
					label: `繼續${LEVEL_NAMES[level]}自由模式`,
					href: resolve('/[level]/free', { level: String(level) })
				})),
			...papers
				.filter((p) => p.finishedAt === undefined && (p.mode === 'exam' || answeredCount(p) > 0))
				.map(({ level, mode, updatedAt }) => ({
					updatedAt,
					running: mode === 'exam',
					label: `繼續${LEVEL_NAMES[level]}${PAPER_MODE_NAMES[mode]}`,
					href: resolve(`/[level]/${mode}`, { level: String(level) })
				}))
		].sort((a, b) => Number(b.running) - Number(a.running) || b.updatedAt - a.updatedAt)[0]
	);
</script>

<svelte:head>
	<title>臺灣業餘無線電閃卡</title>
	<meta name="description" content="臺灣業餘無線電人員資格測試題庫練習，可離線使用。" />
</svelte:head>

<main
	class="page flex min-h-dvh flex-col pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+7rem)]"
>
	<div class="flex justify-end">
		<Button
			variant="ghost"
			size="icon"
			href={resolve('/settings')}
			aria-label="設定"
			class="-mr-2 size-11 text-muted-foreground"
		>
			<Settings class="size-5" />
		</Button>
	</div>

	<div class="mt-10 mb-10 rise">
		<h1 class="text-3xl font-semibold tracking-tight">臺灣業餘無線電閃卡</h1>
		<p class="mt-2 text-muted-foreground">選擇要準備的等級</p>
	</div>

	<ul class="grid gap-3">
		{#each LEVELS as level, i (level)}
			{const session = $derived(sessions.find((s) => s.level === level))}
			{const answered = $derived(answeredOf(session))}
			<li class="rise" style:--i={i + 1}>
				<a
					href={resolve('/[level]', { level: String(level) })}
					class="block press rounded-2xl border bg-card p-5 outline-none hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50"
				>
					<span class="flex items-center justify-between">
						<span class="text-xl font-semibold" style:view-transition-name="level-{level}">
							{LEVEL_NAMES[level]}
						</span>
						<span class="flex items-center gap-1 text-sm text-muted-foreground tabular-nums">
							{answered > 0 ? `${answered} / ${BANK_SIZES[level]}` : `${BANK_SIZES[level]} 題`}
							<ChevronRight class="size-4 opacity-60" />
						</span>
					</span>
					<span class="mt-4 block">
						<ProgressBar
							value={answered}
							max={BANK_SIZES[level]}
							label="{LEVEL_NAMES[level]}自由練習進度"
						/>
					</span>
				</a>
			</li>
		{/each}
	</ul>
</main>

{#if latest}
	<div
		class="pointer-events-none fixed inset-x-0 bottom-0 z-10 rise bg-linear-to-t from-background from-60% to-transparent pt-8 pb-[calc(env(safe-area-inset-bottom)+1rem)]"
	>
		<div class="page">
			<Button href={latest.href} class="pointer-events-auto h-13 w-full press rounded-xl text-base">
				{latest.label}
			</Button>
		</div>
	</div>
{/if}
