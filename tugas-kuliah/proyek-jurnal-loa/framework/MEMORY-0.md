# MEMORY-0.md
> **Context Window**: 128k tokens | **Shard**: MEMORY-0 | **Density**: 38% (Safe)
> **One-Sentence Core Summary**: Proyek membangun Task Management REST API berbasis FastAPI + SQLite dengan autentikasi JWT, arsitektur modular 6-layer, dan kepatuhan penuh terhadap `ruff`, `pytest`, serta `bandit`.

## Status & Keputusan Arsitektur
- **Stack**: Python, FastAPI, PyJWT, SQLite3 (stdlib), Pytest, Ruff, Bandit.
- **Struktur Modul**: `app/config.py`, `app/database.py`, `app/security.py`, `app/models.py`, `app/routers/auth.py`, `app/routers/tasks.py`, `app/main.py`.
- **Keamanan**: PBKDF2-HMAC-SHA256 + random salt 16-byte, JWT HS256 dengan `exp`, parameterized SQL (`?`), dan validasi kepemilikan `user_id` pada setiap operasi task.

## Log Progres
- [x] Inisialisasi `AGENTS.md` dan spesifikasi prompt.
- [x] Desain skema tabel `users` dan `tasks`.
- [ ] Implementasi modul inti & router.
- [ ] Verifikasi `ruff`, `pytest`, dan `bandit`.
