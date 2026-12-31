import { expect, test, type Page } from '@playwright/test';
import class3 from '../src/lib/data/class3.json' with { type: 'json' };

const card = (page: Page) => page.locator('div:not([inert]) > article');
const options = (page: Page) => card(page).getByRole('group', { name: '選項' }).getByRole('button');
const byText = new Map(class3.questions.map((q) => [q.text + q.options.join(), q]));

async function current(page: Page) {
	await expect(card(page)).toHaveCount(1);
	const text = await card(page).getByRole('heading').innerText();
	const labels = await options(page).locator('span.flex-1').allInnerTexts();
	return byText.get(text + labels.join())!;
}

interface Seed {
	index: number;
	wrongCount?: number;
	correctStreak?: number;
}

/** 讀出錯題紀錄；有 seeds 時先寫入。 */
const mistakes = (page: Page, seeds: Seed[] = []) =>
	page.evaluate(
		async (records) => {
			const db = await new Promise<IDBDatabase>((resolve) => {
				const request = indexedDB.open('ham-license-trainer');
				request.onsuccess = () => resolve(request.result);
			});
			const store = db.transaction('mistakes', 'readwrite').objectStore('mistakes');
			for (const record of records) store.put(record);
			const all = await new Promise<{ questionId: string; mastered: number }[]>((resolve) => {
				const request = store.getAll();
				request.onsuccess = () =>
					resolve(request.result as { questionId: string; mastered: number }[]);
			});
			db.close();
			return all;
		},
		seeds.map(({ index, wrongCount = 1, correctStreak = 0 }) => ({
			questionId: class3.questions[index].id,
			hash: class3.questions[index].hash,
			level: 3,
			wrongCount,
			correctStreak,
			lastSeenAt: index,
			mastered: 0
		}))
	);

async function seed(page: Page, seeds: Seed[]) {
	await page.goto('/3');
	await expect(page.getByText('目前沒有待複習的錯題')).toBeVisible();
	await mistakes(page, seeds);
	await page.reload();
	await expect(page.getByText(`待複習 ${seeds.length} 題`)).toBeVisible();
}

test('複習：答錯多的優先，連續答對兩次移出，清空後有下一步', async ({ page }) => {
	await seed(page, [
		{ index: 0, correctStreak: 1 },
		{ index: 1, wrongCount: 3 }
	]);
	await page.getByRole('link', { name: '開始複習' }).click();
	const first = await current(page);
	expect(first.id).toBe(class3.questions[1].id);
	await options(page).nth(first.answer).click();
	await expect(page.getByText('再連續答對 1 次就會移出').first()).toBeVisible();
	await page.getByRole('button', { name: '下一題' }).click();
	await expect(page.getByText('2 / 2')).toBeVisible();
	const second = await current(page);
	await options(page).nth(second.answer).click();
	await expect(page.getByText('連續答對 2 次，已移出待複習').first()).toBeVisible();
	await page.getByRole('button', { name: '完成這一輪' }).click();
	await expect(page.getByText('作答 2 題，答對 2 題，1 題移出待複習。')).toBeVisible();
	await expect(page.getByText('還有 1 題待複習')).toBeVisible();

	await page.getByRole('button', { name: '再複習一輪' }).click();
	await expect(page.getByText('1 / 1')).toBeVisible();
	expect((await current(page)).id).toBe(first.id);
	await options(page).nth(first.answer).click();
	await page.getByRole('button', { name: '完成這一輪' }).click();
	await expect(page.getByRole('heading', { name: '錯題都複習完了' })).toBeVisible();
	await expect(page.getByRole('link', { name: '前往練習模式' })).toBeVisible();
	// 移出後仍保留歷史。
	await expect.poll(async () => (await mistakes(page)).map((m) => m.mastered)).toEqual([1, 1]);
});

test('複習：再答錯會重新計算，中途離開也保留結果；每輪最多 20 題', async ({ page }) => {
	await seed(
		page,
		Array.from({ length: 23 }, (_, index) => ({
			index,
			correctStreak: index === 0 ? 1 : 0,
			wrongCount: index === 0 ? 5 : 1
		}))
	);
	await page.goto('/3/review');
	await expect(page.getByText('1 / 20')).toBeVisible();
	const first = await current(page);
	await options(page)
		.nth((first.answer + 1) % 4)
		.click();
	await expect(options(page).nth(first.answer)).toContainText('正確答案');
	await expect(page.getByText('再連續答對 2 次就會移出').first()).toBeVisible();
	await expect
		.poll(async () => (await mistakes(page)).find((m) => m.questionId === first.id))
		.toMatchObject({ wrongCount: 6, correctStreak: 0 });
	await page.goto('/3');
	await expect(page.getByText('待複習 23 題')).toBeVisible();
});

test('列表：依題組篩選、查看正解、移除與復原', async ({ page }) => {
	const operating = class3.questions.findIndex((q) => q.section === 'operating');
	const figure = class3.questions.findIndex((q) => 'figure' in q);
	await seed(page, [{ index: 0, wrongCount: 9 }, { index: operating }, { index: figure }]);
	await page.getByRole('link', { name: '錯題列表' }).click();
	await expect(page.getByText('答錯 9 次')).toBeVisible();
	const rows = page.locator('main button[aria-expanded]');
	await expect(rows).toHaveCount(3);
	await page.locator('label', { hasText: '通訊方法' }).click();
	const target = class3.questions[operating];
	const row = rows.filter({ hasText: target.text });
	await expect(rows.filter({ hasText: class3.questions[0].text })).toHaveCount(0);
	await row.click();
	await expect(page.getByRole('listitem').filter({ hasText: '正確答案' }).last()).toContainText(
		target.options[target.answer]
	);
	await page.getByRole('button', { name: '從錯題移除' }).click();
	await expect(row).toHaveCount(0);
	expect((await mistakes(page)).map((m) => m.questionId)).not.toContain(target.id);
	await page.getByRole('button', { name: '復原' }).click();
	await expect(row).toBeVisible();
	expect((await mistakes(page)).map((m) => m.questionId)).toContain(target.id);
	await page.reload();
	await expect(rows).toHaveCount(3);
	await rows.filter({ hasText: class3.questions[figure].text }).first().click();
	await page.getByRole('button', { name: /放大圖/ }).click();
	await expect(page.getByRole('dialog')).toBeInViewport({ ratio: 1 });
});

test('從練習結果進入錯題複習', async ({ page }) => {
	await page.goto('/3/practice');
	const first = await current(page);
	await options(page)
		.nth((first.answer + 1) % 4)
		.click();
	await page.getByRole('button', { name: '答題卡' }).click();
	await page.getByRole('button', { name: '結束並看結果' }).click();
	await page.getByRole('button', { name: '結束', exact: true }).click();
	await page.getByRole('link', { name: '複習錯題' }).click();
	await expect(page.getByText('1 / 1')).toBeVisible();
	expect((await current(page)).id).toBe(first.id);
});
