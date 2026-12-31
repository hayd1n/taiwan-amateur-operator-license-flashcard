export type Level = 1 | 2 | 3;

export type Section = 'law' | 'operating' | 'system' | 'safety' | 'emc' | 'interference';

export type OptionIndex = 0 | 1 | 2 | 3;

export interface Question {
	id: string;
	section: Section;
	number: number;
	text: string;
	options: [string, string, string, string];
	answer: OptionIndex;
	figure?: string;
	/** 題幹、選項、答案的雜湊；題庫改版時用來判斷題目是否變動。 */
	hash: string;
}

export interface QuestionBank {
	level: Level;
	version: string;
	edition: string;
	source: string;
	sourceSha256: string;
	questions: Question[];
}
