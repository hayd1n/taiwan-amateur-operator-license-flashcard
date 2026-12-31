import { loadBank } from '#lib/data/banks.js';
import { loadMistakes, recordReviewAnswer } from '#lib/db/index.js';
import {
	REVIEW_ROUND_SIZE,
	sortForReview,
	updateMistake,
	type Mistake
} from '#lib/domain/mistakes.js';
import type { Answers } from '#lib/domain/paper.js';
import type { Level, OptionIndex, Question } from '#lib/domain/types.js';

/** 錯題複習的畫面狀態。每輪每題一次；進度就是錯題紀錄本身，隨時離開都不會遺失。 */
export class ReviewTrainer {
	readonly level: Level;
	status = $state<'loading' | 'ready' | 'failed'>('loading');
	saveFailed = $state(false);
	questions = $state.raw<Question[]>([]);
	cursor = $state(0);
	direction = $state<1 | -1>(1);
	finished = $state(false);
	justAnswered = $state<string | null>(null);
	answers = $state.raw<Answers>({});
	/** 本輪開始時的待複習題數。 */
	pending = $state(0);
	/** 各題最新的錯題紀錄，作答後立即更新。 */
	#records = $state.raw<Record<string, Mistake>>({});

	total = $derived(this.questions.length);
	question = $derived<Question | undefined>(this.questions[this.cursor]);
	choice = $derived(this.question && this.answers[this.question.id]);
	record = $derived(this.question && this.#records[this.question.id]);
	answered = $derived(Object.keys(this.answers).length);
	correct = $derived(this.questions.filter((q) => this.answers[q.id] === q.answer).length);
	mastered = $derived(this.questions.filter((q) => this.#records[q.id].mastered).length);
	remaining = $derived(this.pending - this.mastered);
	canPrevious = $derived(this.cursor > 0);

	constructor(level: Level) {
		this.level = level;
	}

	/** 依目前的錯題紀錄開始新的一輪。 */
	async load() {
		try {
			const bank = await loadBank(this.level);
			const due = sortForReview(await loadMistakes(bank));
			const round = due.slice(0, REVIEW_ROUND_SIZE);
			// 只在這裡查詢，不需要 SvelteMap。
			// eslint-disable-next-line svelte/prefer-svelte-reactivity
			const byId = new Map(bank.questions.map((q) => [q.id, q]));
			this.questions = round.map((m) => byId.get(m.questionId)!);
			this.#records = Object.fromEntries(round.map((m) => [m.questionId, m]));
			this.pending = due.length;
			this.answers = {};
			this.cursor = 0;
			this.justAnswered = null;
			this.finished = false;
			this.status = 'ready';
		} catch {
			this.status = 'failed';
		}
	}

	answer(choice: OptionIndex) {
		const { question } = this;
		if (!question || this.finished || this.answers[question.id] !== undefined) return;
		const next = updateMistake(
			this.#records[question.id],
			question,
			this.level,
			choice === question.answer,
			Date.now()
		);
		if (next) this.#records = { ...this.#records, [question.id]: next };
		this.answers = { ...this.answers, [question.id]: choice };
		this.justAnswered = question.id;
		recordReviewAnswer(this.level, question, choice).catch(() => (this.saveFailed = true));
	}

	#go(index: number, direction: 1 | -1) {
		this.direction = direction;
		this.cursor = index;
		this.justAnswered = null;
	}

	previous() {
		if (!this.finished && this.canPrevious) this.#go(this.cursor - 1, -1);
	}

	next() {
		if (this.finished || !this.total) return;
		if (this.cursor < this.total - 1) this.#go(this.cursor + 1, 1);
		else this.finished = true;
	}
}
