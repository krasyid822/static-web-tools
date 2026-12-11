#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DOCS_DIR="$SCRIPT_DIR"
PORT="${1:-8000}"

if [[ ! -d "$DOCS_DIR" ]]; then
  echo "Error: Direktori '$DOCS_DIR' tidak ditemukan." >&2
  exit 1
fi

if ! command -v python3 >/dev/null 2>&1; then
  echo "Error: python3 tidak ditemukan. Pasang python3 untuk menjalankan server lokal." >&2
  exit 1
fi

if ! [[ "$PORT" =~ ^[0-9]+$ ]] || (( PORT < 1 || PORT > 65535 )); then
  echo "Error: Port '$PORT' tidak valid. Gunakan angka 1-65535." >&2
  exit 1
fi

# Cari port yang tersedia mulai dari PORT
PORT="$(python3 -c '
import socket, sys
port = int(sys.argv[1])
while port <= 65535:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if s.connect_ex(("127.0.0.1", port)) != 0:
            print(port)
            sys.exit(0)
    port += 1
sys.exit(1)
' "$PORT")" || {
  echo "Error: Tidak ditemukan port yang tersedia." >&2
  exit 1
}

URL="http://localhost:${PORT}/"

echo "Menjalankan server lokal untuk: $DOCS_DIR"
echo "URL Valid : $URL"
echo "Tekan Ctrl+C untuk menghentikan server."
echo ""

exec python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$DOCS_DIR"
