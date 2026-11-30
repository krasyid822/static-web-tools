/**
 * Main Application Orchestrator
 * Handles protocol guard, config loading, page-by-page streaming translation,
 * translated-only page cards, debug bounding box overlay, and PDF exports.
 */

import { loadConfig, saveUserConfig, resetUserConfig } from './configLoader.js?v=7';
import { loadPdfDocument, detectPdfType, analyzePage, pdfjsLib } from './pdfParser.js?v=5';
import { HybridTranslator } from './translator.js?v=7';
import { getCacheStats, exportModelZip, importModelZip } from './modelManager.js';
import {
  loadUnicodeFontBytes,
  measureOverflow,
  buildTranslatedPage,
  mergeTranslatedPages,
} from './pdfBuilder.js';

const state = {
  config: null,
  translator: null,
  originalPdfBytes: null,
  originalFileName: 'translated',
  totalPages: 0,
  completedPages: [], // { pageNum, pdfBytes, analysis, stats }
  isRunning: false,
  isPaused: false,
  shouldStop: false,
  previewPageNum: null,
};

// DOM Elements
const el = {
  protocolBanner: document.getElementById('protocol-banner'),
  scanBanner: document.getElementById('scan-warning-banner'),
  coiBadge: document.getElementById('coi-badge'),
  dropzone: document.getElementById('dropzone'),
  pdfInput: document.getElementById('pdf-input'),
  fileInfo: document.getElementById('file-info'),
  btnStart: document.getElementById('btn-start'),
  btnPause: document.getElementById('btn-pause'),
  btnStop: document.getElementById('btn-stop'),
  btnDownloadAll: document.getElementById('btn-download-all'),
  toggleDebug: document.getElementById('toggle-debug-boxes'),
  progressPanel: document.getElementById('progress-panel'),
  progressText: document.getElementById('progress-text'),
  progressPct: document.getElementById('progress-pct'),
  progressFill: document.getElementById('progress-fill'),
  pagesSummary: document.getElementById('pages-summary'),
  pagesGrid: document.getElementById('pages-grid'),
  // Settings Modal
  settingsModal: document.getElementById('settings-modal'),
  btnOpenSettings: document.getElementById('btn-open-settings'),
  btnCloseSettings: document.getElementById('btn-close-settings'),
  btnSaveSettings: document.getElementById('btn-save-settings'),
  btnResetConfig: document.getElementById('btn-reset-config'),
  inputApiKey: document.getElementById('input-openrouter-key'),
  inputAiModel: document.getElementById('input-ai-model'),
  inputAiPolish: document.getElementById('input-ai-polish'),
  inputGroqKey: document.getElementById('input-groq-key'),
  inputGroqModel: document.getElementById('input-groq-model'),
  inputGeminiKey: document.getElementById('input-gemini-key'),
  inputGeminiModel: document.getElementById('input-gemini-model'),
  inputRequestyKey: document.getElementById('input-requesty-key'),
  inputRequestyModel: document.getElementById('input-requesty-model'),
  inputCfAccountId: document.getElementById('input-cf-account-id'),
  inputCfKey: document.getElementById('input-cf-key'),
  inputCfModel: document.getElementById('input-cf-model'),
  inputVercelKey: document.getElementById('input-vercel-key'),
  inputVercelModel: document.getElementById('input-vercel-model'),
  inputGlossary: document.getElementById('input-glossary-terms'),
  cacheStatsText: document.getElementById('cache-stats-text'),
  btnExportModel: document.getElementById('btn-export-model'),
  inputImportModel: document.getElementById('input-import-model'),
  backupStatus: document.getElementById('backup-status'),
  // Preview Modal
  previewModal: document.getElementById('preview-modal'),
  previewTitle: document.getElementById('preview-title'),
  previewCanvas: document.getElementById('preview-canvas'),
  previewDebugCanvas: document.getElementById('preview-debug-canvas'),
  btnClosePreview: document.getElementById('btn-close-preview'),
  btnPreviewDownload: document.getElementById('btn-preview-download'),
};

function updateProgress(text, pct) {
  el.progressPanel.classList.remove('hidden');
  el.progressText.textContent = text;
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  el.progressPct.textContent = `${clamped}%`;
  el.progressFill.style.width = `${clamped}%`;
}

function downloadBlob(bytes, filename) {
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Render a single-page translated PDF onto a canvas.
 */
async function renderPdfPageToCanvas(pdfBytes, canvas, scale = 1.0) {
  const doc = await pdfjsLib.getDocument({ data: pdfBytes.slice(0) }).promise;
  const page = await doc.getPage(1);
  const viewport = page.getViewport({ scale });
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d');
  await page.render({ canvasContext: ctx, viewport }).promise;
  return viewport;
}

/**
 * Draw debug bounding boxes (Green = prose in reading order, Red = excluded).
 */
function drawDebugBoxes(debugCanvas, analysis, viewport) {
  debugCanvas.width = viewport.width;
  debugCanvas.height = viewport.height;
  const ctx = debugCanvas.getContext('2d');
  ctx.clearRect(0, 0, debugCanvas.width, debugCanvas.height);

  const scaleX = viewport.width / analysis.pageWidth;
  const scaleY = viewport.height / analysis.pageHeight;

  // Excluded boxes (Red)
  ctx.strokeStyle = 'rgba(220, 38, 38, 0.85)';
  ctx.lineWidth = 1.5;
  for (const box of analysis.excludedBoxes) {
    const x = box.x * scaleX;
    const y = viewport.height - (box.y + box.height) * scaleY;
    ctx.strokeRect(x, y, box.width * scaleX, box.height * scaleY);
  }

  // Prose blocks (Green) with reading order index
  ctx.strokeStyle = 'rgba(22, 163, 74, 0.9)';
  ctx.fillStyle = 'rgba(22, 163, 74, 0.9)';
  ctx.font = 'bold 11px sans-serif';
  analysis.blocks.forEach((b, idx) => {
    const x = b.x * scaleX;
    const y = viewport.height - (b.y + b.height) * scaleY;
    ctx.strokeRect(x, y, b.width * scaleX, b.height * scaleY);
    ctx.fillText(`#${idx + 1}`, x + 2, Math.max(12, y - 2));
  });
}

function toggleAllDebugOverlays(show) {
  document.querySelectorAll('.debug-overlay').forEach((canvas) => {
    canvas.classList.toggle('hidden', !show);
  });
}

/**
 * Create and append a translated-only page card to the grid.
 */
async function appendPageCard(pageData) {
  const emptyState = el.pagesGrid.querySelector('.empty-state');
  if (emptyState) emptyState.remove();

  const card = document.createElement('article');
  card.className = 'page-card';

  const header = document.createElement('div');
  header.className = 'page-card-header';
  header.innerHTML = `
    <span>Halaman ${pageData.pageNum}</span>
    <span class="page-stats-badge">${pageData.stats.localCount} lokal, ${pageData.stats.aiCompressedCount} AI</span>
  `;

  const canvasBox = document.createElement('div');
  canvasBox.className = 'page-canvas-box';
  const canvas = document.createElement('canvas');
  const debugCanvas = document.createElement('canvas');
  debugCanvas.className = `debug-overlay ${el.toggleDebug.checked ? '' : 'hidden'}`;
  canvasBox.appendChild(canvas);
  canvasBox.appendChild(debugCanvas);

  const actions = document.createElement('div');
  actions.className = 'page-card-actions';

  const btnPreview = document.createElement('button');
  btnPreview.className = 'btn btn-secondary';
  btnPreview.type = 'button';
  btnPreview.textContent = '🔍 Pratinjau Penuh';
  btnPreview.addEventListener('click', () => openFullscreenPreview(pageData));

  const btnDownload = document.createElement('button');
  btnDownload.className = 'btn btn-primary';
  btnDownload.type = 'button';
  btnDownload.textContent = `⬇ Unduh Hal. ${pageData.pageNum}`;
  btnDownload.addEventListener('click', () => {
    downloadBlob(pageData.pdfBytes, `${state.originalFileName}_hal_${pageData.pageNum}_ID.pdf`);
  });

  actions.appendChild(btnPreview);
  actions.appendChild(btnDownload);

  card.appendChild(header);
  card.appendChild(canvasBox);
  card.appendChild(actions);
  el.pagesGrid.appendChild(card);

  const viewport = await renderPdfPageToCanvas(pageData.pdfBytes, canvas, 0.75);
  drawDebugBoxes(debugCanvas, pageData.analysis, viewport);

  el.pagesSummary.textContent = `${state.completedPages.length} / ${state.totalPages} halaman selesai`;
  el.btnDownloadAll.disabled = state.completedPages.length === 0;
}

async function openFullscreenPreview(pageData) {
  state.previewPageNum = pageData.pageNum;
  el.previewTitle.textContent = `Pratinjau Halaman ${pageData.pageNum} (Bahasa Indonesia)`;
  el.previewDebugCanvas.classList.toggle('hidden', !el.toggleDebug.checked);
  el.previewModal.showModal();

  const viewport = await renderPdfPageToCanvas(pageData.pdfBytes, el.previewCanvas, 1.4);
  drawDebugBoxes(el.previewDebugCanvas, pageData.analysis, viewport);
}

async function handleFileSelection(file) {
  if (!file || file.type !== 'application/pdf') return;
  el.scanBanner.classList.add('hidden');
  state.originalFileName = file.name.replace(/\.pdf$/i, '');

  const buffer = await file.arrayBuffer();
  state.originalPdfBytes = new Uint8Array(buffer);

  const pdfDoc = await loadPdfDocument(state.originalPdfBytes.slice(0));
  const typeCheck = await detectPdfType(pdfDoc);

  if (typeCheck.isScanned) {
    el.scanBanner.classList.remove('hidden');
    el.btnStart.disabled = true;
    el.fileInfo.textContent = `${file.name} — PDF Pindai (Tidak didukung)`;
    return;
  }

  state.totalPages = pdfDoc.numPages;
  el.fileInfo.textContent = `${file.name} (${pdfDoc.numPages} halaman, berbasis teks)`;
  el.btnStart.disabled = false;

  if (state.config.app?.auto_start_on_upload) {
    startTranslation();
  }
}

async function waitIfPaused() {
  while (state.isPaused && !state.shouldStop) {
    await new Promise((r) => setTimeout(r, 200));
  }
}

async function startTranslation() {
  if (!state.originalPdfBytes || state.isRunning) return;

  state.isRunning = true;
  state.isPaused = false;
  state.shouldStop = false;
  state.completedPages = [];
  el.pagesGrid.innerHTML = '';
  el.pagesSummary.textContent = `0 / ${state.totalPages} halaman selesai`;
  el.btnStart.disabled = true;
  el.btnPause.disabled = false;
  el.btnStop.disabled = false;
  el.btnDownloadAll.disabled = true;

  try {
    updateProgress('Memuat font Unicode & model AI lokal...', 2);
    const [fontBytes] = await Promise.all([
      loadUnicodeFontBytes(state.config.layout_and_rendering.unicode_font_url),
      state.translator.init((prog) => {
        if (prog?.status === 'progress' && prog.progress != null) {
          updateProgress(`Mengunduh model lokal (${prog.file || ''})...`, Math.min(20, prog.progress * 0.2));
        }
      }),
    ]);

    const pdfDoc = await loadPdfDocument(state.originalPdfBytes.slice(0));
    const { PDFDocument } = window.PDFLib;
    const tempDoc = await PDFDocument.create();
    tempDoc.registerFontkit(window.fontkit);
    const measureFont = await tempDoc.embedFont(fontBytes, { subset: true });

    for (let pageNum = 1; pageNum <= state.totalPages; pageNum++) {
      await waitIfPaused();
      if (state.shouldStop) break;

      const pctBase = ((pageNum - 1) / state.totalPages) * 100;
      updateProgress(`Menganalisis & menerjemahkan halaman ${pageNum} dari ${state.totalPages}...`, pctBase);

      const page = await pdfDoc.getPage(pageNum);
      const analysis = await analyzePage(page, pageNum, state.config);

      const { blocks: translatedBlocks, stats } = await state.translator.translatePageBlocks(
        analysis.blocks,
        (block, text) => measureOverflow(measureFont, text, block, state.config),
        () => state.shouldStop
      );

      if (state.shouldStop) break;

      const pagePdfBytes = await buildTranslatedPage(
        state.originalPdfBytes,
        pageNum - 1,
        translatedBlocks,
        fontBytes,
        state.config
      );

      const pageData = { pageNum, pdfBytes: pagePdfBytes, analysis, stats };
      state.completedPages.push(pageData);
      await appendPageCard(pageData);
    }

    updateProgress(
      state.shouldStop ? 'Proses dihentikan oleh pengguna.' : 'Semua halaman selesai diterjemahkan!',
      100
    );
  } catch (err) {
    console.error('[app] Translation pipeline error:', err);
    updateProgress(`Terjadi kesalahan: ${err.message}`, 0);
  } finally {
    state.isRunning = false;
    el.btnStart.disabled = false;
    el.btnPause.disabled = true;
    el.btnStop.disabled = true;
    el.btnPause.textContent = '⏸ Jeda';
  }
}

function populateSettingsUI() {
  const aiCfg = state.config.translation?.ai_compressor || {};
  el.inputApiKey.value = aiCfg.openrouter_api_key || '';
  el.inputAiModel.value = aiCfg.model || '';
  el.inputAiPolish.checked = aiCfg.polish_fluency !== false;

  const findFb = (id) => (aiCfg.fallback_providers || []).find((p) => p.id === id) || {};
  const groq = findFb('groq');
  const gemini = findFb('gemini');
  const requesty = findFb('requesty');
  const cf = findFb('cloudflare');
  const vercel = findFb('vercel');

  el.inputGroqKey.value = groq.api_key || '';
  el.inputGroqModel.value = groq.model || 'llama-3.3-70b-versatile';
  el.inputGeminiKey.value = gemini.api_key || '';
  el.inputGeminiModel.value = gemini.model || 'gemini-2.5-flash';
  el.inputRequestyKey.value = requesty.api_key || '';
  el.inputRequestyModel.value = requesty.model || 'google/gemini-2.0-flash-exp';
  el.inputCfAccountId.value = cf.account_id || '';
  el.inputCfKey.value = cf.api_key || '';
  el.inputCfModel.value = cf.model || '@cf/meta/llama-3.1-8b-instruct-fast';
  el.inputVercelKey.value = vercel.api_key || '';
  el.inputVercelModel.value = vercel.model || 'google/gemini-2.0-flash';

  el.inputGlossary.value = (state.config.glossary?.custom_terms || []).join(', ');
  refreshCacheStats();
}

async function refreshCacheStats() {
  const cacheName = state.config.translation?.local_model?.cache_name || 'transformers-cache';
  const stats = await getCacheStats(cacheName);
  if (!stats.supported) {
    el.cacheStatsText.textContent = 'Cache API tidak didukung di browser ini.';
  } else {
    const mb = (stats.totalBytes / (1024 * 1024)).toFixed(2);
    el.cacheStatsText.textContent = `${stats.count} file model tersimpan (${mb} MB).`;
  }
}

async function init() {
  // Protocol Guard
  if (window.location.protocol === 'file:') {
    el.protocolBanner.classList.remove('hidden');
  }

  // COI Status Badge
  if (window.crossOriginIsolated) {
    el.coiBadge.textContent = 'COI: Aktif (Multi-Thread)';
    el.coiBadge.classList.add('ok');
  } else {
    el.coiBadge.textContent = 'COI: Nonaktif (Single-Thread)';
    el.coiBadge.classList.add('fallback');
  }

  state.config = await loadConfig();
  state.translator = new HybridTranslator(state.config);
  el.toggleDebug.checked = Boolean(state.config.app?.debug_show_bounding_boxes);

  // Dropzone events
  el.dropzone.addEventListener('click', () => el.pdfInput.click());
  el.dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') el.pdfInput.click();
  });
  el.dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    el.dropzone.classList.add('dragover');
  });
  el.dropzone.addEventListener('dragleave', () => el.dropzone.classList.remove('dragover'));
  el.dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    el.dropzone.classList.remove('dragover');
    if (e.dataTransfer.files[0]) handleFileSelection(e.dataTransfer.files[0]);
  });
  el.pdfInput.addEventListener('change', (e) => {
    if (e.target.files[0]) handleFileSelection(e.target.files[0]);
  });

  // Pipeline controls
  el.btnStart.addEventListener('click', startTranslation);
  el.btnPause.addEventListener('click', () => {
    state.isPaused = !state.isPaused;
    el.btnPause.textContent = state.isPaused ? '▶ Lanjutkan' : '⏸ Jeda';
  });
  el.btnStop.addEventListener('click', () => {
    state.shouldStop = true;
    state.isPaused = false;
  });
  el.toggleDebug.addEventListener('change', (e) => {
    toggleAllDebugOverlays(e.target.checked);
  });

  // Download All
  el.btnDownloadAll.addEventListener('click', async () => {
    if (state.completedPages.length === 0) return;
    const merged = await mergeTranslatedPages(state.completedPages.map((p) => p.pdfBytes));
    downloadBlob(merged, `${state.originalFileName}_ID_lengkap.pdf`);
  });

  // Preview Modal
  el.btnClosePreview.addEventListener('click', () => el.previewModal.close());
  el.btnPreviewDownload.addEventListener('click', () => {
    const pageData = state.completedPages.find((p) => p.pageNum === state.previewPageNum);
    if (pageData) {
      downloadBlob(pageData.pdfBytes, `${state.originalFileName}_hal_${pageData.pageNum}_ID.pdf`);
    }
  });

  // Settings Modal
  el.btnOpenSettings.addEventListener('click', () => {
    populateSettingsUI();
    el.settingsModal.showModal();
  });
  el.btnCloseSettings.addEventListener('click', () => el.settingsModal.close());

  el.btnSaveSettings.addEventListener('click', () => {
    state.config.translation.ai_compressor.openrouter_api_key = el.inputApiKey.value.trim();
    state.config.translation.ai_compressor.model =
      el.inputAiModel.value.trim() || 'google/gemini-2.0-flash-exp:free';
    state.config.translation.ai_compressor.polish_fluency = Boolean(el.inputAiPolish.checked);

    const fbList = state.config.translation.ai_compressor.fallback_providers || [];
    const updateFb = (id, updates) => {
      const target = fbList.find((p) => p.id === id);
      if (target) Object.assign(target, updates);
    };
    updateFb('groq', {
      api_key: el.inputGroqKey.value.trim(),
      model: el.inputGroqModel.value.trim() || 'llama-3.3-70b-versatile',
    });
    updateFb('gemini', {
      api_key: el.inputGeminiKey.value.trim(),
      model: el.inputGeminiModel.value.trim() || 'gemini-2.5-flash',
    });
    updateFb('requesty', {
      api_key: el.inputRequestyKey.value.trim(),
      model: el.inputRequestyModel.value.trim() || 'google/gemini-2.0-flash-exp',
    });
    updateFb('cloudflare', {
      account_id: el.inputCfAccountId.value.trim(),
      api_key: el.inputCfKey.value.trim(),
      model: el.inputCfModel.value.trim() || '@cf/meta/llama-3.1-8b-instruct-fast',
    });
    updateFb('vercel', {
      api_key: el.inputVercelKey.value.trim(),
      model: el.inputVercelModel.value.trim() || 'google/gemini-2.0-flash',
    });

    state.config.glossary.custom_terms = el.inputGlossary.value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    saveUserConfig(state.config);
    state.translator.updateConfig(state.config);
    el.settingsModal.close();
  });

  el.btnResetConfig.addEventListener('click', async () => {
    state.config = await resetUserConfig();
    state.translator.updateConfig(state.config);
    populateSettingsUI();
  });

  // Model Backup Export / Import
  el.btnExportModel.addEventListener('click', async () => {
    try {
      const cacheName = state.config.translation?.local_model?.cache_name || 'transformers-cache';
      el.backupStatus.textContent = 'Mengekspor model...';
      const res = await exportModelZip(cacheName, (pct) => {
        el.backupStatus.textContent = `Mengekspor model... ${pct}%`;
      });
      el.backupStatus.textContent = `Berhasil mengekspor ${res.count} file.`;
    } catch (err) {
      el.backupStatus.textContent = `Gagal ekspor: ${err.message}`;
    }
  });

  el.inputImportModel.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const cacheName = state.config.translation?.local_model?.cache_name || 'transformers-cache';
      el.backupStatus.textContent = 'Mengimpor model...';
      const res = await importModelZip(file, cacheName, (pct) => {
        el.backupStatus.textContent = `Mengimpor model... ${pct}%`;
      });
      el.backupStatus.textContent = `Berhasil mengimpor ${res.count} file ke cache.`;
      refreshCacheStats();
    } catch (err) {
      el.backupStatus.textContent = `Gagal impor: ${err.message}`;
    }
  });
}

init();
