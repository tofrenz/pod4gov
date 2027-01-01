<?php
/* pod4gov – liefert den beiden Playern auf der Startseite die neuesten Audiofolgen aus Sammlung und Kuration.
   podcast-player.php?feed=sammlung|kuration           neueste Folgen als JSON
   …&folge=<Kennung>                                   zusätzlich diese Folge, auch wenn sie älter ist (für geteilte Links)
   …&transkript=<Kennung>                              Transkript dieser Folge (WebVTT)
   Der Browser darf die Feeds nicht direkt lesen (CORS), deshalb dieser Zwischenschritt. Es werden keine Daten über
   Besucher gespeichert, nur die aufbereiteten Feeds im temporären Verzeichnis. Lizenz: EUPL-1.2 */
declare(strict_types=1);
namespace Pod4gov\Player;

const FEEDS = [
    'sammlung' => 'https://app.pod4gov.de/sammlung.xml',
    'kuration' => 'https://app.pod4gov.de/kuration.xml',
];
const ANZAHL = 10;                 // so viele Folgen zeigt ein Player
const JE_PODCAST = ['sammlung' => 1, 'kuration' => ANZAHL]; // sonst füllt ein Sender mit vielen Folgen am Tag die ganze Liste
const FRISCH = 900;                // Sekunden, bis ein Feed neu geladen wird
const WIEDERHOLEN = 120;           // Sekunden Pause nach einem fehlgeschlagenen Abruf
const TRANSKRIPT_FRISCH = 86400;
const MAX_FEED = 30000000;         // Bytes
const MAX_TRANSKRIPT = 3000000;
const USER_AGENT = 'pod4gov-player/1.0 (+https://pod4gov.de)';
const NS_ITUNES = 'http://www.itunes.com/dtds/podcast-1.0.dtd';
const NS_CONTENT = 'http://purl.org/rss/1.0/modules/content/';
const NS_PODCAST = 'https://podcastindex.org/namespace/1.0';
const NS_KAPITEL = 'http://podlove.org/simple-chapters';

function fehler(int $code, string $meldung): void
{
    http_response_code($code);
    header('Cache-Control: no-store');
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['meldung' => $meldung], JSON_UNESCAPED_UNICODE);
    exit;
}

/** Nur Internetadressen mit http(s), sonst leer (schützt vor javascript: und Ähnlichem aus fremden Feeds). */
function webadresse(string $url): string
{
    $url = trim($url);
    return preg_match('~^https?://[^\s<>"]+$~i', $url) ? $url : '';
}

/** Erste öffentliche IP-Adresse eines Servers; null, wenn es keine gibt oder eine davon intern ist. */
function oeffentliche_ip(string $host): ?string
{
    $ips = gethostbynamel($host) ?: [];
    foreach ($ips as $ip) {
        if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)
            || preg_match('/^(?:100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|(?:22[4-9]|23\d)\.)/', $ip)) {
            return null;
        }
    }
    return $ips[0] ?? null;
}

/** Ruft eine Adresse ab; null bei Fehlern. $fremd: Adresse stammt aus einem fremden Feed, interne Server sind dann tabu. */
function abrufen(string $url, int $max, bool $fremd): ?string
{
    for ($i = 0; $i < 5; $i++) {
        $teile = parse_url($url) ?: [];
        $schema = strtolower($teile['scheme'] ?? '');
        $host = $teile['host'] ?? '';
        $port = $teile['port'] ?? ($schema === 'https' ? 443 : 80);
        if (!in_array($schema, ['http', 'https'], true) || $host === '' || !in_array($port, [80, 443], true)) {
            return null;
        }
        $text = '';
        $c = curl_init();
        curl_setopt_array($c, [
            CURLOPT_URL => $url,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_ENCODING => '',
            CURLOPT_USERAGENT => USER_AGENT,
            CURLOPT_WRITEFUNCTION => static function ($c, string $teil) use (&$text, $max): int {
                $text .= $teil;
                return strlen($text) > $max ? 0 : strlen($teil);
            },
        ]);
        if ($fremd) {
            $ip = oeffentliche_ip($host);
            if ($ip === null) {
                return null;
            }
            curl_setopt($c, CURLOPT_RESOLVE, ["$host:$port:$ip"]);
        }
        $ok = curl_exec($c);
        $code = (int) curl_getinfo($c, CURLINFO_RESPONSE_CODE);
        $ziel = (string) curl_getinfo($c, CURLINFO_REDIRECT_URL);
        if ($code >= 300 && $code < 400 && $ziel !== '') {
            $url = $ziel;
            continue;
        }
        return $ok && $code === 200 ? $text : null;
    }
    return null;
}

/** Liest aus dem Zwischenspeicher oder holt neu. Klappt das nicht, gilt der alte Stand weiter. */
function gespeichert(string $name, int $frisch, callable $holen): ?string
{
    $datei = sys_get_temp_dir() . '/pod4gov-player-' . md5(__DIR__) . '-' . $name;
    clearstatcache();
    $alt = @filemtime($datei);
    if ($alt && $alt > time() - $frisch) {
        return (string) file_get_contents($datei) ?: null;
    }
    $sperre = @fopen($datei . '.sperre', 'c');
    if ($sperre && !flock($sperre, $alt ? LOCK_EX | LOCK_NB : LOCK_EX)) {
        return (string) file_get_contents($datei) ?: null; // ein anderer Aufruf lädt gerade, so lange den alten Stand zeigen
    }
    clearstatcache();
    $neu = @filemtime($datei);
    if ($neu && $neu > time() - $frisch) {
        return (string) file_get_contents($datei) ?: null;
    }
    $inhalt = $holen();
    if ($inhalt === null) {
        $inhalt = $neu ? (string) file_get_contents($datei) : '';
        @file_put_contents($datei, $inhalt);
        @touch($datei, time() - $frisch + WIEDERHOLEN);
    } else {
        $tmp = $datei . '.' . getmypid();
        if (@file_put_contents($tmp, $inhalt) === strlen($inhalt)) {
            @rename($tmp, $datei);
        }
    }
    return $inhalt !== '' ? $inhalt : null;
}

function sekunden(string $zeit): int
{
    $summe = 0.0;
    foreach (explode(':', trim($zeit)) as $teil) {
        $summe = $summe * 60 + (float) $teil;
    }
    return (int) $summe;
}

function klartext(string $html): string
{
    $text = preg_replace('~<(?:br|/p|/li|/h\d|/div)\b[^>]*>~i', "\n", $html);
    $text = html_entity_decode(strip_tags((string) $text), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $text = preg_replace(['/[^\S\n]+/u', '/ *\n */', '/\n{3,}/'], [' ', "\n", "\n\n"], $text);
    return mb_substr(trim((string) $text), 0, 4000);
}

/** Alle Audiofolgen eines Feeds, neueste zuerst. */
function folgen(string $xml): ?array
{
    libxml_use_internal_errors(true);
    $rss = simplexml_load_string($xml, \SimpleXMLElement::class, LIBXML_NONET);
    if (!$rss || !isset($rss->channel->item)) {
        return null;
    }
    $alle = [];
    foreach ($rss->channel->item as $item) {
        $audio = webadresse((string) $item->enclosure['url']);
        if ($audio === '' || strpos((string) $item->enclosure['type'], 'audio/') !== 0) {
            continue; // Videos würde der Player nur als Ton abspielen und dafür sehr große Dateien laden
        }
        $itunes = $item->children(NS_ITUNES);
        $titel = klartext((string) $item->title);
        // Die Feeds stellen den Namen des Podcasts vor den Titel: „Podcast: Folge“
        $podcast = klartext((string) $item->source);
        if ($podcast !== '' && strpos($titel, $podcast . ': ') === 0) {
            $titel = substr($titel, strlen($podcast) + 2);
        } elseif ($podcast === '' && strpos($titel, ': ') !== false) {
            [$podcast, $titel] = explode(': ', $titel, 2);
        }
        $kapitel = [];
        foreach ($item->children(NS_KAPITEL)->chapters->chapter ?? [] as $k) {
            $a = $k->attributes();
            $kapitel[] = ['start' => sekunden((string) $a['start']), 'titel' => klartext((string) $a['title'])];
        }
        $transkript = '';
        foreach ($item->children(NS_PODCAST)->transcript as $t) {
            if ((string) $t->attributes()['type'] === 'text/vtt') {
                $transkript = webadresse((string) $t->attributes()['url']);
                break;
            }
        }
        $cover = $itunes->image ? webadresse((string) $itunes->image->attributes()['href']) : '';
        $alle[] = [
            'id' => substr(sha1((string) $item->guid ?: $audio), 0, 12),
            'podcast' => $podcast,
            'titel' => $titel,
            'zeit' => (int) strtotime((string) $item->pubDate),
            'dauer' => sekunden((string) $itunes->duration),
            'audio' => $audio,
            'cover' => $cover,
            'link' => webadresse((string) $item->link),
            'text' => klartext((string) $item->children(NS_CONTENT)->encoded ?: (string) $item->description),
            'kapitel' => $kapitel,
            'transkript' => $transkript,
        ];
    }
    usort($alle, static fn(array $a, array $b): int => $b['zeit'] <=> $a['zeit']);
    return $alle ?: null;
}

/* ---------- Ablauf ---------- */
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex');
$eingabe = static fn(string $n): string => is_string($_GET[$n] ?? null) ? $_GET[$n] : '';
$feed = $eingabe('feed');
if (!isset(FEEDS[$feed])) {
    fehler(400, 'Diesen Feed gibt es nicht.');
}
$json = gespeichert($feed . '.json', FRISCH, static function () use ($feed): ?string {
    $xml = abrufen(FEEDS[$feed], MAX_FEED, false);
    $alle = $xml === null ? null : folgen($xml);
    return $alle === null ? null : (json_encode($alle, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE) ?: null);
});
if ($json === null) {
    fehler(503, 'Der Feed ist gerade nicht erreichbar.');
}
$alle = json_decode($json, true);
$suchen = static function (string $id) use ($alle): ?array {
    foreach ($alle as $f) {
        if ($f['id'] === $id) {
            return $f;
        }
    }
    return null;
};

if ($eingabe('transkript') !== '') {
    $folge = $suchen($eingabe('transkript'));
    if (!$folge || $folge['transkript'] === '') {
        fehler(404, 'Zu dieser Folge gibt es kein Transkript.');
    }
    $text = gespeichert($folge['id'] . '.vtt', TRANSKRIPT_FRISCH, static function () use ($folge): ?string {
        $vtt = abrufen($folge['transkript'], MAX_TRANSKRIPT, true);
        return $vtt !== null && strpos(ltrim($vtt, "\xEF\xBB\xBF \r\n"), 'WEBVTT') === 0 ? $vtt : null;
    });
    if ($text === null) {
        fehler(502, 'Das Transkript ist gerade nicht erreichbar.');
    }
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: max-age=3600');
    echo $text;
    exit;
}

$auswahl = $je = [];
foreach ($alle as $f) {
    $je[$f['podcast']] = ($je[$f['podcast']] ?? 0) + 1;
    if ($je[$f['podcast']] <= JE_PODCAST[$feed]) {
        $auswahl[] = $f;
    }
    if (count($auswahl) === ANZAHL) {
        break;
    }
}
$gesucht = $eingabe('folge');
if ($gesucht !== '' && !in_array($gesucht, array_column($auswahl, 'id'), true) && ($alt = $suchen($gesucht))) {
    $auswahl[] = $alt;
}
foreach ($auswahl as &$f) {
    $f['transkript'] = $f['transkript'] !== ''; // die Adresse braucht nur der Server
}
unset($f);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: max-age=300');
echo json_encode(['folgen' => $auswahl], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
