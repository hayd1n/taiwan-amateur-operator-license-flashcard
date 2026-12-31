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

export const FIGURE_SIZES = figureSizes as Record<string, { width: number; height: number }>;
