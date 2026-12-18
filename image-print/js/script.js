(() => {
  'use strict';

  const PAPER_SIZES = {
    A4: { width: 210, height: 297, label: 'A4', borderlessSupported: true },
    Letter: { width: 215.9, height: 279.4, label: 'Letter', borderlessSupported: true },
    Legal: { width: 215.9, height: 355.6, label: 'Legal', borderlessSupported: false },
    F4: { width: 215, height: 330, label: 'F4', borderlessSupported: false },
    A3: { width: 297, height: 420, label: 'A3', borderlessSupported: false },
    A5: { width: 148, height: 210, label: 'A5', borderlessSupported: false },
    '4x6': { width: 101.6, height: 152.4, label: '4×6"', borderlessSupported: true },
    '5x7': { width: 127, height: 177.8, label: '5×7"', borderlessSupported: true },
    '8x10': { width: 203.2, height: 254, label: '8×10"', borderlessSupported: true },
    Square: { width: 127, height: 127, label: 'Square', borderlessSupported: true },
    BusinessCard: { width: 55, height: 91, label: 'Business Card', borderlessSupported: true },
  };

  const SUPPORTED_EXTENSIONS = new Set([
    'svg',
    'png',
    'jpg',
    'jpeg',
    'webp',
    'gif',
    'avif',
    'bmp',
    'ico',
  ]);

  const SUPPORTED_MIME_TYPES = new Set([
    'image/svg+xml',
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'image/avif',
    'image/bmp',
    'image/x-icon',
    'image/vnd.microsoft.icon',
  ]);

  const state = {
    images: [],
    settings: {
      paperSize: 'A4',
      paperCustom: { width: 210, height: 297 },
      orientation: 'auto',
      marginPreset: 'bordered',
      marginCustom: { top: 10, right: 10, bottom: 10, left: 10 },
      scaleMode: 'fit',
      scalePercent: 100,
      alignment: 'top-left',
    },
  };

  let lastConfirmedPaperSize = 'A4';
  let lastConfirmedMarginPreset = 'bordered';
  let nextImageId = 1;

  const els = {
    dropZone: document.getElementById('drop-zone'),
    fileInput: document.getElementById('file-input'),
    statusMessage: document.getElementById('status-message'),
    imageListWrapper: document.getElementById('image-list-wrapper'),
    imageList: document.getElementById('image-list'),
    imageCountLabel: document.getElementById('image-count-label'),
    btnClear: document.getElementById('btn-clear'),
    btnPrint: document.getElementById('btn-print'),
    paperSize: document.getElementById('paper-size'),
    orientation: document.getElementById('orientation'),
    marginPreset: document.getElementById('margin-preset'),
    marginInfo: document.getElementById('margin-info'),
    customMarginModal: document.getElementById('custom-margin-modal'),
    customMarginForm: document.getElementById('custom-margin-form'),
    customMarginTop: document.getElementById('custom-margin-top'),
    customMarginBottom: document.getElementById('custom-margin-bottom'),
    customMarginLeft: document.getElementById('custom-margin-left'),
    customMarginRight: document.getElementById('custom-margin-right'),
    btnCloseCustomMargin: document.getElementById('btn-close-custom-margin'),
    btnCancelCustomMargin: document.getElementById('btn-cancel-custom-margin'),
    customPaperModal: document.getElementById('custom-paper-modal'),
    customPaperForm: document.getElementById('custom-paper-form'),
    customPaperWidth: document.getElementById('custom-paper-width'),
    customPaperHeight: document.getElementById('custom-paper-height'),
    btnCloseCustomPaper: document.getElementById('btn-close-custom-paper'),
    btnCancelCustomPaper: document.getElementById('btn-cancel-custom-paper'),
    scaleMode: document.getElementById('scale-mode'),
    scalePercentGroup: document.getElementById('scale-percent-group'),
    scalePercent: document.getElementById('scale-percent'),
    scalePercentValue: document.getElementById('scale-percent-value'),
    alignment: document.getElementById('alignment'),
    previewPageInfo: document.getElementById('preview-page-info'),
    previewPaperInfo: document.getElementById('preview-paper-info'),
    emptyState: document.getElementById('empty-state'),
    printContainer: document.getElementById('print-container'),
    dynamicPageStyle: document.getElementById('dynamic-page-style'),
  };

  function getFileExtension(filename) {
    const parts = String(filename || '').toLowerCase().split('.');
    return parts.length > 1 ? parts.pop() : '';
  }

  function isSupportedImageFile(file) {
    if (!file) return false;
    if (SUPPORTED_MIME_TYPES.has(file.type)) return true;
    const ext = getFileExtension(file.name);
    return SUPPORTED_EXTENSIONS.has(ext);
  }

  function isSvgFile(file) {
    return (
      file.type === 'image/svg+xml' ||
      getFileExtension(file.name) === 'svg'
    );
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function setStatus(message, isError = false) {
    els.statusMessage.textContent = message;
    els.statusMessage.classList.toggle('is-error', isError);
  }

  function getEffectiveOrientation() {
    if (state.settings.orientation !== 'auto') {
      return state.settings.orientation;
    }
    const firstWithDims = state.images.find(
      (item) => item.naturalWidth > 0 && item.naturalHeight > 0
    );
    if (firstWithDims && firstWithDims.naturalWidth > firstWithDims.naturalHeight) {
      return 'landscape';
    }
    return 'portrait';
  }

  function getPageDimensionsMm() {
    const base =
      state.settings.paperSize === 'custom'
        ? {
            width: state.settings.paperCustom.width,
            height: state.settings.paperCustom.height,
            label: 'Kustom',
            borderlessSupported: false,
          }
        : PAPER_SIZES[state.settings.paperSize] || PAPER_SIZES.A4;
    const isLandscape = getEffectiveOrientation() === 'landscape';
    return {
      width: isLandscape ? base.height : base.width,
      height: isLandscape ? base.width : base.height,
      label: base.label,
      borderlessSupported: base.borderlessSupported,
    };
  }

  function clampPaperMm(value) {
    const parsed = Number.parseFloat(value);
    if (!Number.isFinite(parsed) || parsed < 20) return 20;
    if (parsed > 2000) return 2000;
    return Math.round(parsed * 10) / 10;
  }

  function openCustomPaperModal() {
    els.customPaperWidth.value = state.settings.paperCustom.width;
    els.customPaperHeight.value = state.settings.paperCustom.height;
    els.customPaperModal.showModal();
  }

  function closeCustomPaperModal(restorePrevious) {
    if (restorePrevious) {
      state.settings.paperSize = lastConfirmedPaperSize;
      els.paperSize.value = lastConfirmedPaperSize;
    }
    if (els.customPaperModal.open) {
      els.customPaperModal.close();
    }
  }

  function getMarginsMm() {
    const { marginPreset, marginCustom, paperSize } = state.settings;
    if (marginPreset === 'bordered') {
      if (paperSize === 'Letter' || paperSize === 'Legal') {
        return { top: 3, right: 6.3, bottom: 5, left: 6.4 };
      }
      return { top: 3, right: 3.4, bottom: 5, left: 3.4 };
    }
    if (marginPreset === 'borderless') {
      return { top: 0, right: 0, bottom: 0, left: 0 };
    }
    if (marginPreset === 'custom') {
      return { ...marginCustom };
    }
    const uniform = Number.parseFloat(marginPreset) || 0;
    return { top: uniform, right: uniform, bottom: uniform, left: uniform };
  }

  function clampMarginMm(value) {
    const parsed = Number.parseFloat(value);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    if (parsed > 100) return 100;
    return Math.round(parsed * 10) / 10;
  }

  function openCustomMarginModal() {
    const { top, right, bottom, left } = state.settings.marginCustom;
    els.customMarginTop.value = top;
    els.customMarginBottom.value = bottom;
    els.customMarginLeft.value = left;
    els.customMarginRight.value = right;
    els.customMarginModal.showModal();
  }

  function closeCustomMarginModal(restorePrevious) {
    if (restorePrevious) {
      state.settings.marginPreset = lastConfirmedMarginPreset;
      els.marginPreset.value = lastConfirmedMarginPreset;
    }
    if (els.customMarginModal.open) {
      els.customMarginModal.close();
    }
  }

  function formatMm(value) {
    return String(value).replace('.', ',');
  }

  function applyPageSettings() {
    const { width, height, label, borderlessSupported } = getPageDimensionsMm();
    const m = getMarginsMm();
    const rootStyle = document.documentElement.style;

    rootStyle.setProperty('--page-width', `${width}mm`);
    rootStyle.setProperty('--page-height', `${height}mm`);
    rootStyle.setProperty('--page-aspect-ratio', `${width} / ${height}`);
    rootStyle.setProperty(
      '--print-margin',
      `${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm`
    );
    rootStyle.setProperty('--image-scale-percent', `${state.settings.scalePercent}%`);

    els.dynamicPageStyle.textContent = `@page { size: ${width}mm ${height}mm; margin: 0; }`;

    const effectiveOrientation = getEffectiveOrientation();
    const orientationText =
      effectiveOrientation === 'landscape' ? 'Landscape' : 'Portrait';
    const orientationLabel =
      state.settings.orientation === 'auto'
        ? `Auto (${orientationText})`
        : orientationText;
    els.previewPaperInfo.textContent = `${label} ${orientationLabel} (${width} × ${height} mm)`;

    let marginText = `Atas ${formatMm(m.top)} mm, Kanan ${formatMm(m.right)} mm, Bawah ${formatMm(m.bottom)} mm, Kiri ${formatMm(m.left)} mm`;
    if (state.settings.marginPreset === 'borderless' && !borderlessSupported) {
      marginText +=
        ' • Catatan: Borderless Canon PIXMA G1010 mendukung A4, Letter, 4×6", 5×7", 8×10", Square, dan Business Card.';
    }
    els.marginInfo.textContent = marginText;

    updatePreviewAttributes();
  }

  function updatePreviewAttributes() {
    const inners = els.printContainer.querySelectorAll('.print-page-inner');
    inners.forEach((inner) => {
      inner.setAttribute('data-align', state.settings.alignment);
    });

    const imgs = els.printContainer.querySelectorAll('.print-image');
    imgs.forEach((img) => {
      img.setAttribute('data-scale', state.settings.scaleMode);
    });
  }

  function addFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    let addedCount = 0;
    let skippedCount = 0;

    files.forEach((file) => {
      if (!isSupportedImageFile(file)) {
        skippedCount += 1;
        return;
      }

      const svg = isSvgFile(file);
      const objectUrl = URL.createObjectURL(file);
      const ext = getFileExtension(file.name).toUpperCase();
      const formatLabel = svg ? 'SVG (Vektor)' : ext || 'IMG';

      state.images.push({
        id: nextImageId++,
        name: file.name || `gambar-${nextImageId}.${svg ? 'svg' : 'png'}`,
        formatLabel,
        isSvg: svg,
        size: file.size,
        objectUrl,
        naturalWidth: 0,
        naturalHeight: 0,
      });
      addedCount += 1;
    });

    if (addedCount > 0) {
      renderAll();
      const skippedNote =
        skippedCount > 0 ? ` (${skippedCount} file tidak didukung dilewati)` : '';
      setStatus(`${addedCount} gambar ditambahkan.${skippedNote}`, false);
    } else if (skippedCount > 0) {
      setStatus(
        'Format file tidak didukung. Gunakan SVG, PNG, JPG, WebP, GIF, AVIF, BMP, atau ICO.',
        true
      );
    }
  }

  function removeImage(id) {
    const index = state.images.findIndex((item) => item.id === id);
    if (index === -1) return;
    const [removed] = state.images.splice(index, 1);
    URL.revokeObjectURL(removed.objectUrl);
    renderAll();
    setStatus(`"${removed.name}" dihapus.`, false);
  }

  function moveImage(id, direction) {
    const index = state.images.findIndex((item) => item.id === id);
    if (index === -1) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= state.images.length) return;

    const temp = state.images[index];
    state.images[index] = state.images[targetIndex];
    state.images[targetIndex] = temp;
    renderAll();
  }

  function clearAllImages() {
    state.images.forEach((item) => URL.revokeObjectURL(item.objectUrl));
    state.images = [];
    renderAll();
    setStatus('Semua gambar dihapus.', false);
  }

  function renderImageList() {
    const count = state.images.length;
    els.imageListWrapper.hidden = count === 0;
    els.imageCountLabel.textContent = `${count} gambar`;
    els.btnPrint.disabled = count === 0;

    els.imageList.textContent = '';

    state.images.forEach((item, index) => {
      const li = document.createElement('li');
      li.className = 'image-item';

      const info = document.createElement('div');
      info.className = 'image-item-info';

      const nameEl = document.createElement('span');
      nameEl.className = 'image-item-name';
      nameEl.textContent = item.name;
      nameEl.title = item.name;

      const meta = document.createElement('div');
      meta.className = 'image-item-meta';

      const badge = document.createElement('span');
      badge.className = item.isSvg ? 'badge badge-svg' : 'badge';
      badge.textContent = item.formatLabel;

      const sizeEl = document.createElement('span');
      const dimText =
        item.naturalWidth > 0 && item.naturalHeight > 0
          ? ` • ${item.naturalWidth}×${item.naturalHeight}px`
          : '';
      sizeEl.textContent = `${formatBytes(item.size)}${dimText}`;

      meta.appendChild(badge);
      meta.appendChild(sizeEl);
      info.appendChild(nameEl);
      info.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'image-item-actions';

      const btnUp = document.createElement('button');
      btnUp.type = 'button';
      btnUp.className = 'icon-btn';
      btnUp.textContent = '↑';
      btnUp.title = 'Pindah ke atas';
      btnUp.setAttribute('aria-label', `Pindah ${item.name} ke atas`);
      btnUp.disabled = index === 0;
      btnUp.addEventListener('click', () => moveImage(item.id, -1));

      const btnDown = document.createElement('button');
      btnDown.type = 'button';
      btnDown.className = 'icon-btn';
      btnDown.textContent = '↓';
      btnDown.title = 'Pindah ke bawah';
      btnDown.setAttribute('aria-label', `Pindah ${item.name} ke bawah`);
      btnDown.disabled = index === count - 1;
      btnDown.addEventListener('click', () => moveImage(item.id, 1));

      const btnRemove = document.createElement('button');
      btnRemove.type = 'button';
      btnRemove.className = 'icon-btn icon-btn-danger';
      btnRemove.textContent = '×';
      btnRemove.title = 'Hapus gambar';
      btnRemove.setAttribute('aria-label', `Hapus ${item.name}`);
      btnRemove.addEventListener('click', () => removeImage(item.id));

      actions.appendChild(btnUp);
      actions.appendChild(btnDown);
      actions.appendChild(btnRemove);

      li.appendChild(info);
      li.appendChild(actions);
      els.imageList.appendChild(li);
    });
  }

  function renderPrintPreview() {
    const count = state.images.length;
    els.emptyState.hidden = count > 0;
    els.previewPageInfo.textContent =
      count === 0 ? 'Belum ada halaman' : `${count} halaman`;

    els.printContainer.textContent = '';

    state.images.forEach((item) => {
      const page = document.createElement('div');
      page.className = 'print-page';

      const inner = document.createElement('div');
      inner.className = 'print-page-inner';
      inner.setAttribute('data-align', state.settings.alignment);

      const img = document.createElement('img');
      img.className = 'print-image';
      img.src = item.objectUrl;
      img.alt = item.name;
      img.setAttribute('data-scale', state.settings.scaleMode);

      img.addEventListener('load', () => {
        if (img.naturalWidth && img.naturalHeight) {
          item.naturalWidth = img.naturalWidth;
          item.naturalHeight = img.naturalHeight;
          renderImageList();
          if (state.settings.orientation === 'auto') {
            applyPageSettings();
          }
        }
      });

      inner.appendChild(img);
      page.appendChild(inner);
      els.printContainer.appendChild(page);
    });
  }

  function renderAll() {
    renderImageList();
    renderPrintPreview();
    applyPageSettings();
  }

  function handlePaste(event) {
    const clipboardData = event.clipboardData;
    if (!clipboardData) return;

    const files = [];
    if (clipboardData.files && clipboardData.files.length > 0) {
      files.push(...clipboardData.files);
    } else if (clipboardData.items) {
      Array.from(clipboardData.items).forEach((item) => {
        if (item.kind === 'file') {
          const file = item.getAsFile();
          if (file) files.push(file);
        }
      });
    }

    if (files.length > 0) {
      event.preventDefault();
      addFiles(files);
      return;
    }

    const text = clipboardData.getData('text/plain');
    if (text && text.trim().startsWith('<svg')) {
      event.preventDefault();
      const svgBlob = new Blob([text.trim()], { type: 'image/svg+xml' });
      const svgFile = new File([svgBlob], `clipboard-${Date.now()}.svg`, {
        type: 'image/svg+xml',
      });
      addFiles([svgFile]);
    }
  }

  function bindEvents() {
    els.dropZone.addEventListener('click', () => {
      els.fileInput.click();
    });

    els.dropZone.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        els.fileInput.click();
      }
    });

    els.fileInput.addEventListener('change', (event) => {
      addFiles(event.target.files);
      els.fileInput.value = '';
    });

    els.dropZone.addEventListener('dragover', (event) => {
      event.preventDefault();
      els.dropZone.classList.add('is-dragover');
    });

    els.dropZone.addEventListener('dragleave', () => {
      els.dropZone.classList.remove('is-dragover');
    });

    els.dropZone.addEventListener('drop', (event) => {
      event.preventDefault();
      els.dropZone.classList.remove('is-dragover');
      if (event.dataTransfer && event.dataTransfer.files) {
        addFiles(event.dataTransfer.files);
      }
    });

    document.addEventListener('paste', handlePaste);

    els.btnClear.addEventListener('click', clearAllImages);

    els.btnPrint.addEventListener('click', () => {
      if (state.images.length === 0) return;
      window.print();
    });

    els.paperSize.addEventListener('change', (event) => {
      const value = event.target.value;
      if (value === 'custom') {
        openCustomPaperModal();
      } else {
        state.settings.paperSize = value;
        lastConfirmedPaperSize = value;
        applyPageSettings();
      }
    });

    els.customPaperForm.addEventListener('submit', (event) => {
      event.preventDefault();
      state.settings.paperCustom = {
        width: clampPaperMm(els.customPaperWidth.value),
        height: clampPaperMm(els.customPaperHeight.value),
      };
      state.settings.paperSize = 'custom';
      lastConfirmedPaperSize = 'custom';
      els.paperSize.value = 'custom';
      closeCustomPaperModal(false);
      applyPageSettings();
    });

    els.btnCloseCustomPaper.addEventListener('click', () => {
      closeCustomPaperModal(true);
    });

    els.btnCancelCustomPaper.addEventListener('click', () => {
      closeCustomPaperModal(true);
    });

    els.customPaperModal.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeCustomPaperModal(true);
    });

    els.customPaperModal.addEventListener('click', (event) => {
      if (event.target === els.customPaperModal) {
        closeCustomPaperModal(true);
      }
    });

    els.orientation.addEventListener('change', (event) => {
      state.settings.orientation = event.target.value;
      applyPageSettings();
    });

    els.marginPreset.addEventListener('change', (event) => {
      const value = event.target.value;
      if (value === 'custom') {
        openCustomMarginModal();
      } else {
        state.settings.marginPreset = value;
        lastConfirmedMarginPreset = value;
        applyPageSettings();
      }
    });

    els.customMarginForm.addEventListener('submit', (event) => {
      event.preventDefault();
      state.settings.marginCustom = {
        top: clampMarginMm(els.customMarginTop.value),
        bottom: clampMarginMm(els.customMarginBottom.value),
        left: clampMarginMm(els.customMarginLeft.value),
        right: clampMarginMm(els.customMarginRight.value),
      };
      state.settings.marginPreset = 'custom';
      lastConfirmedMarginPreset = 'custom';
      els.marginPreset.value = 'custom';
      closeCustomMarginModal(false);
      applyPageSettings();
    });

    els.btnCloseCustomMargin.addEventListener('click', () => {
      closeCustomMarginModal(true);
    });

    els.btnCancelCustomMargin.addEventListener('click', () => {
      closeCustomMarginModal(true);
    });

    els.customMarginModal.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeCustomMarginModal(true);
    });

    els.customMarginModal.addEventListener('click', (event) => {
      if (event.target === els.customMarginModal) {
        closeCustomMarginModal(true);
      }
    });

    els.scaleMode.addEventListener('change', (event) => {
      state.settings.scaleMode = event.target.value;
      els.scalePercentGroup.hidden = state.settings.scaleMode !== 'percent';
      applyPageSettings();
    });

    els.scalePercent.addEventListener('input', (event) => {
      const parsed = Number.parseInt(event.target.value, 10) || 100;
      state.settings.scalePercent = parsed;
      els.scalePercentValue.textContent = `${parsed}%`;
      applyPageSettings();
    });

    els.alignment.addEventListener('change', (event) => {
      state.settings.alignment = event.target.value;
      applyPageSettings();
    });

    window.addEventListener('beforeunload', () => {
      state.images.forEach((item) => URL.revokeObjectURL(item.objectUrl));
    });
  }

  bindEvents();
  applyPageSettings();
})();
