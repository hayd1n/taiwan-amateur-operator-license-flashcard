import type { Level, QuestionBank } from '#lib/domain/types.js';
import figureSizes from './figures.json';

/** 各等級分開載入，只下載用到的題庫；離線時由 service worker 提供。 */
const loaders: Record<Level, () => Promise<{ default: unknown }>> = {
	1: () => import('./class1.json'),
	2: () => import('./class2.json'),
	3: () => import('./class3.json')
};

export async function loadBank(level: Level): Promise<QuestionBank> {
	return (await loaders[level]()).default as QuestionBank;
}

/** 首頁只需要題數，不必載入整份題庫。 */
export const BANK_SIZES: Record<Level, number> = { 1: 874, 2: 606, 3: 570 };

/** 三個等級共用的官方版次；與題庫 JSON 不符時單元測試會失敗。 */
export const BANK_EDITION = '民國 115 年 8 月四版';

/** 官方 PDF 檔名上的修正日期。 */
export const BANK_REVISIONS: Record<Level, string> = {
	1: '115 年 8 月 28 日',
	2: '115 年 8 月 28 日',
	3: '115 年 9 月 3 日'
};

export const FIGURE_SIZES = figureSizes as Record<string, { width: number; height: number }>;
