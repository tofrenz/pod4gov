#!/usr/bin/env python3
"""Prüft, ob die Feeds der Podcasts noch funktionieren, und führt data/feed-status.json.

Regel: Ein Podcast gilt als archiviert, wenn sein Feed dreimal innerhalb von drei Monaten nicht funktioniert hat.
- Ausnahme: Ist der Podcast schon pausiert oder beendet (letzte Episode älter als ein Jahr) und der Feed eindeutig weg
  (404, 410, Domain existiert nicht), wird er sofort archiviert. Serverfehler können vorübergehen und reichen dafür nicht.
- Als Fehlschlag zählt nur, was eindeutig ist: 404, 410, Serverfehler (5xx) oder eine nicht mehr existierende Domain.
- Gesperrte oder unklare Abrufe (403, 429, Zeitüberschreitung, Webseite statt Feed ...) heißen "unklar" und zählen nicht.
- Zwischen zwei gezählten Fehlschlägen liegen mindestens 20 Tage, ein kurzer Ausfall reicht also nicht.
- Funktioniert der Feed wieder, beginnt die Zählung neu und die Archivierung wird aufgehoben.
Die Adressen bleiben in data/podcasts.json erhalten. Danach python3 data/build.py ausführen.
Lizenz: EUPL-1.2. Aufruf: python3 data/check_feeds.py"""
import csv, json, socket, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

ANZAHL = 3          # so viele Fehlschläge ...
ZEITRAUM = 92       # ... innerhalb so vieler Tage (drei Monate)
PAUSIERT = 365      # Tage ohne neue Episode, ab denen ein Podcast pausiert ist (wie in build.py)
MINDESTABSTAND = 20 # Tage zwischen zwei gezählten Fehlschlägen

base = Path(__file__).resolve().parent
target = base / "feed-status.json"

def probe(url):
    """Ein Abruf: (Status, Grund), Status ist ok, fehler oder unklar."""
    req = urllib.request.Request(url, headers={"User-Agent": "pod4gov-update/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            head = r.read(200_000).lower()
        if b"<rss" in head or b"<feed" in head or b"<rdf:rdf" in head:
            return "ok", ""
        return "unklar", "Antwort ist kein Feed"
    except urllib.error.HTTPError as ex:
        if ex.code in (404, 410) or ex.code >= 500:
            return "fehler", "HTTP %d" % ex.code
        return "unklar", "HTTP %d" % ex.code
    except urllib.error.URLError as ex:
        if isinstance(ex.reason, socket.gaierror) and ex.reason.errno in (socket.EAI_NONAME, getattr(socket, "EAI_NODATA", -5)):
            return "fehler", "Domain existiert nicht"
        return "unklar", str(ex.reason)
    except Exception as ex:
        return "unklar", type(ex).__name__

def check(url, versuche=3, pause=20):
    for i in range(versuche):
        status, grund = probe(url)
        if status == "ok":
            break
        if i < versuche - 1:
            time.sleep(pause)
    return status, grund

def fortschreiben(alt, url, status, grund, heute, letzte=""):
    """Neuer Eintrag eines Feeds aus dem bisherigen Eintrag und dem heutigen Ergebnis."""
    if not alt or alt.get("feed") != url:
        alt = {}
    neu = {"feed": url, "status": status}
    if status == "ok":
        return neu
    neu["grund"] = grund
    fehler = list(alt.get("fehler", []))
    if status == "fehler" and (not fehler or (heute - date.fromisoformat(fehler[-1]["datum"])).days >= MINDESTABSTAND):
        fehler.append({"datum": heute.isoformat(), "grund": grund})
    archiviert = alt.get("archiviert")
    if not archiviert:
        fehler = [f for f in fehler if (heute - date.fromisoformat(f["datum"])).days <= ZEITRAUM]
        pausiert = bool(letzte) and (heute - date.fromisoformat(letzte)).days > PAUSIERT
        weg = status == "fehler" and not grund.startswith("HTTP 5")
        if len(fehler) >= ANZAHL or (pausiert and weg):
            archiviert = heute.isoformat()
    if fehler:
        neu["fehler"] = fehler
    if archiviert:
        neu["archiviert"] = archiviert
    return neu

def main():
    alt = json.loads(target.read_text(encoding="utf-8"))["feeds"] if target.exists() else {}
    rows = [r for r in list(csv.reader((base / "podcasts.csv").open(encoding="utf-8"), delimiter=";"))[1:] if r[2]]
    with ThreadPoolExecutor(8) as ex:
        ergebnis = list(ex.map(lambda r: check(r[2]), rows))
    if sum(s != "ok" for s, _ in ergebnis) > len(rows) / 3:
        sys.exit("Mehr als ein Drittel der Feeds nicht erreichbar: vermutlich ein Problem der Prüfung, nichts gespeichert.")
    heute = date.today()
    episoden = json.loads((base / "letzte-episode.json").read_text(encoding="utf-8"))
    feeds = {r[0]: fortschreiben(alt.get(r[0]), r[2], s, g, heute, episoden.get(r[0], "")) for r, (s, g) in zip(rows, ergebnis)}
    target.write_text(json.dumps({"letzte_pruefung": heute.isoformat(), "feeds": feeds}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("%d Feeds geprüft, %d ok" % (len(feeds), sum(f["status"] == "ok" for f in feeds.values())))
    for name, f in feeds.items():
        if f["status"] != "ok":
            print("- %s: %s (%s), gezählte Fehlschläge: %d%s" % (name, f["status"], f["grund"], len(f.get("fehler", [])), ", archiviert" if "archiviert" in f else ""))
        elif "archiviert" in alt.get(name, {}):
            print("- %s: funktioniert wieder, nicht mehr archiviert" % name)

if __name__ == "__main__":
    main()
