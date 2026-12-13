Put articles here as <category>/<slug>.md. Frontmatter: title, category (dsa|troubleshooting|patterns), summary, date, tags?, lang? (zh|en).

---

Curated Engineering Study Curriculum (IG Reels / Carousels / YouTube / Web)
精選工程學習路線（IG Reel / 圖文輪播 / YouTube / 網頁）

1. Quick 1-Command Workflow / 一行指令快速新增
-----------------------------------------------
Run from the project root (`C:\Users\abc75\portfolio`):

  npm run curated:add -- <url> --track dsa --module "Dynamic Programming" --level intermediate
  npm run curated:add -- <url> --track patterns --diagram flow

Common flags / 常用參數:
  --track <dsa|system-design|patterns|ai-systems|delivery|operations|security>
  --module "<EN module>" [--module-zh "<ZH module>"]
  --level <fundamentals|intermediate|advanced>
  --creator "@handle"
  --title "<EN title>" [--title-zh "<ZH title>"]
  --cover "/img/curated/example.png"
  --diagram <flow|compare|metrics>   (embed a starter JSON diagram template; omitted by default)
  --dry-run   (preview JSON without modifying src/content/curated.json)

The script auto-detects platform (instagram/youtube/web), format (reel/carousel/video/article),
creator handle, best-effort page title, unique slug `id`, and next `order` inside the track,
then appends directly to `src/content/curated.json` WITHOUT requiring `visualType`.
Afterwards, just fill in the 2-3 EN/ZH takeaways and run `npm run build`.

指令會自動偵測平台、內容格式、創作者帳號、標題與唯一 slug，並自動遞增該路線的單元順序，
直接寫入 `src/content/curated.json`（不需手繪 SVG）。接著補上 2–3 條中英文核心重點即可。

2. Automatic 5-Tier Media Priority / 五層自動視覺優先順序（再也不必手繪 SVG）
----------------------------------------------------------------------------
`resolveCardMedia()` chooses each card's visual automatically in this order:
1) `cover` (optional): custom image in `public/img/curated/...` or `https://...` URL
2) Automatic YouTube thumbnail: derived automatically when `sourceUrl` is a real YouTube video/Shorts link
3) `diagram` (optional): data-driven JSON diagram template (`flow` | `compare` | `metrics`) rendered via pure semantic HTML + CSS
4) `visualType` (optional): one of the legacy inline SVG diagrams (`ring|window|queue|cache|tree|pipeline`)
5) Clean text-first study card (`kind: 'none'`): default when no `cover`, `diagram`, or `visualType` is provided —
   renders a crisp top accent strip and module header with zero empty boxes.

卡片媒體會依序自動降級：自訂封面圖 `cover` → YouTube 真實影片縮圖 → 資料驅動 JSON 圖表 `diagram`（flow / compare / metrics）→
選填的既有 SVG 圖示 `visualType` → 乾淨純文字重點筆記卡片（預設模式，完全不需要畫 SVG）。

3. Curriculum Schema Fields / 課程結構欄位說明 (`src/content/curated.json`)
-------------------------------------------------------------------------
- id: unique slug (e.g. "circuit-breaker-and-retry-backoff") / 唯一識別碼
- title: { en, zh } bilingual lesson title / 雙語單元標題
- topic: "dsa" | "system-design" | "patterns" | "ai-systems" | "delivery" | "operations" | "security" (Learning Track 01-07 / 學習路線)
- module: { en, zh } sub-chapter / unit group inside the track / 所屬子模組名稱
- level?: "fundamentals" | "intermediate" | "advanced" (default "intermediate") / 難度分級
- order?: positive integer lesson sequence inside each track (default 99) / 路線內單元順序
- format: "reel" | "carousel" | "video" | "article"
- creator: display handle (e.g. "@algoinsight") / 創作者名稱
- creatorUrl?: creator profile URL / 創作者主頁連結（選填）
- platform: "instagram" | "youtube" | "web"
- sourceUrl: original post/video URL / 原始貼文或影片連結
- allowEmbedPreview?: boolean (default true) / 是否允許點擊預覽（預設 true）
- cover?: "/img/curated/..." or "https://..." (optional) / 自訂封面圖（選填）
- diagram?: data-driven diagram (`flow` | `compare` | `metrics`, optional) / 資料驅動 JSON 圖表（選填，免手繪 SVG）
- visualType?: "ring" | "window" | "queue" | "cache" | "tree" | "pipeline" (optional) / 選填既有 SVG 圖示
- takeaways: { en: string[], zh: string[] } (1+ items, 2-3 recommended) / 雙語核心重點
- tags?: string[] (default []) / 標籤（選填）
- savedAt: ISO date string (e.g. "2026-04-15") / 收藏日期
- featured?: boolean (default false) / 是否精選標記（預設 false）

4. Click-to-Preview Auto-Activation / 點擊預覽自動啟用規則
--------------------------------------------------------
- Paste a real Instagram Reel (`https://www.instagram.com/reel/<shortcode>/`) or Post
  (`https://www.instagram.com/p/<shortcode>/`), or a real YouTube link
  (`youtube.com/watch?v=<id>`, `youtu.be/<id>`, `youtube.com/shorts/<id>`) into `sourceUrl`.
- `parseEmbedTarget()` automatically detects it and unlocks the "Preview" modal button
  (zero third-party scripts loaded until clicked).
- Profile or homepage URLs automatically omit the Preview button so no broken iframes appear.

5. Data-Driven Diagram Templates (`diagram` JSON Examples) / 資料驅動圖表範本
-----------------------------------------------------------------------------
Add a `diagram` block directly in `src/content/curated.json` (or scaffold it with
`--diagram flow|compare|metrics`). Scales cleanly to 50-200+ notes with zero SVGs.

5a. `flow` (2–5 pipeline steps + optional bilingual `note`):
"diagram": {
  "type": "flow",
  "steps": [
    { "label": "Client" },
    { "label": "Breaker", "sub": "Closed / Open", "highlight": true },
    { "label": "Backoff", "sub": "Full Jitter" },
    { "label": "Service", "sub": "Idempotent" }
  ],
  "note": {
    "en": "Fail fast while Open, then probe recovery in Half-Open.",
    "zh": "開啟狀態快速失敗，冷卻後進入 Half-Open 探測恢復。"
  }
}

5b. `compare` (left vs right, 1–3 bilingual bullets per side):
"diagram": {
  "type": "compare",
  "left": {
    "title": { "en": "BM25 Lexical", "zh": "BM25 關鍵字檢索" },
    "points": {
      "en": ["Exact IDs & error codes", "Zero embedding latency"],
      "zh": ["精準命中代碼與錯誤碼", "無須向量化、延遲極低"]
    }
  },
  "right": {
    "title": { "en": "Dense Vector", "zh": "向量語意檢索" },
    "accent": true,
    "points": {
      "en": ["Matches semantic intent", "Best with RRF + reranking"],
      "zh": ["捕捉查詢背後的語意意圖", "搭配 RRF 與重排序最準確"]
    }
  }
}

5c. `metrics` (2–4 cheat-sheet tiles + optional bilingual `note`):
"diagram": {
  "type": "metrics",
  "items": [
    { "label": { "en": "Time", "zh": "時間複雜度" }, "value": "O(n)", "accent": true },
    { "label": { "en": "Space", "zh": "空間複雜度" }, "value": "O(n)" },
    { "label": { "en": "Pattern", "zh": "核心結構" }, "value": "LIFO" }
  ],
  "note": {
    "en": "Each index is pushed and popped at most once.",
    "zh": "每個索引最多只會入棧與出棧各一次。"
  }
}

6. Zero-SVG Study Card Example / 免 SVG 純文字學習卡範例
-------------------------------------------------------
{
  "id": "lru-cache-doubly-linked-list",
  "title": { "en": "LRU Cache in O(1)", "zh": "O(1) 實作 LRU 快取" },
  "topic": "dsa",
  "module": { "en": "Hashing & Cache Structures", "zh": "雜湊與快取結構" },
  "level": "intermediate",
  "order": 3,
  "format": "reel",
  "creator": "@algoinsight",
  "creatorUrl": "https://www.instagram.com/algoinsight/",
  "platform": "instagram",
  "sourceUrl": "https://www.instagram.com/reel/<real-shortcode>/",
  "allowEmbedPreview": true,
  "takeaways": {
    "en": ["Combine a hash map for O(1) lookup with a doubly linked list for O(1) eviction."],
    "zh": ["以雜湊表達成 O(1) 查詢，搭配雙向鏈結串列達成 O(1) 淘汰與搬移。"]
  },
  "tags": ["cache", "linked-list", "hash-map"],
  "savedAt": "2026-04-15",
  "featured": false
}

7. Copyright-Safe Curation / 版權友善整理原則
---------------------------------------------
- Summarize concepts and takeaways in your own words; link out or use official embeds for original sources. / 請以自己的話重寫核心重點，並以原始連結或官方嵌入指向出處。
- Do not screenshot third-party copyrighted diagrams into `cover` or copy full captions verbatim. / 請勿截圖他人受版權保護的圖表作為 `cover`，也不要整段照抄原文說明。
- Only use self-made diagrams, CC0/licensed visuals, automatic YouTube thumbnails, or the default text-first study card. / 卡片視覺僅使用自製圖表、合法授權素材、YouTube 自動縮圖或預設純文字重點卡。
