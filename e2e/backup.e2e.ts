import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const card = (page: Page) => page.locator('div:not([inert]) > article');

const savedAnswers = (page: Page) =>
	page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve) => {
			const request = indexedDB.open('ham-license-trainer');
			request.onsuccess = () => resolve(request.result);
		});
		const session = await new Promise<{ answers: object }>((resolve) => {
			const request = db.transaction('freeSessions').objectStore('freeSessions').get(3);
			request.onsuccess = () => resolve(request.result as { answers: object });
		});
		db.close();
		return Object.keys(session.answers).length;
	});

/** 自由模式作答一題後，前往設定頁。 */
async function answerOne(page: Page) {
	await page.goto('/3/free');
	await card(page).getByRole('group', { name: '選項' }).getByRole('button').first().click();
	await expect(card(page).getByText(/答對了|你的選擇/)).toBeVisible();
	// 寫入約需數毫秒，換頁前先等它完成。
	await expect.poll(() => savedAnswers(page)).toBe(1);
	await page.goto('/settings');
	await expect(page.getByText('自由模式 1 題')).toBeVisible();
}

async function exportBackup(page: Page) {
	// 手機版使用分享選單；測試環境改走一般下載。
	await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: () => false }));
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: '匯出備份' }).click();
	const file = await download;
	await expect(page.getByText('備份已匯出。')).toBeVisible();
	return { name: file.suggestedFilename(), path: await file.path() };
}

test('匯出、清除、匯入後恢復原本進度', async ({ page }) => {
	await answerOne(page);
	const backup = await exportBackup(page);
	expect(backup.name).toMatch(/^無線電閃卡備份-\d{4}-\d{2}-\d{2}\.json$/);

	await page.getByRole('button', { name: '清除作答紀錄' }).click();
	await page.getByRole('button', { name: '取消' }).click();
	await expect(page.getByText('自由模式 1 題')).toBeVisible();
	await page.getByRole('button', { name: '清除作答紀錄' }).click();
	await page.getByRole('button', { name: '清除', exact: true }).click();
	await expect(page.getByText('作答紀錄已清除。')).toBeVisible();
	await expect(page.getByText('還沒有作答紀錄')).toBeVisible();
	await expect(page.getByRole('button', { name: '匯出備份' })).toBeDisabled();

	await page.getByLabel('選擇備份檔').setInputFiles(backup.path);
	const dialog = page.getByRole('alertdialog');
	await expect(dialog).toContainText('自由模式 1 題');
	await expect(dialog).toContainText('還原這份備份？');
	await dialog.getByRole('button', { name: '還原備份' }).click();
	await expect(page.getByText('備份已還原。')).toBeVisible();
	await page.goto('/');
	await expect(page.getByText('1 / 570')).toBeVisible();
	await page.getByRole('link', { name: '繼續三等自由模式' }).click();
	await expect(card(page)).toBeVisible();
});

test('匯入前提醒會取代現有紀錄；取消後可再選同一個檔案', async ({ page }) => {
	await answerOne(page);
	const { path } = await exportBackup(page);
	const dialog = page.getByRole('alertdialog');
	for (let i = 0; i < 2; i++) {
		await page.getByLabel('選擇備份檔').setInputFiles(path);
		await expect(dialog).toContainText('以備份取代目前的紀錄？');
		await dialog.getByRole('button', { name: '取消' }).click();
		await expect(dialog).toHaveCount(0);
	}
});

test('無效或較新的備份會說明原因，且不影響現有紀錄', async ({ page }) => {
	await answerOne(page);
	const { path } = await exportBackup(page);
	const data = JSON.parse(await readFile(path, 'utf8')) as object;
	const choose = (content: string) =>
		page.getByLabel('選擇備份檔').setInputFiles({
			name: 'backup.json',
			mimeType: 'application/json',
			buffer: Buffer.from(content)
		});
	await choose('{"hello":1}');
	await expect(page.getByText('這不是有效的備份檔')).toBeVisible();
	await choose(JSON.stringify({ ...data, version: 99 }));
	await expect(page.getByText('備份來自較新的版本')).toBeVisible();
	await expect(page.getByRole('alertdialog')).toHaveCount(0);
	await expect(page.getByText('自由模式 1 題')).toBeVisible();
});

test('觸控裝置以分享選單匯出，取消時不顯示成功', async ({ page, isMobile }) => {
	test.skip(!isMobile, '只適用觸控裝置');
	await answerOne(page);
	await page.evaluate(() => {
		const shared: string[] = [];
		Object.assign(window, { shared });
		Object.defineProperty(navigator, 'canShare', { value: () => true });
		Object.defineProperty(navigator, 'share', {
			value: ({ files }: { files: File[] }) => {
				shared.push(files[0].name);
				return shared.length === 1
					? Promise.reject(new DOMException('', 'AbortError'))
					: Promise.resolve();
			}
		});
	});
	const button = page.getByRole('button', { name: '匯出備份' });
	const shares = () =>
		page.evaluate(() => (window as unknown as { shared: string[] }).shared.length);
	await button.click();
	await expect.poll(shares).toBe(1);
	await expect(page.getByText('備份已匯出。')).toHaveCount(0);
	await button.click();
	await expect(page.getByText('備份已匯出。')).toBeVisible();
	expect(await shares()).toBe(2);
});

test('只用鍵盤操作時，焦點會留在原本的按鈕', async ({ page }) => {
	await answerOne(page);
	await exportBackup(page);
	const exporting = page.getByRole('button', { name: '匯出備份' });
	await exporting.press('Enter');
	await expect(exporting).toBeFocused();
	const clearing = page.getByRole('button', { name: '清除作答紀錄' });
	await clearing.press('Enter');
	await expect(page.locator('[role=alertdialog]:focus-within')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('alertdialog')).toHaveCount(0);
	await expect(clearing).toBeFocused();
});
