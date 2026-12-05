/**
 * Konfigurasi ukuran kertas standar, konversi satuan (mm <-> pt),
 * validasi margin, dan kalkulasi penempatan konten proporsional.
 */

export const MM_TO_PT = 72 / 25.4;

export const PAPER_SIZES = {
  A4: {
    id: 'A4',
    name: 'ISO A4',
    widthMm: 210,
    heightMm: 297,
  },
};

export const DEFAULT_PAPER_KEY = 'A4';

export const DEFAULT_MARGINS = Object.freeze({
  top: 10,
  right: 10,
  bottom: 10,
  left: 10,
});

/**
 * Mengonversi milimeter ke PDF points.
 * @param {number} mm
 * @returns {number}
 */
export function mmToPt(mm) {
  return mm * MM_TO_PT;
}

/**
 * Mengonversi PDF points ke milimeter.
 * @param {number} pt
 * @returns {number}
 */
export function ptToMm(pt) {
  return pt / MM_TO_PT;
}

/**
 * Mengambil dimensi kertas dalam milimeter sesuai orientasi.
 * @param {string} [paperKey='A4']
 * @param {'portrait'|'landscape'} [orientation='portrait']
 * @returns {{ widthMm: number, heightMm: number }}
 */
export function getPaperDimensionsMm(paperKey = DEFAULT_PAPER_KEY, orientation = 'portrait') {
  const spec = PAPER_SIZES[paperKey] ?? PAPER_SIZES.A4;
  if (orientation === 'landscape') {
    return { widthMm: spec.heightMm, heightMm: spec.widthMm };
  }
  return { widthMm: spec.widthMm, heightMm: spec.heightMm };
}

/**
 * Mengambil dimensi kertas dalam PDF points sesuai orientasi.
 * @param {string} [paperKey='A4']
 * @param {'portrait'|'landscape'} [orientation='portrait']
 * @returns {{ widthPt: number, heightPt: number }}
 */
export function getPaperDimensionsPt(paperKey = DEFAULT_PAPER_KEY, orientation = 'portrait') {
  const { widthMm, heightMm } = getPaperDimensionsMm(paperKey, orientation);
  return {
    widthPt: mmToPt(widthMm),
    heightPt: mmToPt(heightMm),
  };
}

/**
 * Memvalidasi nilai margin terhadap dimensi kertas agar area cetak tetap positif (>= 1 mm).
 * @param {{ top: number, right: number, bottom: number, left: number }} margins
 * @param {{ widthMm: number, heightMm: number }} paperMm
 * @returns {{ valid: boolean, error: string|null, printableWidthMm: number, printableHeightMm: number }}
 */
export function validateMargins(margins, paperMm) {
  const sides = ['top', 'right', 'bottom', 'left'];
  for (const side of sides) {
    const val = margins[side];
    if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) {
      return {
        valid: false,
        error: 'Semua nilai margin harus berupa angka non-negatif.',
        printableWidthMm: 0,
        printableHeightMm: 0,
      };
    }
  }

  const printableWidthMm = paperMm.widthMm - (margins.left + margins.right);
  const printableHeightMm = paperMm.heightMm - (margins.top + margins.bottom);

  if (printableWidthMm < 1) {
    return {
      valid: false,
      error: `Margin kiri + kanan terlalu besar (maksimal ${(paperMm.widthMm - 1).toFixed(1)} mm).`,
      printableWidthMm,
      printableHeightMm,
    };
  }

  if (printableHeightMm < 1) {
    return {
      valid: false,
      error: `Margin atas + bawah terlalu besar (maksimal ${(paperMm.heightMm - 1).toFixed(1)} mm).`,
      printableWidthMm,
      printableHeightMm,
    };
  }

  return {
    valid: true,
    error: null,
    printableWidthMm,
    printableHeightMm,
  };
}

/**
 * Menghitung skala proporsional (contain) dan posisi tengah konten di dalam area cetak.
 * Semua parameter harus menggunakan satuan yang sama (misal: pt atau px).
 * @param {number} sourceWidth
 * @param {number} sourceHeight
 * @param {number} paperWidth
 * @param {number} paperHeight
 * @param {{ top: number, right: number, bottom: number, left: number }} margins
 */
export function computeContainedPlacement(sourceWidth, sourceHeight, paperWidth, paperHeight, margins) {
  const printableWidth = Math.max(0, paperWidth - margins.left - margins.right);
  const printableHeight = Math.max(0, paperHeight - margins.top - margins.bottom);

  if (sourceWidth <= 0 || sourceHeight <= 0 || printableWidth <= 0 || printableHeight <= 0) {
    return {
      scale: 0,
      drawWidth: 0,
      drawHeight: 0,
      canvasX: margins.left,
      canvasY: margins.top,
      pdfX: margins.left,
      pdfY: margins.bottom,
    };
  }

  const scale = Math.min(printableWidth / sourceWidth, printableHeight / sourceHeight);
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;

  const offsetX = (printableWidth - drawWidth) / 2;
  const offsetY = (printableHeight - drawHeight) / 2;

  return {
    scale,
    drawWidth,
    drawHeight,
    canvasX: margins.left + offsetX,
    canvasY: margins.top + offsetY,
    pdfX: margins.left + offsetX,
    pdfY: margins.bottom + offsetY,
  };
}
