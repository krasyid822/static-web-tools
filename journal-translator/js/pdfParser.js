/**
 * PDF Type Detector & Layout Parser
 * Uses pdf.js (pdfjs-dist) for text coordinate extraction, XY-Cut column detection,
 * and structural exclusion of math, margins, citations, URLs, and embedded figures.
 */

import * as pdfjsLib from 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.min.mjs';

pdfjsLib.GlobalWorkerOptions.workerSrc =
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.worker.min.mjs';

export { pdfjsLib };

const MATH_FONT_REGEX = /(CMMI|CMSY|CMEX|Symbol|CambriaMath|MTExtra|Math)/i;
const MATH_CHAR_REGEX = /[=∑∫√≤≥≠≈±×÷∂∇∞∈∉⊂⊃∪∩∀∃αβγδεζηθικλμνξπρστυφχψωΓΔΘΛΞΠΣΦΨΩ]/g;
const CITATION_REGEX = /^(\[\d+(?:\s*[-–,]\s*\d+)*\]|\([A-Z][A-Za-z\-]+(?:\s+et\s+al\.)?,?\s*\d{4}[a-z]?\))$/;
const URL_DOI_REGEX = /^(https?:\/\/|doi:|10\.\d{4,9}\/[-._;()/:A-Z0-9]+)$/i;

/**
 * Load a PDF document from an ArrayBuffer.
 */
export async function loadPdfDocument(arrayBuffer) {
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  return loadingTask.promise;
}

/**
 * Stage 0: Inspect first 1-3 pages to detect whether PDF is text-based or scanned/image-only.
 */
export async function detectPdfType(pdfDoc) {
  const pagesToCheck = Math.min(pdfDoc.numPages, 3);
  let totalTextItems = 0;

  for (let i = 1; i <= pagesToCheck; i++) {
    const page = await pdfDoc.getPage(i);
    const content = await page.getTextContent();
    const nonEmpty = content.items.filter((item) => item.str && item.str.trim().length > 0);
    totalTextItems += nonEmpty.length;
  }

  return {
    isScanned: totalTextItems === 0,
    totalTextItems,
    checkedPages: pagesToCheck,
  };
}

/**
 * Multiply two 2D affine transform matrices [a, b, c, d, e, f].
 */
function multiplyMatrices(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

/**
 * Extract bounding boxes of embedded images on a page using operator list CTM tracking.
 */
async function extractImageBoxes(page) {
  const boxes = [];
  try {
    const opList = await page.getOperatorList();
    const OPS = pdfjsLib.OPS;
    const stack = [];
    let ctm = [1, 0, 0, 1, 0, 0];

    for (let i = 0; i < opList.fnArray.length; i++) {
      const fn = opList.fnArray[i];
      const args = opList.argsArray[i];

      if (fn === OPS.save) {
        stack.push([...ctm]);
      } else if (fn === OPS.restore) {
        ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
      } else if (fn === OPS.transform) {
        ctm = multiplyMatrices(ctm, args);
      } else if (
        fn === OPS.paintImageXObject ||
        fn === OPS.paintInlineImageXObject ||
        fn === OPS.paintImageMaskXObject
      ) {
        // Unit square [0,0]..[1,1] transformed by CTM
        const x0 = ctm[4];
        const y0 = ctm[5];
        const w = Math.hypot(ctm[0], ctm[1]);
        const h = Math.hypot(ctm[2], ctm[3]);
        const x = ctm[0] < 0 ? x0 - w : x0;
        const y = ctm[3] < 0 ? y0 - h : y0;
        if (w > 10 && h > 10) {
          boxes.push({ x, y, width: w, height: h });
        }
      }
    }
  } catch (err) {
    console.warn('[pdfParser] Image bounding box extraction skipped:', err?.message || err);
  }
  return boxes;
}

function isInsideBox(item, box, padding = 2) {
  const cx = item.x + item.width / 2;
  const cy = item.y + item.height / 2;
  return (
    cx >= box.x - padding &&
    cx <= box.x + box.width + padding &&
    cy >= box.y - padding &&
    cy <= box.y + box.height + padding
  );
}

function isMathItem(item, threshold) {
  if (MATH_FONT_REGEX.test(item.fontName || '')) return true;
  const text = item.str.trim();
  if (!text) return false;
  const matches = text.match(MATH_CHAR_REGEX);
  const density = matches ? matches.length / text.length : 0;
  return density > threshold;
}

/**
 * Detect center vertical gutter using horizontal X-occupancy histogram.
 */
function detectGutter(items, pageWidth, rangePercent) {
  const [minPct, maxPct] = rangePercent || [42, 58];
  const bins = 100;
  const histogram = new Array(bins).fill(0);

  for (const item of items) {
    const startBin = Math.max(0, Math.floor((item.x / pageWidth) * bins));
    const endBin = Math.min(bins - 1, Math.floor(((item.x + item.width) / pageWidth) * bins));
    for (let b = startBin; b <= endBin; b++) {
      histogram[b]++;
    }
  }

  let bestBin = -1;
  let minCount = Infinity;
  for (let b = minPct; b <= maxPct; b++) {
    if (histogram[b] < minCount) {
      minCount = histogram[b];
      bestBin = b;
    }
  }

  // Consider two-column if there is a clear low-occupancy valley in the center
  const avgOccupancy = histogram.reduce((a, b) => a + b, 0) / bins;
  const hasTwoColumns = bestBin !== -1 && minCount <= Math.max(2, avgOccupancy * 0.15);
  const gutterX = hasTwoColumns ? ((bestBin + 0.5) / bins) * pageWidth : pageWidth / 2;

  return { hasTwoColumns, gutterX };
}

/**
 * Merge text items into horizontal lines (ΔY < tolerance), then into paragraph blocks.
 */
function clusterLinesAndBlocks(items, config, regionTag) {
  if (items.length === 0) return [];

  const yTol = config.layout_and_rendering.line_merge_y_tolerance_px ?? 3;
  const paraMult = config.layout_and_rendering.paragraph_line_spacing_multiplier ?? 1.5;

  // Sort top-to-bottom (higher PDF Y is higher on page), then left-to-right
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > yTol) return b.y - a.y;
    return a.x - b.x;
  });

  // Group into lines
  const lines = [];
  for (const item of sorted) {
    const lastLine = lines[lines.length - 1];
    if (lastLine && Math.abs(lastLine.y - item.y) <= yTol) {
      lastLine.items.push(item);
      lastLine.minX = Math.min(lastLine.minX, item.x);
      lastLine.maxX = Math.max(lastLine.maxX, item.x + item.width);
      lastLine.maxHeight = Math.max(lastLine.maxHeight, item.height);
      lastLine.fontSize = Math.max(lastLine.fontSize, item.fontSize);
    } else {
      lines.push({
        y: item.y,
        minX: item.x,
        maxX: item.x + item.width,
        maxHeight: item.height,
        fontSize: item.fontSize,
        items: [item],
      });
    }
  }

  // Sort items within each line left-to-right and join text
  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
    let text = '';
    let prevEnd = null;
    let prevFontSize = null;
    for (const it of line.items) {
      if (prevEnd !== null) {
        const threshold = Math.min(it.fontSize, prevFontSize ?? it.fontSize) * 0.12;
        if (it.x - prevEnd > threshold && !/\s$/.test(text) && !/^\s/.test(it.str)) {
          text += ' ';
        }
      }
      text += it.str;
      prevEnd = it.x + it.width;
      prevFontSize = it.fontSize;
    }
    line.text = text.replace(/\s+/g, ' ').trim();
  }

  // Group lines into paragraph blocks
  const blocks = [];
  for (const line of lines) {
    if (!line.text) continue;
    const prevBlock = blocks[blocks.length - 1];
    if (prevBlock) {
      const lastLine = prevBlock.lines[prevBlock.lines.length - 1];
      const deltaY = lastLine.y - line.y; // positive downward
      const lineHeight = Math.max(lastLine.fontSize, line.fontSize, 8) * 1.2;
      const sameFontSize = Math.abs(prevBlock.fontSize - line.fontSize) <= 1.5;

      if (deltaY >= 0 && deltaY <= lineHeight * paraMult && sameFontSize) {
        prevBlock.lines.push(line);
        prevBlock.x = Math.min(prevBlock.x, line.minX);
        prevBlock.maxX = Math.max(prevBlock.maxX, line.maxX);
        prevBlock.minY = Math.min(prevBlock.minY, line.y);
        prevBlock.maxY = Math.max(prevBlock.maxY, line.y + line.maxHeight);
        continue;
      }
    }

    blocks.push({
      region: regionTag,
      fontSize: line.fontSize,
      x: line.minX,
      maxX: line.maxX,
      minY: line.y,
      maxY: line.y + line.maxHeight,
      lines: [line],
    });
  }

  return blocks.map((b) => {
    const width = Math.max(20, b.maxX - b.x);
    const height = Math.max(b.fontSize * 1.2, b.maxY - b.minY);
    let text = '';
    for (const l of b.lines) {
      const lineText = l.text;
      if (!text) {
        text = lineText;
      } else if (/[a-z]-$/.test(text) && /^[a-z]/.test(lineText)) {
        // De-hyphenate only across genuine word-split line breaks
        text = text.slice(0, -1) + lineText;
      } else {
        text += ' ' + lineText;
      }
    }
    text = text.replace(/\s+/g, ' ').trim();

    return {
      region: b.region,
      x: b.x,
      y: b.minY,
      width,
      height,
      fontSize: b.fontSize,
      lineHeight: b.fontSize * 1.15,
      text,
      maxChars: Math.max(10, Math.round(text.length * 1.08)),
    };
  });
}

/**
 * Stage A: Analyze a single PDF page and return prose blocks in strict reading order
 * plus excluded bounding boxes for the debug overlay.
 */
export async function analyzePage(page, pageNum, config) {
  const viewport = page.getViewport({ scale: 1.0 });
  const pageWidth = viewport.width;
  const pageHeight = viewport.height;

  const [textContent, imageBoxes] = await Promise.all([
    page.getTextContent(),
    extractImageBoxes(page),
  ]);

  const headerPct = (config.layout_and_rendering.header_margin_ignore_percent ?? 5) / 100;
  const footerPct = (config.layout_and_rendering.footer_margin_ignore_percent ?? 95) / 100;
  const mathThreshold = config.layout_and_rendering.math_symbol_density_threshold ?? 0.3;

  const proseItems = [];
  const excludedBoxes = imageBoxes.map((img) => ({ ...img, reason: 'image' }));

  for (const raw of textContent.items) {
    const str = raw.str;
    if (!str || !str.trim()) continue;

    const tx = raw.transform;
    const x = tx[4];
    const y = tx[5];
    const fontSize = Math.max(6, Math.hypot(tx[0], tx[1]) || raw.height || 10);
    const width = Math.max(1, raw.width || str.length * fontSize * 0.5);
    const height = Math.max(fontSize, raw.height || fontSize);

    // Exclude rotated/vertical text (e.g. arXiv preprint stamp on the left edge)
    const isVertical = Math.abs(tx[1]) > Math.abs(tx[0]);
    if (isVertical) {
      excludedBoxes.push({ x, y, width: fontSize, height: width, reason: 'vertical-text' });
      continue;
    }

    const item = {
      str,
      x,
      y,
      width,
      height,
      fontSize,
      fontName: raw.fontName || '',
    };

    // PDF Y=0 is bottom; convert to top-down percentage for margin check
    const topDownPct = 1 - y / pageHeight;
    if (topDownPct < headerPct || topDownPct > footerPct) {
      excludedBoxes.push({ x, y, width, height, reason: 'margin' });
      continue;
    }

    if (isMathItem(item, mathThreshold)) {
      excludedBoxes.push({ x, y, width, height, reason: 'math' });
      continue;
    }

    const trimmed = str.trim();
    if (CITATION_REGEX.test(trimmed) || URL_DOI_REGEX.test(trimmed)) {
      excludedBoxes.push({ x, y, width, height, reason: 'citation/url' });
      continue;
    }

    if (imageBoxes.some((box) => isInsideBox(item, box))) {
      excludedBoxes.push({ x, y, width, height, reason: 'figure-label' });
      continue;
    }

    proseItems.push(item);
  }

  const { hasTwoColumns, gutterX } = detectGutter(
    proseItems,
    pageWidth,
    config.layout_and_rendering.gutter_detection_range_percent
  );

  let orderedBlocks = [];

  if (!hasTwoColumns) {
    orderedBlocks = clusterLinesAndBlocks(proseItems, config, 'single');
  } else {
    // Separate full-width items (spanning across gutter) from left/right column items
    const fullWidthItems = [];
    const leftItems = [];
    const rightItems = [];

    for (const item of proseItems) {
      const spansGutter = item.x < gutterX - 8 && item.x + item.width > gutterX + 8;
      if (spansGutter) {
        fullWidthItems.push(item);
      } else if (item.x + item.width / 2 < gutterX) {
        leftItems.push(item);
      } else {
        rightItems.push(item);
      }
    }

    const fullBlocks = clusterLinesAndBlocks(fullWidthItems, config, 'full');
    const leftBlocks = clusterLinesAndBlocks(leftItems, config, 'left');
    const rightBlocks = clusterLinesAndBlocks(rightItems, config, 'right');

    // Split full-width blocks into header (above columns) and footer (below columns)
    const colTopY = Math.max(
      leftBlocks[0]?.y + leftBlocks[0]?.height || 0,
      rightBlocks[0]?.y + rightBlocks[0]?.height || 0
    );
    const headerBlocks = fullBlocks.filter((b) => b.y >= colTopY * 0.85);
    const footerBlocks = fullBlocks.filter((b) => b.y < colTopY * 0.85);

    orderedBlocks = [...headerBlocks, ...leftBlocks, ...rightBlocks, ...footerBlocks];
  }

  // On page 1, exclude author/affiliation/metadata blocks located above Abstract
  if (pageNum === 1) {
    const abstractBlock = orderedBlocks.find((b) => /^abstract\b/i.test(b.text.trim()));
    if (abstractBlock) {
      const abstractTopY = abstractBlock.y + abstractBlock.height;
      const aboveAbstract = orderedBlocks.filter(
        (b) => b !== abstractBlock && b.y >= abstractTopY - 2
      );
      if (aboveAbstract.length > 0) {
        const maxTitleFontSize = Math.max(...aboveAbstract.map((b) => b.fontSize));
        const authorBlocks = new Set(
          aboveAbstract.filter((b) => b.fontSize < maxTitleFontSize - 1.0)
        );
        if (authorBlocks.size > 0) {
          for (const b of authorBlocks) {
            excludedBoxes.push({
              x: b.x,
              y: b.y,
              width: b.width,
              height: b.height,
              reason: 'author-block',
            });
          }
          orderedBlocks = orderedBlocks.filter((b) => !authorBlocks.has(b));
        }
      }
    }
  }

  // Assign IDs and compute availableHeight (with whitespace lookahead up to 50%)
  const lookaheadRatio =
    config.layout_and_rendering.font_scaling?.whitespace_lookahead_max_ratio ?? 0.5;

  const blocks = orderedBlocks.map((b, idx) => {
    // Find nearest block below in the same region
    let nextTopY = 0;
    for (const other of orderedBlocks) {
      if (other !== b && other.region === b.region && other.y + other.height <= b.y) {
        nextTopY = Math.max(nextTopY, other.y + other.height);
      }
    }
    const emptySpaceBelow = Math.max(0, b.y - nextTopY);
    const availableHeight = b.height + emptySpaceBelow * lookaheadRatio;

    return {
      ...b,
      id: `p${pageNum}_b${idx + 1}`,
      page: pageNum,
      availableHeight,
    };
  });

  return {
    blocks,
    excludedBoxes,
    pageWidth,
    pageHeight,
    hasTwoColumns,
    gutterX,
  };
}
