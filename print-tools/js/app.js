import {
  DEFAULT_PAPER_KEY,
  DEFAULT_MARGINS,
  getPaperDimensionsMm,
  validateMargins,
} from './paperConfig.js';
import { PdfPreviewController } from './pdfPreview.js';
import {
  buildPrePrintPdf,
  downloadPrePrintPdf,
  printPrePrintPdf,
} from './pdfExporter.js';

const state = {
  pdfBytes: null,
  fileName: '',
  fileSize: 0,
  pageCount: 0,
  currentPage: 1,
  paperKey: DEFAULT_PAPER_KEY,
  orientation: 'portrait',
  margins: { ...DEFAULT_MARGINS },
  linkMargins: false,
  isBusy: false,
};

const els = {
  dropzone: document.getElementById('dropzone'),
  fileInput: document.getElementById('file-input'),
  errorBanner: document.getElementById('error-banner'),
  fileMeta: document.getElementById('file-meta'),
  metaName: document.getElementById('meta-name'),
  metaSize: document.getElementById('meta-size'),
  metaPages: document.getElementById('meta-pages'),
  paperDimensionsLabel: document.getElementById('paper-dimensions-label'),
  orientationRadios: document.querySelectorAll('input[name="orientation"]'),
  linkMargins: document.getElementById('link-margins'),
  resetMarginsBtn: document.getElementById('reset-margins-btn'),
  marginInputs: {
    top: document.getElementById('margin-top'),
    right: document.getElementById('margin-right'),
    bottom: document.getElementById('margin-bottom'),
    left: document.getElementById('margin-left'),
  },
  printableInfo: document.getElementById('printable-info'),
  marginError: document.getElementById('margin-error'),
  downloadBtn: document.getElementById('download-btn'),
  printBtn: document.getElementById('print-btn'),
  prevPageBtn: document.getElementById('prev-page-btn'),
  nextPageBtn: document.getElementById('next-page-btn'),
  pageIndicator: document.getElementById('page-indicator'),
  previewEmpty: document.getElementById('preview-empty'),
  canvasWrapper: document.getElementById('canvas-wrapper'),
  previewCanvas: document.getElementById('preview-canvas'),
};

const previewController = new PdfPreviewController(els.previewCanvas);

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function showError(message) {
  els.errorBanner.textContent = message;
  els.errorBanner.hidden = false;
}

function clearError() {
  els.errorBanner.textContent = '';
  els.errorBanner.hidden = true;
}

function hasPdfMagicBytes(bytes) {
  if (!bytes || bytes.length < 5) return false;
  // %PDF-
  return (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

function syncMarginInputs() {
  for (const side of ['top', 'right', 'bottom', 'left']) {
    els.marginInputs[side].value = String(state.margins[side]);
  }
}

function updateUIState() {
  const paperMm = getPaperDimensionsMm(state.paperKey, state.orientation);
  els.paperDimensionsLabel.textContent = `${paperMm.widthMm} × ${paperMm.heightMm} mm`;

  const marginValidation = validateMargins(state.margins, paperMm);
  if (marginValidation.valid) {
    els.marginError.hidden = true;
    els.marginError.textContent = '';
    els.printableInfo.textContent = `Area cetak: ${marginValidation.printableWidthMm.toFixed(1)} × ${marginValidation.printableHeightMm.toFixed(1)} mm`;
  } else {
    els.marginError.hidden = false;
    els.marginError.textContent = marginValidation.error;
    els.printableInfo.textContent = 'Area cetak tidak valid.';
  }

  const hasPdf = Boolean(state.pdfBytes && state.pageCount > 0);
  const canExport = hasPdf && marginValidation.valid && !state.isBusy;

  els.downloadBtn.disabled = !canExport;
  els.printBtn.disabled = !canExport;

  els.prevPageBtn.disabled = !hasPdf || state.currentPage <= 1 || state.isBusy;
  els.nextPageBtn.disabled = !hasPdf || state.currentPage >= state.pageCount || state.isBusy;
  els.pageIndicator.textContent = hasPdf
    ? `Halaman ${state.currentPage} dari ${state.pageCount}`
    : 'Halaman 0 dari 0';

  els.previewEmpty.hidden = hasPdf;
  els.canvasWrapper.hidden = !hasPdf;
}

async function renderCurrentPage() {
  if (!state.pdfBytes) return;
  await previewController.preparePage(state.currentPage);
  previewController.renderPreview({
    paperKey: state.paperKey,
    orientation: state.orientation,
    margins: state.margins,
  });
}

async function handleFile(file) {
  clearError();
  if (!file) return;

  const isPdfMime = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdfMime) {
    showError('Format file tidak didukung. Harap pilih file PDF (.pdf).');
    return;
  }

  state.isBusy = true;
  updateUIState();

  try {
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    if (!hasPdfMagicBytes(bytes)) {
      throw new Error('File bukan dokumen PDF yang valid (header %PDF- tidak ditemukan).');
    }

    const { numPages } = await previewController.loadDocument(bytes);

    state.pdfBytes = bytes;
    state.fileName = file.name;
    state.fileSize = file.size;
    state.pageCount = numPages;
    state.currentPage = 1;

    els.metaName.textContent = file.name;
    els.metaName.title = file.name;
    els.metaSize.textContent = formatBytes(file.size);
    els.metaPages.textContent = `${numPages} hal`;
    els.fileMeta.hidden = false;

    updateUIState();
    await renderCurrentPage();
  } catch (err) {
    state.pdfBytes = null;
    state.pageCount = 0;
    state.currentPage = 1;
    els.fileMeta.hidden = true;
    showError(err?.message || 'Gagal memuat file PDF.');
  } finally {
    state.isBusy = false;
    updateUIState();
  }
}

function handleMarginInput(side, rawValue) {
  const parsed = Number.parseFloat(rawValue);
  const value = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;

  if (state.linkMargins) {
    state.margins = { top: value, right: value, bottom: value, left: value };
    syncMarginInputs();
  } else {
    state.margins[side] = value;
  }

  updateUIState();
  if (state.pdfBytes) {
    previewController.renderPreview({
      paperKey: state.paperKey,
      orientation: state.orientation,
      margins: state.margins,
    });
  }
}

async function runExport(mode) {
  if (!state.pdfBytes || state.isBusy) return;
  clearError();

  const paperMm = getPaperDimensionsMm(state.paperKey, state.orientation);
  const check = validateMargins(state.margins, paperMm);
  if (!check.valid) {
    showError(check.error);
    return;
  }

  state.isBusy = true;
  const targetBtn = mode === 'download' ? els.downloadBtn : els.printBtn;
  const originalLabel = targetBtn.textContent;
  targetBtn.textContent = 'Memproses PDF...';
  updateUIState();

  try {
    const outputBytes = await buildPrePrintPdf(state.pdfBytes, {
      paperKey: state.paperKey,
      orientation: state.orientation,
      margins: state.margins,
    });

    if (mode === 'download') {
      downloadPrePrintPdf(outputBytes, state.fileName);
    } else {
      printPrePrintPdf(outputBytes);
    }
  } catch (err) {
    showError(err?.message || 'Terjadi kesalahan saat memproses PDF.');
  } finally {
    targetBtn.textContent = originalLabel;
    state.isBusy = false;
    updateUIState();
  }
}

function bindEvents() {
  els.dropzone.addEventListener('click', () => els.fileInput.click());
  els.dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      els.fileInput.click();
    }
  });

  els.fileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = '';
  });

  els.dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    els.dropzone.classList.add('is-dragover');
  });

  els.dropzone.addEventListener('dragleave', () => {
    els.dropzone.classList.remove('is-dragover');
  });

  els.dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    els.dropzone.classList.remove('is-dragover');
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  });

  for (const radio of els.orientationRadios) {
    radio.addEventListener('change', (e) => {
      if (!e.target.checked) return;
      state.orientation = e.target.value;
      updateUIState();
      if (state.pdfBytes) {
        previewController.renderPreview({
          paperKey: state.paperKey,
          orientation: state.orientation,
          margins: state.margins,
        });
      }
    });
  }

  els.linkMargins.addEventListener('change', (e) => {
    state.linkMargins = e.target.checked;
    if (state.linkMargins) {
      const base = state.margins.top;
      state.margins = { top: base, right: base, bottom: base, left: base };
      syncMarginInputs();
      updateUIState();
      if (state.pdfBytes) {
        previewController.renderPreview({
          paperKey: state.paperKey,
          orientation: state.orientation,
          margins: state.margins,
        });
      }
    }
  });

  for (const [side, input] of Object.entries(els.marginInputs)) {
    input.addEventListener('input', (e) => handleMarginInput(side, e.target.value));
  }

  els.resetMarginsBtn.addEventListener('click', () => {
    state.margins = { ...DEFAULT_MARGINS };
    syncMarginInputs();
    updateUIState();
    if (state.pdfBytes) {
      previewController.renderPreview({
        paperKey: state.paperKey,
        orientation: state.orientation,
        margins: state.margins,
      });
    }
  });

  els.prevPageBtn.addEventListener('click', async () => {
    if (state.currentPage <= 1 || state.isBusy) return;
    state.currentPage -= 1;
    updateUIState();
    await renderCurrentPage();
  });

  els.nextPageBtn.addEventListener('click', async () => {
    if (state.currentPage >= state.pageCount || state.isBusy) return;
    state.currentPage += 1;
    updateUIState();
    await renderCurrentPage();
  });

  els.downloadBtn.addEventListener('click', () => runExport('download'));
  els.printBtn.addEventListener('click', () => runExport('print'));

  window.addEventListener('resize', () => {
    if (state.pdfBytes) {
      previewController.renderPreview({
        paperKey: state.paperKey,
        orientation: state.orientation,
        margins: state.margins,
      });
    }
  });
}

bindEvents();
updateUIState();
