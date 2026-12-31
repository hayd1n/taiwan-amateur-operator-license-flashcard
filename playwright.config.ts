import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	testDir: 'e2e',
	testMatch: '**/*.e2e.ts',
	fullyParallel: true,
	workers: 3,
	timeout: 20_000,
	use: { baseURL: 'http://localhost:4173', channel: 'chrome', trace: 'retain-on-failure' },
	projects: [
		{ name: 'mobile', use: { ...devices['Pixel 7'], channel: 'chrome' } },
		{ name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } }
	],
	webServer: {
		command: 'pnpm run build && pnpm run preview',
		port: 4173,
		reuseExistingServer: true
	}
});
