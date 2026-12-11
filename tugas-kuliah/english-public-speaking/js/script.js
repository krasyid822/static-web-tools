(() => {
  'use strict';

  const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  const NS_P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
  const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

  const MIME_TYPES = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    svg: 'image/svg+xml',
    webp: 'image/webp',
    bmp: 'image/bmp',
  };

  let activeObjectUrls = [];

  function revokeObjectUrls() {
    for (const url of activeObjectUrls) {
      URL.revokeObjectURL(url);
    }
    activeObjectUrls = [];
  }

  /**
   * Decompresses raw DEFLATE bytes using the browser's DecompressionStream API.
   */
  async function inflateRaw(compressedBytes) {
    const stream = new Blob([compressedBytes])
      .stream()
      .pipeThrough(new DecompressionStream('deflate-raw'));
    const buffer = await new Response(stream).arrayBuffer();
    return new Uint8Array(buffer);
  }

  /**
   * Minimal Vanilla JS ZIP parser supporting STORED (0) and DEFLATE (8) entries.
   */
  async function parseZip(arrayBuffer) {
    const view = new DataView(arrayBuffer);
    const bytes = new Uint8Array(arrayBuffer);
    const decoder = new TextDecoder('utf-8');

    // Locate End of Central Directory (EOCD) signature 0x06054b50
    const minEocdOffset = Math.max(0, bytes.length - 65557);
    let eocdOffset = -1;
    for (let i = bytes.length - 22; i >= minEocdOffset; i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) {
      throw new Error('Invalid ZIP archive: EOCD record not found.');
    }

    const totalEntries = view.getUint16(eocdOffset + 10, true);
    const cdOffset = view.getUint32(eocdOffset + 16, true);

    const files = new Map();
    let offset = cdOffset;

    for (let i = 0; i < totalEntries; i++) {
      if (view.getUint32(offset, true) !== 0x02014b50) {
        throw new Error('Invalid ZIP archive: Central Directory header mismatch.');
      }

      const method = view.getUint16(offset + 10, true);
      const compressedSize = view.getUint32(offset + 20, true);
      const fileNameLen = view.getUint16(offset + 28, true);
      const extraLen = view.getUint16(offset + 30, true);
      const commentLen = view.getUint16(offset + 32, true);
      const localHeaderOffset = view.getUint32(offset + 42, true);

      const fileName = decoder.decode(bytes.subarray(offset + 46, offset + 46 + fileNameLen));
      offset += 46 + fileNameLen + extraLen + commentLen;

      if (fileName.endsWith('/')) {
        continue;
      }

      if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) {
        throw new Error(`Invalid ZIP archive: Local header mismatch for ${fileName}`);
      }

      const lhNameLen = view.getUint16(localHeaderOffset + 26, true);
      const lhExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
      const compressedData = bytes.subarray(dataStart, dataStart + compressedSize);

      if (method === 0) {
        files.set(fileName, compressedData);
      } else if (method === 8) {
        const decompressed = await inflateRaw(compressedData);
        files.set(fileName, decompressed);
      } else {
        throw new Error(`Unsupported ZIP compression method (${method}) for ${fileName}`);
      }
    }

    return files;
  }

  function parseXml(bytes) {
    const text = new TextDecoder('utf-8').decode(bytes);
    return new DOMParser().parseFromString(text, 'application/xml');
  }

  function resolvePath(baseDir, target) {
    const parts = (baseDir ? baseDir.split('/') : []).concat(target.split('/'));
    const resolved = [];
    for (const part of parts) {
      if (!part || part === '.') continue;
      if (part === '..') {
        resolved.pop();
      } else {
        resolved.push(part);
      }
    }
    return resolved.join('/');
  }

  function parseRels(zipFiles, relsPath, baseDir) {
    const relsMap = new Map();
    const bytes = zipFiles.get(relsPath);
    if (!bytes) return relsMap;

    const doc = parseXml(bytes);
    const rels = doc.getElementsByTagName('Relationship');
    for (const rel of rels) {
      const id = rel.getAttribute('Id');
      const target = rel.getAttribute('Target');
      const type = rel.getAttribute('Type') || '';
      if (id && target) {
        relsMap.set(id, {
          target: resolvePath(baseDir, target),
          type,
        });
      }
    }
    return relsMap;
  }

  function extractParagraphs(containerEl) {
    const paragraphs = [];
    const pNodes = containerEl.getElementsByTagNameNS(NS_A, 'p');

    for (const pNode of pNodes) {
      const runs = [];
      for (const child of pNode.childNodes) {
        if (child.namespaceURI !== NS_A) continue;
        if (child.localName === 'r') {
          const rPr = child.getElementsByTagNameNS(NS_A, 'rPr')[0];
          const tNode = child.getElementsByTagNameNS(NS_A, 't')[0];
          const text = tNode ? tNode.textContent : '';
          if (text) {
            runs.push({
              type: 'text',
              text,
              sz: rPr && rPr.getAttribute('sz') ? parseInt(rPr.getAttribute('sz'), 10) : 1400,
              bold: rPr ? rPr.getAttribute('b') === '1' : false,
              italic: rPr ? rPr.getAttribute('i') === '1' : false,
            });
          }
        } else if (child.localName === 'br') {
          runs.push({ type: 'br' });
        }
      }

      const fullText = runs
        .filter((r) => r.type === 'text')
        .map((r) => r.text)
        .join('')
        .trim();

      if (fullText) {
        const maxSz = Math.max(...runs.filter((r) => r.type === 'text').map((r) => r.sz));
        const allBold = runs.filter((r) => r.type === 'text').every((r) => r.bold);
        paragraphs.push({ runs, fullText, maxSz, allBold });
      }
    }

    return paragraphs;
  }

  function extractNotes(zipFiles, notesPath) {
    const bytes = zipFiles.get(notesPath);
    if (!bytes) return [];

    const doc = parseXml(bytes);
    const spNodes = doc.getElementsByTagNameNS(NS_P, 'sp');
    const notes = [];

    for (const sp of spNodes) {
      const ph = sp.getElementsByTagNameNS(NS_P, 'ph')[0];
      if (ph && ph.getAttribute('type') === 'sldNum') {
        continue;
      }
      const paragraphs = extractParagraphs(sp);
      for (const p of paragraphs) {
        notes.push(p.fullText);
      }
    }
    return notes;
  }

  async function parsePptx(arrayBuffer) {
    const zipFiles = await parseZip(arrayBuffer);

    const presBytes = zipFiles.get('ppt/presentation.xml');
    if (!presBytes) {
      throw new Error('Invalid PPTX: ppt/presentation.xml not found.');
    }

    const presDoc = parseXml(presBytes);
    const presRels = parseRels(zipFiles, 'ppt/_rels/presentation.xml.rels', 'ppt');
    const sldIdNodes = presDoc.getElementsByTagNameNS(NS_P, 'sldId');

    const slides = [];

    for (let idx = 0; idx < sldIdNodes.length; idx++) {
      const rId = sldIdNodes[idx].getAttributeNS(NS_R, 'id');
      const rel = presRels.get(rId);
      if (!rel) continue;

      const slidePath = rel.target;
      const slideBytes = zipFiles.get(slidePath);
      if (!slideBytes) continue;

      const slideDir = slidePath.substring(0, slidePath.lastIndexOf('/'));
      const slideFile = slidePath.substring(slidePath.lastIndexOf('/') + 1);
      const slideRelsPath = `${slideDir}/_rels/${slideFile}.rels`;
      const slideRels = parseRels(zipFiles, slideRelsPath, slideDir);

      const slideDoc = parseXml(slideBytes);
      const spTree = slideDoc.getElementsByTagNameNS(NS_P, 'spTree')[0];
      const items = [];

      if (spTree) {
        for (const child of spTree.childNodes) {
          if (child.namespaceURI !== NS_P) continue;

          if (child.localName === 'sp') {
            const off = child.getElementsByTagNameNS(NS_A, 'off')[0];
            const x = off ? parseInt(off.getAttribute('x') || '0', 10) : 0;
            const y = off ? parseInt(off.getAttribute('y') || '0', 10) : 0;
            const paragraphs = extractParagraphs(child);

            if (paragraphs.length === 0) continue;
            // Skip slide number footers like "2 / 10"
            if (paragraphs.length === 1 && /^\d+\s*\/\s*\d+$/.test(paragraphs[0].fullText)) {
              continue;
            }

            items.push({ kind: 'text', x, y, paragraphs });
          } else if (child.localName === 'pic') {
            const off = child.getElementsByTagNameNS(NS_A, 'off')[0];
            const x = off ? parseInt(off.getAttribute('x') || '0', 10) : 0;
            const y = off ? parseInt(off.getAttribute('y') || '0', 10) : 0;
            const blip = child.getElementsByTagNameNS(NS_A, 'blip')[0];
            const embedId = blip ? blip.getAttributeNS(NS_R, 'embed') : null;

            if (embedId && slideRels.has(embedId)) {
              const imgPath = slideRels.get(embedId).target;
              const imgBytes = zipFiles.get(imgPath);
              if (imgBytes) {
                const ext = imgPath.split('.').pop().toLowerCase();
                const mime = MIME_TYPES[ext] || 'application/octet-stream';
                const url = URL.createObjectURL(new Blob([imgBytes], { type: mime }));
                activeObjectUrls.push(url);

                const cNvPr = child.getElementsByTagNameNS(NS_P, 'cNvPr')[0];
                const alt =
                  (cNvPr && (cNvPr.getAttribute('descr') || cNvPr.getAttribute('name'))) ||
                  `Slide ${idx + 1} figure`;

                items.push({ kind: 'image', x, y, url, alt });
              }
            }
          }
        }
      }

      // Extract speaker notes if linked
      let notes = [];
      for (const relEntry of slideRels.values()) {
        if (relEntry.type.endsWith('/notesSlide')) {
          notes = extractNotes(zipFiles, relEntry.target);
          break;
        }
      }

      slides.push({
        number: idx + 1,
        items,
        notes,
      });
    }

    return slides;
  }

  function appendRuns(parentEl, runs) {
    for (const run of runs) {
      if (run.type === 'br') {
        parentEl.appendChild(document.createElement('br'));
        continue;
      }
      let node = document.createTextNode(run.text);
      if (run.bold) {
        const strong = document.createElement('strong');
        strong.appendChild(node);
        node = strong;
      }
      if (run.italic) {
        const em = document.createElement('em');
        em.appendChild(node);
        node = em;
      }
      parentEl.appendChild(node);
    }
  }

  function renderTextBlock(item, isSinglePlain) {
    const block = document.createElement('div');
    block.className = isSinglePlain ? 'slide-block slide-block--plain' : 'slide-block';

    let currentList = null;

    for (const p of item.paragraphs) {
      const bulletMatch = p.fullText.match(/^([•\-])\s+(.*)$/);
      if (bulletMatch) {
        if (!currentList) {
          currentList = document.createElement('ul');
          block.appendChild(currentList);
        }
        const li = document.createElement('li');
        // Strip leading bullet character from first text run
        const cleanedRuns = p.runs.map((r, i) => {
          if (i === 0 && r.type === 'text') {
            return { ...r, text: r.text.replace(/^[•\-]\s+/, '') };
          }
          return r;
        });
        appendRuns(li, cleanedRuns);
        currentList.appendChild(li);
      } else {
        currentList = null;
        const pEl = document.createElement('p');
        if (p.maxSz >= 3000 && p.allBold) {
          pEl.className = 'p-stat';
        } else if (p.maxSz >= 2200) {
          pEl.className = 'p-lead';
        } else if (p.maxSz >= 1700 && p.allBold) {
          pEl.className = 'p-subheading';
        }
        appendRuns(pEl, p.runs);
        block.appendChild(pEl);
      }
    }

    return block;
  }

  function groupItemsIntoRows(items) {
    const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
    const rows = [];
    const Y_THRESHOLD = 350000;

    for (const item of sorted) {
      const lastRow = rows[rows.length - 1];
      if (lastRow && Math.abs(item.y - lastRow[0].y) <= Y_THRESHOLD && item.kind === 'text' && lastRow[0].kind === 'text') {
        lastRow.push(item);
      } else {
        rows.push([item]);
      }
    }

    for (const row of rows) {
      row.sort((a, b) => a.x - b.x);
    }
    return rows;
  }

  function renderPresentation(slides) {
    const container = document.getElementById('slides-container');
    container.replaceChildren();

    const totalSlides = slides.length;

    for (const slide of slides) {
      const card = document.createElement('article');
      card.className = 'slide-card';
      card.setAttribute('aria-label', `Slide ${slide.number} of ${totalSlides}`);

      // Identify kicker and title from top-most text items
      let kickerText = '';
      let titleText = '';
      const consumed = new Set();

      const textItems = slide.items
        .filter((it) => it.kind === 'text')
        .sort((a, b) => a.y - b.y);

      for (const it of textItems) {
        if (!kickerText && it.y < 400000 && it.paragraphs.length === 1 && it.paragraphs[0].maxSz <= 1300) {
          kickerText = it.paragraphs[0].fullText;
          consumed.add(it);
        } else if (!titleText && it.y < 2000000 && it.paragraphs[0].maxSz >= 2400) {
          titleText = it.paragraphs[0].fullText;
          if (it.paragraphs.length === 1) {
            consumed.add(it);
          } else {
            it.paragraphs = it.paragraphs.slice(1);
          }
          break;
        }
      }

      const header = document.createElement('header');
      header.className = 'slide-header';

      const headerLeft = document.createElement('div');
      if (kickerText) {
        const kicker = document.createElement('p');
        kicker.className = 'slide-kicker';
        kicker.textContent = kickerText;
        headerLeft.appendChild(kicker);
      }

      const h2 = document.createElement('h2');
      h2.className = 'slide-title';
      h2.textContent = titleText || `Slide ${slide.number}`;
      headerLeft.appendChild(h2);

      const badge = document.createElement('span');
      badge.className = 'slide-number';
      badge.textContent = `${slide.number} / ${totalSlides}`;

      header.appendChild(headerLeft);
      header.appendChild(badge);
      card.appendChild(header);

      // Body
      const body = document.createElement('div');
      body.className = 'slide-body';

      const remaining = slide.items.filter((it) => !consumed.has(it));
      const rows = groupItemsIntoRows(remaining);

      for (const row of rows) {
        const rowEl = document.createElement('div');
        rowEl.className = 'slide-row';
        if (row.length === 2) {
          rowEl.classList.add('slide-row--cols-2');
        } else if (row.length >= 3) {
          rowEl.classList.add('slide-row--cols-3');
        }

        for (const item of row) {
          if (item.kind === 'image') {
            const figure = document.createElement('figure');
            figure.className = 'slide-media';
            const img = document.createElement('img');
            img.src = item.url;
            img.alt = item.alt;
            img.loading = slide.number <= 2 ? 'eager' : 'lazy';
            figure.appendChild(img);
            rowEl.appendChild(figure);
          } else {
            const isSinglePlain = row.length === 1 && rows.length === 1;
            rowEl.appendChild(renderTextBlock(item, isSinglePlain));
          }
        }

        body.appendChild(rowEl);
      }

      card.appendChild(body);

      // Speaker Notes
      if (slide.notes.length > 0) {
        const details = document.createElement('details');
        details.className = 'speaker-notes';

        const summary = document.createElement('summary');
        summary.textContent = 'Speaker Notes';
        details.appendChild(summary);

        const notesContent = document.createElement('div');
        notesContent.className = 'speaker-notes-content';
        for (const noteLine of slide.notes) {
          const p = document.createElement('p');
          p.textContent = noteLine;
          notesContent.appendChild(p);
        }
        details.appendChild(notesContent);
        card.appendChild(details);
      }

      container.appendChild(card);
    }
  }

  function setStatus(message, isError = false) {
    const banner = document.getElementById('status-banner');
    banner.textContent = message;
    banner.classList.remove('status-banner--hidden', 'status-banner--error');
    if (isError) {
      banner.classList.add('status-banner--error');
    }
  }

  function hideStatus() {
    const banner = document.getElementById('status-banner');
    banner.classList.add('status-banner--hidden');
  }

  async function loadFromBuffer(arrayBuffer) {
    revokeObjectUrls();
    const slides = await parsePptx(arrayBuffer);
    renderPresentation(slides);
    hideStatus();
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const toggleAllBtn = document.getElementById('toggle-all-notes');
    const printBtn = document.getElementById('print-btn');
    const fileInput = document.getElementById('pptx-input');

    toggleAllBtn.addEventListener('click', () => {
      const isExpanded = toggleAllBtn.getAttribute('aria-pressed') === 'true';
      const nextState = !isExpanded;
      const allNotes = document.querySelectorAll('.speaker-notes');
      for (const note of allNotes) {
        note.open = nextState;
      }
      toggleAllBtn.setAttribute('aria-pressed', String(nextState));
      toggleAllBtn.textContent = nextState ? 'Hide All Notes' : 'Show All Notes';
    });

    printBtn.addEventListener('click', () => {
      window.print();
    });

    fileInput.addEventListener('change', async (event) => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      try {
        setStatus(`Loading ${file.name}…`);
        const buffer = await file.arrayBuffer();
        await loadFromBuffer(buffer);
      } catch (err) {
        setStatus(`Failed to parse ${file.name}: ${err.message}`, true);
      }
    });

    try {
      const response = await fetch('./evaluating-agents-md.pptx');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const buffer = await response.arrayBuffer();
      await loadFromBuffer(buffer);
    } catch {
      setStatus(
        'Could not auto-load evaluating-agents-md.pptx (browser file:// restriction or missing server). Use the "Load .pptx" button above to select the file.',
        false
      );
    }
  });
})();
