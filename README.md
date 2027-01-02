# pod4gov – Publii-Projekt

Statische Neuauflage von [pod4gov.de](https://pod4gov.de) („Podcasts für die Verwaltung“) mit dem Static-CMS [Publii](https://getpublii.com) und einem Theme auf Basis von [KERN-UX](https://kern-ux.de). Die Seite bietet:

1. **Startseite** mit den beiden Feeds „Podcastsammlung“ und „Podcastkuration“ (https://app.pod4gov.de/sammlung.xml und https://app.pod4gov.de/kuration.xml, per Theme-Einstellung änderbar).
2. **Seite „Podcast-Liste“**: alphabetisch sortierte Tabelle mit Name, Webseite, Feed und Kategorie (171 Einträge, Stand 02.01.2027), dazu A–Z-Register und Kategorie-Filter (kleines JavaScript, `assets/js/site.js`).

Startseite mit Hero-Bild, Feed-Karten (inkl. „URL kopieren“) und Bildband.

## Inhalt
- `themes/pod4gov-kern/` – Publii-Theme (KERN-UX, `kern.min.css` + Fira Sans; `main.css` und `style.css` sind identisch, Publii liest beide)
- `content/podcast-liste.html` – fertiger HTML-Block für die Seite „Podcast-Liste“
- `content/` – Texte für Startseite, Impressum, Datenschutz
- `data/podcasts.json` – Quelldaten; `data/build.py` erzeugt daraus `data/podcasts.csv` und `content/podcast-liste.html`

## Einrichtung
1. Publii → neue Seite, Sprache `de`, Name `pod4gov`, Beschreibung „Podcasts für die Verwaltung“.
2. Ordner `themes/pod4gov-kern` in den Publii-Ordner `Documents/Publii/themes/` kopieren und Publii neu starten; danach unter *Site settings → Current theme* auswählen.
3. Theme-Einstellungen prüfen (Texte, beide Feed-URLs, Mastodon, Ko-fi).
4. Neue Seite „Podcast-Liste“ anlegen, im Editor in die HTML-Ansicht (Quellcode) wechseln und den Inhalt von `content/podcast-liste.html` einfügen.
5. Menüs: „Hauptmenü“ mit Link auf die Podcast-Liste, „Fußmenü“ mit Impressum und Datenschutz (Texte siehe `content/`).
6. Deployment per GitHub Pages.

## Hinweise zu den Daten
- Zusammengeführt bzw. entfernt: „WirKommunalen – nachgefragt“ (3 Einträge → 1, Kategorien vereint) und der Doppeleintrag „Im Podcast suchen Suchen D64 Podcast“ (identisch mit „D64 Podcast“).
- Vier Einträge haben keinen Feed: Der Podcast zum Zensus 2022, Der Kommunen-Podcast, #TalkDahoam (Taufkirchen), Auslegungssache (c’t). 15 Einträge haben keine Webseite. In der Liste steht dann „–“.
- Bei einigen Einträgen zeigt der „Feed“-Link auf die Webseite des Podcasts statt auf eine RSS-Adresse (u. a. 17 Ohm, Happy Lehrer, Hauptsache was mit Politik, Radio Dreyeckland). Das ist so aus der Originalseite übernommen.
- Links wurden am 24.12.2026 auf Erreichbarkeit geprüft: 15 waren nicht erreichbar und wurden bewusst unverändert gelassen, 8 http-Links wurden auf https umgestellt.

## Offene Punkte
- Impressum/Datenschutz sind Platzhalter (keine Privatanschrift im öffentlichen Repo).
- Theme wurde in Publii gerendert (Vorschau ohne Fehler: Startseite, Podcast-Liste mit 105 Einträgen, Menüs). Die optische Prüfung im Browser steht noch aus.

## Verhältnis zum Projekt „pod4gov App“
Diese Seite ist die Basis für das Projekt „pod4gov App“. Die Datenhaltung ist deshalb bewusst von der Darstellung getrennt:

- **Quelle der Wahrheit:** `data/podcasts.json`. Jeder Eintrag ist eine Liste `[Name, Webseite, Feed-URL, Kategorie]`. Daraus erzeugt `data/build.py` die Tabelle `data/podcasts.csv` und den HTML-Block `content/podcast-liste.html`.
- **Ergänzende Dateien:** `data/covers.json` (Name → Cover-URL aus dem Feed) und `data/ausgeblendet.json` (Einträge mit defektem Feed, zur Nachverfolgung erhalten).
- **Für die App nutzbar:** `podcasts.json`/`podcasts.csv` für den Katalog, `covers.json` für Cover, die beiden Sammel-Feeds (Podcastsammlung, Podcastkuration) für das Abonnieren.
- **Änderungen an den Daten** immer in `data/` vornehmen und `python3 data/build.py` ausführen. Die Liste in Publii nicht von Hand pflegen, sonst weichen Seite und App-Daten auseinander.
- Die Korrekturen aus „pod4gov App: Ergebnis Schritt 1“ (24.12.2026) sind eingearbeitet, siehe oben.

## Lizenz
EUPL-1.2 (siehe `LICENSE`). Drittkomponenten: KERN-UX (EUPL-1.2), Fira Sans (SIL OFL 1.1) – kompatibel.

### Ausnahme: Pixabay-Bilder
Die Fotos in `themes/pod4gov-kern/assets/images-pixabay/` stehen **nicht** unter der EUPL-1.2, sondern unter der [Pixabay-Lizenz](https://pixabay.com/de/service/license-summary/):
- `hero-mikrofon.jpg` – Pic_Panther, Pixabay (ID 6799304)
- `rathaus-hannover.jpg` – Kookay, Pixabay (ID 4152279)

Die Pixabay-Lizenz erlaubt freie Nutzung, aber keinen Weiterverkauf unverändert und keine Aufnahme in eigene Foto-Sammlungen. Wer die Bilder nicht verwenden möchte, ersetzt sie durch eigene Dateien gleichen Namens. Logo und Icons (`assets/images/`, weitere Fassungen in `logo/`) sind eigene Arbeiten unter EUPL-1.2. Der Schriftzug in `logo/logo-hell.svg` und `logo/logo-dunkel.svg` ist in Pfade umgewandelt (Fira Sans, SIL OFL 1.1).

## Korrekturen (24.12.2026)
Aus dem Prüfbericht „pod4gov App: Ergebnis Schritt 1“ übernommen: 12 Feed-Adressen korrigiert bzw. ergänzt, „Der Podcast zum Zensus 2022“ durch „StatGespräch“ (destatis.de) ersetzt, 9 Einträge mit defektem Feed ausgeblendet (`data/ausgeblendet.json`, nicht in der Liste, aber zur Nachverfolgung erhalten).

## Kartenansicht und Cover
Die Podcast-Liste bietet neben der Tabelle eine Kartenansicht. Die Cover werden **live** vom Server des jeweiligen Podcasts geladen (Cover-URL aus dem Feed, hinterlegt in `data/covers.json`, 157 von 171 Podcasts, Stand 02.01.2027; ohne Cover erscheint ein Platzhalter mit Anfangsbuchstaben). Die Bilder liegen nicht im Repository, sie gehören den jeweiligen Podcast-Machern und stehen nicht unter der EUPL-1.2. Beim Laden der Kartenansicht werden die Bilder direkt von den Servern der Podcasts abgerufen (Bilder werden erst geladen, wenn „Karten“ gewählt wird; Referrer wird nicht übertragen). Datenschutzerklärung entsprechend ergänzen.

## Pflege der Liste per Excel
`data/podcasts.xlsx` ist die Bearbeitungsdatei (Blätter Podcasts, Ausgeblendet, Kategorien). Nach der Bearbeitung `python3 data/import_xlsx.py --build` ausführen: Das aktualisiert `podcasts.json`, `ausgeblendet.json`, `covers.json`, `podcasts.csv` und `content/podcast-liste.html`. Stand 02.01.2027: 171 Einträge (6 Einträge nach Prüfung entfernt, ausgeblendete Einträge gelöscht, 78 ergänzt).

## Datum der letzten Episode
Liste und Karten zeigen das Datum der letzten Episode. Der Browser lädt es beim Aufruf **live aus dem Feed des jeweiligen Podcasts** (nur der Anfang des Feeds, `assets/js/pod4gov.js`). Das klappt nur bei Feeds, die den Abruf aus dem Browser erlauben (CORS), etwa die Hälfte. Für alle anderen zeigt die Seite einen Grundwert aus `data/letzte-episode.json` (Stand 25.12.2026, Quelle: Feed bzw. fyyd). Grundwerte aktualisieren: `python3 data/update_episoden.py`, danach `python3 data/build.py`. Datenschutzerklärung: Beim Aufruf der Seite werden die Feeds der Podcasts direkt von deren Servern abgerufen.

Pausierte Podcasts: Liegt die letzte Episode mehr als ein Jahr zurück, erhält der Eintrag die Klasse `is-paused`. In der Tabelle wird die Zeile ausgegraut, in der Kartenansicht erscheint oben rechts am Cover eine Banderole "pausiert". Beendete Podcasts: Liegt die letzte Episode mehr als zwei Jahre zurück, kommt die Klasse `is-ended` hinzu und die Banderole zeigt "beendet". Die Prüfung läuft beim Erzeugen (`build.py`) und nach dem Live-Abruf im Browser (`pod4gov.js`).

Archivierte Podcasts: Hat ein Feed dreimal innerhalb von drei Monaten nicht funktioniert (bei schon pausierten oder beendeten Podcasts genügt einmal), zeigt die Banderole "archiviert" (Vorrang vor "beendet" und "pausiert"), und Webseite und Feed werden nicht mehr verlinkt. Die Adressen bleiben in `podcasts.json`. Funktioniert der Feed wieder, wird die Archivierung aufgehoben. Die GitHub Action `feeds-pruefen.yml` prüft alle Feeds am 1. jedes Monats (`data/check_feeds.py`, dort steht die genaue Regel) und schreibt die Ergebnisse nach `data/feed-status.json`; außerdem aktualisiert sie die Daten der letzten Episoden und `content/podcast-liste.html`. Danach muss die Liste in Publii übernommen und hochgeladen werden.

## Podcast einreichen
Der Button „Podcast einreichen“ (Startseite und Podcast-Liste, Direktlink `https://pod4gov.de/#podcast-einreichen`) öffnet ein Formular mit Webseite, RSS-Feed und E-Mail-Adresse. Es besteht aus:
- `themes/pod4gov-kern/partials/einreichen.hbs` und `assets/js/einreichen.js`: Formular (KERN-UX) und Prüfung der Schreibweise im Browser.
- `root-files/podcast-einreichen.php`: Prüfung auf dem Server und Versand per E-Mail an pod4gov@focn.de. Die Datei gehört in Publii in den Ordner `input/root-files` der Seite und wird beim Upload in das Hauptverzeichnis kopiert. Voraussetzung: PHP ab 7.4 mit curl und mbstring. Die Absenderadresse (`ABSENDER`) muss zur Domain des Webservers gehören.

Der Server prüft, ob die Webseite erreichbar ist, ob unter der Feed-Adresse ein RSS-Feed mit Folgen liegt, ob der Podcast schon in der Liste steht und ob es die Domain der E-Mail-Adresse gibt. Lässt sich eine Adresse nicht eindeutig prüfen (zum Beispiel weil sie automatische Abrufe sperrt), wird der Vorschlag mit einem Hinweis zugestellt. Gegen Missbrauch gibt es ein verstecktes Feld und höchstens 10 Anfragen je Stunde und Anschluss. Interne Netzadressen werden nicht abgerufen. In der Vorschau von Publii läuft kein PHP, dort erscheint beim Absenden eine Fehlermeldung.

## Player auf der Startseite
Unter den Feed-Karten stehen zwei Player ohne Bibliotheken: einer für die Podcastsammlung, einer für die Podcastkuration. Sie bestehen aus:
- `themes/pod4gov-kern/partials/player.hbs` und `assets/js/player.js`: Oberfläche und Bedienung. Folgenliste, Kapitel, Transkript, Beschreibung und Teilen sind anfangs zugeklappt. Startet ein Player, pausiert der andere. Hörpositionen liegen je Feed und Folge im Browser (`localStorage`, `pod4gov-player`). Links zu einer Stelle haben die Form `#sammlung-<Kennung>-<Sekunden>` bzw. `#kuration-…`. Bei Änderungen an `player.js` die Nummer `?v=` in `player.hbs` erhöhen.
- `root-files/podcast-player.php`: liest die Feeds auf dem Server, weil der Browser das nicht darf (CORS), und liefert je zehn Audiofolgen als JSON, auf Wunsch auch das Transkript. Videofolgen werden ausgelassen. Aus der Sammlung kommt je Podcast nur die neueste Folge, sonst füllt ein Sender mit vielen Folgen am Tag die Liste. Die Feeds werden 15 Minuten im temporären Verzeichnis zwischengespeichert. Ist ein Feed nicht erreichbar, gilt der letzte Stand weiter.

Die PHP-Datei gehört wie `podcast-einreichen.php` in Publii in den Ordner `input/root-files` der Seite. Voraussetzung: PHP ab 7.4 mit curl, mbstring und SimpleXML. Die Feed-Adressen stehen dort als Konstante `FEEDS` und müssen bei einem Wechsel zusätzlich zu den Theme-Einstellungen angepasst werden. In der Vorschau von Publii läuft kein PHP, dort steht statt der Folgen ein Hinweis.

Ton und Cover werden erst beim Abspielen vom Anbieter der Folge geladen. `<meta name="referrer" content="same-origin">` sorgt dafür, dass die Anbieter die Adresse der Seite nicht erfahren. Textbaustein für die Datenschutzerklärung: `content/datenschutz.md`.
