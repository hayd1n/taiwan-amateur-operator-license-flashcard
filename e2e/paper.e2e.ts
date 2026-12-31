import { expect, test, type Page } from '@playwright/test';
import class3 from '../src/lib/data/class3.json' with { type: 'json' };

interface StoredPaper {
	mode: string;
	questions: { id: string; answer: number }[];
	answers: Record<string, number>;
	flagged: string[];
	cursor: number;
	endsAt?: number;
	finishedAt?: number;
}

const card = (page: Page) => page.locator('div:not([inert]) > article');
const options = (page: Page) => card(page).getByRole('group', { name: '選項' }).getByRole('button');
const sheet = (page: Page) => page.getByRole('dialog', { name: '答題卡' });

/** 讀取試卷；changes 會先合併寫回。 */
const stored = (page: Page, mode: string, changes: Partial<StoredPaper> = {}) =>
	page.evaluate(
		async ([mode, changes]) => {
			const db = await new Promise<IDBDatabase>((resolve) => {
				const request = indexedDB.open('ham-license-trainer');
				request.onsuccess = () => resolve(request.result);
			});
			const paper = await new Promise<StoredPaper>((resolve) => {
				const store = db.transaction('papers', 'readwrite').objectStore('papers');
				const request = store.get([mode, 3]);
				request.onsuccess = () => {
					const next = { ...(request.result as StoredPaper), ...changes };
					store.put(next).onsuccess = () => resolve(next);
				};
			});
			db.close();
			return paper;
		},
		[mode, changes] as const
	);

const answersOf = (paper: StoredPaper, correct: number) =>
	Object.fromEntries(
		paper.questions.map((q, i) => [q.id, i < correct ? q.answer : (q.answer + 1) % 4])
	);

async function startExam(page: Page) {
	await page.goto('/3');
	await page.getByRole('link', { name: '準備考試' }).click();
	await page.getByRole('button', { name: '開始計時' }).click();
	await expect(card(page)).toBeVisible();
	return stored(page, 'exam');
}

test('練習：立即公布正解、恢復進度、答題卡跳題、提早結束', async ({ page }) => {
	await page.goto('/3');
	await page.getByRole('link', { name: '抽一份題目' }).click();
	await expect(card(page)).toBeVisible();
	await expect(page.getByRole('timer')).toHaveCount(0);
	const paper = await stored(page, 'practice');
	expect(paper.questions).toHaveLength(35);
	const [first, second] = paper.questions;

	await options(page)
		.nth((first.answer + 1) % 4)
		.click();
	await expect(options(page).nth(first.answer)).toContainText('正確答案');
	await page.getByRole('button', { name: '下一題' }).click();
	await expect(page.getByText('2 / 35')).toBeVisible();
	await options(page).nth(second.answer).click();
	await expect(options(page).nth(second.answer)).toContainText('答對了');
	await expect
		.poll(async () => Object.keys((await stored(page, 'practice')).answers).length)
		.toBe(2);

	await page.reload();
	await expect(page.getByText('2 / 35')).toBeVisible();
	await expect(options(page).nth(second.answer)).toContainText('答對了');

	await page.getByRole('button', { name: '答題卡' }).click();
	await expect(sheet(page).getByRole('button', { name: '第 1 題，答錯' })).toBeVisible();
	await expect(sheet(page).getByRole('button', { name: '第 2 題，答對' })).toBeVisible();
	await expect(sheet(page).locator('[aria-current]')).toHaveCount(1);
	await expect(sheet(page).locator('[aria-current]')).toHaveCSS('box-shadow', /4px/);
	await sheet(page).getByRole('button', { name: '第 35 題，未作答' }).click();
	await expect(sheet(page)).toBeHidden();
	await expect(page.getByText('35 / 35')).toBeVisible();

	await page.getByRole('button', { name: '檢查答題卡' }).click();
	await sheet(page).getByRole('button', { name: '結束並看結果' }).click();
	await expect(page.getByText('還有 33 題未作答')).toBeVisible();
	await page.getByRole('button', { name: '結束', exact: true }).click();
	await expect(page.getByRole('heading', { name: '再答對 24 題就及格' })).toBeVisible();

	await page.goto('/3');
	await expect(page.getByText('上次 1 / 35，未及格')).toBeVisible();
	await expect(page.getByText('錯題本已收錄 1 題')).toBeVisible();
	await page.getByRole('button', { name: '換一份' }).click();
	await page.getByRole('button', { name: '換新題目' }).click();
	await expect(page.getByText('1 / 35')).toBeVisible();
	await expect(page.getByRole('progressbar', { name: '已作答題數' })).toHaveAttribute(
		'aria-valuenow',
		'0'
	);
});

test('模擬：交卷前不洩漏答案，可改答案與標記，重新載入後時間不變', async ({ page }) => {
	const paper = await startExam(page);
	const [first] = paper.questions;
	const wrong = (first.answer + 1) % 4;
	await options(page).nth(wrong).click();
	await expect(options(page).nth(wrong)).toHaveAttribute('aria-pressed', 'true');
	await expect(card(page)).not.toContainText(/正確答案|答對|你的選擇/);
	await expect(card(page).locator('.text-success, .text-destructive')).toHaveCount(0);
	await options(page).nth(first.answer).click();
	await expect(options(page).nth(wrong)).toHaveAttribute('aria-pressed', 'false');
	await page.getByRole('button', { name: '標記這一題' }).click();
	await page.getByRole('button', { name: '答題卡' }).click();
	await expect(sheet(page).getByRole('button', { name: '第 1 題，已作答，已標記' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(sheet(page)).toBeHidden();
	await expect.poll(async () => (await stored(page, 'exam')).flagged).toEqual([first.id]);

	await page.reload();
	await expect(options(page).nth(first.answer)).toHaveAttribute('aria-pressed', 'true');
	const after = await stored(page, 'exam');
	expect(after.endsAt).toBe(paper.endsAt);
	expect(after.answers).toEqual({ [first.id]: first.answer });
	await expect(page.getByRole('timer')).toHaveText(/^(39:\d\d|40:00)$/);

	await page.goto('/');
	await expect(page.getByRole('link', { name: '繼續三等模擬模式' })).toBeVisible();
});

test('模擬：及格邊界、錯題收錄，回看時返回鍵回到結果', async ({ page }) => {
	const paper = await startExam(page);
	await stored(page, 'exam', { answers: answersOf(paper, 25), cursor: 34 });
	await page.reload();
	await page.getByRole('button', { name: '檢查答題卡' }).click();
	await sheet(page).getByRole('button', { name: '交卷' }).click();
	await page.getByRole('alertdialog').getByRole('button', { name: '交卷' }).click();
	await expect(page.getByRole('heading', { name: '及格了' })).toBeVisible();

	await page
		.getByRole('listitem')
		.filter({ hasText: /^\s*26/ })
		.getByRole('button')
		.click();
	await expect(page.getByText('26 / 35')).toBeVisible();
	await expect(card(page)).toContainText('正確答案');
	await expect(page.getByRole('button', { name: '上一題' })).toBeDisabled();
	await page.getByRole('button', { name: '下一個錯題' }).click();
	await expect(page.getByText('27 / 35')).toBeVisible();
	await page.goBack();
	await expect(page.getByRole('heading', { name: '及格了' })).toBeVisible();

	await page.goto('/3');
	await expect(page.getByText('上次 25 / 35，及格')).toBeVisible();
	await expect(page.getByText('錯題本已收錄 10 題')).toBeVisible();
});

test('模擬：差一題不及格', async ({ page }) => {
	const paper = await startExam(page);
	await stored(page, 'exam', { answers: answersOf(paper, 24) });
	await page.reload();
	await page.getByRole('button', { name: '答題卡' }).click();
	await sheet(page).getByRole('button', { name: '交卷' }).click();
	await page.getByRole('alertdialog').getByRole('button', { name: '交卷' }).click();
	await expect(page.getByRole('heading', { name: '再答對 1 題就及格' })).toBeVisible();
	await page.getByRole('button', { name: '再考一次' }).click();
	await page.getByRole('button', { name: '開始計時' }).click();
	await expect(page.getByText('1 / 35')).toBeVisible();
	expect((await stored(page, 'exam')).answers).toEqual({});
});

test('模擬：畫面開著時逾時自動交卷，確認視窗一併關閉', async ({ page }) => {
	await page.clock.install();
	await startExam(page);
	await page.keyboard.press('1');
	await page.clock.fastForward('36:00');
	await expect(page.getByText('剩下不到 5 分鐘')).toBeAttached();
	await page.getByRole('button', { name: '答題卡' }).click();
	await page.clock.runFor(600);
	await sheet(page).getByRole('button', { name: '交卷' }).click();
	await expect(page.getByRole('alertdialog')).toBeVisible();
	await page.clock.fastForward('05:00');
	await page.clock.runFor(2000);
	await expect(page.getByText('時間到，已自動交卷')).toBeVisible();
	await expect(page.getByRole('alertdialog')).toHaveCount(0);
	const paper = await stored(page, 'exam');
	expect(paper.finishedAt).toBe(paper.endsAt);
});

test('模擬：離開期間逾時，回來時已結算', async ({ page }) => {
	const paper = await startExam(page);
	const past = Date.now() - 60_000;
	await stored(page, 'exam', { answers: answersOf(paper, 30), endsAt: past });
	await page.goto('/3');
	await expect(page.getByText('上次 30 / 35，及格')).toBeVisible();
	await expect(page.getByText('錯題本已收錄 5 題')).toBeVisible();
	await page.getByRole('link', { name: '查看結果' }).click();
	await expect(page.getByText('時間到，已自動交卷')).toBeVisible();
});

test('舊版資料庫升級後保留自由模式進度', async ({ page }) => {
	// 在程式開啟資料庫前，先建立 M3 時的版本。
	await page.goto('/icon.svg');
	await page.evaluate(
		async ([order, hashes, bankVersion]) => {
			await new Promise<void>((resolve) => {
				const request = indexedDB.open('ham-license-trainer', 10);
				request.onupgradeneeded = () => {
					const free = request.result.createObjectStore('freeSessions', { keyPath: 'level' });
					const mistakes = request.result.createObjectStore('mistakes', { keyPath: 'questionId' });
					mistakes.createIndex('[level+mastered]', ['level', 'mastered']);
					free.put({
						level: 3,
						bankVersion,
						order,
						hashes,
						cursor: 2,
						answers: { [order[0]]: 0, [order[1]]: 1 },
						updatedAt: 1
					});
				};
				request.onsuccess = () => {
					request.result.close();
					resolve();
				};
			});
		},
		[
			class3.questions.map((q) => q.id),
			Object.fromEntries(class3.questions.map((q) => [q.id, q.hash])),
			class3.version
		] as const
	);
	await page.goto('/3');
	await expect(page.getByText('2 / 570')).toBeVisible();
	await expect(page.getByRole('link', { name: '準備考試' })).toBeVisible();
});
