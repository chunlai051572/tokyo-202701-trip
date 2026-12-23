# 🗼 東京202701 互動旅遊打卡地圖 & 日本退稅計算機

專為 **2027 年 1 月東京・輕井澤・長野・草津溫泉之旅** 打造嘅手機優先旅遊小工具。

## ✨ 主要功能
- **全 123 個地點已查核真實分店與商場樓層**（銀座三越 10 間、GINZA SIX 4 間、大丸東京 4 間、伊勢丹新宿 4 間、松屋銀座 3 間等），零模糊分店。
- **所有卡片標籤一撳即篩選**：點任何區域、類別、商場（`🏢 銀座三越`）、評分（`★` 高分排序）、冬季留意（`❄️`）或 POP-UP 標籤即可即時切換篩選，再撳取消。
- **打卡防重複**：一鍵「✅ 已去」＋「⏳ 只看未去」篩選、個人備註與一鍵 Google Maps 導航。
- **智慧「➕ 新增地點」**：貼上 Google Maps 連結或輸入店名，自動透過 Google Places API (New) 識別中文店名、所屬區域、類別、商場與評分。
- **Google Maps Platform 互動地圖**：彩色分類 `AdvancedMarkerElement` 圖釘（去完變灰 ✅）＋ 東京鐵路／地鐵圖層開關（需輸入個人 Maps Demo Key 或 API Key，僅存於裝置瀏覽器，不寫死於程式碼）。
- **💴 日本退稅即時計算機（2026年11月新制適用）**：
  - 內置 16 個日本常見退稅公司／百貨預設（Global Blue、J-TaxRefund、PIE VAT、TAXREFUND JAPAN Map Camera、JPrefund/Smart Detax、Smaregi 等）
  - 支援 **💵 日圓現金 vs 💳 HSBC Red 卡（+1.95% 外幣費・0.4% 獎賞錢）** 與 **信用卡日圓／機場現金退稅**
  - 自動抓取即時 **JPY → HKD** 匯率，並檢查日本未稅 ¥5,000 免稅門檻

## 🚀 GitHub Pages 自動部署（手機當 App 用）
本專案已內置 [`.github/workflows/pages.yml`](.github/workflows/pages.yml)：
1. 推送至 GitHub（建議設為 Public 倉庫以使用免費 GitHub Pages）。
2. 於倉庫 **Settings → Pages → Source** 選擇 **GitHub Actions**。
3. 部署完成後用手機打開網址，按「**加入主畫面（Add to Home Screen）**」即可像獨立 App 一樣使用！

## 💻 本機啟動（含短網址展開）
```powershell
python .\scripts\serve.py
```
打開 `http://localhost:8765`。
