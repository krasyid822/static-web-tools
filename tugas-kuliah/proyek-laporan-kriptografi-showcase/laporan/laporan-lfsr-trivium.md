# Analisis dan Simulasi *Stream Cipher*: LFSR & Trivium

| Atribut | Keterangan |
| :--- | :--- |
| **Mata Kuliah** | Kriptografi |
| **Dosen Pengampu** | Donny Sanjaya, M.Kom. |
| **Penulis** | Rasyid Kurniawan |
| **Program Studi** | D-4 Teknologi Rekayasa Perangkat Lunak (TRPL) |
| **Institusi** | Politeknik Negeri Medan |
| **Tahun** | 2026 |
| **Topik** | No. 18 — LFSR & Trivium (*Stream Cipher*) |

---

## 1. Sejarah Singkat

### 1.1 LFSR (*Linear Feedback Shift Register*)
**Linear Feedback Shift Register (LFSR)** berakar dari penelitian teori pengkodean (*coding theory*), aljabar polinomial atas medan hingga $GF(2)$, dan teknik telekomunikasi sejak pertengahan abad ke-20 [[1]](#ref-1). Karena kemampuannya membangkitkan barisan bit semu-acak (*Pseudorandom Binary Sequence* / PRBS) dengan rangkaian gerbang logika yang sangat sederhana, LFSR segera menjadi blok pembangun utama dalam *stream cipher* klasik [[1]](#ref-1). Beberapa algoritma terkenal yang memanfaatkan kombinasi beberapa LFSR antara lain **A5/1** (standar enkripsi seluler GSM) dan **E0** (enkripsi pada Bluetooth) [[1]](#ref-1).

### 1.2 Trivium
**Trivium** adalah *stream cipher* sinkron modern yang dirancang oleh **Christophe De Cannière** dan **Bart Preneel** pada tahun **2005** [[2]](#ref-2). Algoritma ini diajukan ke proyek kompetisi kriptografi Eropa **eSTREAM** dan berhasil terpilih sebagai salah satu pemenang pada portofolio *hardware* (Profil 2: *hardware-oriented stream ciphers*) pada tahun **2008** [[3]](#ref-3). Karena efisiensi perangkat kerasnya yang luar biasa namun tetap mempertahankan kesederhanaan desain, Trivium kemudian distandardisasi secara internasional dalam **ISO/IEC 29192-3** (*Information technology — Security techniques — Lightweight cryptography — Part 3: Stream ciphers*) [[4]](#ref-4).

---

## 2. Cara Kerja Langkah Demi Langkah dengan Contoh Angka Kecil

### 2.1 Konsep Dasar *Stream Cipher*
Berbeda dengan *block cipher* (seperti AES) yang mengenkripsi data per blok ukuran tetap, *stream cipher* mengenkripsi data **bit demi bit** (atau *byte* demi *byte*) menggunakan aliran kunci (*keystream*) $z_i$ yang dibangkitkan secara deterministik dari kunci rahasia [[1]](#ref-1):

- **Enkripsi**: $c_i = p_i \oplus z_i$
- **Dekripsi**: $p_i = c_i \oplus z_i$

Di sini, $\oplus$ adalah operasi **XOR** (*Exclusive OR*), $p_i$ adalah bit *plaintext*, $c_i$ adalah bit *ciphertext*, dan $z_i$ adalah bit *keystream*.

---

### 2.2 Cara Kerja LFSR (Contoh 4-Bit: $x^4 + x + 1$)
Sebuah LFSR $n$-bit terdiri dari $n$ buah register geser (*flip-flop*) dan fungsi umpan balik linear berupa gerbang XOR pada posisi *tap* tertentu yang ditentukan oleh **polinomial primitif**.

Pada contoh kecil ini kita gunakan **LFSR 4-bit** dengan polinomial primitif $x^4 + x + 1$ dan *seed* awal non-nol $(s_3, s_2, s_1, s_0) = \text{1011}$:
1. **Output**: Bit paling kanan $s_0$ dikeluarkan sebagai bit *keystream* $z_t = s_0$.
2. **Umpan Balik (*Feedback*)**: Hitung $f_t = s_3 \oplus s_0$ (sesuai *tap* $x^4$ dan $x^1$).
3. **Pergeseran (*Shift*)**: Seluruh bit digeser ke kanan 1 posisi, dan $f_t$ masuk ke posisi paling kiri $s_3$:
   $$(s_3, s_2, s_1, s_0)_{\text{baru}} = (f_t, s_3, s_2, s_1)$$

```mermaid
flowchart LR
    FB["XOR (s3 ^ s0)"] --> S3["s3"]
    S3 --> S2["s2"]
    S2 --> S1["s1"]
    S1 --> S0["s0"]
    S0 --> OUT["Output z_t"]
    S3 --> FB
    S0 --> FB
```

Karena polinomial $x^4 + x + 1$ bersifat primitif, LFSR 4-bit ini memiliki **periode maksimal** $2^4 - 1 = 15$ langkah sebelum kembali ke *seed* awal `1011` [[1]](#ref-1).

---

### 2.3 Cara Kerja Trivium (State 288-Bit)
Kelemahan utama LFSR murni adalah sifatnya yang **linear**. **Trivium** mengatasi hal ini dengan menggunakan **3 register geser non-linear (NLFSR)** yang saling terhubung dengan total **state internal 288-bit** [[2]](#ref-2), [[3]](#ref-3):
- **Register A**: 93 bit (`s[0..92]`)
- **Register B**: 84 bit (`s[93..176]`)
- **Register C**: 111 bit (`s[177..287]`)

```mermaid
flowchart TB
    subgraph State["State Internal Trivium (288-bit)"]
        A["Register A (93 bit: s[0..92])"]
        B["Register B (84 bit: s[93..176])"]
        C["Register C (111 bit: s[177..287])"]
    end
    A -->|"t1 + gerbang AND"| B
    B -->|"t2 + gerbang AND"| C
    C -->|"t3 + gerbang AND"| A
    A --> Z["z_i = t1 ^ t2 ^ t3"]
    B --> Z
    C --> Z
```

Trivium menerima input **Key 80-bit** dan **IV (*Initialization Vector*) 80-bit**, lalu berjalan dalam **2 fase utama**:

1. **Fase Inisialisasi**:
   - Memuat 80-bit Key (LSB-first per *byte*) ke `s[0..79]`, sisanya `s[80..92] = 0`.
   - Memuat 80-bit IV (LSB-first per *byte*) ke `s[93..172]`, sisanya `s[173..284] = 0`.
   - Mengisi 3 bit terakhir Register C (`s[285..287]`) dengan nilai `1, 1, 1`.
   - Menjalankan **1152 putaran** ($4 \times 288$) tanpa menghasilkan output agar difusi Key dan IV menyebar merata ke seluruh 288-bit state.
2. **Fase Pembangkitan *Keystream***:
   - Pada setiap putaran, dihitung:
     - $t_1 = s[65] \oplus s[92]$
     - $t_2 = s[161] \oplus s[176]$
     - $t_3 = s[242] \oplus s[287]$
     - **Output**: $z_i = t_1 \oplus t_2 \oplus t_3$
   - Selanjutnya dihitung umpan balik **non-linear** (menggunakan gerbang **AND**):
     - $t_1' = t_1 \oplus (s[90] \land s[91]) \oplus s[170]$
     - $t_2' = t_2 \oplus (s[174] \land s[175]) \oplus s[263]$
     - $t_3' = t_3 \oplus (s[285] \land s[286]) \oplus s[68]$
   - Masing-masing register digeser ke kanan 1 bit: $t_3'$ masuk ke `s[0]`, $t_1'$ masuk ke `s[93]`, dan $t_2'$ masuk ke `s[177]`.

---

## 3. Pseudocode

### 3.1 Pseudocode LFSR 4-Bit ($x^4 + x + 1$)

```text
FUNGSI LFSR_Init(seed_4bit):
    state <- [seed_4bit[0], seed_4bit[1], seed_4bit[2], seed_4bit[3]]
    KEMBALIKAN state

FUNGSI LFSR_NextBit(state):
    // state = [s3, s2, s1, s0]
    output_bit   <- state[3]              // s0
    feedback_bit <- state[0] XOR state[3] // s3 XOR s0
    state        <- [feedback_bit, state[0], state[1], state[2]]
    KEMBALIKAN output_bit
```

### 3.2 Pseudocode Trivium (288-Bit)

```text
FUNGSI Trivium_Init(Key_80bit, IV_80bit):
    s[0..287]   <- 0
    s[0..79]    <- Key_80bit (LSB-first per byte)
    s[93..172]  <- IV_80bit  (LSB-first per byte)
    s[285..287] <- [1, 1, 1]

    UNTUK i DARI 1 SAMPAI 1152 LAKUKAN:
        Trivium_NextBit(s) // hasil diabaikan
    KEMBALIKAN s

FUNGSI Trivium_NextBit(s):
    t1 <- s[65]  XOR s[92]
    t2 <- s[161] XOR s[176]
    t3 <- s[242] XOR s[287]

    z  <- t1 XOR t2 XOR t3

    t1_baru <- t1 XOR (s[90]  AND s[91])  XOR s[170]
    t2_baru <- t2 XOR (s[174] AND s[175]) XOR s[263]
    t3_baru <- t3 XOR (s[285] AND s[286]) XOR s[68]

    Geser kanan s[0..92],    s[0]   <- t3_baru
    Geser kanan s[93..176],  s[93]  <- t1_baru
    Geser kanan s[177..287], s[177] <- t2_baru

    KEMBALIKAN z
```

---

## 4. Simulasi atau Perhitungan Manual

Seluruh angka pada bagian ini telah diverifikasi secara otomatis menggunakan skrip Python di `simulasi/lfsr_demo.py` dan `simulasi/trivium_demo.py`.

### 4.1 Tabel Trace LFSR 4-Bit (15 Langkah)
Dengan polinomial $x^4 + x + 1$ dan *seed* awal `1011`:

| Langkah ($t$) | State $(s_3, s_2, s_1, s_0)$ | Feedback ($s_3 \oplus s_0$) | Output ($z_t$) |
| :---: | :---: | :---: | :---: |
| 1 | `1011` | `0` | `1` |
| 2 | `0101` | `1` | `1` |
| 3 | `1010` | `1` | `0` |
| 4 | `1101` | `0` | `1` |
| 5 | `0110` | `0` | `0` |
| 6 | `0011` | `1` | `1` |
| 7 | `1001` | `0` | `1` |
| 8 | `0100` | `0` | `0` |
| 9 | `0010` | `0` | `0` |
| 10 | `0001` | `1` | `1` |
| 11 | `1000` | `1` | `0` |
| 12 | `1100` | `1` | `0` |
| 13 | `1110` | `1` | `0` |
| 14 | `1111` | `0` | `1` |
| 15 | `0111` | `1` | `1` |

Setelah langkah ke-15, state kembali ke `1011` (periode = 15). *Keystream* 15-bit yang dihasilkan adalah `110101100100011`.

### 4.2 Enkripsi & Dekripsi 1 Karakter ASCII (`'A'`) dengan LFSR
Menggunakan 8 bit pertama *keystream* LFSR (`11010110`) untuk mengenkripsi karakter `'A'` (ASCII `0x41` = `01000001`):

| Operasi | Nilai Biner | Heksadesimal / Karakter |
| :--- | :---: | :---: |
| **Plaintext ($P$)** | `01000001` | `0x41` (`'A'`) |
| **Keystream ($K$)** | `11010110` | `0xD6` |
| **Ciphertext ($C = P \oplus K$)** | `10010111` | `0x97` |
| **Dekripsi ($C \oplus K$)** | `01000001` | `0x41` (`'A'`) |

### 4.3 Simulasi Trivium (*Test Vector* eSTREAM: `Key = 0`, `IV = 0`)
Menggunakan *test vector* standar eSTREAM dengan `Key = 0x00000000000000000000` dan `IV = 0x00000000000000000000` [[2]](#ref-2), setelah 1152 putaran inisialisasi dihasilkan 16 bit *keystream* pertama sebagai berikut:

| $i$ | $t_1$ | $t_2$ | $t_3$ | $z_i = t_1 \oplus t_2 \oplus t_3$ |
| :---: | :---: | :---: | :---: | :---: |
| 1 | `0` | `1` | `0` | `1` |
| 2 | `0` | `0` | `1` | `1` |
| 3 | `0` | `1` | `1` | `0` |
| 4 | `0` | `0` | `1` | `1` |
| 5 | `1` | `1` | `1` | `1` |
| 6 | `0` | `1` | `0` | `1` |
| 7 | `1` | `0` | `0` | `1` |
| 8 | `0` | `0` | `1` | `1` |
| 9 | `1` | `0` | `1` | `0` |
| 10 | `0` | `0` | `0` | `0` |
| 11 | `0` | `1` | `1` | `0` |
| 12 | `1` | `1` | `0` | `0` |
| 13 | `0` | `0` | `0` | `0` |
| 14 | `0` | `1` | `0` | `1` |
| 15 | `1` | `1` | `1` | `1` |
| 16 | `1` | `0` | `0` | `1` |

- **16 bit pertama**: `1101111100000111`
- **16 byte pertama (LSB-first per byte, hex)**: `fbe0bf265859051b517a2e4e239fc97f`
- **8 byte pertama**: `fbe0bf265859051b` (cocok 100% dengan *test vector* resmi eSTREAM).
- **Contoh Enkripsi Teks `"TRPL"`** (`5452504c`):
  - Keystream: `fbe0bf26`
  - Ciphertext: `afb2ef6a`
  - Dekripsi: `5452504c` (`"TRPL"`)

---

## 5. Kelebihan dan Kelemahan (Termasuk Serangan yang Dikenal)

### 5.1 LFSR
- **Kelebihan**:
  - Kecepatan eksekusi sangat tinggi dan implementasi perangkat keras sangat hemat gerbang logika.
  - Mampu menghasilkan periode maksimal $2^n - 1$ jika menggunakan polinomial primitif [[1]](#ref-1).
- **Kelemahan & Serangan**:
  - Bersifat **linear**, sehingga tidak aman jika digunakan langsung sebagai *stream cipher* [[1]](#ref-1).
  - Rentan terhadap **Serangan Berlekamp-Massey** (*known-plaintext attack*): penyerang yang mengetahui hanya $2n$ bit *keystream* secara berurutan dapat merekonstruksi seluruh struktur polinomial dan isi register LFSR $n$-bit dalam waktu polinomial [[5]](#ref-5), [[1]](#ref-1).

### 5.2 Trivium
- **Kelebihan**:
  - Sangat ringan (*lightweight*) untuk perangkat dengan keterbatasan daya, memori, dan luas gerbang (*gate area*) [[3]](#ref-3).
  - Mendukung paralelisasi tinggi di *hardware* (dapat menghasilkan hingga 64 bit per siklus *clock*) [[3]](#ref-3).
  - Hingga saat ini, **belum ada serangan praktis** yang berhasil memecahkan Trivium versi penuh (1152 putaran inisialisasi) [[3]](#ref-3).
- **Kelemahan & Serangan**:
  - Panjang kunci **80-bit** mulai dianggap kurang memadai untuk standar keamanan jangka panjang masa kini (dibandingkan standar 128-bit).
  - Pada varian ***reduced-round*** (jumlah putaran inisialisasi yang dikurangi, misalnya 672–799 putaran), Trivium rentan terhadap **Cube Attack** [[6]](#ref-6), **Algebraic Attack**, serta **Differential / Fault Attack**.

---

## 6. Contoh Penerapan Nyata

### 6.1 Penerapan LFSR
- **Pembangkit Derau Semu (PRBS)** untuk pengujian rangkaian digital dan *Built-In Self-Test* (BIST) [[1]](#ref-1).
- **CRC (*Cyclic Redundancy Check*)** untuk deteksi kesalahan transmisi data pada jaringan komputer [[1]](#ref-1).
- **Kode Penyebar GPS (*Gold Codes*)** untuk sinkronisasi sinyal satelit [[1]](#ref-1).
- **Komponen *Stream Cipher* Telekomunikasi**: **A5/1** pada jaringan GSM dan **E0** pada komunikasi Bluetooth [[1]](#ref-1).

### 6.2 Penerapan Trivium
- **Perangkat IoT (*Internet of Things*)** dan sensor nirkabel berdaya rendah [[4]](#ref-4).
- **Tag RFID (*Radio-Frequency Identification*)** dan ***Smart Card*** [[4]](#ref-4).
- **Sistem Tertanam (*Embedded Systems*)** yang membutuhkan enkripsi cepat dengan sumber daya komputasi minimal sesuai standar **ISO/IEC 29192-3** [[4]](#ref-4).

---

## Referensi
1. <a id="ref-1"></a>**[1]** A. J. Menezes, P. C. van Oorschot, and S. A. Vanstone, *Handbook of Applied Cryptography*. Boca Raton, FL, USA: CRC Press, 1996. [https://cacr.uwaterloo.ca/hac/](https://cacr.uwaterloo.ca/hac/)
2. <a id="ref-2"></a>**[2]** C. De Cannière and B. Preneel, "Trivium specifications," eSTREAM, ECRYPT Stream Cipher Project, 2005. [https://www.ecrypt.eu.org/stream/e2-trivium.html](https://www.ecrypt.eu.org/stream/e2-trivium.html)
3. <a id="ref-3"></a>**[3]** C. De Cannière and B. Preneel, "Trivium," in *New Stream Cipher Designs: The eSTREAM Finalists*, LNCS, vol. 4986, M. Robshaw and O. Billet, Eds. Berlin, Germany: Springer, 2008, pp. 244–266, doi: [https://doi.org/10.1007/978-3-540-68351-3_18](https://doi.org/10.1007/978-3-540-68351-3_18).
4. <a id="ref-4"></a>**[4]** *Information technology — Security techniques — Lightweight cryptography — Part 3: Stream ciphers*, ISO/IEC Standard 29192-3:2012, 2012. [https://www.iso.org/standard/56426.html](https://www.iso.org/standard/56426.html)
5. <a id="ref-5"></a>**[5]** J. L. Massey, "Shift-register synthesis and BCH decoding," *IEEE Trans. Inf. Theory*, vol. 15, no. 1, pp. 122–127, Jan. 1969, doi: [https://doi.org/10.1109/TIT.1969.1054260](https://doi.org/10.1109/TIT.1969.1054260).
6. <a id="ref-6"></a>**[6]** I. Dinur and A. Shamir, "Cube attacks on tweakable black box polynomials," in *Advances in Cryptology – EUROCRYPT 2009*, LNCS, vol. 5479, A. Joux, Ed. Berlin, Germany: Springer, 2009, pp. 278–299, doi: [https://doi.org/10.1007/978-3-642-01001-9_16](https://doi.org/10.1007/978-3-642-01001-9_16).
