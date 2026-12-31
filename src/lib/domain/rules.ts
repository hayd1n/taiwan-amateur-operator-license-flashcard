import type { Level, Section } from './types';

export const LEVELS: readonly Level[] = [3, 2, 1];

export const LEVEL_NAMES: Record<Level, string> = { 1: '一等', 2: '二等', 3: '三等' };

export const SECTIONS: readonly Section[] = [
	'law',
	'operating',
	'system',
	'safety',
	'emc',
	'interference'
];

export const SECTION_NAMES: Record<Section, string> = {
	law: '規章與法規',
	operating: '通訊方法',
	system: '系統原理',
	safety: '安全防護',
	emc: '電磁相容性',
	interference: '干擾預防與排除'
};

export interface ExamRule {
	quota: Record<Section, number>;
	total: number;
	pass: number;
	minutes: number;
}

/** 《業餘無線電人員及電臺管理辦法》測試題組及格標準；時間依官方測試須知。 */
export const EXAM_RULES: Record<Level, ExamRule> = {
	1: {
		quota: { law: 13, operating: 15, system: 15, safety: 3, emc: 2, interference: 2 },
		total: 50,
		pass: 40,
		minutes: 40
	},
	2: {
		quota: { law: 12, operating: 12, system: 10, safety: 2, emc: 2, interference: 2 },
		total: 40,
		pass: 32,
		minutes: 40
	},
	3: {
		quota: { law: 13, operating: 13, system: 6, safety: 1, emc: 1, interference: 1 },
		total: 35,
		pass: 25,
		minutes: 40
	}
};

export function isPassing(level: Level, correct: number): boolean {
	return correct >= EXAM_RULES[level].pass;
}

export function parseLevel(value: string): Level | null {
	return value === '1' || value === '2' || value === '3' ? (Number(value) as Level) : null;
}
