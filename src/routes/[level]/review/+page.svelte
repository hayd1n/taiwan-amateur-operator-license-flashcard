<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import Celebration from '#lib/components/Celebration.svelte';
	import NoMistakes from '#lib/components/NoMistakes.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import ProgressBar from '#lib/components/ProgressBar.svelte';
	import QuestionCard from '#lib/components/QuestionCard.svelte';
	import ScoreRing from '#lib/components/ScoreRing.svelte';
	import SwipeStage from '#lib/components/SwipeStage.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { MASTERY_STREAK } from '#lib/domain/mistakes.js';
	import { LEVEL_NAMES } from '#lib/domain/rules.js';
	import type { OptionIndex } from '#lib/domain/types.js';
	import { ReviewTrainer } from '#lib/review-trainer.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	// svelte-ignore state_referenced_locally
	const trainer = new ReviewTrainer(data.level);
	const params = $derived({ level: String(data.level) });
	const answered = $derived(trainer.choice !== undefined);
	const active = $derived(trainer.status === 'ready' && trainer.total > 0 && !trainer.finished);
	const last = $derived(trainer.cursor === trainer.total - 1);

	/** 作答後說明這題離移出還差幾次。 */
	const outcome = $derived.by(() => {
		const { record } = trainer;
		if (!answered || !record) return '';
		if (record.mastered) return `連續答對 ${MASTERY_STREAK} 次，已移出待複習`;
		return `再連續答對 ${MASTERY_STREAK - record.correctStreak} 次就會移出`;
	});

	onMount(() => {
		void trainer.load();
	});

	const toTop = () => window.scrollTo({ top: 0, behavior: 'instant' });
	function next() {
		trainer.next();
		toTop();
	}
	function previous() {
		trainer.previous();
		toTop();
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.metaKey || event.ctrlKey || event.altKey || event.repeat || !active) return;
		if (event.key >= '1' && event.key <= '4')
			trainer.answer((Number(event.key) - 1) as OptionIndex);
		else if (event.key === 'ArrowRight') next();
		else if (event.key === 'ArrowLeft') previous();
		else return;
		event.preventDefault();
	}
</script>

<svelte:window {onkeydown} />
<svelte:head><title>{LEVEL_NAMES[data.level]}錯題複習｜臺灣業餘無線電閃卡</title></svelte:head>

<PageHeader back={resolve('/[level]', params)} backLabel="回到{LEVEL_NAMES[data.level]}">
	{#if active}
		<span class="text-sm font-medium tabular-nums">
			{trainer.cursor + 1}<span class="text-muted-foreground">{` / ${trainer.total}`}</span>
		</span>
	{/if}
</PageHeader>

{#if trainer.saveFailed}
	<div class="page">
		<p role="alert" class="mb-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
			複習結果無法儲存，離開後可能需要重做。
		</p>
	</div>
{/if}

{#if trainer.status === 'failed'}
	<main class="page py-24 text-center">
		<h1 class="text-xl font-semibold">無法載入錯題</h1>
		<p class="mt-2 text-muted-foreground">請確認瀏覽器允許儲存資料，然後再試一次。</p>
		<Button class="mt-6 h-12 px-6" onclick={() => trainer.load()}>再試一次</Button>
	</main>
{:else if trainer.status === 'ready' && trainer.total === 0}
	<NoMistakes level={data.level} />
{:else if trainer.finished}
	<main class="page rise pt-8 pb-[calc(env(safe-area-inset-bottom)+2rem)] text-center">
		<div class="relative mx-auto w-fit">
			<ScoreRing value={trainer.correct} total={trainer.answered} />
			{#if trainer.remaining === 0}<Celebration />{/if}
		</div>
		<h1 class="mt-6 text-2xl font-semibold">
			{trainer.remaining === 0 ? '錯題都複習完了' : '這一輪複習完了'}
		</h1>
		<p class="mt-2 leading-relaxed text-muted-foreground tabular-nums">
			作答 {trainer.answered} 題，答對 {trainer.correct} 題，{trainer.mastered} 題移出待複習。
			{#if trainer.remaining > 0}<br />還有 {trainer.remaining} 題待複習。{/if}
		</p>
		<div class="mt-10 flex gap-2">
			{#if trainer.remaining > 0}
				<Button
					variant="secondary"
					href={resolve('/[level]/mistakes', params)}
					class="h-13 flex-1 press rounded-xl text-base"
				>
					錯題列表
				</Button>
				<Button
					class="h-13 flex-1 press rounded-xl text-base"
					onclick={() => void trainer.load().then(toTop)}
				>
					再複習一輪
				</Button>
			{:else}
				<Button
					href={resolve('/[level]/practice', params)}
					class="h-13 flex-1 press rounded-xl text-base"
				>
					前往練習模式
				</Button>
			{/if}
		</div>
	</main>
{:else if trainer.question}
	{const shown = $derived(trainer.question)}
	<div class="page">
		<ProgressBar value={trainer.answered} max={trainer.total} label="已作答題數" />
	</div>
	<main class="page rise pt-6 pb-[calc(env(safe-area-inset-bottom)+6.5rem)]">
		<SwipeStage
			key={shown.id}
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
			<p
				class={[
					'min-h-6 text-center text-sm text-muted-foreground transition-opacity duration-200',
					!outcome && 'opacity-0'
				]}
			>
				{outcome}
			</p>
		</SwipeStage>
	</main>
	<p class="sr-only" aria-live="polite">
		{#if trainer.justAnswered === shown.id}
			{trainer.choice === shown.answer ? '答對了' : '答錯了'}，正確答案是 {shown.options[
				shown.answer
			]}。{outcome}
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
				{last ? '完成這一輪' : answered ? '下一題' : '先跳過'}
			</Button>
		</div>
	</nav>
{/if}
