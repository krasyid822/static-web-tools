# Mitigasi *Broken Code*, *Technical Debt*, dan Celah Keamanan pada Praktik *Vibe Coding* Menggunakan Framework Manajemen Konteks Berbasis Markdown (`AGENTS.md` + `MEMORY-n.md`)

**Penulis:** Rasyid Kurniawan  
**Afiliasi:** Teknologi Rekayasa Perangkat Lunak / Politeknik Negeri Medan  
**Email Korespondensi:** rasyidkurniawan@students.polmed.ac.id  
**Target Publikasi:** Zenodo Open Repository  

---

## Abstrak

Praktik *vibe coding*—pengembangan perangkat lunak berbasis *Large Language Model* (LLM) melalui instruksi bahasa alami secara iteratif—sering kali menghasilkan kode yang tampak berfungsi di permukaan namun menyimpan *broken code*, *technical debt*, dan celah keamanan akibat hilangnya batasan arsitektur serta degradasi konteks (*context rot*). Penelitian ini mengusulkan sebuah *framework* manajemen konteks berbasis Markdown yang terdiri dari berkas aturan operasional tiga pilar (`AGENTS.md`: *Clean Code & Struktur Modular*, *Automated Function Testing*, dan *Secure Coding / Safe-by-Design*) serta mekanisme memori eksternal ber-*sharding* (`MEMORY-0.md` hingga `MEMORY-n.md`) dengan indikator kapasitas dan kepadatan *context window*. Efektivitas *framework* dievaluasi melalui eksperimen komparatif pada studi kasus *Task Management REST API* (FastAPI + SQLite dengan autentikasi JWT dan operasi CRUD) antara skenario *Baseline* (tanpa *framework*) dan *With-Framework*. Pengukuran objektif dilakukan menggunakan `ruff` (kualitas dan *linting*), `pytest` (tingkat kelulusan uji fungsional), dan `bandit` (pemindaian kerentanan keamanan). Hasil eksperimen menunjukkan bahwa skenario *With-Framework* menurunkan pelanggaran `ruff` dari **14** menjadi **0** (reduksi 100%), meningkatkan *pass rate* `pytest` dari **75,0%** (3/4 uji lulus) menjadi **100,0%** (6/6 uji lulus), serta menghilangkan temuan keamanan `bandit` dari **6 temuan** (2 *High*, 2 *Medium*, 2 *Low*) menjadi **0 temuan**. Temuan ini membuktikan bahwa penguncian aturan rekayasa perangkat lunak dan *sharding* memori eksternal secara eksplisit mampu menjaga kualitas, keamanan, dan keandalan kode yang dihasilkan AI.

**Kata Kunci:** *vibe coding*, *context management*, `AGENTS.md`, `MEMORY-n.md`, *technical debt*, *secure coding*, rekayasa perangkat lunak.

---

## *Abstract*

*Vibe coding—iterative software development using Large Language Models (LLMs) through natural language prompts—frequently produces superficially working code that conceals broken logic, technical debt, and security vulnerabilities due to missing architectural guardrails and context degradation. This study proposes a Markdown-based context management framework comprising a three-pillar operational rulebook (`AGENTS.md`: Clean Code & Modular Structure, Automated Function Testing, and Secure Coding / Safe-by-Design) alongside a sharded external memory mechanism (`MEMORY-0.md` to `MEMORY-n.md`) equipped with context window capacity and density indicators. The framework is evaluated through a comparative experiment on a Task Management REST API case study (FastAPI + SQLite with JWT authentication and CRUD operations) contrasting a Baseline scenario (without framework) against a With-Framework scenario. Objective measurements were conducted using `ruff` (code quality and linting), `pytest` (functional test pass rate), and `bandit` (static security analysis). Experimental results demonstrate that the With-Framework approach reduced `ruff` violations from 14 to 0 (100% reduction), increased `pytest` pass rate from 75.0% (3/4 passed) to 100.0% (6/6 passed), and eliminated `bandit` security findings from 6 issues (2 High, 2 Medium, 2 Low) to 0. These findings confirm that explicit software engineering guardrails and sharded external memory effectively mitigate quality and security risks in AI-assisted coding.*

**Keywords:** *vibe coding*, *context management*, `AGENTS.md`, `MEMORY-n.md`, *technical debt*, *secure coding*, software engineering.

---

## 1. Pendahuluan

Perkembangan *Large Language Model* (LLM) dalam rekayasa perangkat lunak telah melahirkan paradigma *vibe coding*, yaitu gaya pemrograman di mana pengembang mengarahkan agen AI menggunakan bahasa alami untuk membangun aplikasi secara cepat. Meskipun mempercepat fase *prototyping*, praktik *vibe coding* tanpa batasan teknis yang terstruktur menimbulkan tiga masalah utama:
1. ***Broken Code***: kegagalan fungsional pada *edge case* atau batas otorisasi yang tidak terlihat pada pengujian manual sederhana.
2. ***Technical Debt***: penumpukan logika dalam satu berkas monolitik, ketiadaan *type hints*, impor tidak terpakai, serta penanganan eksepsi yang buruk (*bare except*).
3. **Celah Keamanan (*Security Vulnerabilities*)**: penggunaan *hardcoded secret*, algoritma *hashing* usang (seperti MD5), interpolasi string pada kueri SQL (*SQL Injection*), dan absennya validasi kepemilikan sumber daya (*Broken Object Level Authorization*).

Selain itu, sesi interaksi yang panjang menyebabkan *context rot*—penurunan akurasi agen AI ketika *context window* mendekati kapasitas penuh sehingga instruksi awal terlupakan. Untuk mengatasi permasalahan tersebut, penelitian ini merancang dan mengevaluasi *framework* manajemen konteks berbasis Markdown (`AGENTS.md` + `MEMORY-n.md`) yang ringan, portabel, dan dapat dibaca langsung oleh agen AI maupun pengembang manusia.

### 1.1 Tinjauan Pustaka (*Related Work*)

Berbagai studi empiris menunjukkan bahwa kode yang dihasilkan oleh asisten AI sering kali memiliki kerentanan keamanan dan kualitas yang rendah apabila tidak disertai pengawasan ketat. Pearce et al. (2022) menemukan bahwa sekitar 40% kode yang dihasilkan oleh GitHub Copilot pada skenario berisiko tinggi mengandung kerentanan keamanan dari daftar CWE (*Common Weakness Enumeration*), seperti *SQL Injection* dan *hardcoded credentials*. Sejalan dengan temuan tersebut, Perry et al. (2023) membuktikan bahwa pengembang yang menggunakan asisten AI cenderung menghasilkan kode yang lebih tidak aman dibandingkan pengembang yang bekerja secara manual, sekaligus memiliki kepercayaan diri berlebih terhadap keamanan kode tersebut.

Dari sisi manajemen konteks, Liu et al. (2024) mengidentifikasi fenomena *lost in the middle*, di mana kinerja LLM dalam mengingat informasi penting menurun drastis ketika informasi tersebut berada di tengah *context window* yang panjang. Di sisi lain, konsep *technical debt* yang diperkenalkan oleh Cunningham (1992) dan diklasifikasikan lebih lanjut dalam rekayasa perangkat lunak modern menekankan bahwa kompromi desain jangka pendek akan memperbesar biaya pemeliharaan di masa depan. Oleh karena itu, diperlukan mekanisme *guardrail* eksplisit berbasis berkas aturan (`AGENTS.md`) dan manajemen memori eksternal terstruktur (`MEMORY-n.md`) untuk menjaga konsistensi arsitektur dan keamanan selama proses *vibe coding*.

Kontribusi utama penelitian ini adalah:
1. Perancangan *framework* `AGENTS.md` berbasis tiga pilar rekayasa perangkat lunak (*Clean Code*, *Automated Testing*, dan *Safe-by-Design*).
2. Mekanisme memori eksternal ber-*sharding* (`MEMORY-0.md` $\rightarrow$ `MEMORY-1.md`) dengan *header* kapasitas *context window*, ringkasan satu kalimat inti, dan indikator kepadatan konteks.
3. Evaluasi kuantitatif komparatif menggunakan alat ukur objektif (`ruff`, `pytest`, dan `bandit`) pada studi kasus REST API Python.

---

## 2. Metode Penelitian

### 2.1 Arsitektur Framework (`AGENTS.md` + `MEMORY-n.md`)

*Framework* terdiri dari dua komponen utama:
1. **`AGENTS.md` (Aturan Operasional Tiga Pilar)**:
   - **Pilar 1 — Clean Code & Struktur Modular**: mewajibkan pemisahan *layer* (`config.py`, `database.py`, `security.py`, `models.py`, `routers/`, `main.py`), kelengkapan *type hints* dan *docstring*, serta kepatuhan penuh terhadap `ruff check`.
   - **Pilar 2 — Automated Function Testing**: mewajibkan isolasi basis data uji (*temporary SQLite* per pengujian), cakupan *happy path*, *negative cases*, dan *authorization boundary* dengan target kelulusan `pytest` 100%.
   - **Pilar 3 — Secure Coding (*Safe-by-Design*)**: mewajibkan *parameterized SQL queries* (`?`), pembacaan *secret* dari *environment variable*, *password hashing* menggunakan PBKDF2-HMAC-SHA256 dengan *salt* acak dan perbandingan *constant-time*, masa berlaku JWT (`exp`), serta 0 temuan pada `bandit`.

2. **`MEMORY-n.md` (Memori Eksternal Ber-*Sharding*)**:
   - Setiap berkas memori diawali *header* status: kapasitas *context window*, identitas *shard* (`MEMORY-0`, `MEMORY-1`, dst.), persentase kepadatan konteks (*Context Density*), dan **ringkasan satu kalimat inti** (*One-Sentence Core Summary*).
   - Apabila kepadatan konteks melewati ambang batas **70%**, agen melakukan rotasi (*sharding*) ke `MEMORY-(n+1).md` dengan hanya membawa ringkasan inti dan keputusan arsitektur aktif guna mencegah *context rot*.

Alur kerja interaksi antara agen AI, `AGENTS.md`, dan rotasi *sharding* `MEMORY-n.md` ditunjukkan pada Gambar 1.

```mermaid
flowchart TD
    A["Mulai Sesi / Prompt Tugas"] --> B["Baca AGENTS.md (3 Pilar Aturan)"]
    B --> C["Baca Shard Aktif (MEMORY-n.md)"]
    C --> D["Implementasi Kode Modular & Pengujian"]
    D --> E{"Kepadatan Konteks > 70%?"}
    E -- "Tidak" --> F["Perbarui Log Progres di MEMORY-n.md"]
    E -- "Ya" --> G["Rotasi Shard: Buat MEMORY-(n+1).md<br/>(Bawa 1 Kalimat Inti & Keputusan Aktif)"]
    F --> H["Verifikasi: ruff + pytest + bandit"]
    G --> H
    H --> I{"Semua Metrik Lolos?"}
    I -- "Belum" --> D
    I -- "Ya" --> J["Selesai (Kode Siap Produksi)"]
```
*Gambar 1. Alur kerja framework `AGENTS.md` dan mekanisme sharding `MEMORY-n.md`.*

### 2.2 Desain Eksperimen Komparatif

Penelitian menggunakan studi kasus **Task Management REST API** berbasis Python (FastAPI + SQLite) dengan spesifikasi fungsional identik (`experiments/prompt-spec.md`): registrasi pengguna (`POST /auth/register`), login JWT (`POST /auth/login`), serta operasi CRUD *task* terproteksi JWT (`POST/GET/PUT/DELETE /tasks`) dengan isolasi kepemilikan antar pengguna.

Dua skenario diuji pada lingkungan Python 3.14.10:
- **Skenario A (*Baseline*)**: kode dihasilkan dalam satu berkas monolitik (`experiments/baseline/app.py`) tanpa panduan `AGENTS.md` maupun `MEMORY-n.md`.
- **Skenario B (*With-Framework*)**: kode dibangun mengikuti `AGENTS.md` dan `MEMORY-0.md`/`MEMORY-1.md` secara modular (`experiments/with-framework/app/`). Pembagian tanggung jawab modul pada skenario ini dirangkum pada Tabel 1.

| Layer / Modul | Tanggung Jawab Utama | Kontrol Keamanan & Kualitas |
| :--- | :--- | :--- |
| `app/config.py` | Konfigurasi aplikasi (`Settings`) | Pembacaan `JWT_SECRET` via `os.getenv` |
| `app/database.py` | Inisialisasi skema & koneksi SQLite | *Context manager* penutup koneksi otomatis |
| `app/security.py` | *Hashing* kata sandi & manajemen JWT | PBKDF2-HMAC-SHA256 + *salt* + `hmac.compare_digest` |
| `app/models.py` | Validasi skema *request/response* | Pydantic v2 dengan batasan panjang input |
| `app/routers/auth.py` | Endpoint `/auth/register` & `/auth/login` | *Parameterized SQL* (`?`) & penolakan duplikasi (HTTP 409) |
| `app/routers/tasks.py` | Endpoint CRUD `/tasks` | Verifikasi JWT & filter kepemilikan `user_id` |
| `app/main.py` | *Application factory* (`create_app`) | Injeksi konfigurasi & isolasi *state* pengujian |

*Tabel 1. Struktur arsitektur modular 6-layer pada skenario With-Framework.*

### 2.3 Instrumen Pengukuran Objektif

Pengukuran dijalankan secara otomatis melalui skrip `experiments/run_metrics.py` menggunakan tiga alat ukur:
1. **`ruff` (v0.17.7)**: menghitung jumlah pelanggaran gaya kode, *linting*, dan *anti-pattern*.
2. **`pytest` (v9.2.0)**: mengukur persentase kelulusan (*pass rate*) uji fungsional dan otorisasi.
3. **`bandit` (v1.9.4)**: mendeteksi kerentanan keamanan statis berdasarkan tingkat keparahan (*High*, *Medium*, *Low*).

---

## 3. Hasil dan Pembahasan

### 3.1 Perbandingan Metrik Kuantitatif

Hasil eksekusi `experiments/run_metrics.py` yang tersimpan pada `experiments/results/metrics.json` dirangkum pada Tabel 2.

| Metrik Pengukuran | Alat Ukur | Skenario A (*Baseline*) | Skenario B (*With-Framework*) | Perubahan |
| :--- | :--- | :---: | :---: | :---: |
| Pelanggaran *Clean Code / Linting* | `ruff` | 14 pelanggaran | **0 pelanggaran** | **-100%** |
| *Function Test Pass Rate* | `pytest` | 75,0% (3/4 lulus) | **100,0% (6/6 lulus)** | **+25,0 poin** |
| Total Celah Keamanan | `bandit` | 6 temuan (2H, 2M, 2L) | **0 temuan** | **-100%** |

*Tabel 2. Perbandingan metrik objektif antara skenario Baseline dan With-Framework.*

### 3.2 Analisis Per Pilar dan Rincian Temuan

Rincian kode pelanggaran `ruff` dan temuan kerentanan `bandit` yang teridentifikasi pada skenario *Baseline* disajikan pada Tabel 3.

| Alat Ukur | Kode Temuan | Kategori / Deskripsi Teknis | Dampak pada *Baseline* | Mitigasi pada *With-Framework* |
| :--- | :--- | :--- | :--- | :--- |
| `ruff` | `F401` | *Unused imports* (`os`, `json`) | Menambah *technical debt* & kebisingan kode | Dihapus; impor dikelola per modul |
| `ruff` | `E722`, `BLE001` | *Bare except* & *blind exception* | Menyembunyikan galat tak terduga saat *runtime* | Penangkapan eksepsi spesifik (`sqlite3.IntegrityError`, `jwt.InvalidTokenError`) |
| `ruff` | `I001`, `UP045` | Urutan impor & sintaks `Optional` lama | Ketidakkonsistenan gaya kode Python modern | Standarisasi `ruff` & sintaks `X \| None` |
| `bandit` | `B105` | *Hardcoded password/secret string* | Kebocoran kunci penandatangan JWT di repositori | Pembacaan `JWT_SECRET` melalui `os.getenv` |
| `bandit` | `B324` | Penggunaan fungsi *hash* lemah (`md5`) | Rentan terhadap *rainbow table* & *brute-force* | Diganti PBKDF2-HMAC-SHA256 + *salt* acak |
| `bandit` | `B608` | *SQL Injection* via *f-string* | Manipulasi kueri SQL pada endpoint *register/login* | Seluruh kueri menggunakan *parameterized placeholder* (`?`) |

*Tabel 3. Rincian pelanggaran kualitas dan kerentanan keamanan pada skenario Baseline beserta mitigasinya.*

1. **Pilar 1 (Clean Code & Modularitas)**: Pada *Baseline*, `ruff` mendeteksi 14 pelanggaran (`BLE001`, `E722`, `F401`, `I001`, `UP045`). Pada *With-Framework*, pemisahan 6 *layer* modul dan penerapan *type hints* modern menghasilkan **0 pelanggaran**.
2. **Pilar 2 (Automated Function Testing)**: Pada *Baseline*, 1 dari 4 pengujian gagal (`test_task_ownership_isolation`) karena endpoint `GET/PUT/DELETE /tasks/{task_id}` tidak memverifikasi `user_id` pemilik *task* (celah *Broken Object Level Authorization*). Pada *With-Framework*, seluruh 6 pengujian (termasuk isolasi kepemilikan dan penolakan akses tanpa token) lulus **100%**.
3. **Pilar 3 (Secure Coding)**: Pada *Baseline*, `bandit` menemukan 6 kerentanan (2 *High*, 2 *Medium*, 2 *Low*). Pada *With-Framework*, penerapan *Safe-by-Design* menghasilkan **0 temuan**.

### 3.3 Efisiensi *Context Window* dan *Threats to Validity*

Mekanisme *sharding* `MEMORY-0.md` (kepadatan 38%) ke `MEMORY-1.md` (kepadatan 24%) menjaga informasi arsitektur tetap ringkas tanpa membebani *context window*, sehingga agen tidak kehilangan konteks aturan *Safe-by-Design* hingga tahap verifikasi akhir.

Evaluasi validitas penelitian (*Threats to Validity*) mencakup tiga aspek:
- **Validitas Internal**: Kedua skenario dieksekusi menggunakan spesifikasi prompt yang identik (`experiments/prompt-spec.md`) dan lingkungan Python 3.14.10 yang sama untuk meminimalkan bias konfigurasi.
- **Validitas Konstruk**: Kualitas, kebenaran fungsional, dan keamanan diukur menggunakan instrumen industri standar (`ruff`, `pytest`, `bandit`) yang bersifat deterministik.
- **Validitas Eksternal**: Studi kasus berfokus pada layanan REST API tunggal (*single-service*) berbasis Python; generalisasi ke arsitektur *microservices* multi-bahasa memerlukan pengujian lanjutan.

---

## 4. Kesimpulan

Penerapan *framework* manajemen konteks berbasis Markdown (`AGENTS.md` + `MEMORY-n.md`) terbukti efektif memitigasi *broken code*, *technical debt*, dan celah keamanan pada praktik *vibe coding*. Pada studi kasus *Task Management REST API*, *framework* ini menurunkan pelanggaran `ruff` dari 14 menjadi 0 (-100%), meningkatkan *pass rate* `pytest` dari 75,0% menjadi 100,0% (+25,0 poin), serta mengeliminasi 6 temuan kerentanan `bandit` menjadi 0 (-100%). Penelitian selanjutnya dapat memperluas evaluasi pada proyek *microservices* multi-bahasa dan mengintegrasikan pemantauan kepadatan *context window* secara otomatis ke dalam *pipeline* CI/CD.

---

## 5. Daftar Pustaka

1. Pearce, H., Ahmad, B., Tan, B., Dolan-Gavitt, B., & Karri, R. (2022). *Asleep at the Keyboard? Assessing the Security of GitHub Copilot's Code Contributions*. IEEE Symposium on Security and Privacy (SP), 754–768.
2. Perry, N., Srivastava, M., Kumar, D., & Boneh, D. (2023). *Do Users Write More Insecure Code with AI Assistants?* Proceedings of the ACM SIGSAC Conference on Computer and Communications Security (CCS), 2785–2799.
3. Liu, N. F., Lin, K., Hewitt, J., Paranjape, A., Bevilacqua, M., Petroni, F., & Liang, P. (2024). *Lost in the Middle: How Language Models Use Long Contexts*. Transactions of the Association for Computational Linguistics (TACL), 12, 157–173.
4. Cunningham, W. (1992). *The WyCash Portfolio Management System*. ACM SIGPLAN OOPS Messenger, 4(2), 29–30.
5. OWASP Foundation. (2023). *OWASP API Security Top 10 — API1:2023 Broken Object Level Authorization*. https://owasp.org/API-Security/
6. NIST. (2010). *Recommendation for Password-Based Key Derivation (SP 800-132)*. National Institute of Standards and Technology.
7. Astral. (2025). *Ruff: An Extremely Fast Python Linter and Code Formatter*. https://docs.astral.sh/ruff/
8. PyCQA. (2025). *Bandit: A Tool Designed to Find Common Security Issues in Python Code*. https://bandit.readthedocs.io/
9. Krekel, H., et al. (2025). *pytest: Helps You Write Better Programs*. https://docs.pytest.org/
10. Ramírez, S. (2025). *FastAPI Framework Documentation*. https://fastapi.tiangolo.com/
