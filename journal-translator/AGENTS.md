# AGENTS.md - Client-Side Academic PDF Translator (EN -> ID)

## 1. Project Overview & Core Objective
Build a 100% client-side, zero-backend web application using **vanilla HTML, CSS, and JavaScript (ES6+)** that translates English academic journal PDFs into Indonesian while strictly preserving the original visual layout, multi-column structure, figures, tables, and mathematical equations.

## 2. Strict Tech Stack & Hosting Compatibility
- **Core Stack:** Pure HTML5, CSS3, Vanilla JavaScript (ES6 Modules + Web Workers + Service Worker).
- **Forbidden:** NO React, Vue, Angular, Svelte, Tailwind, jQuery, Node.js build steps, bundlers (Webpack/Vite), or backend servers. Must run directly on GitHub Pages and `localhost`.
- **Protocol Guard (`file://` Check):** At startup, check `window.location.protocol`. If `'file:'`, immediately render a clear UI banner instructing the user to serve the folder over HTTP (`python -m http.server`, VS Code Live Server, or GitHub Pages) because browser CORS policies block ES6 Modules, `fetch()`, and Web Workers under `file://`.
- **Cross-Origin Isolation (`COOP/COEP`) Support:**
  - Include `coi-serviceworker.js` at the root directory so GitHub Pages and static servers automatically inject `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` headers, enabling multi-threaded WebAssembly (`SharedArrayBuffer`) for local AI inference.
  - Include a graceful runtime fallback (`env.backends.onnx.wasm.numThreads = 1`) when `window.crossOriginIsolated` is `false`.
- **Permitted Client-Side Libraries (via CDN):**
  - `pdf.js` (`pdfjs-dist`): PDF parsing, text coordinate extraction (`transform` matrix, `x`, `y`, `width`, `height`, `fontName`), and canvas rendering.
  - `pdf-lib` + `@pdf-lib/fontkit`: Single-page and multi-page PDF assembly, selective masking, and Unicode font embedding (*Liberation Serif* / *Noto Serif* `.ttf`).
  - `@huggingface/transformers`: Executed inside a dedicated Web Worker for local offline translation (`Xenova/opus-mt-en-id`).
  - `jszip` (or `fflate`): Packaging/unpacking cached local AI model files into a downloadable `.zip` backup.

## 3. Centralized Configuration (`default.json` & `js/configLoader.js`)
- **Primary Config Source:** Load `./default.json` dynamically via `fetch('./default.json')` on startup.
- **Bundled JS Fallback:** Embed an identical `FALLBACK_CONFIG` constant inside `js/configLoader.js` so that if `./default.json` is missing (e.g., fresh clone where only `default.json.example` exists), the app falls back seamlessly without crashing and logs a non-blocking console notice.
- **User Override Hierarchy:** `FALLBACK_CONFIG` -> `./default.json` -> `localStorage` (`app_user_config`). Provide a **"Reset to Default"** button in the UI settings modal.
- **GitHub Pages Security Rule:** Never hardcode API keys in JS files or commit a populated `openrouter_api_key` into `default.json`. Public deployments ship with `"openrouter_api_key": ""` while users input their own key via the UI (stored strictly in their browser's `localStorage`).

## 4. Core Features & Architectural Pipeline

### Stage 0: Automatic PDF Type Detection (`js/pdfParser.js`)
- Inspect the first 1–3 pages upon upload using `pdf.js` (`page.getTextContent()`).
- **Text-Based PDF:** Proceed immediately to coordinate extraction.
- **Scanned/Image-Only PDF (`totalTextItems === 0`):** Immediately stop and display a clear notice explaining that the document is a scanned image PDF without a text layer.

### Stage A: Layout Analysis & Exclusion Filters (`js/pdfParser.js`)
1. **XY-Cut / Horizontal Projection Gutter Detection:**
   - Compute a horizontal X-coordinate occupancy histogram per page to detect center vertical gutters (`42%–58%` page width).
   - Separate single-column regions (Title, Abstract, full-width tables) from two-column regions (IEEE/ACM body text).
   - Sort blocks in strict reading order: Full-width Header -> Left Column (top-to-bottom) -> Right Column (top-to-bottom) -> Full-width Footer.
2. **Line & Paragraph Clustering:**
   - Merge adjacent `textItems` horizontally into lines (`ΔY < 3px`), then group lines into paragraph blocks (`ΔY < 1.5 * lineHeight` with consistent font size).
   - Output block schema: `{ id, page, x, y, width, height, fontSize, lineHeight, text, maxChars }`.
3. **Structural Exclusion Rules (Never Mask or Translate):**
   - **Math & Symbols:** Skip items using math fonts (`CMMI`, `CMSY`, `CMEX`, `Symbol`, `CambriaMath`) or containing `> 30%` math operators/Greek symbols (`=`, `∑`, `∫`, `√`, `≤`, `≥`, `α`, `β`). Leave original vector equations untouched.
   - **Margins, Citations & Figures:** Ignore running headers/footers (`Y < 5%` or `Y > 95%` page height), standalone citations (`[1]`, `(Smith et al., 2024)`), DOIs, URLs, and text labels inside embedded image bounding boxes (`OPS.paintImageXObject`).

### Stage B: Technical Glossary Protection (`js/glossary.js`)
- Load protected terms from `config.glossary.custom_terms` (populated with academic/technical terms across Statistics, AI/ML, Software Engineering, Cybersecurity, Electronics, and academic abbreviations like `et al.`, `e.g.`, `i.e.`, SI units) plus user additions in the UI.
- **Placeholder Masking Mechanism:** Before sending text to either translation engine, replace matched glossary terms (whole-word match) with indexed tokens (`__GLOSS_0__`, `__GLOSS_1__`) and restore the exact original casing after translation returns.

### Stage C: Hybrid Cascade Translation (`js/translator.js` & `js/localWorker.js`)
Use **Local Offline NMT as the primary engine** for all blocks, and trigger **OpenRouter Free AI API strictly as a targeted text-compressor** only when a translated block overflows its layout box.

1. **Primary Engine — Local Offline Model (Default for All Blocks):**
   - Run `@huggingface/transformers` (`Xenova/opus-mt-en-id`) inside `js/localWorker.js` (Web Worker) for 100% of prose blocks on the page.
   - **Permanent Model Backup (`js/modelManager.js`):**
     - *Export:* Read downloaded model files from `caches.open('transformers-cache')`, bundle them into a `.zip` via `JSZip`, and trigger a browser download so the user can save it permanently on disk.
     - *Import:* Accept a user-uploaded `.zip` model archive, extract entries, and restore them into `caches.open('transformers-cache')` prior to worker initialization so clearing browser cache never forces a re-download.
2. **Overflow Evaluation Gate (`js/pdfBuilder.js` pre-check):**
   - Measure the wrapped height of the local translation inside `block.width` down to a readable font-size floor (`max(originalFontSize - 1.5pt, 7.5pt)`).
   - **If it fits:** Proceed immediately to rendering. Zero API calls made.
   - **If it overflows `availableHeight`:** Flag the block as `needsCompression = true`.
3. **Secondary Engine — OpenRouter Free AI Compressor (Conditional on Overflow + API Key):**
   - If `needsCompression === true` AND an OpenRouter API key is configured:
     - Send **only the overflowing blocks** to `https://openrouter.ai/api/v1/chat/completions` (using free models from `config.translation.ai_compressor`, e.g., `google/gemini-2.0-flash-exp:free`).
     - **System Prompt:** Paraphrase/condense the existing Indonesian translation so its character length is `<= block.maxChars` while preserving formal Indonesian academic tone (EYD V), exact technical meaning, and all `__GLOSS_N__` placeholders.
     - Include exponential backoff retry on HTTP 429 rate limits.
   - If no OpenRouter API key is configured (pure offline mode) or the API fails, fall back gracefully to Stage D's aggressive font-scaling down to `6.0pt`.

### Stage D: Progressive Translated-Only Preview & Individual Page Export (`js/pdfBuilder.js` & `js/app.js`)
- **Non-Blocking Page-by-Page Streaming:** Process pages sequentially (`page 1` -> `page N`) with a **Pause / Stop** control.
- **Translated-Only Individual Page Cards (Low Memory Footprint):**
  - Render **only the translated Indonesian page** (no heavy side-by-side dual canvas rendering) inside each completed page card as soon as that page finishes.
  - Display subtle status badges on each card (e.g., `12 blocks local, 2 AI-compressed`).
  - Each page card provides its own individual **"Preview Fullscreen"** button (rendered cleanly in a modal) and individual **"Download Page X (.pdf)"** button (extracting just that single translated page via `pdf-lib` `copyPages()`), plus a top-level **"Download All Completed Pages (.pdf)"** button.
- **In-Place Masking & Final Overflow Guard:**
  - Draw `#FFFFFF` mask rectangles **only** over translated prose bounding boxes.
  - **Layer 1 (Whitespace Lookahead):** Allow downward expansion up to `50%` of empty vertical space below the block if available.
  - **Layer 2 (Fallback Aggressive Font Scaling):** If text still exceeds `availableHeight`, reduce `fontSize` by `0.25pt` steps down to `6.0pt` and tighten `lineHeight` (`1.15x -> 1.05x`).
  - **Layer 3 (Strict Width Clipping):** Never exceed `block.width` into the center gutter.

## 5. Directory & File Structure
```text
/
├── index.html              # Main UI: Dropzone, Settings/Glossary modal, Model Export/Import, Translated Page Cards
├── default.json            # Active runtime configuration (gitignored if containing local API key; safe template on GH Pages)
├── default.json.example    # Documented configuration template with GitHub Pages vs Localhost security instructions
├── coi-serviceworker.js    # Service worker injecting COOP/COEP headers for GitHub Pages / static hosts
├── css/
│   └── style.css           # Clean CSS Grid/Flexbox layout, individual translated page cards, fullscreen modal, debug overlay
├── js/
│   ├── configLoader.js     # Fetches default.json, falls back to bundled FALLBACK_CONFIG, merges localStorage overrides
│   ├── app.js              # Protocol guard, page-by-page orchestrator, Pause/Resume, individual page preview/download
│   ├── pdfParser.js        # Text-vs-Scan detector, XY-Cut column clustering, math/figure/margin exclusion
│   ├── glossary.js         # Glossary loader (from config) & __GLOSS_N__ placeholder protection wrapper
│   ├── translator.js       # Hybrid Cascade controller: Local Web Worker primary -> OpenRouter AI compressor fallback
│   ├── localWorker.js      # Web Worker running @huggingface/transformers (Xenova/opus-mt-en-id)
│   ├── modelManager.js     # Cache API <-> .zip Export/Import manager for offline model persistence
│   └── pdfBuilder.js       # Single-page & multi-page pdf-lib + fontkit builder, selective masking, auto-fit scaling
└── AGENTS.md               # Agent operational specification
```

## 6. Development Workflow
1. **Plan First:** Define exact data contracts between `configLoader.js`, `pdfParser.js`, `glossary.js`, `translator.js`, and `pdfBuilder.js`.
2. **Step 1 — Foundation, Config & Guards:** Implement `default.json.example`, `default.json`, `coi-serviceworker.js`, `configLoader.js` (with bundled `FALLBACK_CONFIG`), `file://` protocol guard, and Text-vs-Scan PDF detector.
3. **Step 2 — Layout Parser & Debug Overlay:** Implement `pdfParser.js` with a **"Show Detected Boxes"** toggle (Green = prose blocks in reading order; Red = excluded math/figures/margins).
4. **Step 3 — Glossary & Hybrid Cascade Translator:** Implement `glossary.js`, `localWorker.js`, `modelManager.js` (`.zip` export/import), and `translator.js` (Local primary + OpenRouter compressor fallback).
5. **Step 4 — Translated-Only Individual Page Builder & Streaming UI:** Implement `pdfBuilder.js` and `app.js` so each completed page immediately renders its translated-only card with individual **Preview Fullscreen** and **Download Page X** buttons.

## 7. Verification Checklist
- [ ] Zero frameworks, bundlers, or server dependencies used.
- [ ] Opening via `file://` displays a clear HTTP server instruction banner instead of silently failing.
- [ ] Missing `default.json` falls back cleanly to `FALLBACK_CONFIG` in `configLoader.js`.
- [ ] `coi-serviceworker.js` activates `crossOriginIsolated` on static hosting, with `numThreads = 1` fallback if disabled.
- [ ] Protected glossary terms remain untranslated with exact original casing in both Local and OpenRouter modes.
- [ ] Local model translates all prose blocks by default; OpenRouter API is called only for blocks that overflow `availableHeight` when an API key is present.
- [ ] Each finished page immediately displays a translated-only preview card with its own individual **Preview Fullscreen** and **Download Page X** buttons.