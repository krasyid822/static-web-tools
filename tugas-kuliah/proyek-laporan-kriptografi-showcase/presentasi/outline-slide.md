# Outline Slide Presentasi (≤ 5 Menit) — LFSR & Trivium

1. **Slide 1 — Judul & Identitas (0:00 – 0:30)**
   - Judul: *Analisis & Simulasi Stream Cipher: LFSR & Trivium*
   - Mata Kuliah: Kriptografi | Dosen: Donny Sanjaya, M.Kom.
   - Penulis: Rasyid Kurniawan (D-4 TRPL Politeknik Negeri Medan, 2026)

2. **Slide 2 — Konsep Dasar Stream Cipher (0:30 – 0:50)**
   - Enkripsi bit-per-bit: $c_i = p_i \oplus z_i$, Dekripsi: $p_i = c_i \oplus z_i$
   - Perbandingan singkat dengan *Block Cipher*

3. **Slide 3 — Sejarah Singkat LFSR & Trivium (0:50 – 1:15)**
   - LFSR: Teori pengkodean, telekomunikasi, PRBS, A5/1 (GSM), E0 (Bluetooth)
   - Trivium: De Cannière & Preneel (2005), pemenang eSTREAM (2008), standar ISO/IEC 29192-3

4. **Slide 4 — Cara Kerja LFSR 4-Bit ($x^4 + x + 1$) (1:15 – 1:55)**
   - Diagram blok LFSR 4-bit (dari `laporan/laporan-lfsr-trivium.md`)
   - Seed `1011`, output $z_t = s_0$, feedback $f_t = s_3 \oplus s_0$, periode maksimal $2^4 - 1 = 15$

5. **Slide 5 — Demo Simulasi LFSR & Enkripsi `'A'` (1:55 – 2:30)**
   - *Screen recording* / tangkapan layar `docs/index.html` Tab 1
   - Plaintext `'A'` (`01000001`) $\oplus$ `11010110` = `10010111` (`0x97`)

6. **Slide 6 — Arsitektur Trivium 288-Bit (2:30 – 3:15)**
   - Diagram 3 register: A (93 bit), B (84 bit), C (111 bit)
   - Input: Key 80-bit, IV 80-bit, konstan `111`
   - Fase Inisialisasi: 1152 putaran ($4 \times 288$)
   - Fase Keystream: gerbang AND non-linear + output $z_i = t_1 \oplus t_2 \oplus t_3$

7. **Slide 7 — Demo Simulasi Trivium (3:15 – 3:45)**
   - *Screen recording* / tangkapan layar `docs/index.html` Tab 2
   - Test vector eSTREAM `Key=0, IV=0` $\rightarrow$ `fbe0bf265859051b...`
   - Enkripsi `"TRPL"` $\rightarrow$ `afb2ef6a`

8. **Slide 8 — Kelebihan, Serangan & Penerapan Nyata (3:45 – 4:30)**
   - LFSR: Cepat & hemat, tapi linear $\rightarrow$ **Serangan Berlekamp-Massey** ($2n$ bit)
   - Trivium: Ringan & paralel, aman pada 1152 putaran; kunci 80-bit & *reduced-round* rentan **Cube/Algebraic Attack**
   - Penerapan: LFSR (CRC, GPS, PRBS) vs Trivium (IoT, RFID, *Smart Card*, ISO/IEC 29192-3)

9. **Slide 9 — Penutup (4:30 – 4:50)**
   - Ringkasan & ajakan melihat laporan, repo GitHub, dan demo interaktif di Showcase TRPL Polmed
