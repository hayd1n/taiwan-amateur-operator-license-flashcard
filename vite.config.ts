import { defineConfig } from 'vitest/config';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-static';
import { withPwa } from '@vite-pwa/sveltekit';

export default defineConfig({
	plugins: [
		tailwindcss(),
		withPwa(
			{
				compilerOptions: {
					// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
					runes: ({ filename }) =>
						filename.split(/[/\\]/).includes('node_modules') ? undefined : true
				},
				// Cloudflare Pages 以 404.html 回應不存在的網址；沒有這個檔案時會改回傳首頁與 200。
				adapter: adapter({ fallback: '404.html' }),
				paths: {
					base: (process.env.BASE_PATH ?? '') as '' | `/${string}`,
					// 相對路徑會讓內頁向錯誤的位置註冊 service worker。
					relative: false
				}
			},
			{
				registerType: 'prompt',
				manifest: {
					name: '業餘無線電練習',
					short_name: '無線電練習',
					description: '臺灣業餘無線電人員資格測試題庫練習，可離線使用。',
					lang: 'zh-Hant-TW',
					display: 'standalone',
					background_color: '#f9fafc',
					theme_color: '#f9fafc',
					icons: [
						{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
						{ src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
						{
							src: 'maskable-icon-512x512.png',
							sizes: '512x512',
							type: 'image/png',
							purpose: 'maskable'
						}
					]
				},
				generateSW: {
					// 題庫、圖片與所有頁面都預先快取，首次載入後即可完全離線。
					globPatterns: ['client/**/*.{js,css,svg,png,webmanifest}', 'prerendered/**/*.html']
				}
			}
		)
	],
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
