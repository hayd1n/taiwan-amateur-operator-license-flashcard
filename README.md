# 臺灣業餘無線電閃卡

臺灣業餘無線電人員資格測試的練習 App（PWA），支援一、二、三等題庫，首次載入後可完全離線使用。

**線上使用：** <https://radio-flashcard.hayden.tw>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/demo-dark.png">
    <img src="docs/images/demo-light.png" width="300" alt="操作演示：選擇三等、在自由模式作答、開啟答題卡，最後查看練習結果">
  </picture>
</p>

- **自由模式**：全部題目隨機練習，選答後立即顯示正解。
- **練習模式**：依考試配額抽題，不限時間，選答後立即顯示正解。
- **模擬模式**：依考試配額抽題，限時 40 分鐘，交卷後才顯示結果。
- **錯題複習**：複習答錯過的題目，連續答對 2 次就移出；錯題列表可依題組篩選、查看正解與手動移除。

自由、練習與模擬模式都會自動恢復進度，並記錄錯題。設定頁可以匯出與匯入備份，或清除所有紀錄。完整規格見 [PLAN.md](PLAN.md)。

## 畫面

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/modes-dark.png">
    <img src="docs/images/modes-light.png" width="24%" alt="三等的模式選單與練習進度">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/question-dark.png">
    <img src="docs/images/question-light.png" width="24%" alt="附圖題目，選答後標示正確答案">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/exam-dark.png">
    <img src="docs/images/exam-light.png" width="24%" alt="模擬考的答題卡與倒數計時">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/result-dark.png">
    <img src="docs/images/result-light.png" width="24%" alt="練習結果與各題組得分">
  </picture>
</p>

## 開發

```bash
pnpm install
pnpm dev
```

| 指令                          | 用途                                       |
| ----------------------------- | ------------------------------------------ |
| `pnpm build` / `pnpm preview` | 產生並預覽正式版（離線功能只在正式版啟用） |
| `pnpm check` / `pnpm lint`    | 型別檢查、程式碼風格                       |
| `pnpm test:unit --run`        | 單元測試                                   |
| `pnpm test:e2e`               | 瀏覽器測試，使用本機安裝的 Google Chrome   |
| `pnpm media`                  | 重新產生 README 圖片，需要 ffmpeg          |

執行 `pnpm media` 前，先執行 `pnpm build` 並保持 `pnpm preview` 開啟。圖片輸出到 `docs/images/`。

輸出為 `build/` 內的純靜態檔案。部署在子路徑時設定 `BASE_PATH`，例如 `BASE_PATH=/ham pnpm build`。

### Cloudflare Workers

以 Workers 靜態檔案部署，設定在 `wrangler.jsonc`。連接 GitHub 儲存庫後，使用以下命令：

| 設定     | 值                     |
| -------- | ---------------------- |
| 組建命令 | `pnpm run build`       |
| 部署命令 | `npx wrangler deploy`  |
| 預覽指令 | `npx wrangler preview` |

後台的專案名稱請與 `wrangler.jsonc` 的 `name` 一致。Node 版本由 `.node-version` 指定，pnpm 版本由 `package.json` 的 `packageManager` 指定。`static/_headers` 設定快取規則，不存在的網址由 `404.html` 回應。

正式網址是 <https://radio-flashcard.hayden.tw>。練習紀錄存在瀏覽器並綁定網域，更換網址後不會跟著轉移，請避免變更。

## 更新題庫

題庫由 NCC 官方 PDF 產生，請勿手動修改 `src/lib/data/*.json`。需要 Python 與 PyMuPDF：

```bash
python scripts/import-bank/import_bank.py 一等.pdf 二等.pdf 三等.pdf
```

題數、選項或圖片有任何不符時，程式會中止且不寫出檔案。題庫改版時，也要更新 `src/lib/data/banks.ts` 的 `BANK_SIZES`、`BANK_EDITION` 與 `BANK_REVISIONS`；設定頁會顯示這些資訊，不一致時單元測試會失敗。

## 來源

試題出自國家通訊傳播委員會公布的題庫（民國 115 年 8 月四版）。題庫整理參考 [billxu0521/radio_test](https://github.com/billxu0521/radio_test) 與 [Misawai/TW-HAM-radio-test-questions](https://github.com/Misawai/TW-HAM-radio-test-questions)。

## 授權

- **程式碼**：[MIT License](LICENSE)。
- **題庫**（試題、選項、答案與附圖）：不在 MIT License 的授權範圍內。依著作權法第 9 條第 1 項第 5 款，依法令舉行之考試試題不得為著作權之標的；實際以現行法規為準，詳見 [NOTICE.md](NOTICE.md)。
