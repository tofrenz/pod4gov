#!/usr/bin/env python3
"""Aktualisiert data/letzte-episode.json (Grundwert für das Datum der letzten Episode) direkt aus den Feeds.
Die Seite selbst lädt das Datum live aus dem Feed; dieser Grundwert wird angezeigt, bis das möglich ist
(und für Feeds, die den Abruf aus dem Browser nicht erlauben). Danach python3 data/build.py ausführen.
Lizenz: EUPL-1.2. Aufruf: python3 data/update_episoden.py"""
import csv, json, re, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from email.utils import parsedate_to_datetime
from pathlib import Path

base = Path(__file__).resolve().parent
target = base / "letzte-episode.json"
old = json.loads(target.read_text(encoding="utf-8")) if target.exists() else {}
rows = list(csv.reader((base / "podcasts.csv").open(encoding="utf-8"), delimiter=";"))[1:]

def latest(url):
    req = urllib.request.Request(url, headers={"User-Agent": "pod4gov-update/1.0"})
    text = urllib.request.urlopen(req, timeout=30).read(30_000_000).decode("utf-8", "replace")
    first = re.search(r"<(item|entry)[\s>]", text)
    text = text[first.start():] if first else text
    dates = []
    for m in re.finditer(r"<pubDate>([^<]+)</pubDate>|<(?:published|updated)>([^<]+)</(?:published|updated)>", text):
        raw = (m.group(1) or m.group(2)).strip()
        try:
            d = parsedate_to_datetime(raw) if m.group(1) else datetime.fromisoformat(raw.replace("Z", "+00:00"))
            dates.append(d)
        except Exception:
            pass
    return max(dates).date().isoformat() if dates else None

def work(r):
    try:
        return r[0], latest(r[2])
    except Exception as ex:
        return r[0], None

new = dict(old)
with ThreadPoolExecutor(8) as ex:
    for name, d in ex.map(work, rows):
        if d:
            new[name] = d
        elif name not in new:
            print("kein Datum:", name)
names = {r[0] for r in rows}
new = {k: v for k, v in new.items() if k in names}
target.write_text(json.dumps(new, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(len(new), "von", len(rows), "Podcasts mit Datum")
