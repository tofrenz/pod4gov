#!/usr/bin/env python3
"""Erzeugt aus data/podcasts.json die CSV und den HTML-Block für die Publii-Seite
"Podcast-Liste" (content/podcast-liste.html). Lizenz: EUPL-1.2"""
import json, csv, html, re, unicodedata
from datetime import date, timedelta
from pathlib import Path

base = Path(__file__).resolve().parent
rows = json.loads((base / "podcasts.json").read_text(encoding="utf-8"))

# Duplikate zusammenführen (gleicher Titel -> Kategorien vereinen); D64-Doppeleintrag mit defektem Titel entfernen
merged = {}
for name, web, feed, cats in rows:
    if name.startswith("Im Podcast suchen Suchen"):
        continue
    e = merged.setdefault(name, {"name": name, "web": web, "feed": feed, "cats": []})
    for c in (x.strip() for x in cats.split(",")):
        if c and c not in e["cats"]:
            e["cats"].append(c)
    e["web"] = e["web"] or web
    e["feed"] = e["feed"] or feed

def key(s):
    s = s.casefold().replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss")
    s = unicodedata.normalize("NFKD", s)
    s = re.sub(r"^[^0-9a-z]+", "", s)
    return s

items = sorted(merged.values(), key=lambda e: key(e["name"]))
for e in items:
    e["cats"].sort(key=key)

with open(base / "podcasts.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f, delimiter=";")
    w.writerow(["Name", "Webseite", "Feed", "Kategorie"])
    for e in items:
        w.writerow([e["name"], e["web"], e["feed"], ", ".join(e["cats"])])

# Datum der letzten Episode: Grundwert aus data/letzte-episode.json, die Seite aktualisiert ihn live aus dem Feed des Podcasts
try:
    episodes = json.loads((base / "letzte-episode.json").read_text(encoding="utf-8"))
except FileNotFoundError:
    episodes = {}

def episode_time(e):
    d = episodes.get(e["name"], "")
    shown = "%s.%s.%s" % (d[8:10], d[5:7], d[0:4]) if d else "–"
    if archived(e):  # ohne data-feed: kein Live-Abruf mehr, die Seite lässt die Banderole unverändert
        return '<time datetime="%s">%s</time>' % (d, shown)
    return '<time data-feed="%s" datetime="%s">%s</time>' % (html.escape(e["feed"], quote=True), d, shown)

def older_than(e, days):
    d = episodes.get(e["name"], "")
    return bool(d) and date.fromisoformat(d) < date.today() - timedelta(days=days)

# Die Seite prüft beides im Browser nach dem Live-Abruf erneut (pod4gov.js)
def paused(e):
    # Pausiert: letzte Episode liegt mehr als ein Jahr zurück
    return older_than(e, 365)

def ended(e):
    # Beendet: letzte Episode liegt mehr als zwei Jahre zurück (zusätzlich zu "pausiert", ändert den Text der Banderole)
    return older_than(e, 730)

# Archiviert: Feed hat dreimal innerhalb von drei Monaten nicht funktioniert, bei pausierten und beendeten
# Podcasts sofort (data/check_feeds.py). Hat Vorrang vor
# "beendet" und "pausiert"; Webseite und Feed werden nicht mehr verlinkt, die Adressen bleiben in podcasts.json.
try:
    feed_status = json.loads((base / "feed-status.json").read_text(encoding="utf-8"))["feeds"]
except FileNotFoundError:
    feed_status = {}

def archived(e):
    s = feed_status.get(e["name"], {})
    return "archiviert" in s and s.get("feed") == e["feed"]

def status_classes(e):
    if archived(e):
        return ["is-paused", "is-archived"]
    return (["is-paused"] if paused(e) else []) + (["is-ended"] if ended(e) else [])

def ribbon(e):
    return "archiviert" if archived(e) else "beendet" if ended(e) else "pausiert"

def link(url, label):
    if not url:
        return "–"
    u = html.escape(url, quote=True)
    return f'<a href="{u}" rel="noopener">{label}</a>'

def letter(name):
    c = key(name)[:1].upper()
    return c if c.isalpha() else "#"

for e in items:
    e["letter"] = letter(e["name"])
letters = sorted({e["letter"] for e in items}, key=lambda c: ("~" if c == "#" else c))
allcats = sorted({c for e in items for c in e["cats"]}, key=key)
slug = lambda c: re.sub(r"[^a-z0-9]+", "-", key(c)).strip("-")

out = ['<div class="list-intro"><p>%d Podcasts, alphabetisch sortiert. Stand: Dezember 2026.</p></div>' % len(items),
       '<nav class="az" aria-label="Alphabetisches Register">']
alpha = [chr(c) for c in range(65, 91)] + ["#"]
for c in alpha:
    if c in letters:
        out.append('<a href="#buchstabe-%s" aria-label="Podcasts mit %s">%s</a>' % ("0-9" if c == "#" else c.lower(), c, c))
    else:
        out.append('<span aria-hidden="true">%s</span>' % c)
out.append('</nav>')
out.append('<div class="view-toggle" role="group" aria-label="Ansicht wählen"><button type="button" data-view="table" aria-pressed="true">Tabelle</button><button type="button" data-view="cards" aria-pressed="false">Karten</button></div>')
out.append('<ul class="chips" aria-label="Nach Kategorie filtern"><li><button type="button" class="chip" data-cat="alle" aria-pressed="true">Alle</button></li>')
for c in allcats:
    out.append('<li><button type="button" class="chip" data-cat="%s" aria-pressed="false">%s</button></li>' % (slug(c), html.escape(c)))
out.append('</ul>')
out += ['<div class="view view-table">', '<div class="table-wrap">', '<table class="podcast-table">',
        '<thead><tr><th scope="col">Name</th><th scope="col">Webseite</th><th scope="col">Feed</th><th scope="col">Kategorie</th><th scope="col">Letzte Episode</th></tr></thead>',
        '<tbody>']
cur = None
for e in items:
    if e["letter"] != cur:
        cur = e["letter"]
        out.append('<tr class="letter"><th colspan="5" id="buchstabe-%s" scope="colgroup">%s</th></tr>' % ("0-9" if cur == "#" else cur.lower(), "0–9" if cur == "#" else cur))
    pills = "".join('<span class="pill">%s</span>' % html.escape(c) for c in e["cats"])
    out.append('<tr%s data-cats="%s"><th scope="row">%s</th><td>%s</td><td>%s</td><td>%s</td><td class="ep">%s</td></tr>' % (
        ' class="%s"' % " ".join(status_classes(e)) if status_classes(e) else "", " ".join(slug(c) for c in e["cats"]), html.escape(e["name"]), link("" if archived(e) else e["web"], "Webseite"), link("" if archived(e) else e["feed"], "Feed"), pills, episode_time(e)))
out += ["</tbody>", "</table>", "</div>", "</div>"]

# Kartenansicht – Cover-URLs stammen aus den Feeds (data/covers.json), werden live vom Server des Podcasts geladen
covers = json.loads((base / "covers.json").read_text(encoding="utf-8"))
def cover(e):
    u = covers.get(e["name"])
    if u:
        return '<img class="card__img" src="%s" alt="" width="256" height="256" loading="lazy" decoding="async" referrerpolicy="no-referrer">' % html.escape(u, quote=True)
    ini = re.sub(r"[^0-9A-Za-zÄÖÜäöü]", "", e["name"])[:1].upper() or "#"
    return '<div class="card__img card__img--empty" aria-hidden="true">%s</div>' % html.escape(ini)

# Karten mit orangenem Rahmen (Klasse is-highlight)
HERVORGEHOBEN = {"eGovernment Podcast"}
out += ['<div class="view view-cards hidden">', '<ul class="cards">']
cur = None
for e in items:
    if e["letter"] != cur:
        cur = e["letter"]
        out.append('<li class="card-letter" id="karten-%s">%s</li>' % ("0-9" if cur == "#" else cur.lower(), "0–9" if cur == "#" else cur))
    pills = "".join('<span class="pill">%s</span>' % html.escape(c) for c in e["cats"])
    links = []
    if e["web"] and not archived(e): links.append('<a class="card__link" href="%s" rel="noopener">Webseite</a>' % html.escape(e["web"], quote=True))
    if e["feed"] and not archived(e): links.append('<a class="card__link" href="%s" rel="noopener">Feed</a>' % html.escape(e["feed"], quote=True))
    out.append('<li class="card%s" data-cats="%s">%s<span class="card__ribbon" aria-hidden="true">%s</span><div class="card__body"><h3 class="card__title">%s</h3><p class="card__pills">%s</p><p class="card__ep">Letzte Episode: %s</p><p class="card__links">%s</p></div></li>' % (
        "".join(" " + c for c in status_classes(e)) + (" is-highlight" if e["name"] in HERVORGEHOBEN else ""), " ".join(slug(c) for c in e["cats"]), cover(e), ribbon(e), html.escape(e["name"]), pills, episode_time(e), " ".join(links)))
out += ["</ul>", "</div>"]
(base.parent / "content" / "podcast-liste.html").write_text("\n".join(out) + "\n", encoding="utf-8")
print(len(items), "Einträge,", len(allcats), "Kategorien, Buchstaben:", "".join(letters))
