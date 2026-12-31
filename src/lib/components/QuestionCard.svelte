<script lang="ts">
	import { SECTION_NAMES } from '#lib/domain/rules.js';
	import type { OptionIndex, Question } from '#lib/domain/types.js';
	import AnswerOption, { type OptionState } from './AnswerOption.svelte';

	import FigureView from './FigureView.svelte';

	interface Props {
		question: Question;
		choice: number | undefined;
		/** 公布正解並鎖定選項。 */
		reveal: boolean;
		animate: boolean;
		onanswer: (choice: OptionIndex) => void;
	}
	let { question, choice, reveal, animate, onanswer }: Props = $props();

	function stateOf(index: number): OptionState {
		if (!reveal) return index === choice ? 'selected' : 'idle';
		if (index === question.answer) return 'correct';
		return index === choice ? 'wrong' : 'dimmed';
	}
</script>

<article aria-labelledby="q-{question.id}" class="pb-4">
	<p class="mb-3 text-sm text-muted-foreground">
		{SECTION_NAMES[question.section]}<span class="mx-1.5 opacity-50">·</span>第 {question.number} 題{#if reveal && choice === undefined}<span
				class="mx-1.5 opacity-50"
			>
				·
			</span>未作答{/if}
	</p>
	<h2 id="q-{question.id}" class="text-xl leading-[1.6] font-semibold text-pretty wrap-anywhere">
		{question.text}
	</h2>

	{#if question.figure}
		<FigureView name={question.figure} />
	{/if}

	<div class="mt-6 grid gap-2.5" role="group" aria-label="選項">
		{#each question.options as option, index (index)}
			<AnswerOption
				{index}
				text={option}
				state={stateOf(index)}
				chosen={choice === index}
				{animate}
				onselect={() => onanswer(index as OptionIndex)}
			/>
		{/each}
	</div>
</article>
