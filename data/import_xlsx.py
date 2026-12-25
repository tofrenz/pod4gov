#!/usr/bin/env python3
"""Liest data/podcasts.xlsx ein und aktualisiert podcasts.json, ausgeblendet.json und covers.json.
Danach data/build.py ausführen (oder mit --build gleich mitlaufen lassen). Lizenz: EUPL-1.2
Aufruf: python3 data/import_xlsx.py [datei.xlsx] [--build]"""
import json, sys, subprocess
from pathlib import Path
from openpyxl import load_workbook

base = Path(__file__).resolve().parent
args = [a for a in sys.argv[1:] if not a.startswith("--")]
xlsx = Path(args[0]) if args else base / "podcasts.xlsx"
wb = load_workbook(xlsx, data_only=True)
s = lambda v: ("" if v is None else str(v)).strip()

keep, hidden, covers = [], [], {}
for r in wb["Podcasts"].iter_rows(min_row=2, values_only=True):
    nr, name, web, feed, cat, cover, status, note = (list(r) + [None] * 8)[:8]
    name = s(name)
    if not name:
        continue
    status = s(status).casefold()
    if status == "löschen":
        continue
    entry = [name, s(web), s(feed), s(cat)]
    (hidden if status == "ausblenden" else keep).append(entry)
    if s(cover) and status != "ausblenden":
        covers[name] = s(cover)

for r in wb["Ausgeblendet"].iter_rows(min_row=2, values_only=True):
    name, web, feed, cat, back = (list(r) + [None] * 5)[:5]
    if not s(name):
        continue
    entry = [s(name), s(web), s(feed), s(cat)]
    (keep if s(back).casefold() == "ja" else hidden).append(entry)

(base / "podcasts.json").write_text(json.dumps(keep, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
(base / "ausgeblendet.json").write_text(json.dumps(hidden, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
(base / "covers.json").write_text(json.dumps(covers, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(f"{len(keep)} Einträge, {len(hidden)} ausgeblendet, {len(covers)} Cover")
if "--build" in sys.argv:
    subprocess.run([sys.executable, str(base / "build.py")], check=True)
