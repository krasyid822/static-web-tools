# AGENTS.md — Framework Manajemen Konteks & Guardrail Kualitas Kode

Dokumen ini menjadi aturan operasional wajib bagi AI coding agent untuk mencegah *broken code*, *technical debt*, dan celah keamanan pada praktik *vibe coding*.

## Pilar 1: Clean Code & Struktur Modular
1. **Pemisahan Layer (*Separation of Concerns*)**: Pisahkan aplikasi ke dalam modul yang jelas: `config.py`, `database.py`, `security.py`, `models.py`, `routers/`, dan `main.py`. Dilarang menumpuk seluruh logika dalam satu file monolitik.
2. **Type Hints & Docstring**: Seluruh fungsi publik dan endpoint wajib memiliki *type annotations* yang lengkap serta docstring singkat.
3. **Zero Linting Violations**: Kode harus lolos pemeriksaan `ruff check` tanpa error atau warning (tidak ada *unused imports*, variabel tidak terpakai, atau *bare except*).

## Pilar 2: Automated Function Testing
1. **Isolasi Lingkungan Uji**: Setiap pengujian menggunakan database sementara (*temporary SQLite* via `tmp_path`) agar deterministik dan tidak saling memengaruhi.
2. **Cakupan Fungsional Wajib**:
   - *Happy path* untuk seluruh endpoint (Register, Login, Create, Read, Update, Delete).
   - *Negative & Edge cases*: duplikasi email, kredensial salah, token tidak valid/kedaluwarsa, dan resource tidak ditemukan (404).
   - *Authorization boundary*: memastikan pengguna A tidak dapat membaca, mengubah, atau menghapus task milik pengguna B (HTTP 403/404).
3. **Target Pass Rate**: Seluruh test `pytest` wajib lulus 100% sebelum iterasi dinyatakan selesai.

## Pilar 3: Secure Coding (*Safe-by-Design*)
1. **Parameterized SQL Queries**: Seluruh query SQLite wajib menggunakan *placeholder* (`?`). Dilarang keras melakukan interpolasi string (`f"..."` atau `+`) pada query SQL.
2. **Manajemen Secret Berbasis Environment**: Secret key (seperti `JWT_SECRET`) wajib dibaca dari *environment variable* (`os.getenv`), bukan *hardcoded* sebagai literal produksi di dalam kode sumber.
3. **Password Hashing Kuat**: Gunakan `hashlib.pbkdf2_hmac("sha256", ...)` dengan *salt* acak (`secrets.token_hex`) dan verifikasi *constant-time* (`hmac.compare_digest`). Dilarang menggunakan MD5, SHA1, atau plaintext.
4. **JWT & Otorisasi Ketat**: Token JWT wajib memiliki masa berlaku (`exp`) dan setiap operasi CRUD pada resource terikat kepemilikan (`user_id`).
5. **Zero Security Findings**: Kode aplikasi wajib lolos pemindaian `bandit -r` dengan 0 temuan kerentanan.

## Protokol Memori Eksternal (`MEMORY-n.md`)
- Baca `MEMORY-0.md` (atau shard aktif terbaru) di awal sesi sebelum menulis kode.
- Perbarui indikator kepadatan konteks (*Context Density*) setelah setiap fase selesai.
- Jika kepadatan konteks melewati ambang batas **70%**, lakukan *sharding* ke `MEMORY-(n+1).md` dengan membawa ringkasan 1 kalimat inti dan keputusan arsitektur aktif.
