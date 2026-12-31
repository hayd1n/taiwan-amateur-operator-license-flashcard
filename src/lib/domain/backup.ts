import type { FreeSession } from './free-session';
import type { Mistake } from './mistakes';
import { PAPER_MODES, type PaperMode, type PaperSession } from './paper-session';
import type { Answers } from './paper';
import { LEVELS, SECTIONS } from './rules';
import type { Level, OptionIndex, Question, Section } from './types';

const APP = 'ham-license-trainer';
/** 格式有不相容的變更時加一。 */
const FORMAT_VERSION = 1;

export interface TrainerRecords {
	freeSessions: FreeSession[];
	papers: PaperSession[];
	mistakes: Mistake[];
}

export interface Backup extends TrainerRecords {
	exportedAt: number;
}

export class BackupError extends Error {
	constructor(readonly reason: 'invalid' | 'newer') {
		super(reason);
	}
}

export function serializeBackup(records: TrainerRecords, now: number): string {
	const { freeSessions, papers, mistakes } = records;
	return JSON.stringify({
		app: APP,
		version: FORMAT_VERSION,
		exportedAt: now,
		freeSessions,
		papers,
		mistakes
	});
}

/** 以本地日期命名，例如「無線電閃卡備份-2026-12-31.json」。 */
export function backupFileName(now: Date): string {
	const pad = (n: number) => String(n).padStart(2, '0');
	return `無線電閃卡備份-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

export interface RecordCounts {
	freeAnswers: number;
	papers: number;
	/** 仍待複習的錯題。 */
	mistakes: number;
	empty: boolean;
}

export function countRecords(records: TrainerRecords): RecordCounts {
	const { freeSessions, papers, mistakes } = records;
	return {
		freeAnswers: freeSessions.reduce((sum, s) => sum + Object.keys(s.answers).length, 0),
		papers: papers.length,
		mistakes: mistakes.filter((m) => !m.mastered).length,
		empty: freeSessions.length + papers.length + mistakes.length === 0
	};
}

/*
 * 檔案可能損壞或被改過，因此逐欄檢查，並只取用已知欄位。
 * 任何一筆不符就拒絕整份備份，不做部分還原。
 */
type Raw = Record<string, unknown>;

function check(condition: unknown): asserts condition {
	if (!condition) throw new BackupError('invalid');
}

function object(value: unknown): Raw {
	check(typeof value === 'object' && value !== null && !Array.isArray(value));
	return value as Raw;
}

function list<T>(value: unknown, parse: (item: unknown) => T): T[] {
	check(Array.isArray(value));
	return value.map(parse);
}

function text(value: unknown): string {
	check(typeof value === 'string');
	return value;
}

function count(value: unknown): number {
	check(Number.isSafeInteger(value) && (value as number) >= 0);
	return value as number;
}

/** Date 能表示的時間（毫秒）。 */
function time(value: unknown): number {
	check(count(value) <= 8.64e15);
	return value as number;
}

function oneOf<T>(value: unknown, allowed: readonly T[]): T {
	check(allowed.includes(value as T));
	return value as T;
}

const level = (value: unknown): Level => oneOf(value, LEVELS);
const option = (value: unknown): OptionIndex => oneOf<OptionIndex>(value, [0, 1, 2, 3]);

function answers(value: unknown, ids: ReadonlySet<string>): Answers {
	return Object.fromEntries(
		Object.entries(object(value)).map(([id, choice]) => {
			check(ids.has(id));
			return [id, option(choice)];
		})
	);
}

function idSet(ids: string[]): Set<string> {
	const set = new Set(ids);
	check(ids.length > 0 && set.size === ids.length);
	return set;
}

function freeSession(value: unknown): FreeSession {
	const raw = object(value);
	const order = list(raw.order, text);
	const ids = idSet(order);
	const hashes = object(raw.hashes);
	return {
		level: level(raw.level),
		bankVersion: text(raw.bankVersion),
		order,
		hashes: Object.fromEntries(order.map((id) => [id, text(hashes[id])])),
		cursor: Math.min(count(raw.cursor), order.length - 1),
		answers: answers(raw.answers, ids),
		updatedAt: time(raw.updatedAt)
	};
}

function question(value: unknown): Question {
	const raw = object(value);
	const options = list(raw.options, text);
	check(options.length === 4);
	const figure = raw.figure === undefined ? undefined : text(raw.figure);
	// 圖名會組成網址，只接受題庫使用的格式。
	check(figure === undefined || /^[A-Z]\d*-\d+$/.test(figure));
	return {
		id: text(raw.id),
		section: oneOf<Section>(raw.section, SECTIONS),
		number: count(raw.number),
		text: text(raw.text),
		options: options as Question['options'],
		answer: option(raw.answer),
		...(figure !== undefined && { figure }),
		hash: text(raw.hash)
	};
}

function paper(value: unknown): PaperSession {
	const raw = object(value);
	const mode = oneOf<PaperMode>(raw.mode, PAPER_MODES);
	const questions = list(raw.questions, question);
	const ids = idSet(questions.map((q) => q.id));
	const flagged = list(raw.flagged, text);
	check(flagged.every((id) => ids.has(id)));
	return {
		id: text(raw.id),
		mode,
		level: level(raw.level),
		questions,
		answers: answers(raw.answers, ids),
		flagged,
		cursor: Math.min(count(raw.cursor), questions.length - 1),
		startedAt: time(raw.startedAt),
		updatedAt: time(raw.updatedAt),
		...(mode === 'exam' && { endsAt: time(raw.endsAt) }),
		...(raw.finishedAt !== undefined && { finishedAt: time(raw.finishedAt) })
	};
}

function mistake(value: unknown): Mistake {
	const raw = object(value);
	return {
		questionId: text(raw.questionId),
		level: level(raw.level),
		hash: text(raw.hash),
		wrongCount: count(raw.wrongCount),
		correctStreak: count(raw.correctStreak),
		lastSeenAt: time(raw.lastSeenAt),
		mastered: oneOf<0 | 1>(raw.mastered, [0, 1])
	};
}

/** 讀取備份檔；內容不符時丟出 BackupError。 */
export function parseBackup(content: string): Backup {
	let data: unknown;
	try {
		data = JSON.parse(content);
	} catch {
		throw new BackupError('invalid');
	}
	const raw = object(data);
	check(raw.app === APP);
	const version = count(raw.version);
	if (version > FORMAT_VERSION) throw new BackupError('newer');
	check(version === FORMAT_VERSION);
	return {
		exportedAt: time(raw.exportedAt),
		freeSessions: list(raw.freeSessions, freeSession),
		papers: list(raw.papers, paper),
		mistakes: list(raw.mistakes, mistake)
	};
}
