<script lang="ts">
	import Download from '@lucide/svelte/icons/download';
	import Upload from '@lucide/svelte/icons/upload';
	import { onMount } from 'svelte';
	import { loadBank } from '#lib/data/banks.js';
	import { clearRecords, readRecords, restoreRecords } from '#lib/db/backup.js';
	import {
		BackupError,
		backupFileName,
		countRecords,
		parseBackup,
		serializeBackup,
		type Backup,
		type RecordCounts
	} from '#lib/domain/backup.js';
	import { saveFile } from '#lib/save-file.js';
	import * as AlertDialog from './ui/alert-dialog/index.js';
	import { Button } from './ui/button/index.js';

	/** 正常備份約 1 MB 以內；避免誤選大型檔案時卡住畫面。 */
	const MAX_FILE_SIZE = 10 * 1024 * 1024;

	let counts = $state.raw<RecordCounts | null>(null);
	/** 不用來停用按鈕，否則操作期間會失去鍵盤焦點。 */
	let busy = false;
	let message = $state.raw<{ text: string; failed: boolean } | null>(null);
	let input = $state<HTMLInputElement>();
	let backup = $state.raw<Backup | null>(null);
	let confirming = $state(false);
	let action = $state<'restore' | 'clear'>('clear');

	const describe = (c: RecordCounts) =>
		c.empty
			? '還沒有作答紀錄'
			: `自由模式 ${c.freeAnswers} 題・試卷 ${c.papers} 份・錯題 ${c.mistakes} 題`;
	const dateFormat = new Intl.DateTimeFormat('zh-TW', { dateStyle: 'long' });

	const refresh = async () => (counts = countRecords(await readRecords()));

	onMount(() => {
		void run('無法讀取紀錄，請確認瀏覽器允許儲存資料。', refresh);
	});

	/** 執行一項操作；失敗時顯示原因，並避免重複觸發。 */
	async function run(failure: string, task: () => Promise<unknown>) {
		if (busy) return;
		busy = true;
		message = null;
		try {
			await task();
		} catch (error) {
			message = {
				text: error instanceof BackupError ? REASONS[error.reason] : failure,
				failed: true
			};
		} finally {
			busy = false;
		}
	}

	const REASONS = {
		invalid: '這不是有效的備份檔。',
		newer: '備份來自較新的版本，請先更新。'
	};

	const exportBackup = () =>
		run('無法匯出備份，請再試一次。', async () => {
			const now = new Date();
			const saved = await saveFile(
				serializeBackup(await readRecords(), now.getTime()),
				backupFileName(now)
			);
			if (saved) message = { text: '備份已匯出。', failed: false };
		});

	const chooseFile = () =>
		run('無法讀取這個檔案，請再試一次。', async () => {
			const file = input?.files?.[0];
			if (!file) return;
			try {
				if (file.size > MAX_FILE_SIZE) throw new BackupError('invalid');
				backup = parseBackup(await file.text());
			} finally {
				// 清空後才能再次選擇同一個檔案。
				if (input) input.value = '';
			}
			action = 'restore';
			confirming = true;
		});

	async function confirm() {
		confirming = false;
		if (action === 'clear') {
			await run('無法清除紀錄，請再試一次。', async () => {
				await clearRecords();
				await refresh();
				message = { text: '作答紀錄已清除。', failed: false };
			});
		} else {
			await run('無法還原備份，現有紀錄沒有變更。', async () => {
				if (!backup) return;
				await restoreRecords(backup, loadBank);
				await refresh();
				message = { text: '備份已還原。', failed: false };
			});
		}
	}
</script>

<p
	class={[
		'text-sm text-muted-foreground tabular-nums transition-opacity duration-200',
		!counts && 'opacity-0'
	]}
>
	{counts ? describe(counts) : '讀取中'}
</p>

<div class="mt-3 grid grid-cols-2 gap-3">
	<Button
		variant="secondary"
		disabled={!counts || counts.empty}
		onclick={exportBackup}
		class="h-12 press rounded-xl text-base"
	>
		<Download aria-hidden="true" />匯出備份
	</Button>
	<Button
		variant="secondary"
		onclick={() => input?.click()}
		class="h-12 press rounded-xl text-base"
	>
		<Upload aria-hidden="true" />匯入備份
	</Button>
</div>
<input
	bind:this={input}
	type="file"
	accept="application/json,.json"
	aria-label="選擇備份檔"
	class="hidden"
	onchange={chooseFile}
/>
<Button
	variant="ghost"
	disabled={!counts || counts.empty}
	onclick={() => {
		action = 'clear';
		confirming = true;
	}}
	class="mt-2 h-11 w-full press rounded-xl text-destructive hover:text-destructive"
>
	清除作答紀錄
</Button>

<div aria-live="polite">
	{#if message}
		<p
			class={[
				'mt-3 rise rounded-xl px-4 py-3 text-sm',
				message.failed ? 'bg-destructive/10 text-destructive' : 'bg-muted text-foreground'
			]}
		>
			{message.text}
		</p>
	{/if}
</div>

<AlertDialog.Root bind:open={confirming}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{action === 'clear'
					? '清除所有作答紀錄？'
					: counts?.empty
						? '還原這份備份？'
						: '以備份取代目前的紀錄？'}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{#if action === 'clear'}
					練習進度、試卷與錯題都會刪除，無法復原。
				{:else if backup}
					{dateFormat.format(backup.exportedAt)}<br />{describe(countRecords(backup))}
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel class="h-11">取消</AlertDialog.Cancel>
			<AlertDialog.Action
				class="h-11"
				variant={action === 'clear' ? 'destructive' : 'default'}
				onclick={confirm}
			>
				{action === 'clear' ? '清除' : '還原備份'}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
