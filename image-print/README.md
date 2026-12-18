# Image Print

Alat web statis untuk mencetak langsung file gambar **tanpa rasterisasi** (tanpa konversi ke `<canvas>` atau penurunan kualitas).

## Fitur Utama

- **Tanpa Rasterisasi:** Menggunakan `window.print()` dan CSS `@media print` + `@page` sehingga file **SVG** tetap dicetak sebagai grafis vektor tajam, dan gambar raster dicetak pada resolusi aslinya.
- **Format yang Didukung:** `SVG` (prioritas utama), `PNG`, `JPEG`/`JPG`, `WebP`, `GIF`, `AVIF`, `BMP`, dan `ICO`.
- **Input Fleksibel:** Pilih file melalui *file picker*, *drag-and-drop*, atau *paste* langsung dari clipboard (`Ctrl+V`), termasuk teks kode `<svg>`.
- **Pengaturan Cetak:** Ukuran kertas (`A4`, `Letter`, `Legal`, `F4`, `A3`, `A5`, `4×6"`, `5×7"`, `8×10"`, `Square`, `Business Card`, atau **Kustom** dalam mm), orientasi (*Auto*/*Portrait*/*Landscape*), margin (default **Bordered** sesuai batas minimum Canon PIXMA G1010, **Borderless** 0 mm, atau **Kustom** dalam mm), mode skala (*Fit to Page*, *Ukuran Asli 100%*, atau *Persentase Kustom*), serta perataan gambar.
- **Multi-Halaman:** Mendukung banyak gambar sekaligus, lengkap dengan pengaturan urutan halaman dan pratinjau cetak akurat.
- **100% Lokal & Privat:** Berjalan langsung di browser tanpa server atau *build tools*.

## Cara Menggunakan

1. Buka file `index.html` langsung di browser (atau melalui *local static server*).
2. Pilih, seret, atau tempel gambar yang ingin dicetak.
3. Sesuaikan ukuran kertas, orientasi, margin, dan skala pada panel pengaturan.
4. Klik **Cetak Sekarang** (atau tekan `Ctrl+P` / `Cmd+P`) untuk mencetak atau menyimpan sebagai PDF.
