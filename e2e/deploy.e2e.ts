import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

/** 預覽伺服器會自行產生錯誤頁，因此模擬 Cloudflare Workers：不存在的網址回應 404.html。 */
for (const path of ['/nope', '/9', '/3/nope'])
	test(`404.html 在 ${path} 顯示找不到頁面，並能回首頁`, async ({ page }) => {
		const errors: Error[] = [];
		page.on('pageerror', (error) => errors.push(error));
		const body = await readFile('build/404.html', 'utf8');
		await page.route(`**${path}`, (route) =>
			route.fulfill({ status: 404, contentType: 'text/html; charset=utf-8', body })
		);
		const response = await page.goto(path);
		expect(response?.status()).toBe(404);
		await expect(page.getByRole('heading', { name: '找不到這個頁面' })).toBeVisible();
		await expect(page).toHaveTitle('找不到這個頁面｜臺灣業餘無線電閃卡');
		await page.getByRole('link', { name: '回到首頁' }).click();
		await expect(page).toHaveURL('/');
		await expect(page.getByRole('link', { name: /三等/ })).toBeVisible();
		expect(errors).toEqual([]);
	});

test('快取規則只涵蓋檔名含雜湊的檔案', async ({ page }) => {
	const headers = await readFile('build/_headers', 'utf8');
	const rules = headers.split('\n').filter((line) => line.startsWith('/'));
	expect(rules).toEqual(['/_app/immutable/*']);
	expect(headers).toContain('  Cache-Control: public, max-age=31536000, immutable');

	const scripts: string[] = [];
	page.on('request', (request) => {
		if (['script', 'stylesheet'].includes(request.resourceType()))
			scripts.push(new URL(request.url()).pathname);
	});
	await page.goto('/3');
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready;
	});
	const assets = scripts.filter((path) => path !== '/sw.js' && !path.startsWith('/workbox-'));
	expect(assets.length).toBeGreaterThan(0);
	for (const path of assets) expect(path).toMatch(/^\/_app\/immutable\/.+/);
});

test('設定頁顯示題庫版本、專案網址與作者', async ({ page }) => {
	await page.goto('/settings');
	await expect(page.getByText('民國 115 年 8 月四版')).toBeVisible();
	await expect(page.getByRole('listitem').filter({ hasText: '三等' })).toContainText(
		/570 題\s*115 年 9 月 3 日修正/
	);
	const repo = 'https://github.com/hayd1n/taiwan-amateur-operator-license-flashcard';
	await expect(page.getByRole('link', { name: repo.slice(19) })).toHaveAttribute('href', repo);
	await expect(page.getByText(/Made with ♥\uFE0E? by Hayden/)).toBeVisible();
	await expect(page.getByRole('link', { name: 'Hayden', exact: true })).toHaveAttribute(
		'href',
		'https://github.com/hayd1n'
	);
});
