import type { Answers } from './paper';
import { shuffle, type Random } from './random';
import type { Level, QuestionBank } from './types';

export interface FreeSession {
	level: Level;
	bankVersion: string;
	/** 整輪題序。 */
	order: string[];
	/** 與 order 對應的題目雜湊，用於題庫改版。 */
	hashes: Record<string, string>;
	cursor: number;
	answers: Answers;
	updatedAt: number;
}

export function createFreeSession(
	bank: QuestionBank,
	now: number,
	random: Random = Math.random
): FreeSession {
	return {
		level: bank.level,
		bankVersion: bank.version,
		order: shuffle(
			bank.questions.map((q) => q.id),
			random
		),
		hashes: Object.fromEntries(bank.questions.map((q) => [q.id, q.hash])),
		cursor: 0,
		answers: {},
		updatedAt: now
	};
}

/**
 * 題庫改版後延續進度：以雜湊找回內容相同的題目（即使題號改變），
 * 移除已變動或刪除的題目，再把新題目隨機排到最後。
 */
export function migrateFreeSession(
	session: FreeSession,
	bank: QuestionBank,
	now: number,
	random: Random = Math.random
): FreeSession {
	if (session.bankVersion === bank.version) return session;
	const byHash = new Map<string, string[]>();
	for (const q of bank.questions) byHash.set(q.hash, [...(byHash.get(q.hash) ?? []), q.id]);

	const order: string[] = [];
	const answers: Answers = {};
	let cursor = 0;
	session.order.forEach((oldId, index) => {
		const candidates = byHash.get(session.hashes[oldId]);
		if (!candidates?.length) return;
		const same = candidates.indexOf(oldId);
		const [id] = candidates.splice(Math.max(same, 0), 1);
		if (index < session.cursor) cursor++;
		order.push(id);
		if (session.answers[oldId] !== undefined) answers[id] = session.answers[oldId];
	});
	const kept = new Set(order);
	const added = bank.questions.filter((q) => !kept.has(q.id)).map((q) => q.id);
	order.push(...shuffle(added, random));

	return {
		level: session.level,
		bankVersion: bank.version,
		order,
		hashes: Object.fromEntries(bank.questions.map((q) => [q.id, q.hash])),
		cursor: Math.min(cursor, order.length - 1),
		answers,
		updatedAt: now
	};
}

export interface FreeProgress {
	answered: number;
	correct: number;
	total: number;
	complete: boolean;
}

export function freeProgress(session: FreeSession, bank: QuestionBank): FreeProgress {
	let answered = 0;
	let correct = 0;
	for (const q of bank.questions) {
		const chosen = session.answers[q.id];
		if (chosen === undefined) continue;
		answered++;
		if (chosen === q.answer) correct++;
	}
	const total = bank.questions.length;
	return { answered, correct, total, complete: answered === total };
}

/** 從目前位置往後找第一個未作答的題目，找不到再從頭找。 */
export function nextUnanswered(session: FreeSession, from: number): number | null {
	const { order, answers } = session;
	for (let step = 1; step <= order.length; step++) {
		const index = (from + step) % order.length;
		if (answers[order[index]] === undefined) return index;
	}
	return null;
}
