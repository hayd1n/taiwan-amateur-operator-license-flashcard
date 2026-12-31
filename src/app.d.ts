import 'vite-plugin-pwa/svelte';

declare global {
	namespace App {
		interface PageState {
			/** 正在從結果頁回看題目；以瀏覽器的上一頁返回結果。 */
			reviewing?: boolean;
		}
	}
}

export {};
