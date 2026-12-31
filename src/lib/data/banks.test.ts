import { expect, test } from 'vitest';
import { LEVELS } from '#lib/domain/rules.js';
import { BANK_EDITION, BANK_REVISIONS, BANK_SIZES, loadBank } from './banks.js';

test.each(LEVELS)('%i 等的題數、版次與修正日期和題庫檔案一致', async (level) => {
	const bank = await loadBank(level);
	expect(bank.questions).toHaveLength(BANK_SIZES[level]);
	expect(bank.edition).toBe(BANK_EDITION);
	const [, year, month, day] = /^(\d{3})(\d{2})(\d{2})修正版/.exec(bank.source) ?? [];
	expect(BANK_REVISIONS[level]).toBe(`${year} 年 ${Number(month)} 月 ${Number(day)} 日`);
});
