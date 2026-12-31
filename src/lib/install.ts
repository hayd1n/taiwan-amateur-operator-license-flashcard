/** Chromium 提供的安裝事件；TypeScript 尚未內建型別。 */
export interface InstallPromptEvent extends Event {
	prompt(): Promise<void>;
	readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type ManualInstall = 'ios' | 'mac-safari';

/**
 * 沒有安裝事件、須由使用者手動加入的瀏覽器。
 * LINE 等 App 內建的瀏覽器無法安裝，因此不提示。
 */
export function manualInstall(userAgent: string, maxTouchPoints: number): ManualInstall | null {
	if (/\bLine\/|FBAN|FBAV|Instagram|MicroMessenger/.test(userAgent)) return null;
	const mac = userAgent.includes('Macintosh');
	// iPadOS 預設使用 Mac 的 user agent，以觸控點數分辨。
	if (/iPhone|iPad|iPod/.test(userAgent) || (mac && maxTouchPoints > 1)) return 'ios';
	// macOS 的 Safari 17 起支援「加入 Dock」。
	const safari = /Version\/(\d+)\S* Safari\//.exec(userAgent);
	return mac && safari && Number(safari[1]) >= 17 ? 'mac-safari' : null;
}

export function isInstalled(): boolean {
	return (
		matchMedia('(display-mode: standalone)').matches ||
		(navigator as { standalone?: boolean }).standalone === true
	);
}
