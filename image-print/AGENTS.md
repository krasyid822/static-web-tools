# Image Print

Alat web statis untuk mencetak langsung file gambar **tanpa rasterisasi** (tanpa penurunan kualitas), dengan alur utama yang ringkas: **input file gambar, lalu langsung cetak**.

## Prinsip Tanpa Rasterisasi

- **Dilarang** merender atau mengonversi gambar maupun SVG ke `<canvas>` atau bitmap sebelum dicetak.
- Gunakan `window.print()` bersama CSS `@media print` dan `@page` agar SVG tetap dipertahankan sebagai vektor saat dicetak atau disimpan sebagai PDF, dan gambar raster dicetak pada resolusi aslinya.

## Format Gambar yang Didukung

- **Prioritas utama:** dukungan penuh untuk **SVG** (vektor).
- Mendukung semua format gambar standar yang didukung browser: `PNG`, `JPEG`/`JPG`, `WebP`, `GIF`, `AVIF`, `BMP`, dan `ICO`.

## Fitur Inti

- **Input langsung:** pilih file melalui *file picker*, *drag-and-drop*, atau *paste* dari clipboard agar gambar langsung siap dicetak.
- **Pengaturan cetak dasar:** ukuran kertas (A4, Letter, dsb.), orientasi (*portrait*/*landscape*), margin, mode skala (*fit to page*, ukuran asli/100%, atau persentase), serta dukungan satu atau banyak gambar (*multi-halaman*).
- **Pratinjau cetak:** tampilkan *print preview* yang akurat sebelum memicu `window.print()`.

## Keamanan SVG

- Muat file SVG secara aman (misalnya menggunakan `<img src="blob:...">` / Object URL, atau sanitasi ketat jika di-inline ke DOM) agar tidak mengeksekusi `<script>` atau *event handler* berbahaya, sambil tetap mempertahankan kualitas vektor saat cetak.

## Aturan Umum

- Tetap patuhi seluruh aturan di [../AGENTS.md](../AGENTS.md) (Vanilla HTML/CSS/JS tanpa framework/bundler, proyek *standalone*, *relative path*, dan *holistic SEO*).
