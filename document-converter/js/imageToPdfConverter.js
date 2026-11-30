import { buildPdfFromJpegs } from './documentCompressor.js';

const IMAGE_MIME_RE = /^image\/(png|jpeg|webp|gif|bmp)$/i;
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp)$/i;
const MAX_CANVAS_DIMENSION = 16384;
const MAX_CANVAS_AREA = 268435456; // 16384 * 16384
const PT_TO_PX_96 = 96 / 72;

const PAGE_PRESETS_PT = {
  a4: { widthPt: 595.28, heightPt: 841.89 },
  letter: { widthPt: 612, heightPt: 792 },
};

/**
 * Checks whether a File is a supported image format.
 * @param {File} file
 * @returns {boolean}
 */
export function isImageFile(file) {
  if (!file) return false;
  return IMAGE_MIME_RE.test(file.type || '') || IMAGE_EXT_RE.test(file.name || '');
}

/**
 * Validates that all provided files are supported images.
 * @param {File[]} files
 */
export function validateImageFiles(files) {
  if (!files || files.length === 0) {
    throw new Error('No image files selected.');
  }
  for (const file of files) {
    if (!isImageFile(file)) {
      throw new Error(`Unsupported image file "${file.name}". Please select PNG, JPEG, WebP, GIF, or BMP images.`);
    }
  }
}

/**
 * Loads an array of image Files into decoded HTMLImageElements.
 * @param {File[]} files
 */
export async function loadImageDocuments(files) {
  const objectUrls = [];
  const items = [];
  let totalSize = 0;

  try {
    for (const file of files) {
      const url = URL.createObjectURL(file);
      objectUrls.push(url);

      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Unable to decode image "${file.name}".`));
        image.src = url;
      });

      items.push({
        file,
        img,
        width: img.naturalWidth || 1,
        height: img.naturalHeight || 1,
      });
      totalSize += file.size || 0;
    }
  } catch (err) {
    for (const url of objectUrls) {
      URL.revokeObjectURL(url);
    }
    throw err;
  }

  return {
    numPages: items.length,
    items,
    totalSize,
    destroy() {
      for (const url of objectUrls) {
        URL.revokeObjectURL(url);
      }
      objectUrls.length = 0;
      items.length = 0;
    },
  };
}

/**
 * Builds the output PDF filename from one or more image files.
 * @param {File[]} files
 * @returns {string}
 */
export function buildImagePdfFilename(files) {
  if (!files || files.length === 0) return 'images.pdf';
  const firstName = files[0].name || 'image';
  const base = firstName.replace(IMAGE_EXT_RE, '');
  return files.length === 1 ? `${base}.pdf` : `${base}_images.pdf`;
}

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(`Failed to encode image as ${mimeType}.`));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

function yieldToMainThread() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Converts loaded image items into a multi-page PDF Blob.
 * @param {{ items: Array<{ img: HTMLImageElement, width: number, height: number }> }} doc
 * @param {{ pageSize?: string, quality?: number, signal?: AbortSignal }} options
 * @param {{ onProgress?: (percent: number, statusText: string) => void }} callbacks
 * @returns {Promise<{ blob: Blob, pageCount: number }>}
 */
export async function convertImagesToPdf(doc, options = {}, callbacks = {}) {
  const { pageSize = 'auto', quality = 0.9, signal } = options;
  const { onProgress } = callbacks;
  const items = doc.items || [];
  const total = items.length;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const renderedPages = [];

  try {
    for (let i = 0; i < total; i++) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const { img, width, height } = items[i];
      onProgress?.(
        Math.round((i / total) * 90),
        `Processing image ${i + 1} of ${total}...`
      );

      let widthPt;
      let heightPt;
      let widthPx;
      let heightPx;
      let drawX = 0;
      let drawY = 0;
      let drawW;
      let drawH;

      const preset = PAGE_PRESETS_PT[pageSize];
      if (!preset) {
        // Auto: match image aspect ratio at native pixel dimensions (clamped to canvas limits)
        widthPt = width / PT_TO_PX_96;
        heightPt = height / PT_TO_PX_96;
        widthPx = width;
        heightPx = height;

        if (
          widthPx > MAX_CANVAS_DIMENSION ||
          heightPx > MAX_CANVAS_DIMENSION ||
          widthPx * heightPx > MAX_CANVAS_AREA
        ) {
          const clamp = Math.min(
            MAX_CANVAS_DIMENSION / widthPx,
            MAX_CANVAS_DIMENSION / heightPx,
            Math.sqrt(MAX_CANVAS_AREA / (widthPx * heightPx))
          );
          widthPx = Math.max(1, Math.floor(widthPx * clamp));
          heightPx = Math.max(1, Math.floor(heightPx * clamp));
        }
        drawW = widthPx;
        drawH = heightPx;
      } else {
        // Fixed page size (A4 or Letter), auto-orient to landscape if image is wider than tall
        const isLandscape = width > height;
        widthPt = isLandscape ? preset.heightPt : preset.widthPt;
        heightPt = isLandscape ? preset.widthPt : preset.heightPt;

        const scale = 2.0; // 144 DPI
        widthPx = Math.round(widthPt * scale);
        heightPx = Math.round(heightPt * scale);

        const marginPx = Math.round(24 * scale);
        const availW = Math.max(1, widthPx - marginPx * 2);
        const availH = Math.max(1, heightPx - marginPx * 2);
        const fitRatio = Math.min(availW / width, availH / height);

        drawW = Math.round(width * fitRatio);
        drawH = Math.round(height * fitRatio);
        drawX = Math.round((widthPx - drawW) / 2);
        drawY = Math.round((heightPx - drawH) / 2);
      }

      canvas.width = widthPx;
      canvas.height = heightPx;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, widthPx, heightPx);
      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', quality);
      const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());

      canvas.width = 0;
      canvas.height = 0;

      renderedPages.push({
        jpegBytes,
        widthPx,
        heightPx,
        widthPt,
        heightPt,
      });

      await yieldToMainThread();
    }

    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    onProgress?.(94, 'Building PDF document...');
    const pdfBlob = buildPdfFromJpegs(renderedPages);
    onProgress?.(100, 'Done');

    return { blob: pdfBlob, pageCount: total };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
