# Instruksi Proyek: Render PPTX Dinamis di Browser

## Tujuan
Bangun halaman web statis mandiri (HTML/CSS/JS) yang membaca dan me-render file `./evaluating-agents-md.pptx` secara dinamis di browser.

## Mekanisme Pembacaan PPTX (Client-Side)
- **Auto-Load:** Muat `./evaluating-agents-md.pptx` secara otomatis menggunakan `fetch()` saat halaman dijalankan melalui local static server atau GitHub Pages.
- **Fallback `file://`:** Sediakan `<input type="file" accept=".pptx">` (atau tombol pilih file) sebagai fallback apabila halaman dibuka langsung lewat protokol `file://` dan `fetch()` terblokir CORS.
- **Parser Vanilla JS:** Parse arsip ZIP dan struktur OOXML (`ppt/slides/`, `ppt/notesSlides/`, `ppt/media/`, `_rels/`) langsung di browser menggunakan Web API bawaan (seperti `DecompressionStream('deflate-raw')` dan `DOMParser`) tanpa bundler atau package manager.

## Spesifikasi Tampilan & Fitur
- **Format:** Dokumen scroll vertikal yang bersih dan mudah dibaca, mengikuti urutan serta hierarki konten slide asli.
- **Media & Gambar:** Render gambar/media yang diekstrak dari dalam `.pptx` secara dinamis (misalnya melalui `Blob` dan `URL.createObjectURL`) tanpa perlu ekstraksi manual ke folder `assets/`.
- **Speaker Notes:** Tampilkan *speaker notes* dari `notesSlides` melalui fitur **toggle** (dapat dibuka/tutup per slide dan/atau melalui toggle global).
- **Responsif & Print-Friendly:**
  - Utamakan tampilan web yang responsif (*mobile-first*) menggunakan CSS Variables (`:root`), Flexbox, dan CSS Grid.
  - Pastikan tampilan rapi saat dicetak via `Ctrl+P`: gunakan `@media print` untuk mengatur *page break* yang bersih, menyembunyikan kontrol UI (tombol toggle, file picker), serta menjaga keterbacaan teks dan gambar.
- **Standar Repositori:** Patuhi panduan di `../../AGENTS.md` (root):
  - Murni **Vanilla HTML5, CSS3, dan ES6+ JS** (tanpa framework, bundler, atau package manager).
  - **Standalone** dan hanya menggunakan *relative path*.
  - Terapkan HTML5 semantik serta **Holistic SEO** pada shell halaman (meta viewport, title & description, Open Graph, JSON-LD, hierarki heading yang tepat, serta `defer` pada `<script>`).

## Struktur File
- `index.html`
- `css/style.css`
- `js/script.js`
- `evaluating-agents-md.pptx`

## Kriteria Selesai
- `evaluating-agents-md.pptx` berhasil dibaca dan di-render dinamis di browser (seluruh slide, teks, dan gambar tampil lengkap tanpa rusak atau terpotong).
- Fitur toggle *speaker notes* berfungsi dengan baik.
- Fallback file picker bekerja saat dibuka langsung lewat `file://`.
- Layout responsif di mobile maupun desktop, serta rapi saat preview cetak (`Ctrl+P`).
- Tidak ada error di console browser.
