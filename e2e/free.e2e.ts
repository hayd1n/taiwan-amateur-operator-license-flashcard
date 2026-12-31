import { expect, test, type Page } from '@playwright/test';
import class3 from '../src/lib/data/class3.json' with { type: 'json' };

const byText = new Map(class3.questions.map((q) => [q.text + q.options.join(), q]));

/** 只看目前題目；離場中的舊卡片帶有 inert。 */
const card = (page: Page) => page.locator('div:not([inert]) > article');
const options = (page: Page) => card(page).getByRole('group', { name: '選項' }).getByRole('button');

async function current(page: Page) {
	await expect(card(page)).toHaveCount(1);
	const text = await card(page).getByRole('heading').innerText();
	const labels = await options(page).locator('span.flex-1').allInnerTexts();
	const question = byText.get(text + labels.join());
	if (!question) throw new Error(`題庫中找不到：${text}`);
	return question;
}

/** 資料庫中已儲存的作答數；寫入約需數毫秒，重新載入前先等它完成。 */
const savedAnswers = (page: Page) =>
	page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve) => {
			const request = indexedDB.open('ham-license-trainer');
			request.onsuccess = () => resolve(request.result);
		});
		const count = await new Promise<number>((resolve) => {
			const request = db.transaction('freeSessions').objectStore('freeSessions').get(3);
			request.onsuccess = () =>
				resolve(Object.keys((request.result as { answers: object }).answers).length);
		});
		db.close();
		return count;
	});

async function start(page: Page) {
	await page.goto('/3');
	await page.getByRole('link', { name: '開始練習' }).click();
	await expect(card(page)).toBeVisible();
}

test('答錯立即顯示正解；重新載入後題目、位置與答案不變', async ({ page }) => {
	await start(page);
	const first = await current(page);
	await options(page)
		.nth((first.answer + 1) % 4)
		.click();
	await expect(options(page).nth(first.answer)).toContainText('正確答案');
	await expect(options(page).nth((first.answer + 1) % 4)).toContainText('你的選擇');

	await page.getByRole('button', { name: '下一題' }).click();
	const second = await current(page);
	expect(second.id).not.toBe(first.id);
	await options(page).nth(second.answer).click();
	await expect(options(page).nth(second.answer)).toContainText('答對了');
	await expect.poll(() => savedAnswers(page)).toBe(2);

	await page.reload();
	await expect(card(page)).toBeVisible();
	expect((await current(page)).id).toBe(second.id);
	await expect(options(page).nth(second.answer)).toContainText('答對了');
	await page.getByRole('button', { name: '上一題' }).click();
	await expect.poll(async () => (await current(page)).id).toBe(first.id);
	await expect(options(page).nth(first.answer)).toContainText('正確答案');

	await page.goto('/3');
	await expect(page.getByText('2 / 570')).toBeVisible();
	await expect(page.getByText('答對率 50%')).toBeVisible();
	await expect(page.getByText('待複習 1 題')).toBeVisible();
	await page.goto('/');
	await expect(page.getByRole('link', { name: '繼續三等自由模式' })).toBeVisible();
});

test('動畫播放中連續作答與換題不漏不錯位', async ({ page }) => {
	await start(page);
	for (let i = 0; i < 25; i++) {
		await page.keyboard.press('1');
		await page.keyboard.press('ArrowRight');
	}
	await expect(page.getByText('26 / 570')).toBeVisible();
	await expect(page.locator('article')).toHaveCount(1);
	await expect(page.getByRole('progressbar', { name: '已作答題數' })).toHaveAttribute(
		'aria-valuenow',
		'25'
	);
	await expect.poll(() => savedAnswers(page)).toBe(25);
	await page.reload();
	await expect(page.getByText('26 / 570')).toBeVisible();
	await expect(page.getByRole('progressbar', { name: '已作答題數' })).toHaveAttribute(
		'aria-valuenow',
		'25'
	);
});

test('離線可重新載入並練習三個等級', async ({ page, context }) => {
	await page.goto('/');
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready;
	});
	await page.reload();
	await expect
		.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
		.toBe(true);
	await context.setOffline(true);
	for (const level of [1, 2, 3]) {
		await page.goto(`/${level}/free`);
		await expect(card(page)).toBeVisible();
		await page.goto(`/${level}/practice`);
		await expect(card(page)).toBeVisible();
		await page.goto(`/${level}/exam`);
		await page.getByRole('button', { name: '開始計時' }).click();
		await expect(card(page)).toBeVisible();
		for (const path of ['review', 'mistakes']) {
			await page.goto(`/${level}/${path}`);
			await expect(page.getByRole('heading', { name: '沒有待複習的錯題' })).toBeVisible();
		}
	}
	const missing = await page.evaluate(async () => {
		const names = 'E5-2 E6-2 E6-3 E6-5 E7-1 E7-2 E7-3 E7-4 E9-1 E9-2 E9-3 G7-1 T-1 T-2 T-3';
		const results = await Promise.all(
			names.split(' ').map((n) =>
				fetch(`/figures/${n}.png`).then(
					(r) => (r.ok ? '' : n),
					() => n
				)
			)
		);
		return results.filter(Boolean);
	});
	expect(missing).toEqual([]);
	await page.goto('/settings');
	await expect(page.getByRole('heading', { name: '設定' })).toBeVisible();
});

test('主題跟隨系統並可固定，載入時不閃爍', async ({ page }) => {
	const html = page.locator('html');
	await page.emulateMedia({ colorScheme: 'dark' });
	// 在頁面程式載入前就必須已是深色。
	await page.addInitScript(() => {
		document.addEventListener('DOMContentLoaded', () => {
			(window as unknown as { early: string }).early = document.documentElement.className;
		});
	});
	await page.goto('/settings');
	expect(await page.evaluate(() => (window as unknown as { early: string }).early)).toContain(
		'dark'
	);
	await page.emulateMedia({ colorScheme: 'light' });
	await expect(html).not.toHaveClass(/dark/);
	await page.getByText('深色').click();
	await expect(html).toHaveClass(/dark/);
	await page.reload();
	await expect(html).toHaveClass(/dark/);
});

test('完成一輪後顯示結果，可重新洗牌', async ({ page }) => {
	await start(page);
	const answers = Object.fromEntries(class3.questions.map((q) => [q.id, q.answer]));
	await page.evaluate(async (all) => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open('ham-license-trainer');
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(new Error('open failed'));
		});
		await new Promise((resolve) => {
			const store = db.transaction('freeSessions', 'readwrite').objectStore('freeSessions');
			store.get(3).onsuccess = (event) => {
				const session = (event.target as IDBRequest<{ order: string[]; [key: string]: unknown }>)
					.result;
				const last = session.order.at(-1)!;
				const rest = { ...all };
				delete rest[last];
				store.put({ ...session, answers: rest, cursor: session.order.length - 1 }).onsuccess =
					resolve;
			};
		});
		db.close();
	}, answers);
	await page.reload();
	await expect(page.getByText('570 / 570')).toBeVisible();
	const last = await current(page);
	await options(page)
		.nth((last.answer + 1) % 4)
		.click();
	await page.getByRole('button', { name: '下一題' }).click();
	await expect(page.getByText('570 題中答對 569 題')).toBeVisible();
	await page.getByRole('button', { name: /重新洗牌/ }).click();
	await expect(page.getByText('1 / 570')).toBeVisible();
	await expect(page.getByRole('progressbar', { name: '已作答題數' })).toHaveAttribute(
		'aria-valuenow',
		'0'
	);
});

test('左右滑動換題，不會誤觸選項', async ({ page, isMobile }) => {
	test.skip(!isMobile, '僅限觸控');
	await start(page);
	const cdp = await page.context().newCDPSession(page);
	const swipe = async (from: number, to: number) => {
		const y = (await options(page).first().boundingBox())!.y + 20;
		const touch = (type: string, x?: number) =>
			cdp.send('Input.dispatchTouchEvent', {
				type: type as 'touchStart',
				touchPoints: x === undefined ? [] : [{ x, y }]
			});
		await touch('touchStart', from);
		for (let i = 1; i <= 6; i++) await touch('touchMove', from + ((to - from) * i) / 6);
		await touch('touchEnd');
	};
	await swipe(330, 120);
	await expect(page.getByText('2 / 570')).toBeVisible();
	await swipe(80, 300);
	await expect(page.getByText('1 / 570')).toBeVisible();
	await expect(page.getByRole('progressbar', { name: '已作答題數' })).toHaveAttribute(
		'aria-valuenow',
		'0'
	);
});

test('手機上不能雙指放大，但仍可捲動', async ({ page, isMobile }) => {
	test.skip(!isMobile, '僅限觸控');
	await page.setViewportSize({ width: 390, height: 500 });
	const cdp = await page.context().newCDPSession(page);
	const pinch = () =>
		cdp.send('Input.synthesizePinchGesture', {
			x: 195,
			y: 250,
			scaleFactor: 2,
			gestureSourceType: 'touch'
		});
	const scale = () => page.evaluate(() => window.visualViewport!.scale);
	for (const path of ['/', '/3/free', '/settings']) {
		await page.goto(path);
		await expect(page.locator('main, article').first()).toBeVisible();
		await pinch();
		expect(await scale(), path).toBe(1);
	}
	await cdp.send('Input.synthesizeScrollGesture', {
		x: 195,
		y: 400,
		yDistance: -200,
		gestureSourceType: 'touch'
	});
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);

	// 確認測試手勢本身有效：解除限制後就能放大。
	await page.addStyleTag({ content: 'html { touch-action: auto !important; }' });
	await pinch();
	expect(await scale()).toBeGreaterThan(1);
});

test('可放大題目圖片，放大時按數字鍵不會作答；減少動態效果仍可換題', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await start(page);
	const withFigure = class3.questions.filter((q) => 'figure' in q).map((q) => q.id);
	await page.evaluate(async (ids) => {
		const db = await new Promise<IDBDatabase>((resolve) => {
			const request = indexedDB.open('ham-license-trainer');
			request.onsuccess = () => resolve(request.result);
		});
		await new Promise((resolve) => {
			const store = db.transaction('freeSessions', 'readwrite').objectStore('freeSessions');
			store.get(3).onsuccess = (event) => {
				const session = (event.target as IDBRequest<{ order: string[] }>).result;
				const order = [...ids, ...session.order.filter((id) => !ids.includes(id))];
				store.put({ ...session, order, cursor: 0 }).onsuccess = resolve;
			};
		});
		db.close();
	}, withFigure);
	await page.reload();
	await page.getByRole('button', { name: /放大圖/ }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog).toBeVisible();
	await page.keyboard.press('1');
	await dialog.getByRole('button', { name: '關閉' }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByRole('button', { name: '先跳過' })).toBeVisible();
	await page.keyboard.press('1');
	await page.getByRole('button', { name: '下一題' }).click();
	await expect(page.getByText('2 / 570')).toBeVisible();
	await expect(card(page)).toHaveCount(1);
});

test('第一次就直接開啟內頁，也能離線使用', async ({ page, context }) => {
	await page.goto('/3/exam');
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready;
	});
	await context.setOffline(true);
	await page.goto('/1/practice');
	await expect(card(page)).toBeVisible();
});

test('符合 Chrome 的安裝條件', async ({ page }) => {
	await page.goto('/3');
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready;
	});
	const cdp = await page.context().newCDPSession(page);
	const manifest = await cdp.send('Page.getAppManifest');
	expect(manifest.url).toMatch(/\/manifest\.webmanifest$/);
	expect(manifest.errors).toEqual([]);
	const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
	// 測試使用無痕環境，Chrome 固定回報這一項。
	expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== 'in-incognito')).toEqual(
		[]
	);
});
