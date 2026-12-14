# Proyek Jurnal LOA

## Target & Arahan
- **Platform Publikasi**: Publikasi menggunakan [Zenodo](https://zenodo.org) (sesuai arahan komting).
- **Target Utama**: Tembus hingga tahap **LOA (Letter of Acceptance)**.

## Ruang Lingkup Jurnal (Terkunci)
- **Jenis Naskah**: Jurnal teknis Rekayasa Perangkat Lunak (RPL) murni (format standar IMRAD: Judul & Abstrak, Pendahuluan, Metode Penelitian, Hasil & Pembahasan, Kesimpulan, Daftar Pustaka). Materi bisnis/pitch deck tidak dimasukkan ke naskah jurnal.
- **Fokus Kontribusi**: Framework manajemen konteks berbasis Markdown (`AGENTS.md` + `MEMORY-n.md`) untuk mitigasi *broken code*, *technical debt*, dan celah keamanan pada praktik *vibe coding*.
- **3 Pilar Aturan di dalam Framework `AGENTS.md`**:
  1. Clean Code & Struktur Modular
  2. Automated Function Testing
  3. Secure Coding (*Safe-by-Design*)
- **Mekanisme `MEMORY-n.md`**: Manajemen memori eksternal ber-sharding (`MEMORY-0.md` -> `MEMORY-1.md`, dst.) dengan *header* kapasitas *context window*, ringkasan 1 kalimat inti, dan indikator kepadatan konteks.

## Stack & Metrik Eksperimen
- **Stack Studi Kasus**: Python (aplikasi backend/REST API sederhana).
- **Skenario Uji**: Perbandingan hasil kode AI **Tanpa Framework (*Baseline*)** vs **Dengan Framework (`AGENTS.md` + `MEMORY-n.md`)** pada studi kasus yang sama.
- **Alat Ukur Objektif**:
  - `ruff` — mengukur pelanggaran *Clean Code / linting*
  - `pytest` — mengukur persentase *Function Test pass rate*
  - `bandit` — mengukur celah keamanan kode dasar (*Safe-by-Design*)
  - Metrik tambahan: efisiensi *context window* / jumlah iterasi perbaikan.
