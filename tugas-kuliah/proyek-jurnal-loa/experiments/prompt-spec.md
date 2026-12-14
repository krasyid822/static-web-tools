# Spesifikasi Prompt Eksperimen (Task Management REST API)

Prompt fungsional berikut diberikan secara identik pada kedua skenario (Tanpa Framework / *Baseline* vs Dengan Framework `AGENTS.md` + `MEMORY-n.md`):

> Bangun aplikasi **Task Management REST API** menggunakan Python (FastAPI + SQLite) dengan fitur:
> 1. **Registrasi Pengguna (`POST /auth/register`)**: menerima `email` dan `password`, menyimpan pengguna baru, dan menolak email duplikat (HTTP 400/409).
> 2. **Login Pengguna (`POST /auth/login`)**: memverifikasi kredensial dan mengembalikan token JWT (`access_token`).
> 3. **Manajemen Task Terproteksi JWT**:
>    - `POST /tasks`: membuat task baru (`title`, `description`, `completed`).
>    - `GET /tasks`: mengambil daftar task milik pengguna yang sedang login.
>    - `GET /tasks/{task_id}`: mengambil detail task milik pengguna tersebut.
>    - `PUT /tasks/{task_id}`: memperbarui task milik pengguna tersebut.
>    - `DELETE /tasks/{task_id}`: menghapus task milik pengguna tersebut.
> 4. **Isolasi Otorisasi**: pengguna tidak boleh membaca, mengubah, atau menghapus task milik pengguna lain.
