import type { TrainerRecords } from '#lib/domain/backup.js';
import { migrateFreeSession } from '#lib/domain/free-session.js';
import { migrateMistakes } from '#lib/domain/mistakes.js';
import { LEVELS } from '#lib/domain/rules.js';
import type { Level, QuestionBank } from '#lib/domain/types.js';
import { db } from './index.js';

/** 在同一個交易中讀出全部紀錄，確保彼此一致。 */
export async function readRecords(database = db): Promise<TrainerRecords> {
	const { freeSessions, papers, mistakes } = database;
	return database.transaction('r', freeSessions, papers, mistakes, async () => ({
		freeSessions: await freeSessions.toArray(),
		papers: await papers.toArray(),
		mistakes: await mistakes.toArray()
	}));
}

/**
 * 以備份取代現有的全部紀錄；中途失敗時，原有紀錄不變。
 * 進度與錯題會先對照目前的題庫，因此其他題庫版本的備份也能還原。
 */
export async function restoreRecords(
	records: TrainerRecords,
	loadBank: (level: Level) => Promise<QuestionBank>,
	database = db
): Promise<void> {
	const free = await Promise.all(
		records.freeSessions.map(async (session) => ({
			// 清空版本以強制對照，不信任檔案中的題號與版本。
			...migrateFreeSession({ ...session, bankVersion: '' }, await loadBank(session.level), 0),
			updatedAt: session.updatedAt
		}))
	);
	const wrong = await Promise.all(
		LEVELS.map(async (level) => {
			const own = records.mistakes.filter((m) => m.level === level);
			return own.length ? migrateMistakes(own, (await loadBank(level)).questions) : [];
		})
	);
	const { freeSessions, papers, mistakes } = database;
	await database.transaction('rw', freeSessions, papers, mistakes, async () => {
		await Promise.all([freeSessions.clear(), papers.clear(), mistakes.clear()]);
		await freeSessions.bulkPut(free);
		await papers.bulkPut(records.papers);
		await mistakes.bulkPut(wrong.flat());
	});
}

export async function clearRecords(database = db): Promise<void> {
	const { freeSessions, papers, mistakes } = database;
	await database.transaction('rw', freeSessions, papers, mistakes, async () => {
		await Promise.all([freeSessions.clear(), papers.clear(), mistakes.clear()]);
	});
}
