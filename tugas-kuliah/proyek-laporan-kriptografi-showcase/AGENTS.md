# AGENTS.md — Panduan Proyek Laporan Kriptografi: LFSR & Trivium

Dokumen ini menjadi panduan kerja utama bagi AI agent (dan penulis) dalam menyusun proyek berbasis laporan mata kuliah **Kriptografi** untuk dipublikasikan ke **Showcase TRPL Politeknik Negeri Medan**.

---

## 1. Ringkasan Proyek & Konteks Akademik

- **Institusi**: Politeknik Negeri Medan — Program Studi D-4 Teknologi Rekayasa Perangkat Lunak (TRPL)
- **Mata Kuliah**: Kriptografi
- **Dosen Pengampu**: Donny Sanjaya, M.Kom.
- **Penulis / Pembuat**: Rasyid Kurniawan (Mahasiswa D-4 TRPL)
- **Tahun**: 2026
- **Topik Terpilih**: **No. 18 — LFSR & Trivium**
- **Kategori**: Stream Cipher
- **Tingkat Kesulitan**: Menengah (`M`)
- **Dokumen Referensi Tugas**: `Form-Pemilihan-Topik-Kriptografi.docx` *(jangan diubah atau dihapus)*
- **Target Publikasi**:
  - Landing Page Showcase: `https://showcase.trpl.polmed.ac.id/`
  - Halaman Unggah Proyek: `https://showcase.trpl.polmed.ac.id/projects/create`

> **Catatan Publikasi**: Karena hasil akhir akan diunggah ke Showcase TRPL Polmed, seluruh materi (laporan, simulasi, dan video) harus **rapi, orisinal, akurat secara matematis, mudah dipahami pembaca umum/mahasiswa, dan layak dipublikasikan**.

---

## 2. Luaran Wajib (Deliverables)

Agent harus membantu menghasilkan dan memelihara komponen berikut:

1. **Laporan / Panduan Utama** (`laporan/laporan-lfsr-trivium.md`)
   - Disusun dalam format Markdown terlebih dahulu; ekspor ke PDF dilakukan di tahap akhir sebelum diunggah ke Google Drive.
   - Memuat penjelasan konsep algoritma, cara kerja, dan seluruh 6 bagian wajib secara berurutan.
2. **Simulasi Verifikasi Perhitungan** (`simulasi/`)
   - Skrip Python sederhana untuk memverifikasi seluruh contoh angka kecil, trace bit-per-bit LFSR, dan mekanisme Trivium agar **tidak ada kesalahan hitung manual** di dalam laporan.
3. **Demo Web Interaktif — GitHub Pages** (`docs/`)
   - Halaman web statis (`docs/index.html`) siap di-host ke **GitHub Pages** untuk mengisi field `URL Demo` di Showcase, berisi simulator interaktif LFSR 4-bit dan Trivium di browser.
4. **Materi & Skrip Video Presentasi Maksimal 5 Menit** (`presentasi/`)
   - Skrip narasi terstruktur (durasi total ≤ 5 menit), pembagian segmen waktu, serta poin slide/visualisasi untuk diunggah ke **YouTube**.
5. **Draft Metadata & Aset Media Showcase** (`showcase/`)
   - `showcase/metadata.md`: Isian lengkap untuk form `https://showcase.trpl.polmed.ac.id/projects/create` (judul, deskripsi, kategori, teknologi, tautan YouTube/GitHub/Google Drive, dosen pengampu, dan data pembuat).
   - **Thumbnail** (`showcase/thumbnail.png` atau `.jpg`, **maksimal 500 KB**) dan **Screenshots** (diagram arsitektur & hasil simulasi) untuk diunggah setelah project disimpan.
   - **Link Dokumentasi**: Laporan/panduan diunggah ke **Google Drive** dengan permission **"Anyone with the link"**.

---

## 3. Sistematika Isi Laporan (Wajib & Berurutan)

Berdasarkan **Bagian C** pada `Form-Pemilihan-Topik-Kriptografi.docx`, laporan **wajib** memuat keenam bagian berikut secara berurutan:

### 1. Sejarah Singkat
- **LFSR (Linear Feedback Shift Register)**: Asal-usul register geser umpan balik linear dalam teori pengkodean, telekomunikasi, dan pembangkitan pseudorandom bit sequence (PRBS), serta perannya sebagai blok pembangun *stream cipher* klasik (seperti A5/1, E0).
- **Trivium**: Dikembangkan oleh **Christophe De Cannière** dan **Bart Preneel** (2005), menjadi salah satu pemenang portofolio *hardware* pada kompetisi **eSTREAM** (2008), serta distandardisasi dalam **ISO/IEC 29192-3** (*Lightweight Cryptography*).

### 2. Cara Kerja Langkah Demi Langkah dengan Contoh Angka Kecil
- **Konsep Dasar Stream Cipher**: Pembangkitan *keystream* $z_i$ dan operasi enkripsi/dekripsi $c_i = p_i \oplus z_i$ dan $p_i = c_i \oplus z_i$.
- **LFSR**:
  - Komponen: register $n$-bit, *tap positions* (koefisien polinomial umpan balik), operasi XOR ($\oplus$), dan pergeseran (*shift*).
  - Contoh angka kecil: gunakan **LFSR 4-bit** dengan polinomial primitif (misalnya $x^4 + x + 1$) dan *seed* awal non-nol (misal `1011`), tunjukkan periode maksimal $2^4 - 1 = 15$ dan proses pergeseran bit demi bit.
- **Trivium**:
  - Jelaskan perbedaan kunci dengan LFSR murni: Trivium menggunakan **3 register geser non-linear (NLFSR)** yang saling terhubung dengan total **state internal 288-bit** (Register A: 93 bit, Register B: 84 bit, Register C: 111 bit).
  - Input: **Key 80-bit** dan **IV (Initialization Vector) 80-bit**.
  - Dua fase utama:
    1. **Fase Inisialisasi**: Memuat Key, IV, dan bit konstan (`111` pada 3 bit terakhir Register C), lalu menjalankan **1152 putaran** ($4 \times 288$) tanpa menghasilkan output agar difusi merata.
    2. **Fase Pembangkitan Keystream**: Setiap putaran menghasilkan 1 bit *keystream* $z_i$ dari kombinasi XOR bit-bit tertentu pada A, B, dan C, disertai gerbang AND (non-linear) untuk umpan balik antar-register.
  - Sertakan contoh ilustrasi sederhana / skema alur bit untuk memudahkan pemahaman konsep sebelum masuk ke simulasi.

### 3. Pseudocode
- Sajikan pseudocode yang bersih, konsisten, dan mudah dibaca untuk:
  - **LFSR** (fungsi inisialisasi & `next_bit()`).
  - **Trivium** (inisialisasi 288-bit state, loop 1152 putaran, dan fungsi `generate_keystream_bit()`).
- Gunakan notasi indeks bit yang konsisten dengan penjelasan di Bagian 2.

### 4. Simulasi atau Perhitungan Manual
- **LFSR 4-bit**: Tabel trace lengkap (minimal 8–15 langkah) yang menampilkan: langkah $t$, isi register $(s_3, s_2, s_1, s_0)$, bit umpan balik (XOR tap), dan bit output $z_t$.
- **Enkripsi & Dekripsi Contoh Pendek**: Contoh plaintext biner pendek (misalnya 8-bit / 1 karakter ASCII) yang di-XOR dengan *keystream* hasil LFSR hingga menghasilkan ciphertext dan didekripsi kembali.
- **Simulasi Trivium**: Tabel trace beberapa putaran awal pembangkitan *keystream* (setelah 1152 putaran inisialisasi) menggunakan *test vector* standar eSTREAM (`Key = 0x00000000000000000000`, `IV = 0x00000000000000000000`) pada skrip Python di `simulasi/`, agar output bit/hex pada laporan, skrip Python, dan demo web 100% konsisten dan dapat diverifikasi silang.

### 5. Kelebihan dan Kelemahan (Termasuk Serangan yang Dikenal)
- **LFSR**:
  - *Kelebihan*: Sangat cepat, sangat hemat gerbang logika di *hardware*, periode panjang jika memakai polinomial primitif.
  - *Kelemahan & Serangan*: Bersifat **linear** sehingga mudah dipecahkan; **Serangan Berlekamp-Massey** dapat merekonstruksi seluruh struktur LFSR $n$-bit hanya dari $2n$ bit *keystream* yang diketahui (*known-plaintext attack*).
- **Trivium**:
  - *Kelebihan*: Sangat ringan (*lightweight*) untuk perangkat terbatas daya/memori, desain elegan dan paralelisasi tinggi di *hardware*, belum ada serangan praktis pada versi penuh (1152 putaran inisialisasi).
  - *Kelemahan & Serangan*: Panjang kunci hanya 80-bit (kurang memadai untuk standar keamanan jangka panjang masa kini dibanding 128-bit); rentan terhadap **Cube Attack**, **Algebraic Attack**, dan **Differential/Fault Attack** pada varian *reduced-round* (putaran inisialisasi yang dikurangi).

### 6. Contoh Penerapan Nyata
- **LFSR**: Pembangkit derau semu (*pseudo-random*), **CRC** (*Cyclic Redundancy Check*), kode penyebar **GPS** (*Gold codes*), serta komponen pembangun *stream cipher* telekomunikasi (seperti **A5/1** pada GSM dan **E0** pada Bluetooth).
- **Trivium**: Perangkat **IoT** (*Internet of Things*), **RFID**, *smart card*, sensor nirkabel, dan sistem tertanam (*embedded systems*) dengan sumber daya komputasi/baterai terbatas (standar **ISO/IEC 29192-3**).

---

## 4. Panduan Video Presentasi (Maksimal 5 Menit)

Video presentasi tidak boleh melebihi **5 menit** (target ideal **4:15 – 4:45** agar ada margin aman). Gunakan estimasi kecepatan bicara normal (~140–150 kata/menit, total **~650–720 kata**):

| Segmen | Durasi | Fokus Materi |
| :--- | :--- | :--- |
| 1. Pembukaan & Konteks | 0:00 – 0:30 | Perkenalan diri, mata kuliah Kriptografi TRPL Polmed, dan pengenalan topik LFSR & Trivium sebagai *Stream Cipher*. |
| 2. Konsep & Sejarah Singkat | 0:30 – 1:15 | Perbedaan *stream cipher* vs *block cipher*, peran LFSR, dan lahirnya Trivium (eSTREAM / ISO/IEC 29192-3). |
| 3. Cara Kerja LFSR + Contoh Kecil | 1:15 – 2:30 | Demo visual LFSR 4-bit ($x^4 + x + 1$), pergeseran bit, dan contoh enkripsi XOR singkat. |
| 4. Cara Kerja Trivium | 2:30 – 3:45 | Arsitektur 288-bit (3 register: 93, 84, 111), peran gerbang AND non-linear, 1152 putaran inisialisasi, dan pembangkitan *keystream*. |
| 5. Kelebihan, Serangan & Penerapan | 3:45 – 4:30 | Kelemahan linearitas LFSR (Berlekamp-Massey), keamanan Trivium, serta penerapan nyata (GPS/CRC vs IoT/RFID). |
| 6. Penutup | 4:30 – 4:50 | Kesimpulan singkat dan ajakan membaca laporan lengkap di Showcase TRPL Polmed. |

---

## 5. Struktur Direktori Proyek yang Disarankan

```text
proyek-laporan-kriptografi-showcase/
├── AGENTS.md                              # Panduan kerja agent (file ini)
├── Form-Pemilihan-Topik-Kriptografi.docx  # Referensi resmi tugas (jangan diubah)
├── laporan/
│   └── laporan-lfsr-trivium.md            # Laporan utama (6 bagian wajib)
├── simulasi/
│   ├── lfsr_demo.py                       # Simulasi & verifikasi LFSR 4-bit
│   └── trivium_demo.py                    # Simulasi & verifikasi Trivium 288-bit
├── docs/
│   └── index.html                         # Demo web interaktif (siap host GitHub Pages)
├── presentasi/
│   ├── skrip-video-5-menit.md             # Naskah narasi & cue visual
│   └── outline-slide.md                   # Poin-poin slide presentasi
└── showcase/
    ├── metadata.md                        # Draft isian form showcase.trpl.polmed.ac.id
    ├── thumbnail.png                      # Gambar utama project (JPG/PNG, max 500KB)
    └── screenshots/                       # Screenshot diagram & output simulasi
```

---

## 5A. Pemetaan Field Form Showcase (`showcase/metadata.md`)

Saat menyiapkan `showcase/metadata.md`, sesuaikan persis dengan field pada `https://showcase.trpl.polmed.ac.id/projects/create`:

- **Informasi Project**:
  - `Judul Project *`: Judul jelas & menarik (mis. *Analisis dan Simulasi Stream Cipher: LFSR & Trivium*).
  - `Kode Project`: Opsional (kosongkan atau isi jika ada kode kelas/proyek).
  - `Deskripsi *`: Penjelasan detail proyek (minimal 10 karakter, buat informatif untuk pembaca Showcase).
  - `Kategori *`: Pilih kategori yang paling sesuai di dropdown Showcase.
  - `Tahun *`: `2026`.
  - `Teknologi yang Digunakan`: Pisahkan dengan koma, mis. `Python, HTML, CSS, JavaScript, GitHub Pages, Markdown, Mermaid, Stream Cipher, LFSR, Trivium`.
- **Links & Resources** *(centang "Tampilkan" agar muncul di halaman publik)*:
  - `URL Demo`: Tautan GitHub Pages (`https://<username>.github.io/<repo>/`).
  - `URL Repository (GitHub)`: Tautan repo GitHub proyek.
  - `URL Video (YouTube)`: Tautan video presentasi (durasi ≤ 5 menit).
- **Media**:
  - `Thumbnail`: File JPG/PNG **maksimal 500 KB**.
  - `Screenshots`: Diunggah dari menu daftar project **setelah** project disimpan pertama kali.
  - `Link Dokumentasi (Google Drive)`: Tautan Google Drive berisi laporan/panduan (wajib permission **"Anyone with the link"**).
- **Dosen Pengampu (Wajib)**:
  - `Nama Dosen *`: Ketik `Donny Sanjaya` lalu pilih hasil pencarian untuk auto-isi `NIP` dan `Email Dosen`.
- **Informasi Pembuat / Tim**:
  - `Nama`: `Rasyid Kurniawan`
  - `NIM`: *(isi NIM mahasiswa)*
  - `Email`: *(isi email mahasiswa)*
  - `Role`: `Author / Developer`
- **Pengaturan**:
  - `Status *`: Simpan sebagai `Draft` terlebih dahulu, unggah *screenshots*, lalu klik `Publish` di halaman daftar project.

---

## 6. Aturan Kerja Agent & Checklist Kualitas

1. **Bahasa & Gaya Penulisan**: Gunakan Bahasa Indonesia yang baku, jelas, dan akademis; pertahankan istilah teknis kriptografi yang umum dipakai (misalnya *keystream*, *seed*, *tap*, *non-linear*, *known-plaintext attack*).
2. **Verifikasi Matematis**: Setiap angka, tabel trace bit, dan contoh enkripsi/dekripsi yang ditulis di laporan **wajib** diverifikasi terlebih dahulu dengan menjalankan skrip di `simulasi/`.
3. **Visualisasi**: Gunakan diagram blok/alur (misalnya Mermaid atau diagram ASCII yang rapi) untuk menjelaskan arsitektur LFSR dan 3 register Trivium.
4. **Kepatuhan Sistematika**: Pastikan urutan bab di laporan utama persis mengikuti 6 poin pada Bagian C `Form-Pemilihan-Topik-Kriptografi.docx`.
5. **Integritas File Referensi**: Jangan memodifikasi atau menghapus `Form-Pemilihan-Topik-Kriptografi.docx`.
