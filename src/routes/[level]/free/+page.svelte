<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import ProgressBar from '#lib/components/ProgressBar.svelte';
	import QuestionCard from '#lib/components/QuestionCard.svelte';
	import SectionScores from '#lib/components/SectionScores.svelte';
	import ScoreRing from '#lib/components/ScoreRing.svelte';
	import SwipeStage from '#lib/components/SwipeStage.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { LEVEL_NAMES } from '#lib/domain/rules.js';
	import type { OptionIndex } from '#lib/domain/types.js';
	import { FreeTrainer } from '#lib/free-trainer.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	// svelte-ignore state_referenced_locally
	const trainer = new FreeTrainer(data.level);
	const answered = $derived(trainer.choice !== undefined);

	onMount(() => {
		void trainer.load();
		void navigator.storage?.persist?.();
	});

	function move(action: () => void) {
		action();
		window.scrollTo({ top: 0, behavior: 'instant' });
	}
	const next = () => move(() => trainer.next());
	const previous = () => move(() => trainer.previous());

	function onkeydown(event: KeyboardEvent) {
		if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
		if (trainer.status !== 'ready' || trainer.finished) return;
		if (event.key >= '1' && event.key <= '4')
			trainer.answer((Number(event.key) - 1) as OptionIndex);
		else if (event.key === 'ArrowRight') next();
		else if (event.key === 'ArrowLeft') previous();
		else return;
		event.preventDefault();
	}
</script>

<svelte:window {onkeydown} />
<svelte:head><title>{LEVEL_NAMES[data.level]}自由模式｜臺灣業餘無線電閃卡</title></svelte:head>

<PageHeader
	back={resolve('/[level]', { level: String(data.level) })}
	backLabel="回到{LEVEL_NAMES[data.level]}"
>
	{#if trainer.status === 'ready' && !trainer.finished}
		<span class="text-sm font-medium tabular-nums">
			{trainer.cursor + 1}<span class="text-muted-foreground">{` / ${trainer.total}`}</span>
		</span>
	{/if}
</PageHeader>

{#if trainer.status === 'failed'}
	<main class="page py-24 text-center">
		<h1 class="text-xl font-semibold">無法載入練習</h1>
		<p class="mt-2 text-muted-foreground">請確認瀏覽器允許儲存資料，然後再試一次。</p>
		<Button class="mt-6 h-12 px-6" onclick={() => trainer.load()}>再試一次</Button>
	</main>
{:else if trainer.finished && trainer.score}
	{const score = $derived(trainer.score)}
	<main class="page pt-8 pb-[calc(env(safe-area-inset-bottom)+2rem)]">
		<div class="rise text-center">
			<ScoreRing value={score.correct} total={score.total} />
			<h1 class="mt-6 text-2xl font-semibold">完成一輪了</h1>
			<p class="mt-2 text-muted-foreground tabular-nums">
				{score.total} 題中答對 {score.correct} 題
			</p>
		</div>
		<div class="mt-10 rise" style:--i={2}>
			<SectionScores {score} />
		</div>
		<div class="mt-10 flex rise gap-2" style:--i={3}>
			<Button
				variant="secondary"
				class="h-13 press rounded-xl px-5 text-base"
				onclick={() => move(() => trainer.review())}
			>
				回看題目
			</Button>
			<Button
				class="h-13 flex-1 press rounded-xl text-base"
				onclick={() => move(() => void trainer.restart())}
			>
				重新洗牌，再練一輪
			</Button>
		</div>
	</main>
{:else if trainer.question}
	{const shown = $derived(trainer.question)}
	<div class="page">
		<ProgressBar value={trainer.answered} max={trainer.total} label="已作答題數" />
	</div>
	<main class="page rise pt-6 pb-[calc(env(safe-area-inset-bottom)+6.5rem)]">
		{#if trainer.saveFailed}
			<p role="alert" class="mb-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
				進度無法儲存，離開後可能需要重做。
			</p>
		{/if}
		<SwipeStage
			key={trainer.cursor}
			direction={trainer.direction}
			canPrevious={trainer.canPrevious}
			canNext
			onprevious={previous}
			onnext={next}
		>
			<QuestionCard
				question={shown}
				choice={trainer.choice}
				reveal={answered}
				animate={trainer.justAnswered === shown.id}
				onanswer={(choice: OptionIndex) => trainer.answer(choice)}
			/>
		</SwipeStage>
	</main>
	<p class="sr-only" aria-live="polite">
		{#if trainer.justAnswered === shown.id}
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
				onclick={previous}
				class="size-13 press rounded-xl"
			>
				<ArrowLeft class="size-5" />
			</Button>
			<Button
				variant={answered ? 'default' : 'secondary'}
				onclick={next}
				class="h-13 flex-1 press rounded-xl text-base"
			>
				{answered ? '下一題' : '先跳過'}
			</Button>
		</div>
	</nav>
{/if}
