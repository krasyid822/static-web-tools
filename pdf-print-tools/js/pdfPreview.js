/**
 * Modul pratinjau langsung (Live Preview) menggunakan pdf.js.
 * Merender halaman PDF ke kanvas offscreen lalu menggambarnya ke kanvas kertas A4
 * beserta garis bantu margin secara real-time.
 */

import * as pdfjsLib from 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
import { getPaperDimensionsMm, computeContainedPlacement } from './paperConfig.js';

pdfjsLib.GlobalWorkerOptions.workerSrc =
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';

export class PdfPreviewController {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.pdfDoc = null;
    this.cachedPageNum = null;
    this.cachedPageCanvas = null;
    this.cachedPageSize = { width: 0, height: 0 };
  }

  /**
   * Memuat dokumen PDF dari Uint8Array.
   * Menggunakan salinan buffer (.slice(0)) agar worker pdf.js tidak men-detach buffer utama.
   * @param {Uint8Array} bytes
   * @returns {Promise<{ numPages: number }>}
   */
  async loadDocument(bytes) {
    await this.destroy();

    const loadingTask = pdfjsLib.getDocument({
      data: bytes.slice(0),
      isEvalSupported: false,
    });

    try {
      this.pdfDoc = await loadingTask.promise;
      return { numPages: this.pdfDoc.numPages };
    } catch (err) {
      if (err?.name === 'PasswordException') {
        throw new Error('PDF terenkripsi / dilindungi password tidak dapat dibuka.');
      }
      throw new Error('File PDF rusak atau formatnya tidak valid.');
    }
  }

  /**
   * Merender halaman tertentu ke kanvas offscreen untuk caching.
   * @param {number} pageNum
   */
  async preparePage(pageNum) {
    if (!this.pdfDoc) return;
    if (this.cachedPageNum === pageNum && this.cachedPageCanvas) return;

    const page = await this.pdfDoc.getPage(pageNum);
    const baseViewport = page.getViewport({ scale: 1 });
    const renderScale = 2;
    const viewport = page.getViewport({ scale: renderScale });

    const offscreen = document.createElement('canvas');
    offscreen.width = Math.floor(viewport.width);
    offscreen.height = Math.floor(viewport.height);

    const offCtx = offscreen.getContext('2d', { alpha: false });
    offCtx.fillStyle = '#ffffff';
    offCtx.fillRect(0, 0, offscreen.width, offscreen.height);

    await page.render({
      canvasContext: offCtx,
      viewport,
    }).promise;

    this.cachedPageNum = pageNum;
    this.cachedPageCanvas = offscreen;
    this.cachedPageSize = {
      width: baseViewport.width,
      height: baseViewport.height,
    };
  }

  /**
   * Menggambar kertas ISO A4, konten halaman PDF terskala, dan garis bantu margin.
   * @param {{ paperKey: string, orientation: 'portrait'|'landscape', margins: { top: number, right: number, bottom: number, left: number } }} options
   */
  renderPreview({ paperKey = 'A4', orientation = 'portrait', margins }) {
    if (!this.canvas || !this.ctx) return;

    const paperMm = getPaperDimensionsMm(paperKey, orientation);
    const maxCssWidth = orientation === 'landscape' ? 680 : 520;
    const cssWidth = Math.min(maxCssWidth, this.canvas.parentElement?.clientWidth || maxCssWidth);
    const pxPerMm = cssWidth / paperMm.widthMm;
    const cssHeight = paperMm.heightMm * pxPerMm;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(cssWidth * dpr);
    this.canvas.height = Math.round(cssHeight * dpr);
    this.canvas.style.width = `${cssWidth}px`;
    this.canvas.style.height = `${cssHeight}px`;

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(dpr, dpr);

    // Latar belakang kertas putih
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    const marginsPx = {
      top: margins.top * pxPerMm,
      right: margins.right * pxPerMm,
      bottom: margins.bottom * pxPerMm,
      left: margins.left * pxPerMm,
    };

    // Gambar halaman PDF yang sudah di-cache
    if (this.cachedPageCanvas && this.cachedPageSize.width > 0) {
      const placement = computeContainedPlacement(
        this.cachedPageSize.width,
        this.cachedPageSize.height,
        cssWidth,
        cssHeight,
        marginsPx
      );

      if (placement.drawWidth > 0 && placement.drawHeight > 0) {
        ctx.drawImage(
          this.cachedPageCanvas,
          placement.canvasX,
          placement.canvasY,
          placement.drawWidth,
          placement.drawHeight
        );
      }
    }

    // Arsiran tipis area margin di luar area cetak
    ctx.fillStyle = 'rgba(37, 99, 235, 0.05)';
    // Atas
    ctx.fillRect(0, 0, cssWidth, marginsPx.top);
    // Bawah
    ctx.fillRect(0, cssHeight - marginsPx.bottom, cssWidth, marginsPx.bottom);
    // Kiri
    ctx.fillRect(0, marginsPx.top, marginsPx.left, Math.max(0, cssHeight - marginsPx.top - marginsPx.bottom));
    // Kanan
    ctx.fillRect(
      cssWidth - marginsPx.right,
      marginsPx.top,
      marginsPx.right,
      Math.max(0, cssHeight - marginsPx.top - marginsPx.bottom)
    );

    // Garis bantu margin putus-putus
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 4]);

    const printableW = Math.max(0, cssWidth - marginsPx.left - marginsPx.right);
    const printableH = Math.max(0, cssHeight - marginsPx.top - marginsPx.bottom);
    if (printableW > 0 && printableH > 0) {
      ctx.strokeRect(marginsPx.left, marginsPx.top, printableW, printableH);
    }

    ctx.restore();
  }

  /**
   * Membersihkan dokumen dan cache kanvas untuk mencegah kebocoran memori.
   */
  async destroy() {
    this.cachedPageNum = null;
    if (this.cachedPageCanvas) {
      this.cachedPageCanvas.width = 0;
      this.cachedPageCanvas.height = 0;
      this.cachedPageCanvas = null;
    }
    this.cachedPageSize = { width: 0, height: 0 };

    if (this.pdfDoc) {
      try {
        await this.pdfDoc.destroy();
      } catch {
        // Abaikan error saat cleanup
      }
      this.pdfDoc = null;
    }
  }
}
