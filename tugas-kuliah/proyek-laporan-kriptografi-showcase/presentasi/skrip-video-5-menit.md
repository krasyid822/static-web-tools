# Skrip Video Presentasi (≤ 5 Menit) — LFSR & Trivium

- **Target Durasi**: 4 menit 30 detik – 4 menit 50 detik (batas maksimal 5:00)
- **Kecepatan Bicara**: ~145 kata/menit (total ~670 kata)

---

## Segmen 1: Pembukaan & Konteks (0:00 – 0:30)
> **[Visual: Slide 1 — Judul Proyek & Identitas]**

Halo semuanya, perkenalkan saya **Rasyid Kurniawan**, mahasiswa Program Studi D-4 Teknologi Rekayasa Perangkat Lunak Politeknik Negeri Medan. Pada video ini, saya akan memaparkan proyek mata kuliah **Kriptografi** yang diampu oleh Bapak **Donny Sanjaya, M.Kom.**, dengan topik **LFSR dan Trivium** sebagai algoritma *Stream Cipher*.

---

## Segmen 2: Konsep & Sejarah Singkat (0:30 – 1:15)
> **[Visual: Slide 2 & 3 — Stream Cipher vs Block Cipher, Sejarah LFSR & Trivium]**

Berbeda dengan *block cipher* seperti AES yang mengenkripsi data per blok, *stream cipher* mengenkripsi data bit demi bit menggunakan operasi XOR antara *plaintext* dengan aliran kunci atau *keystream*.

Komponen klasik pembangun *stream cipher* adalah **LFSR** atau *Linear Feedback Shift Register* yang sudah digunakan sejak pertengahan abad ke-20 pada teori pengkodean, telekomunikasi, hingga standar GSM A5/1 dan Bluetooth E0.

Sementara itu, **Trivium** adalah *stream cipher* modern yang dirancang oleh **Christophe De Cannière** dan **Bart Preneel** pada tahun **2005**. Trivium terpilih sebagai pemenang portofolio *hardware* pada kompetisi **eSTREAM** tahun **2008**, dan kini distandardisasi dalam **ISO/IEC 29192-3** untuk kriptografi ringan.

---

## Segmen 3: Cara Kerja LFSR + Contoh Kecil (1:15 – 2:30)
> **[Visual: Demo Web `docs/index.html` Tab 1 — Simulator LFSR 4-Bit]**

Mari kita lihat cara kerja LFSR menggunakan contoh kecil **LFSR 4-bit** dengan polinomial primitif $x^4 + x + 1$ dan *seed* awal `1011`.

Pada setiap langkah:
1. Bit paling kanan $s_0$ dikeluarkan sebagai bit *keystream* $z_t$.
2. Bit umpan balik dihitung dari XOR posisi *tap*, yaitu $s_3 \oplus s_0$.
3. Seluruh bit digeser ke kanan satu posisi, dan hasil XOR tadi masuk ke $s_3$.

Karena polinomialnya primitif, LFSR 4-bit ini menghasilkan periode maksimal $2^4 - 1 = 15$ langkah sebelum kembali ke `1011`, dengan *keystream* `110101100100011`.

Jika kita ambil 8 bit pertamanya yaitu `11010110` untuk mengenkripsi huruf `'A'` (`01000001`) dengan operasi XOR, kita mendapatkan *ciphertext* `10010111` atau `0x97`. Saat di-XOR kembali dengan *keystream* yang sama, hasilnya kembali menjadi `'A'`.

---

## Segmen 4: Cara Kerja Trivium (2:30 – 3:45)
> **[Visual: Slide 6 — Diagram 3 Register Trivium & Demo Web Tab 2]**

Mengapa kita butuh Trivium jika sudah ada LFSR? Karena LFSR bersifat **linear**. Trivium mengatasi hal ini dengan menggunakan **3 register geser non-linear** yang saling terhubung dengan total **state internal 288-bit**:
- Register A: 93 bit,
- Register B: 84 bit, dan
- Register C: 111 bit.

Trivium menerima **Key 80-bit** dan **IV 80-bit**, lalu mengisi 3 bit terakhir Register C dengan `111`. Sebelum menghasilkan *keystream*, Trivium menjalankan **1152 putaran inisialisasi** ($4 \times 288$) tanpa output agar difusi kunci menyebar merata.

Setelah itu, pada fase pembangkitan *keystream*, setiap putaran menggabungkan bit dari ketiga register untuk menghasilkan 1 bit output $z_i$, sekaligus menggunakan **gerbang AND** sebagai elemen non-linear pada umpan balik antar-register.

Pada demo web ini, dengan *test vector* standar eSTREAM `Key = 0` dan `IV = 0`, 8 byte pertama *keystream* yang dihasilkan adalah `fbe0bf265859051b`, yang cocok 100% dengan spesifikasi resmi eSTREAM dan hasil simulasi Python kami.

---

## Segmen 5: Kelebihan, Serangan & Penerapan (3:45 – 4:30)
> **[Visual: Slide 7 & 8 — Perbandingan Keamanan & Penerapan Nyata]**

Dari sisi keamanan, LFSR sangat cepat dan hemat gerbang logika, tetapi karena sifatnya linear, **Serangan Berlekamp-Massey** dapat merekonstruksi seluruh LFSR $n$-bit hanya dari $2n$ bit *keystream* yang diketahui.

Sebaliknya, Trivium sangat ringan dan mendukung paralelisasi tinggi di *hardware*, serta belum memiliki serangan praktis pada versi penuh 1152 putaran. Namun, kunci 80-bit-nya relatif pendek untuk standar masa kini, dan varian *reduced-round* rentan terhadap *Cube Attack* maupun *Algebraic Attack*.

Di dunia nyata, LFSR banyak dipakai untuk **CRC**, **kode GPS**, dan **PRBS**, sedangkan Trivium dirancang khusus untuk perangkat **IoT**, **tag RFID**, ***smart card***, dan sensor nirkabel berdaya rendah.

---

## Segmen 6: Penutup (4:30 – 4:50)
> **[Visual: Slide 9 — Penutup & Tautan Showcase]**

Demikian penjelasan singkat mengenai LFSR dan Trivium. Laporan lengkap, kode simulasi Python, serta demo web interaktif dapat diakses melalui halaman proyek ini di **Showcase TRPL Politeknik Negeri Medan**. Terima kasih telah menyaksikan!
