/**
 * Modul ekspor & cetak langsung 100% vektor menggunakan pdf-lib.
 * Tidak ada rasterisasi (tanpa canvas.toDataURL / toBlob): setiap halaman sumber
 * disematkan via embedPage() agar teks dan grafis vektor tetap tajam 100%.
 */

import {
  getPaperDimensionsPt,
  mmToPt,
  computeContainedPlacement,
} from './paperConfig.js';

/**
 * Menyusun ulang seluruh halaman PDF sumber ke ukuran kertas target (ISO A4)
 * dengan margin yang ditentukan secara vektor.
 * @param {Uint8Array} sourceBytes
 * @param {{ paperKey?: string, orientation?: 'portrait'|'landscape', margins: { top: number, right: number, bottom: number, left: number } }} options
 * @returns {Promise<Uint8Array>}
 */
export async function buildPrePrintPdf(sourceBytes, { paperKey = 'A4', orientation = 'portrait', margins }) {
  const PDFLib = window.PDFLib;
  if (!PDFLib || !PDFLib.PDFDocument) {
    throw new Error('Library pdf-lib belum siap. Periksa koneksi internet Anda.');
  }

  const { PDFDocument } = PDFLib;

  let sourceDoc;
  try {
    sourceDoc = await PDFDocument.load(sourceBytes);
  } catch (err) {
    const msg = String(err?.message || '').toLowerCase();
    if (msg.includes('encrypt') || msg.includes('password')) {
      throw new Error('PDF terenkripsi / dilindungi password tidak dapat diproses.');
    }
    throw new Error('Gagal membaca struktur PDF asli untuk ekspor.');
  }

  const outDoc = await PDFDocument.create();
  const paperPt = getPaperDimensionsPt(paperKey, orientation);
  const marginsPt = {
    top: mmToPt(margins.top),
    right: mmToPt(margins.right),
    bottom: mmToPt(margins.bottom),
    left: mmToPt(margins.left),
  };

  const sourcePages = sourceDoc.getPages();
  for (const srcPage of sourcePages) {
    const embeddedPage = await outDoc.embedPage(srcPage);
    const { width: srcW, height: srcH } = embeddedPage.size();

    const targetPage = outDoc.addPage([paperPt.widthPt, paperPt.heightPt]);
    const placement = computeContainedPlacement(
      srcW,
      srcH,
      paperPt.widthPt,
      paperPt.heightPt,
      marginsPt
    );

    if (placement.drawWidth > 0 && placement.drawHeight > 0) {
      targetPage.drawPage(embeddedPage, {
        x: placement.pdfX,
        y: placement.pdfY,
        width: placement.drawWidth,
        height: placement.drawHeight,
      });
    }
  }

  return outDoc.save();
}

/**
 * Mengunduh hasil PDF vektor dengan nama `<nama_asli>_a4_preprint.pdf`.
 * @param {Uint8Array} pdfBytes
 * @param {string} originalFileName
 */
export function downloadPrePrintPdf(pdfBytes, originalFileName = 'dokumen.pdf') {
  const baseName = originalFileName.replace(/\.pdf$/i, '') || 'dokumen';
  const outputName = `${baseName}_a4_preprint.pdf`;

  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = outputName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Tunda revoke sebentar agar browser sempat memulai unduhan
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Mencetak PDF vektor langsung melalui hidden iframe (tanpa rasterisasi canvas).
 * @param {Uint8Array} pdfBytes
 */
export function printPrePrintPdf(pdfBytes) {
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
    URL.revokeObjectURL(url);
  };

  // Fallback pembersihan setelah 60 detik jika event afterprint tidak terpicu
  const fallbackTimer = setTimeout(cleanup, 60000);

  iframe.addEventListener('load', () => {
    try {
      const win = iframe.contentWindow;
      if (!win) {
        clearTimeout(fallbackTimer);
        cleanup();
        return;
      }

      win.addEventListener(
        'afterprint',
        () => {
          clearTimeout(fallbackTimer);
          cleanup();
        },
        { once: true }
      );

      win.focus();
      win.print();
    } catch {
      clearTimeout(fallbackTimer);
      cleanup();
    }
  });

  iframe.src = url;
  document.body.appendChild(iframe);
}
