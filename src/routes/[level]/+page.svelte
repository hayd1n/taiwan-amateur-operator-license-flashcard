<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import ModeCard from '#lib/components/ModeCard.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import ProgressBar from '#lib/components/ProgressBar.svelte';
	import Timer from '#lib/components/Timer.svelte';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { BANK_SIZES, loadBank } from '#lib/data/banks.js';
	import {
		loadMistakes,
		loadPapers,
		resumeFreeSession,
		startFreeSession,
		startPaper
	} from '#lib/db/index.js';
	import { freeProgress, type FreeProgress } from '#lib/domain/free-session.js';
	import { MASTERY_STREAK } from '#lib/domain/mistakes.js';
	import {
		answeredCount,
		scorePaper,
		type PaperMode,
		type PaperSession
	} from '#lib/domain/paper-session.js';
	import { EXAM_RULES, LEVEL_NAMES, isPassing } from '#lib/domain/rules.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const level = $derived(data.level);
	const rule = $derived(EXAM_RULES[level]);
	const freeUrl = $derived(resolve('/[level]/free', { level: String(level) }));
	const paperUrls = $derived({
		practice: resolve('/[level]/practice', { level: String(level) }),
		exam: resolve('/[level]/exam', { level: String(level) })
	});

	let ready = $state(false);
	let progress = $state.raw<FreeProgress | null>(null);
	let papers = $state.raw<PaperSession[]>([]);
	let mistakes = $state(0);
	const listUrl = $derived(resolve('/[level]/mistakes', { level: String(level) }));
	const reviewUrl = $derived(resolve('/[level]/review', { level: String(level) }));
	const started = $derived(!!progress && progress.answered > 0);
	const practice = $derived(papers.find((p) => p.mode === 'practice'));
	const exam = $derived(papers.find((p) => p.mode === 'exam'));
	const examRunning = $derived(!!exam && exam.finishedAt === undefined);
	const practiceOpen = $derived(!!practice && practice.finishedAt === undefined);

	/** 一次只強調一個主要按鈕：考試進行中優先，其次是未完成的練習。 */
	const emphasis = $derived(
		examRunning ? 'exam' : practiceOpen && !(started && !progress?.complete) ? 'practice' : 'free'
	);
	const variantOf = (mode: PaperMode | 'free') => (emphasis === mode ? 'default' : 'secondary');

	async function loadStatus() {
		// 先結算逾時的模擬考，錯題數才正確。
		papers = (await loadPapers()).filter((p) => p.level === level);
		mistakes = (await loadMistakes(await loadBank(level))).filter((m) => !m.mastered).length;
	}

	onMount(async () => {
		try {
			await loadStatus();
			const bank = await loadBank(level);
			const session = await resumeFreeSession(bank);
			progress = session ? freeProgress(session, bank) : null;
		} finally {
			ready = true;
		}
	});

	const RESTART = {
		free: {
			title: '重新開始這一輪？',
			text: '目前的作答進度會清除，題目重新洗牌。錯題本會保留。',
			action: '重新開始'
		},
		practice: {
			title: '換一份新題目？',
			text: '目前這份練習會清除，重新抽一份。錯題本會保留。',
			action: '換新題目'
		}
	};
	let confirming = $state(false);
	let target = $state<'free' | 'practice'>('free');
	function confirm(mode: 'free' | 'practice') {
		target = mode;
		confirming = true;
	}

	async function restart() {
		const mode = target;
		confirming = false;
		const bank = await loadBank(level);
		if (mode === 'free') await startFreeSession(bank);
		else await startPaper('practice', bank);
		await goto(mode === 'free' ? freeUrl : paperUrls.practice);
	}

	function lastResult(paper: PaperSession) {
		const { correct, total } = scorePaper(paper);
		return `上次 ${correct} / ${total}，${isPassing(paper.level, correct) ? '及格' : '未及格'}`;
	}
</script>

<svelte:head><title>{LEVEL_NAMES[level]}｜臺灣業餘無線電閃卡</title></svelte:head>

<PageHeader back={resolve('/')} backLabel="回首頁" />

<main class="page pt-6 pb-12">
	<h1 class="text-3xl font-semibold tracking-tight">
		<span class="inline-block" style:view-transition-name="level-{level}">
			{LEVEL_NAMES[level]}
		</span>
	</h1>

	<div class="mt-8 grid gap-3">
		<ModeCard
			title="自由模式"
			description="全部 {BANK_SIZES[level]} 題隨機練習，選答後立即看到正解。"
			order={1}
			{ready}
		>
			<div class="mt-5">
				<div class="mb-2 flex justify-between text-sm text-muted-foreground tabular-nums">
					<span>{progress?.answered ?? 0} / {BANK_SIZES[level]}</span>
					{#if progress && started}
						<span>答對率 {Math.round((progress.correct / progress.answered) * 100)}%</span>
					{/if}
				</div>
				<ProgressBar value={progress?.answered ?? 0} max={BANK_SIZES[level]} label="自由模式進度" />
			</div>
			{#snippet actions()}
				<Button
					href={freeUrl}
					variant={variantOf('free')}
					class="h-12 flex-1 press rounded-xl text-base"
				>
					{progress?.complete ? '查看結果' : started ? '繼續上次' : '開始練習'}
				</Button>
				{#if started}
					<Button
						variant="secondary"
						onclick={() => confirm('free')}
						class="h-12 press rounded-xl px-5 text-base"
					>
						重新開始
					</Button>
				{/if}
			{/snippet}
		</ModeCard>

		<ModeCard
			title="練習模式"
			description="依考試配額抽 {rule.total} 題，不限時間，選答後立即看到正解。"
			order={2}
			{ready}
		>
			{#if practice}
				<p class="mt-3 text-sm tabular-nums">
					{practiceOpen
						? `已作答 ${answeredCount(practice)} / ${rule.total}`
						: lastResult(practice)}
				</p>
			{/if}
			{#snippet actions()}
				<Button
					href={paperUrls.practice}
					variant={variantOf('practice')}
					class="h-12 flex-1 press rounded-xl text-base"
				>
					{practiceOpen ? '繼續上次' : practice ? '查看結果' : '抽一份題目'}
				</Button>
				{#if practice}
					<Button
						variant="secondary"
						onclick={() => confirm('practice')}
						class="h-12 press rounded-xl px-5 text-base"
					>
						換一份
					</Button>
				{/if}
			{/snippet}
		</ModeCard>

		<ModeCard
			title="模擬模式"
			description="{rule.total} 題、{rule.minutes} 分鐘，答對 {rule.pass} 題及格，交卷後才看結果。"
			order={3}
			{ready}
		>
			{#if exam}
				<p class="mt-3 text-sm tabular-nums">
					{#if exam.finishedAt === undefined && exam.endsAt}
						進行中，剩餘 <Timer endsAt={exam.endsAt} onexpire={() => void loadStatus()} plain />
					{:else}
						{lastResult(exam)}
					{/if}
				</p>
			{/if}
			{#snippet actions()}
				<Button
					href={paperUrls.exam}
					variant={variantOf('exam')}
					class="h-12 flex-1 press rounded-xl text-base"
				>
					{examRunning ? '繼續作答' : exam ? '查看結果' : '準備考試'}
				</Button>
			{/snippet}
		</ModeCard>

		<ModeCard
			title="錯題複習"
			description="加強答錯過的題目，連續答對 {MASTERY_STREAK} 次就移出。"
			order={4}
			{ready}
			actions={mistakes > 0 ? reviewActions : undefined}
		>
			<p
				class={['mt-3 text-sm tabular-nums transition-opacity duration-200', !ready && 'opacity-0']}
			>
				{mistakes > 0 ? `待複習 ${mistakes} 題` : '目前沒有待複習的錯題'}
			</p>
		</ModeCard>
	</div>
</main>

{#snippet reviewActions()}
	<Button href={reviewUrl} variant="secondary" class="h-12 flex-1 press rounded-xl text-base">
		開始複習
	</Button>
	<Button href={listUrl} variant="secondary" class="h-12 press rounded-xl px-5 text-base">
		錯題列表
	</Button>
{/snippet}

<AlertDialog.Root bind:open={confirming}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{RESTART[target].title}</AlertDialog.Title>
			<AlertDialog.Description>
				{RESTART[target].text}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel class="h-11">取消</AlertDialog.Cancel>
			<AlertDialog.Action class="h-11" onclick={restart}>
				{RESTART[target].action}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
