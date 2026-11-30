/**
 * PDF Builder & Overflow Guard
 * Uses pdf-lib + @pdf-lib/fontkit to build single-page and multi-page translated PDFs
 * with selective #FFFFFF masking, Unicode font embedding, and 3-layer overflow protection.
 */

let cachedFontBytes = null;
let cachedFontUrl = null;

function getPdfLib() {
  if (!window.PDFLib) throw new Error('PDFLib not loaded.');
  return window.PDFLib;
}

function getFontkit() {
  if (!window.fontkit) throw new Error('fontkit not loaded.');
  return window.fontkit;
}

const FALLBACK_FONT_URLS = [
  'https://cdn.jsdelivr.net/gh/notofonts/notofonts.github.io/fonts/NotoSerif/hinted/ttf/NotoSerif-Regular.ttf',
  'https://cdn.jsdelivr.net/gh/notofonts/notofonts.github.io/fonts/NotoSerif/unhinted/ttf/NotoSerif-Regular.ttf',
];

/**
 * Fetch and cache the Unicode .ttf font with CDN fallbacks.
 */
export async function loadUnicodeFontBytes(fontUrl) {
  if (cachedFontBytes && cachedFontUrl === fontUrl) {
    return cachedFontBytes;
  }

  const candidates = [...new Set([fontUrl, ...FALLBACK_FONT_URLS].filter(Boolean))];
  let lastError = null;

  for (const url of candidates) {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      cachedFontBytes = await response.arrayBuffer();
      cachedFontUrl = fontUrl;
      return cachedFontBytes;
    } catch (err) {
      lastError = err;
      console.warn(`[pdfBuilder] Failed to fetch Unicode font from ${url}:`, err.message);
    }
  }

  throw new Error(`Failed to fetch Unicode font from all candidates (${lastError?.message || 'unknown error'})`);
}

/**
 * Break a single oversized word character-by-character so it never exceeds maxWidth.
 */
function breakOversizedWord(word, font, fontSize, maxWidth) {
  const chunks = [];
  let current = '';
  for (const ch of word) {
    const candidate = current + ch;
    if (current && font.widthOfTextAtSize(candidate, fontSize) > maxWidth) {
      chunks.push(current);
      current = ch;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Word-wrap text into lines that strictly fit within maxWidth.
 */
function wrapText(text, font, fontSize, maxWidth) {
  const rawWords = (text || '').split(/\s+/).filter(Boolean);
  if (rawWords.length === 0) return [];

  const words = [];
  for (const w of rawWords) {
    if (font.widthOfTextAtSize(w, fontSize) > maxWidth) {
      words.push(...breakOversizedWord(w, font, fontSize, maxWidth));
    } else {
      words.push(w);
    }
  }

  const lines = [];
  let currentLine = words[0];

  for (let i = 1; i < words.length; i++) {
    const word = words[i];
    const candidate = `${currentLine} ${word}`;
    const width = font.widthOfTextAtSize(candidate, fontSize);
    if (width <= maxWidth) {
      currentLine = candidate;
    } else {
      lines.push(currentLine);
      currentLine = word;
    }
  }
  lines.push(currentLine);
  return lines;
}

/**
 * Check whether any single word in text exceeds maxWidth at the given fontSize.
 */
function hasOversizedWord(text, font, fontSize, maxWidth) {
  const rawWords = (text || '').split(/\s+/).filter(Boolean);
  return rawWords.some((w) => font.widthOfTextAtSize(w, fontSize) > maxWidth);
}

/**
 * Stage C Overflow Evaluation Gate:
 * Checks whether translatedText overflows block.availableHeight at the readable font-size floor.
 */
export function measureOverflow(font, text, block, config) {
  const scaling = config.layout_and_rendering.font_scaling || {};
  const delta = scaling.trigger_ai_compression_delta_pt ?? 1.5;
  const readableFloor = scaling.readable_floor_pt ?? 7.5;
  const testFontSize = Math.max(block.fontSize - delta, readableFloor);
  const lineHeight = testFontSize * 1.15;

  if (hasOversizedWord(text, font, testFontSize, block.width)) {
    return true;
  }

  const lines = wrapText(text, font, testFontSize, block.width);
  const totalHeight = lines.length * lineHeight;
  return totalHeight > (block.availableHeight || block.height);
}

/**
 * Fit text into block.width and block.availableHeight using aggressive font scaling down to 6.0pt.
 */
function fitTextToBlock(font, text, block, config) {
  const scaling = config.layout_and_rendering.font_scaling || {};
  const floorPt = scaling.aggressive_offline_floor_pt ?? 6.0;
  const stepPt = scaling.step_pt ?? 0.25;
  const maxHeight = block.availableHeight || block.height;

  let fontSize = block.fontSize;
  let lineHeightRatio = 1.15;

  while (fontSize >= floorPt) {
    if (!hasOversizedWord(text, font, fontSize, block.width)) {
      const lines = wrapText(text, font, fontSize, block.width);
      const neededHeight = lines.length * (fontSize * lineHeightRatio);
      if (neededHeight <= maxHeight) {
        return { fontSize, lineHeight: fontSize * lineHeightRatio, lines };
      }
    }
    fontSize -= stepPt;
    if (fontSize < floorPt + 1.0) {
      lineHeightRatio = 1.05; // Tighten line height near floor
    }
  }

  const finalFontSize = floorPt;
  const finalLineHeight = finalFontSize * 1.05;
  const lines = wrapText(text, font, finalFontSize, block.width);
  return { fontSize: finalFontSize, lineHeight: finalLineHeight, lines };
}

/**
 * Build a standalone single-page translated PDF (Uint8Array).
 */
export async function buildTranslatedPage(originalPdfBytes, pageIndex, blocks, fontBytes, config) {
  const { PDFDocument, rgb } = getPdfLib();
  const fontkit = getFontkit();

  const srcDoc = await PDFDocument.load(originalPdfBytes);
  const outDoc = await PDFDocument.create();
  outDoc.registerFontkit(fontkit);

  const [copiedPage] = await outDoc.copyPages(srcDoc, [pageIndex]);
  outDoc.addPage(copiedPage);

  const font = await outDoc.embedFont(fontBytes, { subset: true });
  const page = outDoc.getPage(0);

  for (const block of blocks) {
    if (!block.translatedText) continue;

    // 1. Selective #FFFFFF mask over original prose bounding box
    page.drawRectangle({
      x: Math.max(0, block.x - 1),
      y: Math.max(0, block.y - 2),
      width: block.width + 2,
      height: block.height + 3,
      color: rgb(1, 1, 1),
    });

    // 2. Auto-fit translated text within block.width & availableHeight
    const { fontSize, lineHeight, lines } = fitTextToBlock(
      font,
      block.translatedText,
      block,
      config
    );

    // Draw top-to-bottom from block's top Y
    let cursorY = block.y + block.height - fontSize;
    for (const line of lines) {
      page.drawText(line, {
        x: block.x,
        y: cursorY,
        size: fontSize,
        font,
        color: rgb(0.08, 0.08, 0.08),
      });
      cursorY -= lineHeight;
    }
  }

  return outDoc.save();
}

/**
 * Merge an array of single-page translated PDFs (Uint8Array[]) into one PDF.
 */
export async function mergeTranslatedPages(pagePdfBytesArray) {
  const { PDFDocument } = getPdfLib();
  const mergedDoc = await PDFDocument.create();

  for (const pageBytes of pagePdfBytesArray) {
    if (!pageBytes) continue;
    const singleDoc = await PDFDocument.load(pageBytes);
    const [copiedPage] = await mergedDoc.copyPages(singleDoc, [0]);
    mergedDoc.addPage(copiedPage);
  }

  return mergedDoc.save();
}
