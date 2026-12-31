import { expect, it } from 'vitest';
import { manualInstall } from './install';

const webkit = 'AppleWebKit/605.1.15 (KHTML, like Gecko)';
const iphone = `Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) ${webkit}`;
const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';

it.each([
	['iPhone Safari', `${iphone} Version/18.5 Mobile/15E148 Safari/604.1`, 5, 'ios'],
	['iPhone Chrome', `${iphone} CriOS/140.0 Mobile/15E148 Safari/604.1`, 5, 'ios'],
	['iPhone LINE', `${iphone} Mobile/15E148 Safari Line/15.0.0`, 5, null],
	['iPad', `${mac} ${webkit} Version/18.5 Safari/605.1.15`, 5, 'ios'],
	['Mac Safari', `${mac} ${webkit} Version/18.5 Safari/605.1.15`, 0, 'mac-safari'],
	['舊版 Mac Safari', `${mac} ${webkit} Version/16.6 Safari/605.1.15`, 0, null],
	[
		'Mac Chrome',
		`${mac} AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36`,
		0,
		null
	],
	[
		'Android Chrome',
		'Mozilla/5.0 (Linux; Android 10; K) Chrome/140.0 Mobile Safari/537.36',
		5,
		null
	]
])('%s 的安裝方式', (_name, userAgent, touches, expected) => {
	expect(manualInstall(userAgent, touches)).toBe(expected);
});
