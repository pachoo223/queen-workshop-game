# 女王工房

等角像素店面經營遊戲：起 13 種主題房、接待唔同喜好嘅客人、管理員工、清潔、聲望、鄰里注意同每日帳本。房間可以升級、買設備、移動同合併成大房／豪華大房／大殿。

## 直接玩

開啟 repo 根目錄嘅 `index.html` 所在網站即可。GitHub Pages 設定為由 `main` 分支根目錄發佈後，根目錄版本會直接載入遊戲。

存檔用瀏覽器 `localStorage`：自動存檔加三個手動存檔位。換瀏覽器或者清除網站資料，存檔唔會跟住走。

## 圖片

遊戲共有 170 張 WebP 圖，完整清單同 SHA-256 喺 `assets/images/manifest.json`。由於上傳通道只接受文字檔，圖片以 Base64 文字保存喺 `assets/images/*.webp.b64`；`assets/loader.js` 會喺瀏覽器逐張還原成原本 WebP 先開遊戲，所以畫面入面嘅圖唔會少。

## 由原始碼重新 build

```bash
npm install
npm run build
```

`npm run build` 會先執行 `scripts/restore-assets.mjs`，將 Base64 還原做 `src/assets/*.webp`，再用 Vite build。開發模式：

```bash
npm run dev
```

原始碼喺 `src/`；根目錄 `index.html`、`assets/game.js`、`assets/game.css` 同 `assets/loader.js` 係可以直接放上靜態網站嘅 playable 版本。
