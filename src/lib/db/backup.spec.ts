import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import class3 from '#lib/data/class3.json';
import {
	backupFileName,
	countRecords,
	parseBackup,
	serializeBackup,
	type TrainerRecords
} from '#lib/domain/backup.js';
import type { Level, OptionIndex, QuestionBank } from '#lib/domain/types.js';
import { clearRecords, readRecords, restoreRecords } from './backup';
import {
	TrainerDatabase,
	finishPaper,
	recordFreeAnswer,
	recordPaperAnswer,
	resumeFreeSession,
	saveFreeCursor,
	startFreeSession,
	startPaper
} from './index';

const bank = class3 as unknown as QuestionBank;
const loadBank = (level: Level) => {
	expect(level).toBe(3);
	return Promise.resolve(bank);
};
let source: TrainerDatabase;
let target: TrainerDatabase;
let run = 0;

beforeEach(() => {
	source = new TrainerDatabase(`backup-source-${run}`);
	target = new TrainerDatabase(`backup-target-${run++}`);
});

/** 自由模式答對、答錯各一題，一份已交卷的模擬考，以及一份未完成的練習。 */
async function fill(database: TrainerDatabase): Promise<TrainerRecords> {
	const session = await startFreeSession(bank, database);
	for (const [index, offset] of [0, 1].entries()) {
		const question = bank.questions.find((q) => q.id === session.order[index])!;
		await recordFreeAnswer(3, question, ((question.answer + offset) % 4) as OptionIndex, database);
	}
	await saveFreeCursor(3, 2, database);
	const exam = await startPaper('exam', bank, database);
	await recordPaperAnswer(exam, exam.questions[0], exam.questions[0].answer, database);
	await finishPaper(exam, database);
	await startPaper('practice', bank, database);
	return readRecords(database);
}

const roundTrip = (records: TrainerRecords) => parseBackup(serializeBackup(records, 1234));

describe('還原', () => {
	it('匯出再匯入後，所有紀錄完全相同', async () => {
		const records = await fill(source);
		const { exportedAt, ...backup } = roundTrip(records);
		expect(exportedAt).toBe(1234);
		expect(backup).toEqual(records);
		await restoreRecords(backup, loadBank, target);
		expect(await readRecords(target)).toEqual(records);
		expect(countRecords(records)).toEqual({ freeAnswers: 2, papers: 2, mistakes: 1, empty: false });
	});

	it('取代而非合併現有紀錄', async () => {
		await fill(target);
		await restoreRecords({ freeSessions: [], papers: [], mistakes: [] }, loadBank, target);
		expect(countRecords(await readRecords(target)).empty).toBe(true);
	});

	it('寫入失敗時，原有紀錄不變', async () => {
		const before = await fill(target);
		const backup = roundTrip(await fill(source));
		target.mistakes.hook('creating', () => {
			throw new Error('寫入失敗');
		});
		await expect(restoreRecords(backup, loadBank, target)).rejects.toThrow();
		expect(await readRecords(target)).toEqual(before);
	});

	it('其他題庫版本的備份會對照目前題庫，移除已變動的題目', async () => {
		const records = await fill(source);
		const [session] = records.freeSessions;
		const [first, second] = session.order;
		session.bankVersion = 'old';
		session.hashes[first] = 'changed';
		records.mistakes[0].hash = 'changed';
		await restoreRecords(roundTrip(records), loadBank, target);
		const restored = (await resumeFreeSession(bank, target))!;
		expect(restored.bankVersion).toBe(bank.version);
		expect([...restored.order].sort()).toEqual(bank.questions.map((q) => q.id).sort());
		expect(Object.keys(restored.answers)).toEqual([second]);
		expect(await target.mistakes.count()).toBe(0);
	});

	it('版本相同但缺題的備份也會補齊題目', async () => {
		const records = await fill(source);
		records.freeSessions[0].order.splice(5);
		await restoreRecords(roundTrip(records), loadBank, target);
		expect((await resumeFreeSession(bank, target))?.order).toHaveLength(bank.questions.length);
	});

	it('清除後沒有任何紀錄', async () => {
		await fill(target);
		await clearRecords(target);
		expect(countRecords(await readRecords(target)).empty).toBe(true);
	});
});

describe('檢查備份檔', () => {
	/** 把 path 指向的值換成 change 的結果；undefined 代表刪除。 */
	function damaged(records: TrainerRecords, path: string, change: (old: unknown) => unknown) {
		const data = JSON.parse(serializeBackup(records, 1)) as Record<string, unknown>;
		const keys = path.split('.');
		const last = keys.pop()!;
		const parent = keys.reduce((node, key) => node[key] as Record<string, unknown>, data);
		parent[last] = change(parent[last]);
		return JSON.stringify(data);
	}

	it.each<[string, string, (old: unknown) => unknown]>([
		['其他程式的檔案', 'app', () => 'other'],
		['缺少的欄位', 'mistakes', () => undefined],
		['無效的等級', 'freeSessions.0.level', () => 4],
		['不存在的題號', 'freeSessions.0.answers.x', () => 0],
		['超出範圍的答案', 'papers.0.questions.0.answer', () => 4],
		['選項不足', 'papers.0.questions.0.options', () => ['a', 'b', 'c']],
		['沒有題目的試卷', 'papers.0.questions', () => []],
		['重複的題目', 'papers.0.questions', (old) => [...(old as unknown[]), (old as unknown[])[0]]],
		['不合格式的圖名', 'papers.0.questions.0.figure', () => '../../x'],
		['負的次數', 'mistakes.0.wrongCount', () => -1],
		['無法表示的時間', 'exportedAt', () => Number.MAX_SAFE_INTEGER]
	])('拒絕%s', async (_name, path, change) => {
		const content = damaged(await fill(source), path, change);
		expect(() => parseBackup(content)).toThrow('invalid');
	});

	it.each(['', '{', 'null', '[]', '"text"'])('拒絕非備份內容 %j', (content) => {
		expect(() => parseBackup(content)).toThrow('invalid');
	});

	it('區分較新版本的備份', async () => {
		const content = damaged(await fill(source), 'version', () => 2);
		expect(() => parseBackup(content)).toThrow('newer');
	});

	it('不保留未知欄位', async () => {
		const content = damaged(await fill(source), 'mistakes.0.extra', () => 'x');
		expect(parseBackup(content).mistakes[0]).not.toHaveProperty('extra');
	});
});

it('檔名使用本地日期', () => {
	expect(backupFileName(new Date(2027, 0, 5))).toBe('無線電閃卡備份-2027-01-05.json');
});
