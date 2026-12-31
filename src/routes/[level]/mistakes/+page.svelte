<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { slide } from 'svelte/transition';
	import FigureView from '#lib/components/FigureView.svelte';
	import NoMistakes from '#lib/components/NoMistakes.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { loadBank } from '#lib/data/banks.js';
	import { loadMistakes, removeMistake, restoreMistake } from '#lib/db/index.js';
	import { sortForReview, type Mistake } from '#lib/domain/mistakes.js';
	import { LEVEL_NAMES, SECTIONS, SECTION_NAMES } from '#lib/domain/rules.js';
	import type { Question, Section } from '#lib/domain/types.js';
	import { DURATION, slideFade, softOut } from '#lib/motion/index.js';
	import type { PageProps } from './$types';

	interface Entry {
		mistake: Mistake;
		question: Question;
	}

	let { data }: PageProps = $props();
	const params = $derived({ level: String(data.level) });

	let status = $state<'loading' | 'ready' | 'failed'>('loading');
	let entries = $state.raw<Entry[]>([]);
	let filter = $state<Section | 'all'>('all');
	let expanded = $state<string | null>(null);
	let removed = $state.raw<{ entry: Entry; index: number } | null>(null);
	let actionFailed = $state(false);
	let undoTimer: ReturnType<typeof setTimeout> | undefined;

	const filters = $derived([
		{ value: 'all' as const, label: '全部', count: entries.length },
		...SECTIONS.map((section) => ({
			value: section,
			label: SECTION_NAMES[section],
			count: entries.filter((e) => e.question.section === section).length
		})).filter(({ value, count }) => count > 0 || value === filter)
	]);
	const visible = $derived(
		filter === 'all' ? entries : entries.filter((e) => e.question.section === filter)
	);

	async function load() {
		try {
			const bank = await loadBank(data.level);
			const byId = new Map(bank.questions.map((q) => [q.id, q]));
			entries = sortForReview(await loadMistakes(bank)).map((mistake) => ({
				mistake,
				question: byId.get(mistake.questionId)!
			}));
			status = 'ready';
		} catch {
			status = 'failed';
		}
	}
	onMount(() => {
		void load();
		return () => clearTimeout(undoTimer);
	});

	const unfold = (node: Element) =>
		slide(node, { duration: prefersReducedMotion.current ? 0 : DURATION.base, easing: softOut });

	async function remove(entry: Entry) {
		actionFailed = false;
		try {
			await removeMistake(entry.mistake.questionId);
		} catch {
			actionFailed = true;
			return;
		}
		removed = { entry, index: entries.indexOf(entry) };
		entries = entries.filter((e) => e !== entry);
		expanded = null;
		clearTimeout(undoTimer);
		undoTimer = setTimeout(() => (removed = null), 6000);
	}

	async function undo() {
		if (!removed) return;
		const { entry, index } = removed;
		clearTimeout(undoTimer);
		try {
			await restoreMistake(entry.mistake);
			entries = entries.toSpliced(index, 0, entry);
			removed = null;
		} catch {
			actionFailed = true;
		}
	}
</script>

<svelte:head><title>{LEVEL_NAMES[data.level]}錯題列表｜臺灣業餘無線電閃卡</title></svelte:head>

<PageHeader back={resolve('/[level]', params)} backLabel="回到{LEVEL_NAMES[data.level]}" />

{#if status === 'failed'}
	<main class="page py-24 text-center">
		<h1 class="text-xl font-semibold">無法載入錯題</h1>
		<p class="mt-2 text-muted-foreground">請確認瀏覽器允許儲存資料，然後再試一次。</p>
		<Button class="mt-6 h-12 px-6" onclick={load}>再試一次</Button>
	</main>
{:else if status === 'ready' && entries.length === 0}
	<NoMistakes level={data.level} />
{:else if status === 'ready'}
	<main class="page pt-6 pb-[calc(env(safe-area-inset-bottom)+6rem)]">
		<div class="flex rise items-end justify-between gap-4">
			<div>
				<h1 class="text-3xl font-semibold tracking-tight">錯題列表</h1>
				<p class="mt-2 text-muted-foreground tabular-nums">待複習 {entries.length} 題</p>
			</div>
			<Button
				href={resolve('/[level]/review', params)}
				class="h-11 press rounded-xl px-5 text-base"
			>
				開始複習
			</Button>
		</div>

		{#if actionFailed}
			<p role="alert" class="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
				變更無法儲存，請再試一次。
			</p>
		{/if}

		<div
			role="radiogroup"
			aria-label="題組"
			class="-mx-5 mt-6 flex rise [scrollbar-width:none] gap-2 overflow-x-auto px-5 py-1"
			style:--i={1}
		>
			{#each filters as { value, label, count } (value)}
				<label
					class="flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border bg-card px-4 text-sm transition-colors duration-200 has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
				>
					<input
						type="radio"
						name="section"
						{value}
						bind:group={filter}
						onchange={() => (expanded = null)}
						class="sr-only"
					/>
					{label}<span class="tabular-nums">{count}</span>
				</label>
			{/each}
		</div>

		{#key filter}
			<ul class="mt-4 rise divide-y overflow-hidden rounded-2xl border bg-card" style:--i={2}>
				{#each visible as entry (entry.mistake.questionId)}
					{const { mistake, question } = $derived(entry)}
					{const open = $derived(expanded === question.id)}
					<!-- 畫面外的題目不排版，數百題時展開仍然順暢。 -->
					<li out:unfold|local class="[contain-intrinsic-size:auto_6rem] [content-visibility:auto]">
						<button
							type="button"
							aria-expanded={open}
							onclick={() => (expanded = open ? null : question.id)}
							class="flex w-full cursor-pointer items-start gap-3 px-4 py-3.5 text-left transition-colors duration-200 outline-none hover:bg-accent/50 focus-visible:bg-accent"
						>
							<span class="min-w-0 flex-1">
								<span class="mb-1 block text-sm text-muted-foreground tabular-nums">
									{SECTION_NAMES[question.section]}・答錯 {mistake.wrongCount} 次{mistake.correctStreak >
									0
										? `・已連續答對 ${mistake.correctStreak} 次`
										: ''}
								</span>
								<span class={['leading-relaxed wrap-anywhere', !open && 'line-clamp-2']}>
									{question.text}
								</span>
							</span>
							<ChevronDown
								class={[
									'mt-1 size-4 shrink-0 opacity-50 transition-transform duration-200 motion-reduce:transition-none',
									open && 'rotate-180'
								]}
								aria-hidden="true"
							/>
						</button>
						{#if open}
							<div transition:unfold|local>
								<div class="px-4 pb-4">
									{#if question.figure}<FigureView name={question.figure} />{/if}
									<ol class="mt-1 grid gap-1">
										{#each question.options as option, index (index)}
											{const correct = $derived(index === question.answer)}
											<li
												class={[
													'flex gap-3 rounded-lg px-3 py-2 leading-relaxed',
													correct ? 'bg-success/10' : 'text-muted-foreground'
												]}
											>
												<span class="shrink-0 tabular-nums">{index + 1}</span>
												<span class="min-w-0 flex-1 wrap-anywhere">{option}</span>
												{#if correct}
													<span
														class="flex shrink-0 items-center gap-1 text-sm font-medium text-success"
													>
														<Check class="size-4" aria-hidden="true" />正確答案
													</span>
												{/if}
											</li>
										{/each}
									</ol>
									<Button
										variant="secondary"
										class="mt-3 h-11 press rounded-xl px-4"
										onclick={() => void remove(entry)}
									>
										從錯題移除
									</Button>
								</div>
							</div>
						{/if}
					</li>
				{:else}
					<li class="px-4 py-10 text-center text-muted-foreground">這個題組沒有待複習的錯題</li>
				{/each}
			</ul>
		{/key}
	</main>
{/if}

<div role="status">
	{#if removed}
		<div
			in:slideFade={{ x: 0 }}
			out:slideFade={{ x: 0 }}
			class="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-30 mx-auto flex max-w-sm items-center rounded-xl border bg-popover p-2 pl-4 text-sm shadow-lg"
		>
			<span class="flex-1">已從錯題移除</span>
			<Button variant="ghost" class="h-11 px-4 text-primary" onclick={undo}>復原</Button>
		</div>
	{/if}
</div>
