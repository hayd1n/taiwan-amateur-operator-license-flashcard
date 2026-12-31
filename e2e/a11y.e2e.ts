import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const card = (page: Page) => page.locator('div:not([inert]) > article');

async function scan(page: Page, name: string) {
	// 等進場動畫結束，否則半透明的文字會被誤判為對比不足。
	await page.evaluate(() =>
		Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)))
	);
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
		.analyze();
	expect
		.soft(
			violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.html.slice(0, 160)) })),
			name
		)
		.toEqual([]);
}

for (const colorScheme of ['light', 'dark'] as const)
	test(`各畫面通過 WCAG 2.2 AA 自動檢查（${colorScheme}）`, async ({ page }) => {
		test.setTimeout(60_000);
		await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
		const first = card(page).getByRole('group', { name: '選項' }).getByRole('button').first();

		await page.goto('/');
		await expect(page.getByText('570 題')).toBeVisible();
		await scan(page, '首頁');

		await page.goto('/3/free');
		await expect(first).toBeVisible();
		await scan(page, '自由模式');
		// 作答到出現一題答錯，兩種回饋都檢查。
		for (let i = 0; i < 20; i++) {
			await first.click();
			const wrong = card(page).getByText('你的選擇');
			await expect(wrong.or(card(page).getByText('答對了'))).toBeVisible();
			if (await wrong.isVisible()) break;
			await page.getByRole('button', { name: '下一題' }).click();
			await expect(card(page)).toHaveCount(1);
		}
		await scan(page, '作答回饋');

		await page.goto('/3/exam');
		await page.getByRole('button', { name: '開始計時' }).click();
		await first.click();
		await scan(page, '模擬作答');
		await page.getByRole('button', { name: '答題卡' }).click();
		await expect(page.getByRole('dialog')).toBeVisible();
		await scan(page, '答題卡');
		await page.keyboard.press('Escape');

		await page.goto('/3/mistakes');
		await expect(page.getByRole('heading', { name: '錯題列表' })).toBeVisible();
		await scan(page, '錯題列表');
		await page.goto('/3');
		await expect(page.getByText('待複習 1 題')).toBeVisible();
		await scan(page, '等級頁');
		await page.goto('/2/review');
		await expect(page.getByRole('heading', { name: '沒有待複習的錯題' })).toBeVisible();
		await scan(page, '沒有錯題');

		await page.goto('/settings');
		await expect(page.getByText(/自由模式 \d+ 題/)).toBeVisible();
		await scan(page, '設定');
		await page.getByRole('button', { name: '清除作答紀錄' }).click();
		await expect(page.getByRole('alertdialog')).toBeVisible();
		await scan(page, '確認清除');
	});
