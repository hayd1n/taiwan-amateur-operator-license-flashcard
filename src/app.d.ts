import 'vite-plugin-pwa/svelte';
import type { InstallPromptEvent } from '#lib/install.js';

declare global {
	interface Window {
		/** 由 app.html 攔下，使用一次後清除。 */
		installPromptEvent?: InstallPromptEvent;
	}
	namespace App {
		interface PageState {
			/** 正在從結果頁回看題目；以瀏覽器的上一頁返回結果。 */
			reviewing?: boolean;
		}
	}
}

export {};
