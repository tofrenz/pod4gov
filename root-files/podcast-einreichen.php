<?php
/* pod4gov – nimmt das Formular „Podcast einreichen“ entgegen, prüft die Angaben und schickt sie per E-Mail.
   Es wird nichts dauerhaft gespeichert. Gegen Missbrauch zählt ein Zähler im temporären Verzeichnis die Anfragen
   je Anschluss (nur als Prüfsumme, höchstens eine Stunde). Lizenz: EUPL-1.2 */
declare(strict_types=1);
namespace Pod4gov;

const EMPFAENGER = 'pod4gov@focn.de';
const ABSENDER = 'formular@pod4gov.de';   // muss zur Domain des Webservers gehören
const MAX_JE_ANSCHLUSS = 10;              // Anfragen je Stunde
const MAX_GESAMT = 60;
const MAX_BYTES = 2000000;                // so viel wird höchstens von einer Adresse gelesen
const USER_AGENT = 'pod4gov-einreichen/1.0 (+https://pod4gov.de)';

function antwort(int $code, array $daten): void
{
    http_response_code($code);
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    if (strpos($_SERVER['HTTP_ACCEPT'] ?? '', 'application/json') !== false) {
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($daten, JSON_UNESCAPED_UNICODE);
    } else {
        header('Content-Type: text/html; charset=utf-8');
        $h = static fn(string $s): string => htmlspecialchars($s, ENT_QUOTES, 'UTF-8');
        echo '<!DOCTYPE html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            . '<meta name="robots" content="noindex"><title>Podcast einreichen – pod4gov</title><h1>Podcast einreichen</h1><p>' . $h($daten['meldung']) . '</p>';
        if (!empty($daten['fehler'])) {
            echo '<ul><li>' . implode('</li><li>', array_map($h, array_values($daten['fehler']))) . '</li></ul>';
        }
        echo '<p><a href="./">Zurück zu pod4gov</a></p></html>';
    }
    exit;
}

function eingabe(string $feld): string
{
    $wert = $_POST[$feld] ?? '';
    return is_string($wert) ? trim($wert) : '';
}

function ascii_domain(string $host): string
{
    if (function_exists('idn_to_ascii') && preg_match('/[^\x00-\x7F]/', $host)) {
        $host = (string) idn_to_ascii($host, IDNA_DEFAULT, INTL_IDNA_VARIANT_UTS46);
    }
    return strtolower(rtrim($host, '.'));
}

function domain_ok(string $host): bool
{
    return strlen($host) <= 253 && preg_match('/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/', $host) === 1;
}

/** Zerlegt eine Internetadresse; null, wenn sie nicht plausibel ist. */
function adresse(string $url): ?array
{
    if ($url === '' || strlen($url) > 500 || preg_match('/[\s\x00-\x1F\x7F<>"\\\\^`{|}]/', $url)) {
        return null;
    }
    $t = parse_url($url);
    if (!$t || !in_array(strtolower($t['scheme'] ?? ''), ['http', 'https'], true) || isset($t['user']) || isset($t['pass'])) {
        return null;
    }
    $schema = strtolower($t['scheme']);
    $host = ascii_domain($t['host'] ?? '');
    $port = $t['port'] ?? ($schema === 'https' ? 443 : 80);
    if (!domain_ok($host) || !in_array($port, [80, 443], true)) {
        return null;
    }
    $rest = ($t['path'] ?? '/') . (isset($t['query']) ? '?' . $t['query'] : '');
    $rest = preg_replace_callback('/[^\x21-\x7E]/', static fn(array $m): string => rawurlencode($m[0]), $rest);
    $standard = $port === ($schema === 'https' ? 443 : 80);
    return ['host' => $host, 'port' => $port, 'rest' => $rest, 'url' => $schema . '://' . $host . ($standard ? '' : ':' . $port) . $rest];
}

/** Öffentliche IP-Adresse eines Servers. Interne Adressen sind nicht erlaubt, damit niemand über das Formular interne Dienste abruft. */
function oeffentliche_ip(string $host): ?string
{
    $ips = gethostbynamel($host) ?: [];
    if (!$ips) {
        $ips = array_column(@dns_get_record($host, DNS_AAAA) ?: [], 'ipv6');
    }
    foreach ($ips as $ip) {
        // auch IPv4-Adressen, die in IPv6 verpackt sind (::ffff:…, 64:ff9b::…, 2002::…), ablehnen
        if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)
            || preg_match('/^(?:::|64:ff9b:|2002:|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|(?:22[4-9]|23\d)\.|ff)/i', $ip)) {
            return null;
        }
    }
    return $ips[0] ?? null;
}

/** Ruft eine Adresse ab: ['status' => 'ok'|'fehlt'|'unklar'|'verboten', 'text' => …] */
function abrufen(string $url): array
{
    for ($i = 0; $i < 5; $i++) {
        $a = adresse($url);
        if (!$a) {
            return ['status' => 'verboten', 'text' => ''];
        }
        $ip = oeffentliche_ip($a['host']);
        if ($ip === null) {
            return ['status' => gethostbynamel($a['host']) ? 'verboten' : 'fehlt', 'text' => ''];
        }
        $text = '';
        $c = curl_init();
        curl_setopt_array($c, [
            CURLOPT_URL => $a['url'],
            CURLOPT_RESOLVE => [$a['host'] . ':' . $a['port'] . ':' . (strpos($ip, ':') !== false ? "[$ip]" : $ip)],
            CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_ENCODING => '',
            CURLOPT_USERAGENT => USER_AGENT,
            CURLOPT_WRITEFUNCTION => static function ($c, string $teil) use (&$text): int {
                $text .= $teil;
                return strlen($text) > MAX_BYTES ? 0 : strlen($teil);
            },
        ]);
        curl_exec($c);
        $code = (int) curl_getinfo($c, CURLINFO_RESPONSE_CODE);
        $ziel = (string) curl_getinfo($c, CURLINFO_REDIRECT_URL);
        if ($code >= 300 && $code < 400 && $ziel !== '') {
            $url = $ziel;
            continue;
        }
        if ($code === 404 || $code === 410) {
            return ['status' => 'fehlt', 'text' => ''];
        }
        return ['status' => $code >= 200 && $code < 300 ? 'ok' : 'unklar', 'text' => $text];
    }
    return ['status' => 'unklar', 'text' => ''];
}

/** Zählt Anfragen der letzten Stunde; false, wenn es zu viele sind. */
function erlaubt(string $anschluss): bool
{
    $datei = sys_get_temp_dir() . '/pod4gov-einreichen-' . md5(__DIR__) . '.json';
    $f = @fopen($datei, 'c+');
    if (!$f || !flock($f, LOCK_EX)) {
        return true;
    }
    $jetzt = time();
    $alle = json_decode((string) stream_get_contents($f), true) ?: [];
    $alle = array_values(array_filter($alle, static fn($e): bool => is_array($e) && $e[0] > $jetzt - 3600));
    $wer = substr(hash('sha256', $anschluss . date('Y-m-d') . __DIR__), 0, 16);
    $eigene = count(array_filter($alle, static fn(array $e): bool => $e[1] === $wer));
    $ok = $eigene < MAX_JE_ANSCHLUSS && count($alle) < MAX_GESAMT;
    if ($ok) {
        $alle[] = [$jetzt, $wer];
    }
    ftruncate($f, 0);
    rewind($f);
    fwrite($f, (string) json_encode($alle));
    fclose($f);
    return $ok;
}

function vergleichbar(string $url): string
{
    return rtrim((string) preg_replace('~^https?://(?:www\.)?~i', '', html_entity_decode($url, ENT_QUOTES, 'UTF-8')), '/');
}

function schon_gelistet(string $feed): bool
{
    $liste = @file_get_contents(__DIR__ . '/podcast-liste.html');
    if (!$liste || !preg_match_all('/data-feed="?([^"\s>]+)/', $liste, $m)) {
        return false;
    }
    return in_array(strtolower(vergleichbar($feed)), array_map(static fn(string $u): string => strtolower(vergleichbar($u)), $m[1]), true);
}

/* ---------- Ablauf ---------- */
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    antwort(405, ['ok' => false, 'meldung' => 'Bitte das Formular auf pod4gov.de verwenden.']);
}
$herkunft = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($herkunft !== '') {
    $h = parse_url($herkunft);
    $hier = strtolower(($h['host'] ?? '') . (isset($h['port']) ? ':' . $h['port'] : ''));
    if ($hier !== strtolower($_SERVER['HTTP_HOST'] ?? '')) {
        antwort(403, ['ok' => false, 'meldung' => 'Bitte das Formular auf pod4gov.de verwenden.']);
    }
}
$danke = 'Danke! Der Vorschlag ist angekommen und wird geprüft.';
if (eingabe('nachricht') !== '') { // für Menschen unsichtbares Feld, füllen nur automatische Programme aus
    antwort(200, ['ok' => true, 'meldung' => $danke]);
}

$fehler = [];
$web = adresse(eingabe('webseite'));
$feed = adresse(eingabe('feed'));
$email = eingabe('email');
if (!$web) {
    $fehler['webseite'] = 'Bitte eine vollständige Webadresse angeben, zum Beispiel https://beispiel.de/podcast.';
}
if (!$feed) {
    $fehler['feed'] = 'Bitte eine vollständige Feed-Adresse angeben, zum Beispiel https://beispiel.de/feed.xml.';
} elseif (preg_match('/(?:^|\.)(?:open\.spotify\.com|podcasts\.apple\.com|itunes\.apple\.com|youtube\.com|youtu\.be|deezer\.com|music\.amazon\.[a-z.]+)$/', $feed['host'])
    && strpos($feed['rest'], '/feeds/') !== 0) {
    $fehler['feed'] = 'Das ist die Seite einer Podcast-Plattform. Bitte die Adresse des RSS-Feeds angeben.';
} elseif ($web && vergleichbar($web['url']) === vergleichbar($feed['url'])) {
    $fehler['feed'] = 'Webseite und RSS-Feed haben dieselbe Adresse. Bitte die Adresse des RSS-Feeds angeben.';
} elseif (schon_gelistet($feed['url'])) {
    $fehler['feed'] = 'Dieser Podcast steht schon in der Liste.';
}
$at = strrpos($email, '@');
$email_domain = $at === false ? '' : ascii_domain(substr($email, $at + 1));
$email = $at === false ? $email : substr($email, 0, $at) . '@' . $email_domain;
if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL) || !domain_ok($email_domain)) {
    $fehler['email'] = 'Bitte eine gültige E-Mail-Adresse angeben, zum Beispiel name@beispiel.de.';
}
$pruefen = 'Bitte die markierten Angaben prüfen.';
if ($fehler) {
    antwort(422, ['ok' => false, 'meldung' => $pruefen, 'fehler' => $fehler]);
}
if (!erlaubt($_SERVER['REMOTE_ADDR'] ?? '')) {
    antwort(429, ['ok' => false, 'meldung' => 'Es gab gerade zu viele Einreichungen. Bitte in einer Stunde noch einmal versuchen.']);
}

// Gibt es das alles wirklich?
$hinweise = [];
if (!checkdnsrr($email_domain . '.', 'MX') && !checkdnsrr($email_domain . '.', 'A') && !checkdnsrr($email_domain . '.', 'AAAA')) {
    $fehler['email'] = 'Die Domain dieser E-Mail-Adresse gibt es nicht. Bitte die Schreibweise prüfen.';
}
$antwort_web = abrufen($web['url']);
if ($antwort_web['status'] === 'fehlt' || $antwort_web['status'] === 'verboten') {
    $fehler['webseite'] = 'Unter dieser Adresse ist keine Webseite erreichbar. Bitte die Schreibweise prüfen.';
} elseif ($antwort_web['status'] === 'unklar') {
    $hinweise[] = 'Die Webseite ließ sich nicht automatisch prüfen.';
}
$titel = '';
$antwort_feed = abrufen($feed['url']);
if ($antwort_feed['status'] === 'fehlt' || $antwort_feed['status'] === 'verboten') {
    $fehler['feed'] = 'Unter dieser Adresse ist kein Feed erreichbar. Bitte die Schreibweise prüfen.';
} elseif ($antwort_feed['status'] === 'unklar') {
    $hinweise[] = 'Der Feed ließ sich nicht automatisch prüfen.';
} else {
    $text = $antwort_feed['text'];
    if (!preg_match('/<(?:rss|feed)[\s>]/i', $text)) {
        $fehler['feed'] = 'Unter dieser Adresse liegt kein RSS-Feed. Bitte die Adresse des RSS-Feeds angeben.';
    } elseif (!preg_match('/<enclosure\s|<link[^>]+rel=["\']enclosure["\']/i', $text)) {
        $fehler['feed'] = 'Dieser Feed enthält keine Podcast-Folgen.';
    } elseif (preg_match('/<title[^>]*>\s*(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?\s*<\/title>/si', $text, $m)) {
        $titel = html_entity_decode(strip_tags($m[1]), ENT_QUOTES | ENT_XML1, 'UTF-8');
        $titel = mb_substr(trim((string) preg_replace('/[\s\x00-\x1F]+/', ' ', mb_scrub($titel, 'UTF-8'))), 0, 200);
    }
}
if ($fehler) {
    antwort(422, ['ok' => false, 'meldung' => $pruefen, 'fehler' => $fehler]);
}

$text = "Über das Formular auf pod4gov.de wurde ein Podcast vorgeschlagen.\n\n"
    . 'Podcast (Titel im Feed): ' . ($titel !== '' ? $titel : 'nicht ermittelt') . "\n"
    . 'Webseite: ' . $web['url'] . "\n"
    . 'RSS-Feed: ' . $feed['url'] . "\n"
    . 'E-Mail:   ' . $email . "\n"
    . ($hinweise ? "\nHinweis: " . implode(' ', $hinweise) . "\n" : '')
    . "\nEine Antwort auf diese E-Mail geht an die einreichende Person.\n";
$gesendet = mail(
    EMPFAENGER,
    mb_encode_mimeheader('pod4gov: neuer Podcast-Vorschlag', 'UTF-8', 'B'),
    chunk_split(base64_encode($text)),
    ['From' => 'pod4gov-Formular <' . ABSENDER . '>', 'Reply-To' => $email, 'MIME-Version' => '1.0',
        'Content-Type' => 'text/plain; charset=utf-8', 'Content-Transfer-Encoding' => 'base64'],
    '-f' . ABSENDER
);
if (!$gesendet) {
    antwort(500, ['ok' => false, 'meldung' => 'Der Vorschlag konnte nicht verschickt werden. Bitte per E-Mail an ' . EMPFAENGER . ' schicken.']);
}
antwort(200, ['ok' => true, 'meldung' => $danke, 'titel' => $titel]);
