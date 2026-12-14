"""Convert paper/naskah-jurnal.md to a styled academic HTML ready for PDF printing."""

import re
from pathlib import Path

from markdown_it import MarkdownIt

ROOT = Path(__file__).resolve().parent.parent
MD_PATH = ROOT / "paper" / "naskah-jurnal.md"
HTML_PATH = ROOT / "paper" / "naskah-jurnal.html"

SVG_DIAGRAM = """
<div class="diagram-box">
<svg viewBox="0 0 760 420" width="680" xmlns="http://www.w3.org/2000/svg" font-family="sans-serif" font-size="12">
  <defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#334155"/>
    </marker>
  </defs>
  <!-- Nodes -->
  <rect x="260" y="10" width="240" height="36" rx="6" fill="#f1f5f9" stroke="#334155" stroke-width="1.5"/>
  <text x="380" y="33" text-anchor="middle" fill="#0f172a" font-weight="600">Mulai Sesi / Prompt Tugas</text>

  <rect x="240" y="70" width="280" height="36" rx="6" fill="#e0f2fe" stroke="#0369a1" stroke-width="1.5"/>
  <text x="380" y="93" text-anchor="middle" fill="#0c4a6e" font-weight="600">Baca AGENTS.md (3 Pilar Aturan)</text>

  <rect x="240" y="130" width="280" height="36" rx="6" fill="#e0f2fe" stroke="#0369a1" stroke-width="1.5"/>
  <text x="380" y="153" text-anchor="middle" fill="#0c4a6e" font-weight="600">Baca Shard Aktif (MEMORY-n.md)</text>

  <rect x="220" y="190" width="320" height="36" rx="6" fill="#f8fafc" stroke="#334155" stroke-width="1.5"/>
  <text x="380" y="213" text-anchor="middle" fill="#0f172a" font-weight="600">Implementasi Kode Modular &amp; Pengujian</text>

  <!-- Decision -->
  <polygon points="380,248 505,280 380,312 255,280" fill="#fef3c7" stroke="#b45309" stroke-width="1.5"/>
  <text x="380" y="284" text-anchor="middle" fill="#78350f" font-weight="600">Kepadatan &gt; 70%?</text>

  <rect x="30" y="262" width="185" height="44" rx="6" fill="#f1f5f9" stroke="#475569" stroke-width="1.5"/>
  <text x="122" y="281" text-anchor="middle" fill="#0f172a">Perbarui Log Progres</text>
  <text x="122" y="297" text-anchor="middle" fill="#475569" font-size="11">di MEMORY-n.md</text>

  <rect x="545" y="256" width="200" height="54" rx="6" fill="#fee2e2" stroke="#b91c1c" stroke-width="1.5"/>
  <text x="645" y="276" text-anchor="middle" fill="#7f1d1d" font-weight="600">Rotasi Shard: MEMORY-(n+1).md</text>
  <text x="645" y="294" text-anchor="middle" fill="#7f1d1d" font-size="11">(Bawa 1 Kalimat Inti &amp; Keputusan)</text>

  <rect x="240" y="340" width="280" height="36" rx="6" fill="#dcfce7" stroke="#15803d" stroke-width="1.5"/>
  <text x="380" y="363" text-anchor="middle" fill="#14532d" font-weight="600">Verifikasi: ruff + pytest + bandit</text>

  <rect x="260" y="392" width="240" height="24" rx="6" fill="#15803d"/>
  <text x="380" y="408" text-anchor="middle" fill="#ffffff" font-weight="600">Selesai (Lolos 100%)</text>

  <!-- Arrows -->
  <line x1="380" y1="46" x2="380" y2="70" stroke="#334155" stroke-width="1.5" marker-end="url(#arrow)"/>
  <line x1="380" y1="106" x2="380" y2="130" stroke="#334155" stroke-width="1.5" marker-end="url(#arrow)"/>
  <line x1="380" y1="166" x2="380" y2="190" stroke="#334155" stroke-width="1.5" marker-end="url(#arrow)"/>
  <line x1="380" y1="226" x2="380" y2="248" stroke="#334155" stroke-width="1.5" marker-end="url(#arrow)"/>

  <line x1="255" y1="280" x2="215" y2="280" stroke="#334155" stroke-width="1.5" marker-end="url(#arrow)"/>
  <text x="235" y="273" text-anchor="middle" fill="#334155" font-size="11">Tidak</text>

  <line x1="505" y1="280" x2="545" y2="280" stroke="#334155" stroke-width="1.5" marker-end="url(#arrow)"/>
  <text x="524" y="273" text-anchor="middle" fill="#334155" font-size="11">Ya</text>

  <path d="M 122 306 L 122 358 L 240 358" fill="none" stroke="#334155" stroke-width="1.5" marker-end="url(#arrow)"/>
  <path d="M 645 310 L 645 358 L 520 358" fill="none" stroke="#334155" stroke-width="1.5" marker-end="url(#arrow)"/>
  <line x1="380" y1="376" x2="380" y2="392" stroke="#334155" stroke-width="1.5" marker-end="url(#arrow)"/>
</svg>
</div>
"""

HTML_TEMPLATE = """<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<title>Naskah Jurnal RPL</title>
<style>
  @page {
    size: A4;
    margin: 2cm 2.2cm;
  }
  body {
    font-family: "Georgia", "Times New Roman", serif;
    font-size: 10.5pt;
    line-height: 1.55;
    color: #1e293b;
    max-width: 100%;
    margin: 0;
  }
  h1 {
    font-size: 15.5pt;
    line-height: 1.3;
    text-align: center;
    color: #0f172a;
    margin-bottom: 10px;
  }
  h2 {
    font-size: 12.5pt;
    color: #0f172a;
    border-bottom: 1px solid #cbd5e1;
    padding-bottom: 3px;
    margin-top: 18px;
    margin-bottom: 8px;
    break-after: avoid;
  }
  h3 {
    font-size: 11pt;
    color: #1e293b;
    margin-top: 14px;
    margin-bottom: 6px;
    break-after: avoid;
  }
  p {
    text-align: justify;
    margin-top: 0;
    margin-bottom: 8px;
  }
  ul, ol {
    margin-top: 4px;
    margin-bottom: 10px;
    padding-left: 22px;
  }
  li {
    margin-bottom: 4px;
    text-align: justify;
  }
  code {
    font-family: "Consolas", "DejaVu Sans Mono", monospace;
    font-size: 9pt;
    background-color: #f1f5f9;
    padding: 1px 4px;
    border-radius: 3px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 12px 0;
    font-size: 9.2pt;
    break-inside: avoid;
  }
  th, td {
    border: 1px solid #94a3b8;
    padding: 6px 8px;
    text-align: left;
    vertical-align: top;
  }
  th {
    background-color: #f1f5f9;
    font-weight: 700;
    color: #0f172a;
  }
  hr {
    border: none;
    border-top: 1px solid #cbd5e1;
    margin: 14px 0;
  }
  .diagram-box {
    text-align: center;
    margin: 12px 0;
    break-inside: avoid;
  }
</style>
</head>
<body>
__BODY__
</body>
</html>
"""


def main() -> None:
    md_text = MD_PATH.read_text(encoding="utf-8")
    md_text = md_text.replace(r"$\rightarrow$", "→")
    md_text = re.sub(r"```mermaid\s+.*?```", SVG_DIAGRAM, md_text, flags=re.DOTALL)

    md = MarkdownIt("commonmark").enable("table")
    body_html = md.render(md_text)
    HTML_PATH.write_text(HTML_TEMPLATE.replace("__BODY__", body_html), encoding="utf-8")
    print(f"Generated {HTML_PATH}")


if __name__ == "__main__":
    main()
