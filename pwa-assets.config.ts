import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

const background = '#2f5fc4';

export default defineConfig({
	preset: {
		...minimal2023Preset,
		maskable: { ...minimal2023Preset.maskable, padding: 0.1, resizeOptions: { background } },
		apple: { ...minimal2023Preset.apple, padding: 0, resizeOptions: { background } }
	},
	images: ['static/icon.svg']
});
