/**
 * 儲存檔案。iOS 的主畫面 App 無法可靠下載，因此觸控裝置優先使用系統的分享選單，
 * 不支援時改為一般下載。使用者取消分享時回傳 false。
 */
export async function saveFile(content: string, name: string): Promise<boolean> {
	const file = new File([content], name, { type: 'application/json' });
	if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
		try {
			await navigator.share({ files: [file] });
			return true;
		} catch (error) {
			if (error instanceof DOMException && error.name === 'AbortError') return false;
		}
	}
	const url = URL.createObjectURL(file);
	const link = document.createElement('a');
	link.href = url;
	link.download = name;
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 60_000);
	return true;
}
