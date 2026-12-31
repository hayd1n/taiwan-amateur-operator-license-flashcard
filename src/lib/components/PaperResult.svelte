<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { resolve } from '$app/paths';
	import { ranOutOfTime, weakestSection, type PaperSession } from '#lib/domain/paper-session.js';
	import type { Score } from '#lib/domain/paper.js';
	import { EXAM_RULES, SECTION_NAMES, isPassing } from '#lib/domain/rules.js';
	import Celebration from './Celebration.svelte';
	import ScoreRing from './ScoreRing.svelte';
	import SectionScores from './SectionScores.svelte';
	import { Button } from './ui/button/index.js';

	interface Props {
		paper: PaperSession;
		score: Score;
		/** 答錯與未作答題目的位置。 */
		missed: readonly number[];
		celebrate: boolean;
		onreview: (index: number, mistakesOnly: boolean) => void;
		onagain: () => void;
	}
	let { paper, score, missed, celebrate, onreview, onagain }: Props = $props();

	const pass = $derived(EXAM_RULES[paper.level].pass);
	const passed = $derived(isPassing(paper.level, score.correct));
	const weakest = $derived(weakestSection(score));
	const minutes = $derived(
		Math.max(1, Math.round(((paper.finishedAt ?? 0) - paper.startedAt) / 60_000))
	);
	const summary = $derived(
		[
			ranOutOfTime(paper)
				? '時間到，已自動交卷。'
				: paper.mode === 'exam'
					? `用時 ${minutes} 分鐘。`
					: '',
			`及格標準為 ${pass} 題${score.unanswered > 0 ? `，有 ${score.unanswered} 題未作答` : ''}。`,
			!passed && weakest ? `可以先加強「${SECTION_NAMES[weakest]}」。` : ''
		].join('')
	);
</script>

<main class="page pt-8 pb-[calc(env(safe-area-inset-bottom)+2rem)]">
	<div class="rise text-center">
		<div class="relative mx-auto w-fit">
			<ScoreRing value={score.correct} total={score.total} {pass} />
			{#if celebrate && passed}<Celebration />{/if}
		</div>
		<h1 class="mt-6 text-2xl font-semibold">
			{passed ? '及格了' : `再答對 ${pass - score.correct} 題就及格`}
		</h1>
		<p class="mt-2 leading-relaxed text-pretty text-muted-foreground tabular-nums">
			{summary}
		</p>
	</div>

	<div class="mt-8 flex rise gap-2" style:--i={1}>
		<Button
			variant="secondary"
			class="h-13 flex-1 press rounded-xl text-base"
			onclick={() => onreview(0, false)}
		>
			回看全部
		</Button>
		<Button class="h-13 flex-1 press rounded-xl text-base" onclick={onagain}>
			{paper.mode === 'exam' ? '再考一次' : '換一份新題目'}
		</Button>
	</div>

	<section class="mt-10 rise" style:--i={2} aria-label="各題組得分">
		<SectionScores {score} />
	</section>

	{#if missed.length > 0}
		<section class="mt-10 rise" style:--i={3}>
			<div class="mb-3 flex min-h-11 items-center justify-between">
				<h2 class="font-medium">需要檢討的題目</h2>
				{#if score.wrong > 0}
					<Button
						variant="ghost"
						href={resolve('/[level]/review', { level: String(paper.level) })}
						class="-mr-3 h-11 px-3 text-primary"
					>
						複習錯題
					</Button>
				{/if}
			</div>
			<ul class="divide-y overflow-hidden rounded-2xl border bg-card">
				{#each missed as index (index)}
					{const question = $derived(paper.questions[index])}
					<li>
						<button
							type="button"
							onclick={() => onreview(index, true)}
							class="flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left transition-colors duration-200 outline-none hover:bg-accent/50 focus-visible:bg-accent"
						>
							<span class="w-6 shrink-0 text-sm text-muted-foreground tabular-nums">
								{index + 1}
							</span>
							<span class="min-w-0 flex-1">
								<span class="line-clamp-2 leading-relaxed wrap-anywhere">{question.text}</span>
								{#if paper.answers[question.id] === undefined}
									<span class="text-sm text-muted-foreground">未作答</span>
								{/if}
							</span>
							<ChevronRight class="size-4 shrink-0 opacity-50" aria-hidden="true" />
						</button>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</main>
