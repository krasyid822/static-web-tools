/**
 * Model Cache Manager (Cache API <-> .zip Export / Import)
 * Allows permanent offline backup of @huggingface/transformers model files.
 */

function getJSZip() {
  if (!window.JSZip) {
    throw new Error('JSZip library not loaded.');
  }
  return window.JSZip;
}

/**
 * Inspect the browser Cache API for cached model files.
 */
export async function getCacheStats(cacheName = 'transformers-cache') {
  if (!('caches' in window)) {
    return { supported: false, count: 0, totalBytes: 0 };
  }
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  let totalBytes = 0;

  for (const req of keys) {
    const res = await cache.match(req);
    if (res) {
      const blob = await res.clone().blob();
      totalBytes += blob.size;
    }
  }

  return { supported: true, count: keys.length, totalBytes };
}

/**
 * Export all cached model entries into a downloadable .zip archive.
 */
export async function exportModelZip(cacheName = 'transformers-cache', onProgress = () => {}) {
  const JSZip = getJSZip();
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();

  if (keys.length === 0) {
    throw new Error('Cache model kosong. Jalankan translasi minimal 1 kali untuk mengunduh model terlebih dahulu.');
  }

  const zip = new JSZip();
  const manifest = [];

  for (let i = 0; i < keys.length; i++) {
    const req = keys[i];
    const res = await cache.match(req);
    if (!res) continue;

    const buffer = await res.arrayBuffer();
    const entryName = `files/${i}.bin`;
    const headersObj = {};
    res.headers.forEach((val, key) => {
      headersObj[key] = val;
    });

    manifest.push({
      url: req.url,
      entryName,
      status: res.status,
      statusText: res.statusText,
      headers: headersObj,
    });

    zip.file(entryName, buffer);
    onProgress(Math.round(((i + 1) / keys.length) * 70));
  }

  zip.file('manifest.json', JSON.stringify({ cacheName, entries: manifest }, null, 2));

  const zipBlob = await zip.generateAsync(
    { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 3 } },
    (meta) => onProgress(70 + Math.round(meta.percent * 0.3))
  );

  const url = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `opus-mt-en-id-model-backup.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  return { count: manifest.length, sizeBytes: zipBlob.size };
}

/**
 * Import a previously exported .zip model archive back into Cache API.
 */
export async function importModelZip(file, cacheName = 'transformers-cache', onProgress = () => {}) {
  const JSZip = getJSZip();
  const zip = await JSZip.loadAsync(file);

  const manifestFile = zip.file('manifest.json');
  if (!manifestFile) {
    throw new Error('File .zip tidak valid: manifest.json tidak ditemukan.');
  }

  const manifest = JSON.parse(await manifestFile.async('string'));
  const entries = manifest.entries || [];
  if (entries.length === 0) {
    throw new Error('Manifest model kosong.');
  }

  const cache = await caches.open(cacheName);

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const binFile = zip.file(entry.entryName);
    if (!binFile) continue;

    const buffer = await binFile.async('arraybuffer');
    const response = new Response(buffer, {
      status: entry.status || 200,
      statusText: entry.statusText || 'OK',
      headers: new Headers(entry.headers || {}),
    });

    await cache.put(entry.url, response);
    onProgress(Math.round(((i + 1) / entries.length) * 100));
  }

  return { count: entries.length };
}
