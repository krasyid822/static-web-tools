# AGENTS.md — Alat Pra-Print PDF (*Pre-Print PDF Layout Tool*)

Dokumen ini menjadi panduan arsitektur, batasan teknis, dan spesifikasi fitur bagi AI Agent saat membangun dan mengembangkan proyek di dalam folder `print-tools/`.

## 1. Ringkasan Proyek & Lingkup Awal (MVP)
- **Tujuan Aplikasi:** Alat pra-print berbasis web **100% *client-side*** untuk menerima file PDF, menatanya ke ukuran kertas standar **ISO A4** (`210 mm × 297 mm`), mengatur **margin tiap sisi** (Atas, Kanan, Bawah, Kiri) dalam satuan milimeter (`mm`), melihat pratinjau langsung (*live preview*), lalu mengekspor PDF siap cetak atau mencetak langsung dari browser.
- **Privasi & Pemrosesan Lokal:** Seluruh pembacaan, pratinjau, dan penyusunan ulang PDF berjalan sepenuhnya di browser pengguna tanpa mengunggah file ke server mana pun.

## 2. Tech Stack & Batasan Ketat
- **Teknologi Inti:** Vanilla **HTML5**, **CSS3**, dan **JavaScript (ES6+)** modular (`<script type="module">`).
- **Tanpa Framework & Build Tools:** Dilarang menggunakan React, Vue, Next.js, Node.js (`package.json`), Vite, Webpack, atau *bundler* lainnya. Proyek harus dapat dijalankan langsung melalui *static HTTP server* atau dibuka secara lokal.
- **Isolasi & Relative Path:** Seluruh aset dan skrip harus berdiri sendiri di dalam `print-tools/` tanpa ketergantungan lintas folder. Selalu gunakan *relative path* (contoh: `./css/style.css`, `./js/app.js`).
- **Library CDN yang Diizinkan:**
  - **`pdf.js` (`pdfjs-dist`):** **Hanya** untuk merender pratinjau halaman PDF ke `<canvas>` di layar (dengan konfigurasi `workerSrc` yang eksplisit).
  - **`pdf-lib`:** Untuk membaca halaman PDF asli, menyematkannya secara vektor (`embedPage`), mengatur ukuran halaman target (ISO A4), serta menghasilkan seluruh output (unduh maupun cetak) tanpa menurunkan kualitas teks/vektor.
- **Prinsip Wajib — Zero Rasterization (Tanpa Penurunan Kualitas):**
  - **DILARANG KERAS** merasterisasi halaman PDF menjadi gambar/bitmap (`canvas.toDataURL()`, `toBlob()`, atau mencetak elemen `<canvas>`) untuk output ekspor maupun cetak ke printer.
  - Seluruh output yang diunduh atau dikirim ke printer **wajib** berupa PDF vektor asli hasil `pdf-lib` (`embedPage`) agar teks tetap dapat diseleksi, garis vektor tetap tajam, dan kualitas asli dokumen terjaga 100%.

## 3. Kebutuhan Fungsional (Tahap Awal / v1)

### A. Input & Validasi File PDF
- Mendukung **drag-and-drop** dan **file picker** standar (`accept="application/pdf"`).
- Validasi **MIME type** (`application/pdf`) dan **magic bytes** (`%PDF-`) sebelum file diproses.
- Menampilkan metadata dasar setelah file dimuat: nama file, ukuran file, dan jumlah total halaman.
- Menangani error dengan pesan yang jelas untuk pengguna:
  - PDF terenkripsi / ber-password.
  - Struktur PDF rusak atau tidak valid.
  - File bukan PDF.

### B. Pengaturan Kertas (ISO A4)
- **Default Awal:** Ukuran kertas **ISO A4** (`210 mm × 297 mm` / `595.28 × 841.89 pt`).
- **Orientasi:** Pilihan **Portrait** (`210 × 297 mm`) dan **Landscape** (`297 × 210 mm`).
- **Konversi Satuan Presisi:** Gunakan faktor konversi standar `1 mm = 2.83465 pt` (atau `72 / 25.4`) saat menghitung dimensi halaman dan posisi konten di `pdf-lib`.
- **Ekstensibilitas:** Simpan definisi ukuran kertas di modul terpisah (`paperConfig.js`) agar mudah ditambah preset lain (F4, Letter, Legal, Custom) pada iterasi berikutnya.

### C. Pengaturan Margin Tiap Sisi
- Menyediakan input numerik independen dalam satuan **milimeter (`mm`)** untuk keempat sisi:
  - **Atas (*Top*)**
  - **Kanan (*Right*)**
  - **Bawah (*Bottom*)**
  - **Kiri (*Left*)**
- Menyediakan opsi **Seragamkan / Kunci Margin** (*Link all sides*) untuk memudahkan pengisian nilai yang sama di keempat sisi, serta tombol reset ke default (misal `10 mm`).
- **Validasi Batas Aman:** Pastikan `marginTop + marginBottom < tinggiKertas` dan `marginLeft + marginRight < lebarKertas` agar area cetak (*printable area*) tidak bernilai nol atau negatif.
- **Penempatan Konten:** Halaman PDF sumber diskalakan secara proporsional (*aspect-ratio preserved / contain*) agar muat di dalam *printable area* dan diposisikan tepat di tengah (*centered*) area tersebut.

### D. Pratinjau Langsung (*Live Preview*)
- Menampilkan kanvas pratinjau yang proporsional dengan kertas ISO A4.
- Menampilkan garis bantu (*margin guides*) di keempat sisi kertas yang diperbarui secara *real-time* setiap kali nilai margin atau orientasi diubah.
- Menyediakan navigasi halaman (`Prev` / `Next` dan indikator `Halaman X dari Y`) untuk PDF multi-halaman.

### E. Output Pra-Print (100% Vektor)
- **Ekspor PDF Siap Cetak:** Menghasilkan file PDF baru menggunakan `pdf-lib` (`embedPage`) dan memicu unduhan dengan nama `<nama_file_asli>_a4_preprint.pdf`.
- **Cetak Langsung Vektor (*Vector Direct Print*):** Dilarang mencetak `<canvas>` pratinjau. Alur cetak langsung wajib menghasilkan PDF vektor via `pdf-lib` → membuat `Blob URL` → memuatnya ke dalam `<iframe>` tersembunyi → memanggil `iframe.contentWindow.print()`, lalu membersihkan `URL.revokeObjectURL` dan elemen `<iframe>` setelah proses cetak selesai.

## 4. Struktur Direktori
```text
print-tools/
├── index.html          # Markup semantik, meta SEO, dan import library/module
├── css/
│   └── style.css       # CSS Variables, layout responsif mobile-first, @media print
├── js/
│   ├── app.js          # State aplikasi, event listener, sinkronisasi UI
│   ├── paperConfig.js  # Konstanta ukuran kertas (ISO A4), konversi mm <-> pt
│   ├── pdfPreview.js   # Render pratinjau halaman PDF via pdf.js & garis margin
│   └── pdfExporter.js  # Penyusunan ulang & ekspor PDF via pdf-lib
└── AGENTS.md           # Panduan arsitektur & spesifikasi proyek ini
```

## 5. Standar Kode & Holistic SEO
- **HTML5 Semantik & Aksesibilitas:** Gunakan `<header>`, `<main>`, `<section>`, `<footer>`, tepat **satu** `<h1>` per halaman, hierarki *heading* berurutan, serta `<label>` yang terhubung ke setiap input margin/orientasi.
- **Technical & Meta SEO:** Sertakan `<html lang="id">`, `<meta name="viewport" content="width=device-width, initial-scale=1.0">`, `<title>` deskriptif, `<meta name="description">`, **Open Graph** (`og:title`, `og:description`, `og:type`), **Twitter Card**, dan **Structured Data JSON-LD** (`SoftwareApplication`).
- **CSS3:** Gunakan CSS Variables (`:root`), Flexbox/Grid untuk tata letak *mobile-first*, dan pastikan kontras warna memadai.
- **Manajemen Memori:** Bersihkan object URL (`URL.revokeObjectURL`) setelah proses unduhan dan kelola ulang ukuran `<canvas>` pratinjau dengan bersih agar tidak terjadi kebocoran memori pada PDF berukuran besar.

## 6. Checklist Verifikasi (*Definition of Done*)
Sebelum menyelesaikan implementasi, pastikan seluruh poin berikut terpenuhi:
- [ ] File PDF dapat diunggah via drag-and-drop maupun file picker, dan file non-PDF/rusak ditolak dengan pesan error yang jelas.
- [ ] Pratinjau menampilkan halaman PDF di atas kertas ISO A4 lengkap dengan garis bantu margin yang berubah secara *real-time*.
- [ ] Input margin Atas, Kanan, Bawah, dan Kiri dalam `mm` berfungsi independen dan menolak nilai ekstrem yang membuat area cetak `<= 0`.
- [ ] File PDF hasil ekspor berukuran tepat ISO A4 (`210 × 297 mm` atau `297 × 210 mm` untuk Landscape) dengan konten terskala proporsional di dalam batas margin yang ditentukan.
- [ ] Hasil ekspor PDF dan cetak langsung (`iframe` PDF) mempertahankan teks dan grafis vektor asli 100% tanpa rasterisasi (*zero quality loss*).
- [ ] Tidak ada error di konsol browser dan seluruh fitur berjalan normal melalui *static HTTP server*.
