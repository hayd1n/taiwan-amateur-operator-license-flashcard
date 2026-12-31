import { loadBank } from '#lib/data/banks.js';
import {
	finishPaper,
	recordPaperAnswer,
	resumePaper,
	savePaperView,
	startPaper
} from '#lib/db/index.js';
import {
	answeredCount,
	finishPaperAt,
	scorePaper,
	type PaperMode,
	type PaperSession
} from '#lib/domain/paper-session.js';
import type { Level, OptionIndex } from '#lib/domain/types.js';

export type CellState = 'unanswered' | 'answered' | 'correct' | 'wrong';

/** 練習與模擬模式的畫面狀態。先更新畫面再寫入資料庫，操作不必等待儲存。 */
export class PaperTrainer {
	readonly level: Level;
	readonly mode: PaperMode;
	status = $state<'loading' | 'ready' | 'failed'>('loading');
	saveFailed = $state(false);
	/** null 代表還沒開始，模擬模式會先顯示規則。 */
	paper = $state.raw<PaperSession | null>(null);
	cursor = $state(0);
	direction = $state<1 | -1>(1);
	/** 剛作答的題目播放對錯動畫；剛交卷才播放慶祝效果。 */
	justAnswered = $state<string | null>(null);
	justFinished = $state(false);
	/** 回看時只在答錯與未作答的題目間移動。 */
	mistakesOnly = $state(false);

	finished = $derived(this.paper?.finishedAt !== undefined);
	questions = $derived(this.paper?.questions ?? []);
	total = $derived(this.questions.length);
	question = $derived(this.questions[this.cursor]);
	choice = $derived(this.question && this.paper?.answers[this.question.id]);
	flagged = $derived(!!this.question && !!this.paper?.flagged.includes(this.question.id));
	answered = $derived(this.paper ? answeredCount(this.paper) : 0);
	complete = $derived(this.total > 0 && this.answered === this.total);
	score = $derived(this.paper ? scorePaper(this.paper) : null);
	/** 目前這題是否公布正解。 */
	reveal = $derived.by(
		() => this.finished || (this.mode === 'practice' && this.choice !== undefined)
	);
	cells = $derived(this.questions.map((q) => this.#cell(q.id, q.answer)));
	/** 答錯與未作答題目的位置。 */
	missed = $derived(this.cells.flatMap((state, i) => (state === 'correct' ? [] : [i])));
	#previous = $derived(this.#neighbour(-1));
	#next = $derived(this.#neighbour(1));
	canPrevious = $derived(this.#previous !== undefined);
	canNext = $derived(this.#next !== undefined);

	constructor(level: Level, mode: PaperMode) {
		this.level = level;
		this.mode = mode;
	}

	async load() {
		this.status = 'loading';
		try {
			const paper = await resumePaper(this.mode, this.level);
			if (paper) this.#apply(paper);
			else if (this.mode === 'practice') await this.#draw();
			this.status = 'ready';
		} catch {
			this.status = 'failed';
		}
	}

	/** 換一份新試卷；模擬模式從這時開始計時。 */
	async start() {
		try {
			await this.#draw();
		} catch {
			this.status = 'failed';
		}
	}

	async #draw() {
		this.#apply(await startPaper(this.mode, await loadBank(this.level)));
	}

	/** 回到模擬考說明，舊結果保留到真正開始為止。 */
	showIntro() {
		this.paper = null;
	}

	#apply(paper: PaperSession) {
		this.paper = paper;
		this.cursor = paper.cursor;
		this.justAnswered = null;
		this.justFinished = false;
	}

	#cell(id: string, answer: OptionIndex): CellState {
		const choice = this.paper?.answers[id];
		if (choice === undefined) return 'unanswered';
		if (this.mode === 'exam' && !this.finished) return 'answered';
		return choice === answer ? 'correct' : 'wrong';
	}

	#neighbour(step: 1 | -1): number | undefined {
		if (this.finished && this.mistakesOnly) {
			return step === 1
				? this.missed.find((i) => i > this.cursor)
				: this.missed.findLast((i) => i < this.cursor);
		}
		const index = this.cursor + step;
		return index >= 0 && index < this.total ? index : undefined;
	}

	async #save(work: Promise<unknown>) {
		try {
			await work;
		} catch {
			this.saveFailed = true;
		}
	}

	answer(choice: OptionIndex) {
		const { paper, question } = this;
		if (!paper || !question || this.finished || this.reveal || choice === this.choice) return;
		this.paper = { ...paper, answers: { ...paper.answers, [question.id]: choice } };
		this.justAnswered = question.id;
		void this.#save(
			recordPaperAnswer(paper, question, choice).then(async (written) => {
				if (written) return;
				// 另一個分頁已作答、交卷或換新試卷：以資料庫為準。
				const saved = await resumePaper(this.mode, this.level);
				if (saved) this.#apply(saved);
			})
		);
	}

	toggleFlag() {
		const { paper, question } = this;
		if (!paper || !question || this.finished) return;
		const flagged = this.flagged
			? paper.flagged.filter((id) => id !== question.id)
			: [...paper.flagged, question.id];
		this.paper = { ...paper, flagged };
		void this.#save(savePaperView(paper, { flagged }));
	}

	goTo(index: number) {
		if (!this.paper || index === this.cursor) return;
		this.direction = index > this.cursor ? 1 : -1;
		this.cursor = index;
		this.justAnswered = null;
		if (!this.finished) void this.#save(savePaperView(this.paper, { cursor: index }));
	}

	previous() {
		if (this.#previous !== undefined) this.goTo(this.#previous);
	}

	next() {
		if (this.#next !== undefined) this.goTo(this.#next);
	}

	/** 從結果頁開始回看，不播放換題動畫。 */
	review(index: number, mistakesOnly: boolean) {
		this.mistakesOnly = mistakesOnly;
		this.justAnswered = null;
		this.justFinished = false;
		this.cursor = index;
	}

	async finish() {
		const { paper } = this;
		if (!paper || this.finished) return;
		this.paper = finishPaperAt(paper, Date.now());
		this.justFinished = true;
		await this.#save(
			finishPaper(paper).then((saved) => {
				if (saved) this.paper = saved;
			})
		);
	}
}
