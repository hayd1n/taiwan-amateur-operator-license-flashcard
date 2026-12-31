import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const sheet = (page: Page) => page.getByRole('dialog');

test.describe('iPhone', () => {
	test.use({
		userAgent:
			'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
	});

	test('第一次開啟時說明安裝步驟與紀錄限制，之後不再出現', async ({ page }) => {
		await page.goto('/');
		await expect(sheet(page)).toBeVisible();
		await expect(sheet(page)).toContainText('加入主畫面');
		await expect(sheet(page)).toContainText('可能被 iOS 清除');
		await page.evaluate(() =>
			Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)))
		);
		expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
		await page.getByRole('button', { name: '知道了' }).click();
		await expect(sheet(page)).toHaveCount(0);
		await page.reload();
		await page.waitForTimeout(1500);
		await expect(sheet(page)).toHaveCount(0);
	});

	test('小螢幕不需捲動就能看到完整說明', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 568 });
		await page.goto('/');
		await expect(sheet(page)).toBeFocused();
		const note = page.getByText('可能被 iOS 清除');
		const footer = page.getByRole('button', { name: '知道了' });
		await expect
			.poll(async () => {
				const [a, b] = await Promise.all([note.boundingBox(), footer.boundingBox()]);
				return a && b ? a.y + a.height <= b.y : false;
			})
			.toBe(true);
	});

	test('作答時不打斷，回到選單頁才出現', async ({ page }) => {
		await page.goto('/3/free');
		await page.waitForTimeout(1500);
		await expect(sheet(page)).toHaveCount(0);
		await page.goto('/3');
		await expect(sheet(page)).toBeVisible();
	});

	test('已從主畫面開啟時不提示', async ({ page }) => {
		await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
		await page.goto('/');
		await page.waitForTimeout(1500);
		await expect(sheet(page)).toHaveCount(0);
	});
});

test('支援安裝事件的瀏覽器可直接安裝', async ({ page }) => {
	await page.goto('/');
	await page.waitForTimeout(1200);
	// 沒有安裝事件時不提示。
	await expect(sheet(page)).toHaveCount(0);
	await page.evaluate(() => {
		const event = new Event('beforeinstallprompt', { cancelable: true });
		Object.assign(event, {
			prompt: () => {
				document.body.dataset.prompted = String(event.defaultPrevented);
				return Promise.resolve();
			}
		});
		window.dispatchEvent(event);
	});
	await expect(sheet(page)).toBeVisible();
	await expect(sheet(page)).not.toContainText('iOS');
	await page.getByRole('button', { name: '安裝' }).click();
	await expect(sheet(page)).toHaveCount(0);
	await expect(page.locator('body')).toHaveAttribute('data-prompted', 'true');
});
