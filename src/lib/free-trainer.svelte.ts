import {
	recordFreeAnswer,
	resumeFreeSession,
	saveFreeCursor,
	startFreeSession
} from '#lib/db/index.js';
import { loadBank } from '#lib/data/banks.js';
import { nextUnanswered, type FreeSession } from '#lib/domain/free-session.js';
import { scoreAnswers, type Answers } from '#lib/domain/paper.js';
import type { Level, OptionIndex, Question, QuestionBank } from '#lib/domain/types.js';

/** 自由模式的畫面狀態。先更新畫面再寫入資料庫，操作不必等待儲存。 */
export class FreeTrainer {
	readonly level: Level;
	status = $state<'loading' | 'ready' | 'failed'>('loading');
	/** 寫入失敗時提醒使用者進度可能遺失。 */
	saveFailed = $state(false);
	cursor = $state(0);
	direction = $state<1 | -1>(1);
	finished = $state(false);
	/** 本次造訪剛作答的題目，用來決定是否播放動畫。 */
	justAnswered = $state<string | null>(null);
	answers = $state.raw<Answers>({});
	order = $state.raw<string[]>([]);

	#bank = $state.raw<QuestionBank | null>(null);
	// 題庫載入後不再改變，不需要 SvelteMap。
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	#byId = $derived(new Map(this.#bank?.questions.map((q) => [q.id, q])));

	question = $derived<Question | undefined>(this.#byId.get(this.order[this.cursor]));
	choice = $derived(this.question && this.answers[this.question.id]);
	total = $derived(this.order.length);
	answered = $derived(Object.keys(this.answers).length);
	score = $derived(this.#bank ? scoreAnswers(this.#bank.questions, this.answers) : null);
	canPrevious = $derived(this.cursor > 0);

	constructor(level: Level) {
		this.level = level;
	}

	async load() {
		try {
			this.#bank = await loadBank(this.level);
		} catch {
			this.status = 'failed';
			return;
		}
		try {
			this.#apply((await resumeFreeSession(this.#bank)) ?? (await startFreeSession(this.#bank)));
			this.finished = this.answered === this.total;
			this.status = 'ready';
		} catch {
			this.status = 'failed';
		}
	}

	#apply(session: FreeSession) {
		this.order = session.order;
		this.answers = session.answers;
		this.cursor = session.cursor;
	}

	async #save(work: Promise<unknown>) {
		try {
			await work;
		} catch {
			this.saveFailed = true;
		}
	}

	answer(choice: OptionIndex) {
		const question = this.question;
		if (!question || this.finished || this.answers[question.id] !== undefined) return;
		this.answers = { ...this.answers, [question.id]: choice };
		this.justAnswered = question.id;
		void this.#save(
			recordFreeAnswer(this.level, question, choice).then(async (written) => {
				// 另一個分頁已作答或重新開始：以資料庫為準。
				if (written || !this.#bank) return;
				const session = await resumeFreeSession(this.#bank);
				if (session) this.#apply(session);
			})
		);
	}

	#go(index: number, direction: 1 | -1) {
		this.direction = direction;
		this.cursor = index;
		this.justAnswered = null;
		void this.#save(saveFreeCursor(this.level, index));
	}

	previous() {
		if (this.finished) return;
		if (this.canPrevious) this.#go(this.cursor - 1, -1);
	}

	next() {
		if (this.finished || !this.total) return;
		if (this.cursor < this.total - 1) return this.#go(this.cursor + 1, 1);
		const skipped = nextUnanswered(
			{ order: this.order, answers: this.answers } as FreeSession,
			this.cursor
		);
		if (skipped === null) this.finished = true;
		else if (skipped !== this.cursor) this.#go(skipped, 1);
	}

	review() {
		this.finished = false;
		this.#go(0, 1);
	}

	async restart() {
		if (!this.#bank) return;
		await this.#save(startFreeSession(this.#bank).then((session) => this.#apply(session)));
		this.justAnswered = null;
		this.finished = false;
	}
}
