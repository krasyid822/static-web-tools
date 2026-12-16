# Panduan Proyek: PicSay Pro (Static Web Image Editor)

## Ringkasan Proyek
Alat edit gambar berbasis web statis (Vanilla HTML, CSS, dan JavaScript, mengikuti aturan `AGENTS.md` di root repositori) yang dirancang untuk menjaga kualitas dan resolusi asli gambar tanpa menyebabkan pembengkakan ukuran file saat ekspor.

## Fitur Utama (Prioritas Saat Ini: Multi-Layer Image Overlay)
- **Gambar Dasar (*Base Image*):** Memuat gambar utama dan mempertahankan resolusi aslinya saat proses render ekspor.
- **Overlay Berlapis-lapis (*Multi-Layer*):** Menambahkan beberapa gambar overlay di atas gambar dasar.
- **Kontrol Layer:**
  - Memilih layer aktif.
  - Mengubah urutan layer (*bring forward* / *send backward*).
  - Menampilkan atau menyembunyikan layer (*toggle visibility*).
  - Menghapus layer.
- **Transformasi per Layer:**
  - Geser posisi (*drag / move*).
  - Ubah ukuran (*resize*).
  - Putar (*rotate*).
  - Atur transparansi (*opacity*).

## Strategi Kualitas & Ekspor
- **Resolusi Asli:** Proses render ekspor wajib menggunakan dimensi asli *base image*, bukan ukuran tampilan layar (*viewport*).
- **Pilihan Format & Kualitas:** Mendukung format ekspor **JPEG**, **WebP**, dan **PNG** lengkap dengan kontrol kualitas (*quality slider*) agar pengguna dapat menyeimbangkan ketajaman visual dan ukuran file.
- **Estimasi Ukuran File:** Menampilkan pratinjau estimasi ukuran file (*live file size preview*) sebelum gambar diunduh.

## Panduan UI/UX & Teknis
- Antarmuka editor bersih bergaya *dark mode* yang nyaman digunakan di desktop maupun perangkat sentuh (*mobile / touch-friendly*).
- Tetap mematuhi seluruh aturan repositori root: tanpa framework/bundler, proyek *standalone*, menggunakan *relative path*, serta menerapkan standar *Holistic SEO*.
