'use strict';

(() => {
  /** @type {{ baseImage: { img: HTMLImageElement, width: number, height: number, name: string, thumbUrl: string } | null, layers: Array<{ id: string, name: string, img: HTMLImageElement, width: number, height: number, x: number, y: number, scale: number, rotation: number, opacity: number, visible: boolean, thumbUrl: string }>, selectedLayerId: string | null }} */
  const state = {
    baseImage: null,
    layers: [],
    selectedLayerId: null
  };

  const view = {
    displayWidth: 0,
    displayHeight: 0,
    scale: 1
  };

  const interaction = {
    mode: null, // 'move' | 'resize' | 'rotate'
    pointerId: null,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    origScale: 1,
    origRotation: 0,
    startDist: 1,
    startAngle: 0
  };

  let layerCounter = 0;
  let exportDebounceId = null;
  let cachedExportBlob = null;

  // DOM Elements
  const baseImageInput = document.getElementById('baseImageInput');
  const overlayImageInput = document.getElementById('overlayImageInput');
  const openBaseBtn = document.getElementById('openBaseBtn');
  const addOverlayBtn = document.getElementById('addOverlayBtn');
  const exportBtn = document.getElementById('exportBtn');

  const stageArea = document.querySelector('.stage-area');
  const dropzone = document.getElementById('dropzone');
  const canvasWrapper = document.getElementById('canvasWrapper');
  const editorCanvas = document.getElementById('editorCanvas');
  const ctx = editorCanvas.getContext('2d');
  const stageFooter = document.getElementById('stageFooter');
  const canvasInfo = document.getElementById('canvasInfo');
  const deselectBtn = document.getElementById('deselectBtn');

  const layerList = document.getElementById('layerList');
  const layerCount = document.getElementById('layerCount');
  const transformEmpty = document.getElementById('transformEmpty');
  const transformControls = document.getElementById('transformControls');
  const scaleSlider = document.getElementById('scaleSlider');
  const scaleValue = document.getElementById('scaleValue');
  const rotationSlider = document.getElementById('rotationSlider');
  const rotationValue = document.getElementById('rotationValue');
  const opacitySlider = document.getElementById('opacitySlider');
  const opacityValue = document.getElementById('opacityValue');
  const centerLayerBtn = document.getElementById('centerLayerBtn');
  const resetTransformBtn = document.getElementById('resetTransformBtn');

  const exportDialog = document.getElementById('exportDialog');
  const closeExportBtn = document.getElementById('closeExportBtn');
  const cancelExportBtn = document.getElementById('cancelExportBtn');
  const downloadExportBtn = document.getElementById('downloadExportBtn');
  const exportFormat = document.getElementById('exportFormat');
  const qualityGroup = document.getElementById('qualityGroup');
  const exportQuality = document.getElementById('exportQuality');
  const exportQualityValue = document.getElementById('exportQualityValue');
  const qualityHint = document.getElementById('qualityHint');
  const exportFilename = document.getElementById('exportFilename');
  const exportResolution = document.getElementById('exportResolution');
  const exportFileSize = document.getElementById('exportFileSize');

  const HANDLE_RADIUS_PX = 8;
  const ROTATE_OFFSET_PX = 28;

  // Helpers
  function readImageFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        reject(new Error('File bukan gambar yang valid.'));
        return;
      }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        resolve({ img, url, name: file.name });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Gagal memuat gambar.'));
      };
      img.src = url;
    });
  }

  function getSelectedLayer() {
    return state.layers.find((layer) => layer.id === state.selectedLayerId) || null;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    return `${(kb / 1024).toFixed(2)} MB`;
  }

  function stripExtension(filename) {
    return filename.replace(/\.[^/.]+$/, '');
  }

  // Image Loading
  async function loadBaseImage(file) {
    try {
      const { img, url, name } = await readImageFile(file);
      if (state.baseImage && state.baseImage.thumbUrl) {
        URL.revokeObjectURL(state.baseImage.thumbUrl);
      }

      state.baseImage = {
        img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        name,
        thumbUrl: url
      };

      dropzone.hidden = true;
      canvasWrapper.hidden = false;
      stageFooter.hidden = false;
      addOverlayBtn.disabled = false;
      exportBtn.disabled = false;

      canvasInfo.textContent = `${state.baseImage.width} × ${state.baseImage.height} px`;
      exportFilename.value = `${stripExtension(name)}-edited`;

      fitCanvasToStage();
      render();
      renderLayerList();
      syncTransformPanel();
    } catch (err) {
      alert(err.message);
    }
  }

  async function addOverlayFiles(files) {
    if (!state.baseImage) return;

    const fileList = Array.from(files);
    for (const file of fileList) {
      try {
        const { img, url, name } = await readImageFile(file);
        const baseMin = Math.min(state.baseImage.width, state.baseImage.height);
        const overlayMax = Math.max(img.naturalWidth, img.naturalHeight);
        let initialScale = 1;
        if (overlayMax > baseMin * 0.45) {
          initialScale = (baseMin * 0.45) / overlayMax;
        }

        layerCounter += 1;
        const layer = {
          id: `layer-${layerCounter}`,
          name: stripExtension(name),
          img,
          width: img.naturalWidth,
          height: img.naturalHeight,
          x: state.baseImage.width / 2,
          y: state.baseImage.height / 2,
          scale: clamp(Number(initialScale.toFixed(2)), 0.1, 3),
          rotation: 0,
          opacity: 1,
          visible: true,
          thumbUrl: url
        };

        state.layers.push(layer);
        state.selectedLayerId = layer.id;
      } catch (err) {
        alert(err.message);
      }
    }

    render();
    renderLayerList();
    syncTransformPanel();
  }

  // Canvas Sizing & Rendering
  function fitCanvasToStage() {
    if (!state.baseImage) return;

    const rect = canvasWrapper.getBoundingClientRect();
    const maxW = Math.max(100, rect.width);
    const maxH = Math.max(100, rect.height);

    const imgRatio = state.baseImage.width / state.baseImage.height;
    let displayW = maxW;
    let displayH = displayW / imgRatio;

    if (displayH > maxH) {
      displayH = maxH;
      displayW = displayH * imgRatio;
    }

    const dpr = window.devicePixelRatio || 1;
    view.displayWidth = Math.round(displayW);
    view.displayHeight = Math.round(displayH);
    view.scale = view.displayWidth / state.baseImage.width;

    editorCanvas.style.width = `${view.displayWidth}px`;
    editorCanvas.style.height = `${view.displayHeight}px`;
    editorCanvas.width = Math.round(view.displayWidth * dpr);
    editorCanvas.height = Math.round(view.displayHeight * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawScene(targetCtx, targetScale) {
    if (!state.baseImage) return;

    targetCtx.save();
    targetCtx.scale(targetScale, targetScale);
    targetCtx.drawImage(state.baseImage.img, 0, 0, state.baseImage.width, state.baseImage.height);

    for (const layer of state.layers) {
      if (!layer.visible) continue;

      targetCtx.save();
      targetCtx.globalAlpha = layer.opacity;
      targetCtx.translate(layer.x, layer.y);
      targetCtx.rotate((layer.rotation * Math.PI) / 180);
      targetCtx.scale(layer.scale, layer.scale);
      targetCtx.drawImage(
        layer.img,
        -layer.width / 2,
        -layer.height / 2,
        layer.width,
        layer.height
      );
      targetCtx.restore();
    }

    targetCtx.restore();
  }

  function drawSelectionOverlay() {
    const layer = getSelectedLayer();
    if (!layer || !layer.visible) return;

    const halfW = (layer.width * layer.scale * view.scale) / 2;
    const halfH = (layer.height * layer.scale * view.scale) / 2;
    const cx = layer.x * view.scale;
    const cy = layer.y * view.scale;
    const rad = (layer.rotation * Math.PI) / 180;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rad);

    // Bounding box
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-halfW, -halfH, halfW * 2, halfH * 2);

    // Rotation stem
    ctx.beginPath();
    ctx.moveTo(0, -halfH);
    ctx.lineTo(0, -halfH - ROTATE_OFFSET_PX);
    ctx.stroke();

    // Rotation handle
    ctx.fillStyle = '#3b82f6';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -halfH - ROTATE_OFFSET_PX, HANDLE_RADIUS_PX, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Corner resize handles
    const corners = [
      [-halfW, -halfH],
      [halfW, -halfH],
      [halfW, halfH],
      [-halfW, halfH]
    ];

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2;
    for (const [hx, hy] of corners) {
      ctx.beginPath();
      ctx.arc(hx, hy, HANDLE_RADIUS_PX - 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  function render() {
    if (!state.baseImage) return;
    ctx.clearRect(0, 0, view.displayWidth, view.displayHeight);
    drawScene(ctx, view.scale);
    drawSelectionOverlay();
  }

  // Coordinate & Hit Testing
  function clientToCanvas(clientX, clientY) {
    const rect = editorCanvas.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  }

  function canvasToLayerLocal(px, py, layer) {
    const dx = px - layer.x * view.scale;
    const dy = py - layer.y * view.scale;
    const rad = (-layer.rotation * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return {
      x: dx * cos - dy * sin,
      y: dx * sin + dy * cos
    };
  }

  function hitTestSelectedHandles(px, py) {
    const layer = getSelectedLayer();
    if (!layer || !layer.visible) return null;

    const local = canvasToLayerLocal(px, py, layer);
    const halfW = (layer.width * layer.scale * view.scale) / 2;
    const halfH = (layer.height * layer.scale * view.scale) / 2;
    const hitRadius = HANDLE_RADIUS_PX + 6;

    // Rotation handle
    const rotDist = Math.hypot(local.x, local.y - (-halfH - ROTATE_OFFSET_PX));
    if (rotDist <= hitRadius) {
      return 'rotate';
    }

    // Corner resize handles
    const corners = [
      [-halfW, -halfH],
      [halfW, -halfH],
      [halfW, halfH],
      [-halfW, halfH]
    ];
    for (const [hx, hy] of corners) {
      if (Math.hypot(local.x - hx, local.y - hy) <= hitRadius) {
        return 'resize';
      }
    }

    return null;
  }

  function hitTestLayerBody(px, py) {
    for (let i = state.layers.length - 1; i >= 0; i -= 1) {
      const layer = state.layers[i];
      if (!layer.visible) continue;

      const local = canvasToLayerLocal(px, py, layer);
      const halfW = (layer.width * layer.scale * view.scale) / 2;
      const halfH = (layer.height * layer.scale * view.scale) / 2;

      if (Math.abs(local.x) <= halfW && Math.abs(local.y) <= halfH) {
        return layer;
      }
    }
    return null;
  }

  // Pointer Events on Canvas
  editorCanvas.addEventListener('pointerdown', (e) => {
    if (!state.baseImage) return;
    const pos = clientToCanvas(e.clientX, e.clientY);

    const handleMode = hitTestSelectedHandles(pos.x, pos.y);
    if (handleMode) {
      const layer = getSelectedLayer();
      interaction.mode = handleMode;
      interaction.pointerId = e.pointerId;
      interaction.startX = pos.x;
      interaction.startY = pos.y;
      interaction.origScale = layer.scale;
      interaction.origRotation = layer.rotation;

      const cx = layer.x * view.scale;
      const cy = layer.y * view.scale;
      interaction.startDist = Math.max(10, Math.hypot(pos.x - cx, pos.y - cy));
      interaction.startAngle = Math.atan2(pos.y - cy, pos.x - cx);

      editorCanvas.setPointerCapture(e.pointerId);
      return;
    }

    const hitLayer = hitTestLayerBody(pos.x, pos.y);
    if (hitLayer) {
      state.selectedLayerId = hitLayer.id;
      interaction.mode = 'move';
      interaction.pointerId = e.pointerId;
      interaction.startX = pos.x;
      interaction.startY = pos.y;
      interaction.origX = hitLayer.x;
      interaction.origY = hitLayer.y;

      editorCanvas.setPointerCapture(e.pointerId);
      render();
      renderLayerList();
      syncTransformPanel();
      return;
    }

    if (state.selectedLayerId !== null) {
      state.selectedLayerId = null;
      render();
      renderLayerList();
      syncTransformPanel();
    }
  });

  editorCanvas.addEventListener('pointermove', (e) => {
    if (!interaction.mode || e.pointerId !== interaction.pointerId) return;
    const layer = getSelectedLayer();
    if (!layer) return;

    const pos = clientToCanvas(e.clientX, e.clientY);

    if (interaction.mode === 'move') {
      const dx = (pos.x - interaction.startX) / view.scale;
      const dy = (pos.y - interaction.startY) / view.scale;
      layer.x = interaction.origX + dx;
      layer.y = interaction.origY + dy;
    } else if (interaction.mode === 'resize') {
      const cx = layer.x * view.scale;
      const cy = layer.y * view.scale;
      const currentDist = Math.max(10, Math.hypot(pos.x - cx, pos.y - cy));
      const ratio = currentDist / interaction.startDist;
      layer.scale = clamp(interaction.origScale * ratio, 0.1, 3);
      syncTransformPanel();
    } else if (interaction.mode === 'rotate') {
      const cx = layer.x * view.scale;
      const cy = layer.y * view.scale;
      const currentAngle = Math.atan2(pos.y - cy, pos.x - cx);
      const deltaDeg = ((currentAngle - interaction.startAngle) * 180) / Math.PI;
      let nextDeg = Math.round(interaction.origRotation + deltaDeg);
      if (nextDeg > 180) nextDeg -= 360;
      if (nextDeg < -180) nextDeg += 360;
      layer.rotation = clamp(nextDeg, -180, 180);
      syncTransformPanel();
    }

    render();
  });

  function endPointerInteraction(e) {
    if (interaction.pointerId === e.pointerId) {
      interaction.mode = null;
      interaction.pointerId = null;
    }
  }

  editorCanvas.addEventListener('pointerup', endPointerInteraction);
  editorCanvas.addEventListener('pointercancel', endPointerInteraction);

  // Layer List UI
  function renderLayerList() {
    layerList.innerHTML = '';

    if (!state.baseImage) {
      layerCount.textContent = '0';
      const li = document.createElement('li');
      li.className = 'empty-note';
      li.textContent = 'Belum ada gambar dasar dimuat.';
      layerList.appendChild(li);
      return;
    }

    layerCount.textContent = String(state.layers.length);

    // Render overlay layers top-to-bottom
    for (let i = state.layers.length - 1; i >= 0; i -= 1) {
      const layer = state.layers[i];
      const li = document.createElement('li');
      li.className = 'layer-item';
      if (layer.id === state.selectedLayerId) li.classList.add('is-selected');
      if (!layer.visible) li.classList.add('is-hidden');

      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'layer-select-btn';
      selectBtn.addEventListener('click', () => {
        state.selectedLayerId = layer.id;
        render();
        renderLayerList();
        syncTransformPanel();
      });

      const thumb = document.createElement('img');
      thumb.className = 'layer-thumb';
      thumb.src = layer.thumbUrl;
      thumb.alt = `Pratinjau ${layer.name}`;
      thumb.width = 34;
      thumb.height = 34;

      const meta = document.createElement('div');
      meta.className = 'layer-meta';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'layer-name';
      nameSpan.textContent = layer.name;

      const roleSpan = document.createElement('span');
      roleSpan.className = 'layer-role';
      roleSpan.textContent = `${layer.width} × ${layer.height} px`;

      meta.append(nameSpan, roleSpan);
      selectBtn.append(thumb, meta);

      const actions = document.createElement('div');
      actions.className = 'layer-actions';

      const visBtn = document.createElement('button');
      visBtn.type = 'button';
      visBtn.className = 'layer-action-btn';
      visBtn.title = layer.visible ? 'Sembunyikan layer' : 'Tampilkan layer';
      visBtn.setAttribute('aria-label', visBtn.title);
      visBtn.textContent = layer.visible ? '👁' : '🚫';
      visBtn.addEventListener('click', () => {
        layer.visible = !layer.visible;
        render();
        renderLayerList();
      });

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'layer-action-btn';
      upBtn.title = 'Naikkan urutan layer';
      upBtn.setAttribute('aria-label', upBtn.title);
      upBtn.textContent = '↑';
      upBtn.disabled = i === state.layers.length - 1;
      upBtn.addEventListener('click', () => {
        const temp = state.layers[i + 1];
        state.layers[i + 1] = layer;
        state.layers[i] = temp;
        render();
        renderLayerList();
      });

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'layer-action-btn';
      downBtn.title = 'Turunkan urutan layer';
      downBtn.setAttribute('aria-label', downBtn.title);
      downBtn.textContent = '↓';
      downBtn.disabled = i === 0;
      downBtn.addEventListener('click', () => {
        const temp = state.layers[i - 1];
        state.layers[i - 1] = layer;
        state.layers[i] = temp;
        render();
        renderLayerList();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'layer-action-btn is-danger';
      delBtn.title = 'Hapus layer';
      delBtn.setAttribute('aria-label', delBtn.title);
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', () => {
        URL.revokeObjectURL(layer.thumbUrl);
        state.layers.splice(i, 1);
        if (state.selectedLayerId === layer.id) {
          state.selectedLayerId = null;
        }
        render();
        renderLayerList();
        syncTransformPanel();
      });

      actions.append(visBtn, upBtn, downBtn, delBtn);
      li.append(selectBtn, actions);
      layerList.appendChild(li);
    }

    // Locked base image entry at bottom
    const baseLi = document.createElement('li');
    baseLi.className = 'layer-item';

    const baseSelect = document.createElement('div');
    baseSelect.className = 'layer-select-btn';

    const baseThumb = document.createElement('img');
    baseThumb.className = 'layer-thumb';
    baseThumb.src = state.baseImage.thumbUrl;
    baseThumb.alt = 'Gambar Dasar';
    baseThumb.width = 34;
    baseThumb.height = 34;

    const baseMeta = document.createElement('div');
    baseMeta.className = 'layer-meta';

    const baseName = document.createElement('span');
    baseName.className = 'layer-name';
    baseName.textContent = stripExtension(state.baseImage.name);

    const baseRole = document.createElement('span');
    baseRole.className = 'layer-role';
    baseRole.textContent = `Gambar Dasar • ${state.baseImage.width} × ${state.baseImage.height}`;

    baseMeta.append(baseName, baseRole);
    baseSelect.append(baseThumb, baseMeta);
    baseLi.appendChild(baseSelect);
    layerList.appendChild(baseLi);
  }

  // Transform Panel Sync
  function syncTransformPanel() {
    const layer = getSelectedLayer();
    if (!layer) {
      transformEmpty.hidden = false;
      transformControls.hidden = true;
      deselectBtn.hidden = true;
      return;
    }

    transformEmpty.hidden = true;
    transformControls.hidden = false;
    deselectBtn.hidden = false;

    const scalePct = Math.round(layer.scale * 100);
    scaleSlider.value = String(scalePct);
    scaleValue.textContent = `${scalePct}%`;

    const rotDeg = Math.round(layer.rotation);
    rotationSlider.value = String(rotDeg);
    rotationValue.textContent = `${rotDeg}°`;

    const opacityPct = Math.round(layer.opacity * 100);
    opacitySlider.value = String(opacityPct);
    opacityValue.textContent = `${opacityPct}%`;
  }

  scaleSlider.addEventListener('input', () => {
    const layer = getSelectedLayer();
    if (!layer) return;
    layer.scale = Number(scaleSlider.value) / 100;
    scaleValue.textContent = `${scaleSlider.value}%`;
    render();
  });

  rotationSlider.addEventListener('input', () => {
    const layer = getSelectedLayer();
    if (!layer) return;
    layer.rotation = Number(rotationSlider.value);
    rotationValue.textContent = `${rotationSlider.value}°`;
    render();
  });

  opacitySlider.addEventListener('input', () => {
    const layer = getSelectedLayer();
    if (!layer) return;
    layer.opacity = Number(opacitySlider.value) / 100;
    opacityValue.textContent = `${opacitySlider.value}%`;
    render();
  });

  centerLayerBtn.addEventListener('click', () => {
    const layer = getSelectedLayer();
    if (!layer || !state.baseImage) return;
    layer.x = state.baseImage.width / 2;
    layer.y = state.baseImage.height / 2;
    render();
  });

  resetTransformBtn.addEventListener('click', () => {
    const layer = getSelectedLayer();
    if (!layer || !state.baseImage) return;
    layer.x = state.baseImage.width / 2;
    layer.y = state.baseImage.height / 2;
    layer.scale = 1;
    layer.rotation = 0;
    layer.opacity = 1;
    syncTransformPanel();
    render();
  });

  deselectBtn.addEventListener('click', () => {
    state.selectedLayerId = null;
    render();
    renderLayerList();
    syncTransformPanel();
  });

  // Full-Resolution Export & Live File Size Estimation
  function renderFullResolutionCanvas() {
    const offscreen = document.createElement('canvas');
    offscreen.width = state.baseImage.width;
    offscreen.height = state.baseImage.height;
    const offCtx = offscreen.getContext('2d');
    drawScene(offCtx, 1);
    return offscreen;
  }

  function updateQualityUI() {
    const isPng = exportFormat.value === 'image/png';
    exportQuality.disabled = isPng;
    qualityGroup.classList.toggle('is-disabled', isPng);
    qualityHint.textContent = isPng
      ? 'Format PNG bersifat lossless dan tidak menggunakan kompresi kualitas.'
      : 'Menyeimbangkan ketajaman visual dan ukuran file.';
  }

  function scheduleExportEstimate() {
    if (!state.baseImage) return;
    cachedExportBlob = null;
    exportFileSize.textContent = 'Menghitung...';

    clearTimeout(exportDebounceId);
    exportDebounceId = setTimeout(() => {
      const offscreen = renderFullResolutionCanvas();
      const format = exportFormat.value;
      const quality = Number(exportQuality.value) / 100;

      offscreen.toBlob(
        (blob) => {
          if (!blob) {
            exportFileSize.textContent = 'Gagal menghitung';
            return;
          }
          cachedExportBlob = blob;
          exportFileSize.textContent = formatBytes(blob.size);
        },
        format,
        format === 'image/png' ? undefined : quality
      );
    }, 120);
  }

  function openExportDialog() {
    if (!state.baseImage) return;
    exportResolution.textContent = `${state.baseImage.width} × ${state.baseImage.height} px`;
    exportQualityValue.textContent = `${exportQuality.value}%`;
    updateQualityUI();
    exportDialog.showModal();
    scheduleExportEstimate();
  }

  exportBtn.addEventListener('click', openExportDialog);
  closeExportBtn.addEventListener('click', () => exportDialog.close());
  cancelExportBtn.addEventListener('click', () => exportDialog.close());

  exportFormat.addEventListener('change', () => {
    updateQualityUI();
    scheduleExportEstimate();
  });

  exportQuality.addEventListener('input', () => {
    exportQualityValue.textContent = `${exportQuality.value}%`;
    scheduleExportEstimate();
  });

  downloadExportBtn.addEventListener('click', () => {
    if (!state.baseImage) return;

    const triggerDownload = (blob) => {
      const extMap = {
        'image/jpeg': 'jpg',
        'image/webp': 'webp',
        'image/png': 'png'
      };
      const ext = extMap[exportFormat.value] || 'png';
      const rawName = exportFilename.value.trim() || 'picsay-pro-export';
      const url = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = url;
      link.download = `${rawName}.${ext}`;
      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);
      exportDialog.close();
    };

    if (cachedExportBlob) {
      triggerDownload(cachedExportBlob);
      return;
    }

    const offscreen = renderFullResolutionCanvas();
    const format = exportFormat.value;
    const quality = Number(exportQuality.value) / 100;
    offscreen.toBlob(
      (blob) => {
        if (blob) triggerDownload(blob);
      },
      format,
      format === 'image/png' ? undefined : quality
    );
  });

  // File Inputs & Drag-and-Drop
  openBaseBtn.addEventListener('click', () => baseImageInput.click());
  dropzone.addEventListener('click', () => baseImageInput.click());
  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      baseImageInput.click();
    }
  });

  baseImageInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) loadBaseImage(file);
    baseImageInput.value = '';
  });

  addOverlayBtn.addEventListener('click', () => overlayImageInput.click());
  overlayImageInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files.length > 0) {
      addOverlayFiles(e.target.files);
    }
    overlayImageInput.value = '';
  });

  stageArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    stageArea.classList.add('drag-over');
  });

  stageArea.addEventListener('dragleave', () => {
    stageArea.classList.remove('drag-over');
  });

  stageArea.addEventListener('drop', (e) => {
    e.preventDefault();
    stageArea.classList.remove('drag-over');
    const files = e.dataTransfer && e.dataTransfer.files;
    if (!files || files.length === 0) return;

    if (!state.baseImage) {
      loadBaseImage(files[0]);
      if (files.length > 1) {
        addOverlayFiles(Array.from(files).slice(1));
      }
    } else {
      addOverlayFiles(files);
    }
  });

  window.addEventListener('resize', () => {
    if (!state.baseImage) return;
    fitCanvasToStage();
    render();
  });
})();
