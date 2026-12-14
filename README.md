# MedCare Expo Hub｜國內外輔具・長照・遠距醫療・智慧醫療展覽自動公告網站

> 期末專題網站：僅收錄**國內外展覽資訊**，涵蓋 **輔具、長照、遠距醫療、智慧醫療** 四大領域，透過 **GitHub Actions 排程每日自動更新**並免費託管於 **GitHub Pages**，無須人工手動維護！

---

## 核心功能特色

1. **僅展覽資訊（國內外）**：嚴選台灣與國際指標展會（如 ATLife 臺灣輔具暨長期照護大展、台北國際照顧博覽會、台灣醫療科技展、Medical Taiwan、REHACARE、MEDICA、H.C.R. Japan、HIMSS、ATA Nexus、WHX Dubai 等），並過濾非展覽類一般新聞。
2. **全自動更新機制（免手動維護）**：
   - 每 6 小時（**台灣時間 00:00、06:00、12:00、18:00**）由雲端排程（`cron-job.org`）準時透過 `workflow_dispatch` 觸發 GitHub Actions 執行 `scripts/update-exhibitions.mjs`。
   - **雙軌更新引擎**：
     1. **官網狀態與結構化展期檢查**：連線各展覽官網檢查健康度並解析 Schema.org `Event` JSON-LD 展期更新。
     2. **RSS 展覽公告自動探勘**：透過 Google News RSS（繁中／英文展會關鍵字）自動探索新公告之展會並關聯最新展會新聞。
   - **自動生命週期維護**：前端即時倒數與判斷 `展覽進行中` / `倒數 N 天` / `已結束`，並自動清理過期 180 天以上的舊檔期。
   - 每次更新自動 commit `data/exhibitions.json` 與 `data/sync-log.json` 並重新部署 GitHub Pages。
3. **多維度篩選與實用功能**：
   - **四大領域複選篩選**：輔具、長照、遠距醫療、智慧醫療
   - **地區與國家篩選**：全部／國內（台灣）／國外（國際），含國家快速選單
   - **檔期與關鍵字搜尋**：進行中・30 天內・90 天內・年度篩選・含已結束切換
   - **三種檢視模式**：卡片網格、時間軸清單、月份行事曆總覽
   - **行事曆與收藏**：一鍵加入 Google 行事曆、下載 `.ics` 檔、本機收藏追蹤

---

## 本機執行與測試

需安裝 **Node.js 20+**（無須安裝任何第三方 npm 套件）。

```bash
# 1. 啟動本機預覽伺服器
npm run dev
# 開啟瀏覽器前往 http://localhost:3000

# 2. 測試執行一次自動更新腳本（寫入 data/exhibitions.json 與 sync-log.json）
npm run update

# 3. 僅測試模擬執行（不寫入檔案）
npm run check
```

---

## 架設到 GitHub（GitHub Pages + 自動更新）步驟

1. 在 GitHub 建立一個新的公開 Repository（例如 `medcare-expo-hub`）。
2. 將本專案推上 GitHub `main` 分支：
   ```bash
   git init
   git add .
   git commit -m "feat: initial medcare expo hub"
   git branch -M main
   git remote add origin https://github.com/<你的帳號>/medcare-expo-hub.git
   git push -u origin main
   ```
3. 設定 **GitHub Pages**：
   - 進入該 Repository 的 **Settings → Pages**
   - 在 **Build and deployment → Source** 選擇 **`GitHub Actions`**
4. 設定 **Actions 寫入權限**（讓自動更新能把最新 JSON commit 回儲存庫）：
   - 進入 **Settings → Actions → General**
   - 在 **Workflow permissions** 選擇 **`Read and write permissions`** 並按下 **Save**
5. 進入 **Actions** 分頁，點選 **`Auto-Update Exhibitions & Deploy GitHub Pages`**，即可看到每日自動排程，也可以按 **`Run workflow`** 立即手動測試一次！
6. 部署完成後，網站網址即為：
   `https://<你的帳號>.github.io/medcare-expo-hub/`
