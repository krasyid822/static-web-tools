const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const DEFAULT_PAGE_WIDTH_PT = 595.28; // A4
const DEFAULT_PAGE_HEIGHT_PT = 841.89; // A4
const DEFAULT_MARGIN_PT = 72; // 1 inch
const PT_TO_PX = 96 / 72;

const PAGE_PRESETS_PT = {
  a4: { widthPt: 595.28, heightPt: 841.89 },
  letter: { widthPt: 612, heightPt: 792 },
};

function getJSZip() {
  if (typeof window === 'undefined' || typeof window.JSZip !== 'function') {
    throw new Error('JSZip library is not loaded.');
  }
  return window.JSZip;
}

/**
 * Validates that a File is a DOCX archive by checking MIME/extension and ZIP/OLE2 magic bytes.
 * @param {File} file
 */
export async function validateDocxFile(file) {
  if (!file) {
    throw new Error('No file selected.');
  }

  const hasDocxMime = file.type === DOCX_MIME;
  const hasDocxExt = /\.docx$/i.test(file.name || '');
  if (!hasDocxMime && !(file.type === '' && hasDocxExt) && !hasDocxExt) {
    throw new Error('Invalid file type. Please select a DOCX document.');
  }

  const headerBuffer = await file.slice(0, 4).arrayBuffer();
  const bytes = new Uint8Array(headerBuffer);

  const isOle2Encrypted =
    bytes.length === 4 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0;

  if (isOle2Encrypted) {
    throw new Error('This DOCX file is password-protected or encrypted and cannot be opened.');
  }

  const isZipMagic =
    bytes.length === 4 &&
    bytes[0] === 0x50 && // P
    bytes[1] === 0x4b && // K
    bytes[2] === 0x03 &&
    bytes[3] === 0x04;

  if (!isZipMagic) {
    throw new Error('Invalid DOCX file: corrupted or not a valid OpenXML archive.');
  }
}

/**
 * Builds the output PDF filename from a DOCX filename.
 * @param {string} originalName
 * @returns {string}
 */
export function buildPdfFilename(originalName) {
  const name = originalName || 'document.docx';
  if (/\.docx$/i.test(name)) {
    return name.replace(/\.docx$/i, '.pdf');
  }
  return `${name}.pdf`;
}

function parseXml(xmlText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'text/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    return null;
  }
  return doc;
}

function getAttr(el, attrName) {
  if (!el) return null;
  return (
    el.getAttribute(`w:${attrName}`) ??
    el.getAttribute(`r:${attrName}`) ??
    el.getAttribute(attrName)
  );
}

function findChild(el, localName) {
  if (!el) return null;
  for (const child of el.children) {
    if (child.localName === localName) return child;
  }
  return null;
}

function findChildren(el, localName) {
  if (!el) return [];
  const result = [];
  for (const child of el.children) {
    if (child.localName === localName) result.push(child);
  }
  return result;
}

function findDescendant(el, localName) {
  if (!el) return null;
  const all = el.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    if (all[i].localName === localName) return all[i];
  }
  return null;
}

function twipsToPt(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n / 20 : fallback;
}

function emuToPt(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n / 12700 : fallback;
}

function normalizeColor(hex) {
  if (!hex || hex === 'auto') return null;
  const clean = hex.replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean}`;
  return null;
}

function parseRunProps(rPr, baseStyle = {}) {
  const style = { ...baseStyle };
  if (!rPr) return style;

  if (findChild(rPr, 'b')) {
    const val = getAttr(findChild(rPr, 'b'), 'val');
    style.bold = val !== '0' && val !== 'false';
  }
  if (findChild(rPr, 'i')) {
    const val = getAttr(findChild(rPr, 'i'), 'val');
    style.italic = val !== '0' && val !== 'false';
  }
  if (findChild(rPr, 'u')) {
    const val = getAttr(findChild(rPr, 'u'), 'val');
    style.underline = val !== 'none';
  }
  if (findChild(rPr, 'strike')) {
    const val = getAttr(findChild(rPr, 'strike'), 'val');
    style.strike = val !== '0' && val !== 'false';
  }

  const szEl = findChild(rPr, 'sz');
  if (szEl) {
    const halfPt = Number(getAttr(szEl, 'val'));
    if (Number.isFinite(halfPt) && halfPt > 0) {
      style.fontSizePt = halfPt / 2;
    }
  }

  const colorEl = findChild(rPr, 'color');
  if (colorEl) {
    const c = normalizeColor(getAttr(colorEl, 'val'));
    if (c) style.color = c;
  }

  const fontsEl = findChild(rPr, 'rFonts');
  if (fontsEl) {
    const font =
      getAttr(fontsEl, 'ascii') ||
      getAttr(fontsEl, 'hAnsi') ||
      getAttr(fontsEl, 'cs');
    if (font) style.fontFamily = font;
  }

  return style;
}

function parseStyles(stylesDoc) {
  const styles = {
    defaultRun: {
      fontSizePt: 11,
      fontFamily: 'Calibri, Arial, sans-serif',
      color: '#111111',
      bold: false,
      italic: false,
      underline: false,
      strike: false,
    },
    defaultPara: {
      align: 'left',
      spaceBeforePt: 0,
      spaceAfterPt: 8,
      lineHeightMult: 1.15,
      indentLeftPt: 0,
      indentFirstLinePt: 0,
    },
    byId: {},
  };

  if (!stylesDoc) return styles;

  const docDefaults = findDescendant(stylesDoc, 'docDefaults');
  if (docDefaults) {
    const rPrDefault = findChild(findChild(docDefaults, 'rPrDefault'), 'rPr');
    if (rPrDefault) {
      styles.defaultRun = parseRunProps(rPrDefault, styles.defaultRun);
    }
  }

  const styleEls = stylesDoc.getElementsByTagName('*');
  for (let i = 0; i < styleEls.length; i++) {
    const el = styleEls[i];
    if (el.localName !== 'style') continue;
    const styleId = getAttr(el, 'styleId');
    if (!styleId) continue;
    const nameEl = findChild(el, 'name');
    const nameVal = getAttr(nameEl, 'val') || styleId;
    const rPr = findChild(el, 'rPr');
    const pPr = findChild(el, 'pPr');

    const entry = {
      name: nameVal,
      run: parseRunProps(rPr, {}),
      para: {},
    };

    if (pPr) {
      const jc = findChild(pPr, 'jc');
      if (jc) {
        const v = getAttr(jc, 'val');
        if (v) entry.para.align = v === 'both' ? 'justify' : v;
      }
      const spacing = findChild(pPr, 'spacing');
      if (spacing) {
        const before = getAttr(spacing, 'before');
        const after = getAttr(spacing, 'after');
        if (before != null) entry.para.spaceBeforePt = twipsToPt(before, 0);
        if (after != null) entry.para.spaceAfterPt = twipsToPt(after, 8);
      }
    }

    // Built-in heading defaults if styles.xml omits explicit sizes
    const lower = nameVal.toLowerCase();
    if (lower === 'title' && !entry.run.fontSizePt) {
      entry.run.fontSizePt = 26;
      entry.run.bold = true;
    } else if (lower === 'subtitle' && !entry.run.fontSizePt) {
      entry.run.fontSizePt = 15;
      entry.run.color = entry.run.color || '#555555';
    } else if (/^heading\s*1$/i.test(lower) && !entry.run.fontSizePt) {
      entry.run.fontSizePt = 20;
      entry.run.bold = true;
    } else if (/^heading\s*2$/i.test(lower) && !entry.run.fontSizePt) {
      entry.run.fontSizePt = 16;
      entry.run.bold = true;
    } else if (/^heading\s*[3-6]$/i.test(lower) && !entry.run.fontSizePt) {
      entry.run.fontSizePt = 13;
      entry.run.bold = true;
    }

    styles.byId[styleId] = entry;
  }

  return styles;
}

function parseNumbering(numberingDoc) {
  const numToAbstract = new Map();
  const abstractFormats = new Map();
  if (!numberingDoc) return { numToAbstract, abstractFormats };

  const all = numberingDoc.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    if (el.localName === 'abstractNum') {
      const absId = getAttr(el, 'abstractNumId');
      const lvls = findChildren(el, 'lvl');
      const lvlMap = new Map();
      for (const lvl of lvls) {
        const ilvl = getAttr(lvl, 'ilvl') || '0';
        const numFmtEl = findChild(lvl, 'numFmt');
        const fmt = getAttr(numFmtEl, 'val') || 'bullet';
        lvlMap.set(ilvl, fmt);
      }
      if (absId != null) abstractFormats.set(absId, lvlMap);
    } else if (el.localName === 'num') {
      const numId = getAttr(el, 'numId');
      const absRef = findChild(el, 'abstractNumId');
      const absId = getAttr(absRef, 'val');
      if (numId != null && absId != null) numToAbstract.set(numId, absId);
    }
  }

  return { numToAbstract, abstractFormats };
}

function parseRelationships(relsDoc) {
  const rels = new Map();
  if (!relsDoc) return rels;
  const all = relsDoc.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    if (el.localName === 'Relationship') {
      const id = el.getAttribute('Id');
      const target = el.getAttribute('Target');
      if (id && target) {
        const normalized = target.startsWith('/')
          ? target.slice(1)
          : target.startsWith('word/')
          ? target
          : `word/${target.replace(/^\.\//, '')}`;
        rels.set(id, normalized);
      }
    }
  }
  return rels;
}

async function preloadImages(zip, rels) {
  const images = new Map();
  const objectUrls = [];

  for (const [rId, path] of rels.entries()) {
    if (!/\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(path)) continue;
    const entry = zip.file(path);
    if (!entry) continue;

    try {
      const blob = await entry.async('blob');
      const url = URL.createObjectURL(blob);
      objectUrls.push(url);

      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Failed to decode image ${path}`));
        image.src = url;
      });

      images.set(rId, {
        img,
        naturalWidth: img.naturalWidth || 100,
        naturalHeight: img.naturalHeight || 100,
      });
    } catch {
      // Skip unreadable/unsupported embedded images gracefully
    }
  }

  return { images, objectUrls };
}

function parseSectionProps(bodyEl) {
  const sectPr = findChild(bodyEl, 'sectPr');
  let pageWidthPt = DEFAULT_PAGE_WIDTH_PT;
  let pageHeightPt = DEFAULT_PAGE_HEIGHT_PT;
  const margins = {
    top: DEFAULT_MARGIN_PT,
    right: DEFAULT_MARGIN_PT,
    bottom: DEFAULT_MARGIN_PT,
    left: DEFAULT_MARGIN_PT,
  };

  if (sectPr) {
    const pgSz = findChild(sectPr, 'pgSz');
    if (pgSz) {
      const w = twipsToPt(getAttr(pgSz, 'w'), DEFAULT_PAGE_WIDTH_PT);
      const h = twipsToPt(getAttr(pgSz, 'h'), DEFAULT_PAGE_HEIGHT_PT);
      if (w > 100 && h > 100) {
        pageWidthPt = w;
        pageHeightPt = h;
      }
    }

    const pgMar = findChild(sectPr, 'pgMar');
    if (pgMar) {
      margins.top = Math.max(18, twipsToPt(getAttr(pgMar, 'top'), DEFAULT_MARGIN_PT));
      margins.right = Math.max(18, twipsToPt(getAttr(pgMar, 'right'), DEFAULT_MARGIN_PT));
      margins.bottom = Math.max(18, twipsToPt(getAttr(pgMar, 'bottom'), DEFAULT_MARGIN_PT));
      margins.left = Math.max(18, twipsToPt(getAttr(pgMar, 'left'), DEFAULT_MARGIN_PT));
    }
  }

  return { pageWidthPt, pageHeightPt, margins };
}

function extractInlineImageFromRun(rEl) {
  const drawing = findChild(rEl, 'drawing');
  if (drawing) {
    const blip = findDescendant(drawing, 'blip');
    const rId = blip ? getAttr(blip, 'embed') : null;
    const extent = findDescendant(drawing, 'extent');
    const widthPt = extent ? emuToPt(extent.getAttribute('cx'), 0) : 0;
    const heightPt = extent ? emuToPt(extent.getAttribute('cy'), 0) : 0;
    if (rId) return { type: 'image', rId, widthPt, heightPt };
  }

  const pict = findChild(rEl, 'pict');
  if (pict) {
    const imagedata = findDescendant(pict, 'imagedata');
    const rId = imagedata ? getAttr(imagedata, 'id') : null;
    if (rId) return { type: 'image', rId, widthPt: 0, heightPt: 0 };
  }

  return null;
}

function parseParagraph(pEl, styles, numbering, listCounters) {
  const pPr = findChild(pEl, 'pPr');
  const pStyleId = pPr ? getAttr(findChild(pPr, 'pStyle'), 'val') : null;
  const styleDef = pStyleId ? styles.byId[pStyleId] : null;

  const baseRunStyle = {
    ...styles.defaultRun,
    ...(styleDef?.run || {}),
  };

  const para = {
    type: 'paragraph',
    align: styleDef?.para?.align || styles.defaultPara.align,
    spaceBeforePt: styleDef?.para?.spaceBeforePt ?? styles.defaultPara.spaceBeforePt,
    spaceAfterPt: styleDef?.para?.spaceAfterPt ?? styles.defaultPara.spaceAfterPt,
    lineHeightMult: styles.defaultPara.lineHeightMult,
    indentLeftPt: styles.defaultPara.indentLeftPt,
    indentFirstLinePt: styles.defaultPara.indentFirstLinePt,
    pageBreakBefore: false,
    items: [],
  };

  if (pPr) {
    if (findChild(pPr, 'pageBreakBefore')) {
      para.pageBreakBefore = true;
    }

    const jc = findChild(pPr, 'jc');
    if (jc) {
      const v = getAttr(jc, 'val');
      if (v) para.align = v === 'both' ? 'justify' : v;
    }

    const spacing = findChild(pPr, 'spacing');
    if (spacing) {
      const before = getAttr(spacing, 'before');
      const after = getAttr(spacing, 'after');
      const line = getAttr(spacing, 'line');
      const lineRule = getAttr(spacing, 'lineRule');
      if (before != null) para.spaceBeforePt = twipsToPt(before, para.spaceBeforePt);
      if (after != null) para.spaceAfterPt = twipsToPt(after, para.spaceAfterPt);
      if (line != null && (!lineRule || lineRule === 'auto')) {
        const mult = Number(line) / 240;
        if (Number.isFinite(mult) && mult > 0.5 && mult < 4) {
          para.lineHeightMult = mult;
        }
      }
    }

    const ind = findChild(pPr, 'ind');
    if (ind) {
      const left = getAttr(ind, 'left') ?? getAttr(ind, 'start');
      const firstLine = getAttr(ind, 'firstLine');
      const hanging = getAttr(ind, 'hanging');
      if (left != null) para.indentLeftPt = Math.max(0, twipsToPt(left, 0));
      if (firstLine != null) para.indentFirstLinePt = twipsToPt(firstLine, 0);
      if (hanging != null) para.indentFirstLinePt = -twipsToPt(hanging, 0);
    }

    const numPr = findChild(pPr, 'numPr');
    if (numPr) {
      const numId = getAttr(findChild(numPr, 'numId'), 'val');
      const ilvl = getAttr(findChild(numPr, 'ilvl'), 'val') || '0';
      if (numId && numId !== '0') {
        const absId = numbering.numToAbstract.get(numId);
        const fmt = numbering.abstractFormats.get(absId)?.get(ilvl) || 'bullet';
        const levelNum = Number(ilvl) || 0;
        para.indentLeftPt = Math.max(para.indentLeftPt, 18 + levelNum * 18);

        let marker = '• ';
        if (fmt !== 'bullet') {
          const key = `${numId}:${ilvl}`;
          const next = (listCounters.get(key) || 0) + 1;
          listCounters.set(key, next);
          marker = `${next}. `;
        }
        para.items.push({ type: 'text', text: marker, style: { ...baseRunStyle } });
      }
    }
  }

  const processRun = (rEl, extraStyle = {}) => {
    const rPr = findChild(rEl, 'rPr');
    const runStyle = parseRunProps(rPr, { ...baseRunStyle, ...extraStyle });

    for (const child of rEl.children) {
      if (child.localName === 't') {
        const text = child.textContent || '';
        if (text) para.items.push({ type: 'text', text, style: runStyle });
      } else if (child.localName === 'tab') {
        para.items.push({ type: 'text', text: '    ', style: runStyle });
      } else if (child.localName === 'br') {
        const brType = getAttr(child, 'type');
        if (brType === 'page') {
          para.items.push({ type: 'pageBreak' });
        } else {
          para.items.push({ type: 'lineBreak', style: runStyle });
        }
      } else if (child.localName === 'drawing' || child.localName === 'pict') {
        const imgItem = extractInlineImageFromRun(rEl);
        if (imgItem) para.items.push(imgItem);
      }
    }
  };

  for (const child of pEl.children) {
    if (child.localName === 'r') {
      processRun(child);
    } else if (child.localName === 'hyperlink') {
      const linkStyle = { color: '#1155cc', underline: true };
      for (const rEl of findChildren(child, 'r')) {
        processRun(rEl, linkStyle);
      }
    }
  }

  return para;
}

function parseTable(tblEl, styles, numbering, listCounters) {
  const tblGrid = findChild(tblEl, 'tblGrid');
  const gridCols = tblGrid ? findChildren(tblGrid, 'gridCol') : [];
  const colWidthsPt = gridCols.map((col) => twipsToPt(getAttr(col, 'w'), 0)).filter((w) => w > 0);

  const rows = [];
  for (const trEl of findChildren(tblEl, 'tr')) {
    const cells = [];
    for (const tcEl of findChildren(trEl, 'tc')) {
      const tcPr = findChild(tcEl, 'tcPr');
      const shdEl = tcPr ? findChild(tcPr, 'shd') : null;
      const fill = shdEl ? normalizeColor(getAttr(shdEl, 'fill')) : null;
      const paragraphs = [];
      for (const pEl of findChildren(tcEl, 'p')) {
        paragraphs.push(parseParagraph(pEl, styles, numbering, listCounters));
      }
      cells.push({ fill, paragraphs });
    }
    if (cells.length > 0) rows.push(cells);
  }

  return {
    type: 'table',
    colWidthsPt,
    rows,
  };
}

/**
 * Loads and parses a DOCX file into an internal document model.
 * @param {File} file
 */
export async function loadDocxDocument(file) {
  const JSZip = getJSZip();
  const arrayBuffer = await file.arrayBuffer();

  let zip;
  try {
    zip = await JSZip.loadAsync(arrayBuffer);
  } catch {
    throw new Error('The DOCX file appears to be corrupted or invalid.');
  }

  const docEntry = zip.file('word/document.xml');
  if (!docEntry) {
    throw new Error('Invalid DOCX file: missing word/document.xml.');
  }

  const docXml = await docEntry.async('text');
  const docDom = parseXml(docXml);
  if (!docDom) {
    throw new Error('Invalid DOCX file: malformed word/document.xml.');
  }

  const bodyEl = findDescendant(docDom, 'body');
  if (!bodyEl) {
    throw new Error('Invalid DOCX file: missing document body.');
  }

  const stylesEntry = zip.file('word/styles.xml');
  const stylesDom = stylesEntry ? parseXml(await stylesEntry.async('text')) : null;
  const styles = parseStyles(stylesDom);

  const numberingEntry = zip.file('word/numbering.xml');
  const numberingDom = numberingEntry ? parseXml(await numberingEntry.async('text')) : null;
  const numbering = parseNumbering(numberingDom);

  const relsEntry = zip.file('word/_rels/document.xml.rels');
  const relsDom = relsEntry ? parseXml(await relsEntry.async('text')) : null;
  const rels = parseRelationships(relsDom);

  const { images, objectUrls } = await preloadImages(zip, rels);
  const { pageWidthPt, pageHeightPt, margins } = parseSectionProps(bodyEl);

  const blocks = [];
  const listCounters = new Map();

  for (const child of bodyEl.children) {
    if (child.localName === 'p') {
      blocks.push(parseParagraph(child, styles, numbering, listCounters));
    } else if (child.localName === 'tbl') {
      blocks.push(parseTable(child, styles, numbering, listCounters));
    }
  }

  const docModel = {
    pageWidthPt,
    pageHeightPt,
    margins,
    blocks,
    images,
    numPages: 1,
    destroy() {
      for (const url of objectUrls) {
        URL.revokeObjectURL(url);
      }
      objectUrls.length = 0;
      images.clear();
    },
  };

  const layoutPages = layoutDocument(docModel, pageWidthPt, pageHeightPt);
  docModel.numPages = Math.max(1, layoutPages.length);

  return docModel;
}

function buildCanvasFont(style) {
  const parts = [];
  if (style.italic) parts.push('italic');
  if (style.bold) parts.push('bold');
  const sizePx = (style.fontSizePt || 11) * PT_TO_PX;
  parts.push(`${sizePx}px`);
  parts.push('Helvetica, Arial, sans-serif');
  return parts.join(' ');
}

function tokenizeText(text) {
  return text.split(/(\s+)/).filter((t) => t.length > 0);
}

function layoutParagraphLines(ctx, para, maxWidthPt, images) {
  const lines = [];
  let currentSegments = [];
  let currentWidthPt = 0;
  let maxFontPt = 11;
  let isFirstLine = true;

  const getLineMaxWidth = () =>
    Math.max(40, maxWidthPt - (isFirstLine ? para.indentFirstLinePt : 0));

  const flushLine = () => {
    lines.push({
      type: 'textLine',
      segments: currentSegments,
      widthPt: currentWidthPt,
      heightPt: maxFontPt * (para.lineHeightMult || 1.15) * 1.15,
      baselineOffsetPt: maxFontPt,
      isFirstLine,
    });
    currentSegments = [];
    currentWidthPt = 0;
    maxFontPt = 11;
    isFirstLine = false;
  };

  for (const item of para.items) {
    if (item.type === 'pageBreak') {
      if (currentSegments.length > 0) flushLine();
      lines.push({ type: 'pageBreak' });
      continue;
    }

    if (item.type === 'lineBreak') {
      flushLine();
      continue;
    }

    if (item.type === 'image') {
      if (currentSegments.length > 0) flushLine();
      const imgEntry = images.get(item.rId);
      if (imgEntry) {
        let wPt = item.widthPt || imgEntry.naturalWidth / PT_TO_PX;
        let hPt = item.heightPt || imgEntry.naturalHeight / PT_TO_PX;
        if (wPt > maxWidthPt && wPt > 0) {
          const ratio = maxWidthPt / wPt;
          wPt = maxWidthPt;
          hPt *= ratio;
        }
        lines.push({
          type: 'imageLine',
          img: imgEntry.img,
          widthPt: wPt,
          heightPt: hPt,
        });
      }
      continue;
    }

    if (item.type === 'text') {
      const style = item.style;
      ctx.font = buildCanvasFont(style);
      const fontPt = style.fontSizePt || 11;
      const tokens = tokenizeText(item.text);

      for (const token of tokens) {
        const tokenWidthPt = ctx.measureText(token).width / PT_TO_PX;
        const limit = getLineMaxWidth();

        if (currentSegments.length > 0 && currentWidthPt + tokenWidthPt > limit && token.trim() !== '') {
          flushLine();
        }

        if (currentSegments.length === 0 && token.trim() === '' && currentWidthPt === 0) {
          continue;
        }

        currentSegments.push({ text: token, style, widthPt: tokenWidthPt });
        currentWidthPt += tokenWidthPt;
        if (fontPt > maxFontPt) maxFontPt = fontPt;
      }
    }
  }

  if (currentSegments.length > 0 || lines.length === 0) {
    flushLine();
  }

  return lines;
}

function layoutDocument(doc, pageWidthPt, pageHeightPt) {
  const measureCanvas = document.createElement('canvas');
  const ctx = measureCanvas.getContext('2d');

  const margins = doc.margins;
  const contentWidthPt = Math.max(100, pageWidthPt - margins.left - margins.right);
  const contentBottomPt = pageHeightPt - margins.bottom;

  const pages = [[]];
  let currentY = margins.top;

  const startNewPage = () => {
    pages.push([]);
    currentY = margins.top;
  };

  for (const block of doc.blocks) {
    if (block.type === 'paragraph') {
      if (block.pageBreakBefore && pages[pages.length - 1].length > 0) {
        startNewPage();
      }

      if (block.items.length === 0) {
        if (currentY + 12 > contentBottomPt && pages[pages.length - 1].length > 0) {
          startNewPage();
        } else {
          currentY += 12;
        }
        continue;
      }

      const availWidth = Math.max(60, contentWidthPt - block.indentLeftPt);
      const lines = layoutParagraphLines(ctx, block, availWidth, doc.images);

      if (currentY > margins.top) {
        currentY += block.spaceBeforePt;
      }

      for (const line of lines) {
        if (line.type === 'pageBreak') {
          startNewPage();
          continue;
        }

        const lineHeight = line.heightPt || 14;
        if (currentY + lineHeight > contentBottomPt && pages[pages.length - 1].length > 0) {
          startNewPage();
        }

        const xBase =
          margins.left +
          block.indentLeftPt +
          (line.isFirstLine ? block.indentFirstLinePt : 0);

        let xOffset = xBase;
        if (line.type === 'textLine') {
          if (block.align === 'center') {
            xOffset = xBase + Math.max(0, (availWidth - line.widthPt) / 2);
          } else if (block.align === 'right') {
            xOffset = xBase + Math.max(0, availWidth - line.widthPt);
          }
        }

        pages[pages.length - 1].push({
          ...line,
          xPt: xOffset,
          yPt: currentY,
        });

        currentY += lineHeight;
      }

      currentY += block.spaceAfterPt;
    } else if (block.type === 'table') {
      const numCols = Math.max(1, ...block.rows.map((r) => r.length));
      let colWidths = block.colWidthsPt;
      if (!colWidths || colWidths.length !== numCols) {
        colWidths = Array.from({ length: numCols }, () => contentWidthPt / numCols);
      } else {
        const sum = colWidths.reduce((a, b) => a + b, 0);
        if (sum > 0) {
          const factor = contentWidthPt / sum;
          colWidths = colWidths.map((w) => w * factor);
        }
      }

      const cellPad = 5;
      for (const row of block.rows) {
        const cellLayouts = [];
        let rowHeightPt = 18;

        for (let c = 0; c < numCols; c++) {
          const cell = row[c] || { fill: null, paragraphs: [] };
          const colW = colWidths[c] || contentWidthPt / numCols;
          const innerW = Math.max(20, colW - cellPad * 2);
          const cellLines = [];
          let cellH = cellPad * 2;

          for (const p of cell.paragraphs) {
            const pLines = layoutParagraphLines(ctx, p, innerW, doc.images);
            for (const l of pLines) {
              if (l.type === 'textLine') {
                cellLines.push({ ...l, relY: cellH - cellPad });
                cellH += l.heightPt;
              }
            }
          }

          if (cellH > rowHeightPt) rowHeightPt = cellH;
          cellLayouts.push({ fill: cell.fill, colW, lines: cellLines });
        }

        if (currentY + rowHeightPt > contentBottomPt && pages[pages.length - 1].length > 0) {
          startNewPage();
        }

        let cellX = margins.left;
        for (const cl of cellLayouts) {
          pages[pages.length - 1].push({
            type: 'tableCell',
            xPt: cellX,
            yPt: currentY,
            widthPt: cl.colW,
            heightPt: rowHeightPt,
            fill: cl.fill,
            padPt: cellPad,
            lines: cl.lines,
          });
          cellX += cl.colW;
        }

        currentY += rowHeightPt;
      }

      currentY += 8;
    }
  }

  return pages;
}

function hexToRgb01(hex) {
  if (!hex) return [0.067, 0.067, 0.067];
  const clean = hex.replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [0.067, 0.067, 0.067];
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function escapePdfText(str) {
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    const code = ch.charCodeAt(0);
    if (ch === '\\') out += '\\\\';
    else if (ch === '(') out += '\\(';
    else if (ch === ')') out += '\\)';
    else if (ch === '\u2022') out += '\\225'; // bullet
    else if (ch === '\u2013') out += '\\226'; // en dash
    else if (ch === '\u2014') out += '\\227'; // em dash
    else if (ch === '\u2018' || ch === '\u2019') out += "'";
    else if (ch === '\u201C' || ch === '\u201D') out += '"';
    else if (ch === '\u00A0') out += ' ';
    else if (code >= 32 && code <= 126) out += ch;
    else if (code >= 160 && code <= 255) out += `\\${code.toString(8).padStart(3, '0')}`;
  }
  return out;
}

function selectPdfFont(style) {
  if (style.bold && style.italic) return '/F4';
  if (style.bold) return '/F2';
  if (style.italic) return '/F3';
  return '/F1';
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

async function encodeImageToJpegBytes(img, quality) {
  const w = Math.max(1, img.naturalWidth || img.width || 1);
  const h = Math.max(1, img.naturalHeight || img.height || 1);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  try {
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
    return {
      jpegBytes: new Uint8Array(await blob.arrayBuffer()),
      widthPx: w,
      heightPx: h,
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

function appendTextLineCommands(cmds, line, xPt, yPt, pageHeightPt) {
  let cursorX = xPt;
  const baselineY = pageHeightPt - (yPt + line.baselineOffsetPt);

  // Coalesce adjacent segments with identical PDF style so the viewer handles kerning & word spacing natively
  const merged = [];
  for (const seg of line.segments) {
    const s = seg.style;
    const key = `${Boolean(s.bold)}|${Boolean(s.italic)}|${Boolean(s.underline)}|${Boolean(s.strike)}|${s.fontSizePt || 11}|${s.color || ''}`;
    const prev = merged[merged.length - 1];
    if (prev && prev.key === key) {
      prev.text += seg.text;
      prev.widthPt += seg.widthPt;
    } else {
      merged.push({ key, text: seg.text, style: s, widthPt: seg.widthPt });
    }
  }

  for (const seg of merged) {
    const style = seg.style;
    const sizePt = style.fontSizePt || 11;
    const [r, g, b] = hexToRgb01(style.color);
    const fontRef = selectPdfFont(style);
    const escaped = escapePdfText(seg.text);

    if (escaped) {
      cmds.push(
        `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`,
        `BT ${fontRef} ${sizePt.toFixed(2)} Tf 1 0 0 1 ${cursorX.toFixed(2)} ${baselineY.toFixed(2)} Tm (${escaped}) Tj ET`
      );
    }

    const segWidthPt = seg.widthPt;
    if (style.underline) {
      const uy = baselineY - sizePt * 0.12;
      cmds.push(
        `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG ${Math.max(0.5, sizePt * 0.06).toFixed(2)} w`,
        `${cursorX.toFixed(2)} ${uy.toFixed(2)} m ${(cursorX + segWidthPt).toFixed(2)} ${uy.toFixed(2)} l S`
      );
    }
    if (style.strike) {
      const sy = baselineY + sizePt * 0.3;
      cmds.push(
        `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG ${Math.max(0.5, sizePt * 0.06).toFixed(2)} w`,
        `${cursorX.toFixed(2)} ${sy.toFixed(2)} m ${(cursorX + segWidthPt).toFixed(2)} ${sy.toFixed(2)} l S`
      );
    }

    cursorX += segWidthPt;
  }
}

function buildTextPdf(pagesData, pageWidthPt, pageHeightPt) {
  const encoder = new TextEncoder();
  const chunks = [];
  let offset = 0;

  const pushBytes = (bytes) => {
    chunks.push(bytes);
    offset += bytes.length;
  };
  const pushStr = (str) => pushBytes(encoder.encode(str));

  // PDF 1.4 header
  pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xff, 0xff, 0xff, 0xff, 0x0a]));

  const offsets = [0]; // index 0 unused; 1-based object IDs
  const wPt = Number(pageWidthPt.toFixed(2));
  const hPt = Number(pageHeightPt.toFixed(2));

  // Obj 1: Catalog, Obj 2: Pages (written after we know page IDs, or reserve IDs)
  // Reserve 1 = Catalog, 2 = Pages, 3..6 = Fonts
  const fontDefs = [
    { id: 3, baseFont: 'Helvetica' },
    { id: 4, baseFont: 'Helvetica-Bold' },
    { id: 5, baseFont: 'Helvetica-Oblique' },
    { id: 6, baseFont: 'Helvetica-BoldOblique' },
  ];

  let nextObjId = 7;
  const pageEntries = pagesData.map((p) => {
    const pageObjId = nextObjId++;
    const contentObjId = nextObjId++;
    const imageObjIds = p.images.map(() => nextObjId++);
    return { ...p, pageObjId, contentObjId, imageObjIds };
  });

  // Obj 1: Catalog
  offsets[1] = offset;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Obj 2: Pages
  const kidsStr = pageEntries.map((p) => `${p.pageObjId} 0 R`).join(' ');
  offsets[2] = offset;
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${kidsStr}] /Count ${pageEntries.length} >>\nendobj\n`);

  // Obj 3..6: Base-14 Fonts
  for (const f of fontDefs) {
    offsets[f.id] = offset;
    pushStr(
      `${f.id} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /${f.baseFont} /Encoding /WinAnsiEncoding >>\nendobj\n`
    );
  }

  const fontResource = '/Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >>';

  // Page, Content, and Image objects
  for (const p of pageEntries) {
    const xObjectEntries = p.images
      .map((img, idx) => `/${img.name} ${p.imageObjIds[idx]} 0 R`)
      .join(' ');
    const xObjectResource = xObjectEntries ? ` /XObject << ${xObjectEntries} >>` : '';

    offsets[p.pageObjId] = offset;
    pushStr(
      `${p.pageObjId} 0 obj\n` +
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] ` +
        `/Resources << ${fontResource}${xObjectResource} >> ` +
        `/Contents ${p.contentObjId} 0 R >>\n` +
        `endobj\n`
    );

    const contentBytes = encoder.encode(p.contentStream);
    offsets[p.contentObjId] = offset;
    pushStr(`${p.contentObjId} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
    pushBytes(contentBytes);
    pushStr('\nendstream\nendobj\n');

    for (let idx = 0; idx < p.images.length; idx++) {
      const img = p.images[idx];
      const imgObjId = p.imageObjIds[idx];
      offsets[imgObjId] = offset;
      pushStr(
        `${imgObjId} 0 obj\n` +
          `<< /Type /XObject /Subtype /Image /Width ${img.widthPx} /Height ${img.heightPx} ` +
          `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.jpegBytes.length} >>\n` +
          `stream\n`
      );
      pushBytes(img.jpegBytes);
      pushStr('\nendstream\nendobj\n');
    }
  }

  const totalObjects = nextObjId - 1;
  const xrefOffset = offset;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let id = 1; id <= totalObjects; id++) {
    pushStr(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\n` +
      `startxref\n${xrefOffset}\n%%EOF\n`
  );

  return new Blob(chunks, { type: 'application/pdf' });
}

function yieldToMainThread() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Converts a loaded DOCX document model into a native text PDF Blob.
 * @param {object} doc
 * @param {{ pageSize?: string, scale?: number, quality?: number, signal?: AbortSignal }} options
 * @param {{ onProgress?: (percent: number, statusText: string) => void }} callbacks
 * @returns {Promise<{ blob: Blob, pageCount: number }>}
 */
export async function convertDocxToPdf(doc, options = {}, callbacks = {}) {
  const { pageSize = 'auto', quality = 0.9, signal } = options;
  const { onProgress } = callbacks;

  const preset = PAGE_PRESETS_PT[pageSize];
  const pageWidthPt = preset ? preset.widthPt : doc.pageWidthPt;
  const pageHeightPt = preset ? preset.heightPt : doc.pageHeightPt;

  const pages = layoutDocument(doc, pageWidthPt, pageHeightPt);
  const totalPages = pages.length;
  const pagesData = [];

  for (let i = 0; i < totalPages; i++) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    onProgress?.(
      Math.round((i / totalPages) * 90),
      `Generating page ${i + 1} of ${totalPages}...`
    );

    const cmds = [];
    const pageImages = [];
    let imgCounter = 0;

    for (const item of pages[i]) {
      if (item.type === 'textLine') {
        appendTextLineCommands(cmds, item, item.xPt, item.yPt, pageHeightPt);
      } else if (item.type === 'imageLine') {
        const encoded = await encodeImageToJpegBytes(item.img, quality);
        const imgName = `Im${imgCounter++}`;
        pageImages.push({ name: imgName, ...encoded });
        const pdfY = pageHeightPt - item.yPt - item.heightPt;
        cmds.push(
          `q ${item.widthPt.toFixed(2)} 0 0 ${item.heightPt.toFixed(2)} ${item.xPt.toFixed(2)} ${pdfY.toFixed(2)} cm /${imgName} Do Q`
        );
      } else if (item.type === 'tableCell') {
        const x = item.xPt;
        const pdfY = pageHeightPt - item.yPt - item.heightPt;
        const w = item.widthPt;
        const h = item.heightPt;

        if (item.fill) {
          const [r, g, b] = hexToRgb01(item.fill);
          cmds.push(
            `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`,
            `${x.toFixed(2)} ${pdfY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`
          );
        }

        cmds.push(
          `0.796 0.835 0.882 RG 0.50 w`,
          `${x.toFixed(2)} ${pdfY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`
        );

        for (const cellLine of item.lines) {
          appendTextLineCommands(
            cmds,
            cellLine,
            item.xPt + item.padPt,
            item.yPt + item.padPt + cellLine.relY,
            pageHeightPt
          );
        }
      }
    }

    pagesData.push({
      contentStream: cmds.join('\n'),
      images: pageImages,
    });

    await yieldToMainThread();
  }

  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  onProgress?.(94, 'Building PDF document...');
  const pdfBlob = buildTextPdf(pagesData, pageWidthPt, pageHeightPt);
  onProgress?.(100, 'Done');

  return { blob: pdfBlob, pageCount: totalPages };
}
