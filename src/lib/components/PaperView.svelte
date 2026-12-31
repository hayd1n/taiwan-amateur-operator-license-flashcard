<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Flag from '@lucide/svelte/icons/flag';
	import LayoutGrid from '@lucide/svelte/icons/layout-grid';
	import { pushState } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount, tick } from 'svelte';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { PAPER_MODE_NAMES, type PaperMode } from '#lib/domain/paper-session.js';
	import { EXAM_RULES, LEVEL_NAMES } from '#lib/domain/rules.js';
	import type { Level, OptionIndex } from '#lib/domain/types.js';
	import { PaperTrainer } from '#lib/paper-trainer.svelte.js';
	import AnswerSheet from './AnswerSheet.svelte';
	import PageHeader from './PageHeader.svelte';
	import PaperResult from './PaperResult.svelte';
	import ProgressBar from './ProgressBar.svelte';
	import QuestionCard from './QuestionCard.svelte';
	import SwipeStage from './SwipeStage.svelte';
	import Timer from './Timer.svelte';

	let { level, mode }: { level: Level; mode: PaperMode } = $props();
	// svelte-ignore state_referenced_locally
	const trainer = new PaperTrainer(level, mode);
	const rule = $derived(EXAM_RULES[level]);
	const exam = $derived(mode === 'exam');
	const reviewing = $derived(trainer.finished && !!page.state.reviewing);
	const answering = $derived(!!trainer.paper && !trainer.finished);
	const remaining = $derived(trainer.total - trainer.answered);

	let sheetOpen = $state(false);
	let confirming = $state(false);
	let resultScroll = 0;

	onMount(() => {
		void trainer.load();
		void navigator.storage?.persist?.();
	});

	const toTop = () => window.scrollTo({ top: 0, behavior: 'instant' });
	function move(action: () => void) {
		action();
		toTop();
	}

	async function finish() {
		sheetOpen = false;
		confirming = false;
		await trainer.finish();
		toTop();
	}
	/** 練習全部答完就直接看結果，其他情況先確認。 */
	function requestFinish() {
		sheetOpen = false;
		if (!exam && trainer.complete) void finish();
		else confirming = true;
	}

	function review(index: number, mistakesOnly: boolean) {
		resultScroll = window.scrollY;
		trainer.review(index, mistakesOnly);
		void pushState('', { reviewing: true });
		void tick().then(toTop);
	}
	// 以返回鍵或手勢回到結果頁時，停在原本的位置。
	let wasReviewing = false;
	$effect(() => {
		if (wasReviewing && !reviewing && trainer.finished) {
			sheetOpen = false;
			void tick().then(() => window.scrollTo({ top: resultScroll, behavior: 'instant' }));
		}
		wasReviewing = reviewing;
	});

	function again() {
		if (exam) move(() => trainer.showIntro());
		else void trainer.start().then(toTop);
	}

	const primary = $derived.by(() => {
		if (reviewing) {
			return trainer.canNext
				? { label: trainer.mistakesOnly ? '下一個錯題' : '下一題', run: goNext }
				: { label: '回到結果', run: () => history.back() };
		}
		if (!exam && trainer.complete && (!trainer.canNext || trainer.justAnswered)) {
			return { label: '查看結果', run: requestFinish };
		}
		if (!trainer.canNext) return { label: '檢查答題卡', run: () => (sheetOpen = true) };
		return { label: trainer.choice === undefined ? '先跳過' : '下一題', run: goNext };
	});
	const emphasised = $derived(reviewing || trainer.choice !== undefined);

	function goNext() {
		move(() => trainer.next());
	}
	function goPrevious() {
		move(() => trainer.previous());
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
		if (confirming || sheetOpen || (!answering && !reviewing)) return;
		if (event.key >= '1' && event.key <= '4')
			trainer.answer((Number(event.key) - 1) as OptionIndex);
		else if (event.key === 'ArrowRight') goNext();
		else if (event.key === 'ArrowLeft') goPrevious();
		else return;
		event.preventDefault();
	}
</script>

<svelte:window {onkeydown} />
<svelte:head>
	<title>{LEVEL_NAMES[level]}{PAPER_MODE_NAMES[mode]}｜臺灣業餘無線電閃卡</title>
</svelte:head>

<PageHeader
	back={resolve('/[level]', { level: String(level) })}
	backLabel={reviewing ? '回到結果' : `回到${LEVEL_NAMES[level]}`}
	onback={reviewing ? () => history.back() : undefined}
>
	{#if answering || reviewing}
		<span class="inline-flex items-center gap-2 text-sm font-medium tabular-nums">
			<span>
				{trainer.cursor + 1}<span class="text-muted-foreground">{` / ${trainer.total}`}</span>
			</span>
			{#if answering && trainer.paper?.endsAt}
				<Timer endsAt={trainer.paper.endsAt} onexpire={() => void finish()} />
			{/if}
		</span>
	{/if}
	{#snippet end()}
		{#if answering || reviewing}
			<Button
				variant="ghost"
				size="icon"
				aria-label="答題卡"
				class="-mr-2 size-11"
				onclick={() => (sheetOpen = true)}
			>
				<LayoutGrid class="size-5" />
			</Button>
		{/if}
	{/snippet}
</PageHeader>

{#if trainer.saveFailed}
	<div class="page">
		<p role="alert" class="mb-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
			進度無法儲存，離開後可能需要重做。
		</p>
	</div>
{/if}

{#if trainer.status === 'failed'}
	<main class="page py-24 text-center">
		<h1 class="text-xl font-semibold">無法載入試卷</h1>
		<p class="mt-2 text-muted-foreground">請確認瀏覽器允許儲存資料，然後再試一次。</p>
		<Button class="mt-6 h-12 px-6" onclick={() => trainer.load()}>再試一次</Button>
	</main>
{:else if trainer.status === 'ready' && !trainer.paper}
	<main class="page rise pt-10 pb-12">
		<h1 class="text-3xl font-semibold tracking-tight">{LEVEL_NAMES[level]}模擬考</h1>
		<dl class="mt-8 grid grid-cols-3 gap-3 text-center">
			{#each [['題數', rule.total, '題'], ['時間', rule.minutes, '分鐘'], ['及格', rule.pass, '題']] as [name, value, unit] (name)}
				<div class="flex flex-col-reverse rounded-2xl border bg-card py-5">
					<dt class="mt-1 text-sm text-muted-foreground">{name}</dt>
					<dd class="text-2xl font-semibold tabular-nums">
						{value}<span class="ml-1 text-sm font-normal text-muted-foreground">{unit}</span>
					</dd>
				</div>
			{/each}
		</dl>
		<ul class="mt-8 grid list-disc gap-2 pl-5 leading-relaxed text-muted-foreground">
			<li>交卷前不顯示對錯，可以改答案或標記題目。</li>
			<li>離開後仍會繼續計時，時間到會自動交卷。</li>
		</ul>
		<Button
			class="mt-10 h-13 w-full press rounded-xl text-base"
			onclick={() => void trainer.start().then(toTop)}
		>
			開始計時
		</Button>
	</main>
{:else if trainer.finished && !reviewing && trainer.paper && trainer.score}
	<PaperResult
		paper={trainer.paper}
		score={trainer.score}
		missed={trainer.missed}
		celebrate={trainer.justFinished}
		onreview={review}
		onagain={again}
	/>
{:else if trainer.question}
	{const shown = $derived(trainer.question)}
	{#if answering}
		<div class="page">
			<ProgressBar value={trainer.answered} max={trainer.total} label="已作答題數" />
		</div>
	{/if}
	<main class="page rise pt-6 pb-[calc(env(safe-area-inset-bottom)+6.5rem)]">
		<SwipeStage
			key={shown.id}
			direction={trainer.direction}
			canPrevious={trainer.canPrevious}
			canNext={trainer.canNext}
			onprevious={goPrevious}
			onnext={goNext}
		>
			<QuestionCard
				question={shown}
				choice={trainer.choice}
				reveal={trainer.reveal}
				animate={trainer.justAnswered === shown.id}
				onanswer={(choice: OptionIndex) => trainer.answer(choice)}
			/>
		</SwipeStage>
	</main>
	<p class="sr-only" aria-live="polite">
		{#if trainer.reveal && trainer.justAnswered === shown.id}
			{trainer.choice === shown.answer ? '答對了' : '答錯了'}，正確答案是 {shown.options[
				shown.answer
			]}
		{/if}
	</p>

	<nav
		aria-label="換題"
		class="fixed inset-x-0 bottom-0 z-10 bg-linear-to-t from-background from-70% to-transparent pt-6 pb-[calc(env(safe-area-inset-bottom)+1rem)]"
	>
		<div class="page flex gap-2">
			<Button
				variant="secondary"
				size="icon"
				aria-label="上一題"
				disabled={!trainer.canPrevious}
				onclick={goPrevious}
				class="size-13 press rounded-xl"
			>
				<ArrowLeft class="size-5" />
			</Button>
			{#if exam && answering}
				<Button
					variant="secondary"
					size="icon"
					aria-label="標記這一題"
					aria-pressed={trainer.flagged}
					onclick={() => trainer.toggleFlag()}
					class={['size-13 press rounded-xl', trainer.flagged && 'text-primary']}
				>
					<Flag class={['size-5', trainer.flagged && 'fill-current']} />
				</Button>
			{/if}
			<Button
				variant={emphasised ? 'default' : 'secondary'}
				onclick={primary.run}
				class="h-13 flex-1 press rounded-xl text-base"
			>
				{primary.label}
			</Button>
		</div>
	</nav>
{/if}

{#if answering || reviewing}
	<AnswerSheet
		bind:open={sheetOpen}
		questions={trainer.questions}
		cells={trainer.cells}
		flagged={reviewing ? [] : (trainer.paper?.flagged ?? [])}
		cursor={trainer.cursor}
		onselect={(index: number) => move(() => trainer.goTo(index))}
		footer={answering ? submit : undefined}
	/>
{/if}

{#snippet submit()}
	<Button class="h-13 w-full press rounded-xl text-base" onclick={requestFinish}>
		{exam ? '交卷' : trainer.complete ? '查看結果' : '結束並看結果'}
	</Button>
{/snippet}

<AlertDialog.Root bind:open={confirming}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{exam ? '確定要交卷？' : '提早結束這份練習？'}</AlertDialog.Title>
			<AlertDialog.Description>
				{remaining > 0
					? `還有 ${remaining} 題未作答，會以答錯計分。`
					: '全部題目都已作答，交卷後不能再修改。'}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel class="h-11">繼續作答</AlertDialog.Cancel>
			<AlertDialog.Action class="h-11" onclick={() => void finish()}>
				{exam ? '交卷' : '結束'}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
