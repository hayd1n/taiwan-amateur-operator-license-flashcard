/**
 * 產生 README 的截圖與動態演示，輸出到 docs/images/。
 * 需要 ffmpeg；先執行 `pnpm build && pnpm preview`，再執行 `pnpm media`。
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium, type Browser, type Locator, type Page } from '@playwright/test';
import class3 from '../src/lib/data/class3.json' with { type: 'json' };

const ORIGIN = 'http://localhost:4173';
const OUT = path.resolve(import.meta.dirname, '../docs/images');
const VIEWPORT = { width: 390, height: 844 };
/** 演示的輸出寬度；README 以約 300px 顯示，高解析度螢幕仍清楚。 */
const DEMO_WIDTH = 480;
const DEMO_FPS = 25;
/** 自由模式最先出現的題目：一題附圖，一題純文字。 */
const FEATURED = ['3-system-075', '3-operating-043'];

type Scheme = 'light' | 'dark';
type Row = Record<string, unknown>;

const card = (page: Page) => page.locator('div:not([inert]) > article');
const options = (page: Page) => card(page).getByRole('group', { name: '選項' }).getByRole('button');

async function open(browser: Browser, colorScheme: Scheme, deviceScaleFactor: number) {
	const context = await browser.newContext({
		viewport: VIEWPORT,
		deviceScaleFactor,
		colorScheme,
		isMobile: true,
		hasTouch: true,
		locale: 'zh-TW',
		serviceWorkers: 'block'
	});
	// 固定亂數，讓每次產生的題目相同。
	await context.addInitScript(() => {
		let seed = 20260828;
		Math.random = () => {
			seed = (seed * 48271) % 2147483647;
			return seed / 2147483647;
		};
	});
	return context.newPage();
}

/** 取出一筆紀錄；有 changes 時合併寫回。 */
const record = (page: Page, table: string, key: number | [string, number], changes: Row = {}) =>
	page.evaluate(
		async ([table, key, changes]) => {
			const db = await new Promise<IDBDatabase>((resolve) => {
				const request = indexedDB.open('ham-license-trainer');
				request.onsuccess = () => resolve(request.result);
			});
			const row = await new Promise<Row>((resolve) => {
				const store = db.transaction(table, 'readwrite').objectStore(table);
				const request = store.get(key);
				request.onsuccess = () => {
					const next = { ...(request.result as Row), ...changes };
					store.put(next).onsuccess = () => resolve(next);
				};
			});
			db.close();
			return row;
		},
		[table, key, changes] as const
	);

/** 準備好自由模式的題序，以及一份只剩最後一題的練習（答對 31 題）。 */
async function prepare(page: Page) {
	await page.goto(`${ORIGIN}/3/free`);
	await card(page).waitFor();
	const { order } = (await record(page, 'freeSessions', 3)) as { order: string[] };
	await record(page, 'freeSessions', 3, {
		order: [...FEATURED, ...order.filter((id) => !FEATURED.includes(id))]
	});
	await page.goto(`${ORIGIN}/3/practice`);
	await card(page).waitFor();
	const paper = (await record(page, 'papers', ['practice', 3])) as {
		questions: { id: string; answer: number }[];
	};
	const last = paper.questions.length - 1;
	await record(page, 'papers', ['practice', 3], {
		cursor: last,
		answers: Object.fromEntries(
			paper.questions
				.slice(0, last)
				.map((q, i) => [q.id, i % 9 === 4 ? (q.answer + 1) % 4 : q.answer])
		)
	});
	return paper.questions[last].answer;
}

const answerOf = (id: string) => class3.questions.find((q) => q.id === id)!.answer;

async function screenshots(browser: Browser, scheme: Scheme) {
	const page = await open(browser, scheme, 2);
	const lastAnswer = await prepare(page);
	const shoot = async (name: string) => {
		await page.waitForTimeout(1500);
		await page.screenshot({ path: path.join(OUT, `${name}-${scheme}.png`) });
	};
	await page.goto(`${ORIGIN}/3/free`);
	await options(page)
		.nth((answerOf(FEATURED[0]) + 1) % 4)
		.click();
	await shoot('question');

	// 模式頁顯示練習到一半的進度。
	const { order } = (await record(page, 'freeSessions', 3)) as { order: string[] };
	await record(page, 'freeSessions', 3, {
		cursor: 214,
		answers: Object.fromEntries(
			order.slice(0, 214).map((id, i) => [id, (answerOf(id) + (i % 8 === 3 ? 1 : 0)) % 4])
		)
	});
	await page.goto(`${ORIGIN}/3`);
	await shoot('modes');

	await page.goto(`${ORIGIN}/3/exam`);
	await page.getByRole('button', { name: '開始計時' }).click();
	await card(page).waitFor();
	const exam = (await record(page, 'papers', ['exam', 3])) as { questions: { id: string }[] };
	await record(page, 'papers', ['exam', 3], {
		cursor: 22,
		flagged: [exam.questions[8].id, exam.questions[17].id],
		answers: Object.fromEntries(
			exam.questions.slice(0, 22).flatMap((q, i) => (i === 8 ? [] : [[q.id, 0]]))
		)
	});
	await page.reload();
	await page.getByRole('button', { name: '答題卡', exact: true }).click();
	await shoot('exam');

	await page.goto(`${ORIGIN}/3/practice`);
	await options(page).nth(lastAnswer).click();
	await page.getByRole('button', { name: '查看結果' }).click();
	await shoot('result');
	await page.context().close();
}

/** 顯示觸控位置，讓觀看者知道點了哪裡。 */
async function tap(page: Page, target: Locator) {
	const box = (await target.boundingBox())!;
	const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
	await page.evaluate(
		([x, y]) => {
			const dot = document.createElement('div');
			dot.setAttribute('popover', 'manual');
			dot.style.cssText = `position:fixed;inset:auto;left:${x - 22}px;top:${y - 22}px;width:44px;height:44px;margin:0;padding:0;border:0;border-radius:50%;background:rgb(120 130 150 / .45);pointer-events:none`;
			document.body.append(dot);
			dot.showPopover();
			dot.animate(
				[
					{ opacity: 0, transform: 'scale(1.5)' },
					{ opacity: 1, transform: 'scale(1)', offset: 0.35 },
					{ opacity: 1, transform: 'scale(1)', offset: 0.55 },
					{ opacity: 0, transform: 'scale(1.25)' }
				],
				{ duration: 600, easing: 'ease-out' }
			).onfinish = () => dot.remove();
		},
		[x, y]
	);
	await page.waitForTimeout(260);
	await page.touchscreen.tap(x, y);
}

async function demo(browser: Browser, scheme: Scheme) {
	const page = await open(browser, scheme, 2);
	const lastAnswer = await prepare(page);
	await page.goto(ORIGIN);
	await page.waitForTimeout(1000);

	const frames: { time: number; data: string }[] = [];
	const cdp = await page.context().newCDPSession(page);
	cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
		frames.push({ time: metadata.timestamp!, data });
		void cdp.send('Page.screencastFrameAck', { sessionId });
	});
	await cdp.send('Page.startScreencast', { format: 'png', maxWidth: 780, maxHeight: 1688 });

	const pause = (ms: number) => page.waitForTimeout(ms);
	await pause(700);
	await tap(page, page.getByRole('link', { name: /三等/ }).first());
	await pause(1100);
	await tap(page, page.getByRole('link', { name: '開始練習' }));
	await pause(1300);
	await tap(page, options(page).nth((answerOf(FEATURED[0]) + 1) % 4));
	await pause(1700);
	await tap(page, page.getByRole('button', { name: '下一題' }));
	await pause(1100);
	await tap(page, options(page).nth(answerOf(FEATURED[1])));
	await pause(1300);
	await tap(page, page.getByRole('link', { name: /回到/ }));
	await pause(1000);
	await tap(page, page.getByRole('link', { name: '繼續上次' }).last());
	await pause(1000);
	await tap(page, page.getByRole('button', { name: '答題卡', exact: true }));
	await pause(1500);
	await tap(page, page.getByRole('button', { name: '關閉答題卡' }));
	await pause(700);
	await tap(page, options(page).nth(lastAnswer));
	await pause(1000);
	await tap(page, page.getByRole('button', { name: '查看結果' }));
	await pause(3000);
	const end = Date.now() / 1000;
	await cdp.send('Page.stopScreencast');
	await page.context().close();

	const dir = mkdtempSync(path.join(tmpdir(), 'readme-media-'));
	try {
		const lines = frames.flatMap(({ data, time }, i) => {
			const file = `${String(i).padStart(5, '0')}.png`;
			writeFileSync(path.join(dir, file), Buffer.from(data, 'base64'));
			return [`file ${file}`, `duration ${((frames[i + 1]?.time ?? end) - time).toFixed(4)}`];
		});
		writeFileSync(path.join(dir, 'frames.txt'), lines.join('\n'));
		// 先統一影格率再移除重複影格；共用一組 256 色調色盤以縮小檔案。
		execFileSync('ffmpeg', [
			...['-y', '-loglevel', 'error', '-f', 'concat', '-i', path.join(dir, 'frames.txt')],
			'-filter_complex',
			`fps=${DEMO_FPS},scale=${DEMO_WIDTH}:-2:flags=lanczos,mpdecimate=hi=1:lo=1:frac=0,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`,
			...['-fps_mode', 'vfr', '-plays', '0', '-final_delay', '5/2', '-pred', 'mixed', '-f', 'apng'],
			path.join(OUT, `demo-${scheme}.png`)
		]);
	} finally {
		rmSync(dir, { recursive: true });
	}
	console.log(`demo-${scheme}：${frames.length} 個影格`);
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
	await Promise.all(
		(['light', 'dark'] as const).map(async (scheme) => {
			await screenshots(browser, scheme);
			await demo(browser, scheme);
		})
	);
} finally {
	await browser.close();
}
