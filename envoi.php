<?php
// Sends the contact and guest book forms to the family by e-mail.
// Called by assets/site.js (JSON answer) or by the browser itself when JavaScript is off (HTML answer).
// Needs PHP 7.4 or later. OVH only sends mail whose From domain is attached to the hosting plan.
//
// Abuse protection: fixed recipient and no copy to the visitor (cannot relay spam), hidden field,
// same-site check, link limit, strict validation, hourly limits. No visitor text goes into the
// headers, except a validated Reply-To address.
declare(strict_types=1);

const RECIPIENT = 'vs.gatefait' . '@' . 'gmail.com'; // split to hide it from address harvesters
const SENDER = 'Site Ferme Basso <site@gite-ferme-pyrenees.com>';
const PHONE = '06 77 75 33 34';
const MAX_PER_VISITOR = 3; // messages per hour from one connection
const MAX_TOTAL = 10;      // messages per hour for the whole site: the lowest OVH mail() quota
const MAX_LINKS = 2;
const GITES = ['Gîte 1', 'Gîte 2', 'Gîte 3', 'Gîte 4', 'Gîte 5'];

ini_set('display_errors', '0'); // a PHP warning would break the JSON answer
mb_internal_encoding('UTF-8');

// Answers and stops. French messages are translated by site.js (assets/i18n.js).
function answer(int $status, string $message): void
{
    http_response_code($status);
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header('X-Robots-Tag: noindex, nofollow');
    if (strpos($_SERVER['HTTP_ACCEPT'] ?? '', 'application/json') !== false) {
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => $status === 200, 'message' => $message], JSON_UNESCAPED_UNICODE);
    } else {
        header('Content-Type: text/html; charset=utf-8');
        echo '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
            . '<title>Ferme Basso</title><p>' . htmlspecialchars($message) . '</p><p><a href="index.html">Retour au site</a></p></html>';
    }
    exit;
}

function refuse_form(): void
{
    answer(422, 'Le formulaire est incomplet ou mal rempli. Vérifiez-le, ou appelez le ' . PHONE . '.');
}

// Reads a text field. Control characters are removed; line breaks survive only in the message.
function field(string $name, int $max, bool $multiline = false): string
{
    $value = $_POST[$name] ?? '';
    if (!is_string($value) || !mb_check_encoding($value, 'UTF-8')) {
        refuse_form();
    }
    $value = str_replace(["\r\n", "\r"], "\n", $value);
    $value = trim(preg_replace($multiline ? '/[^\P{Cc}\n\t]+/u' : '/\p{Cc}+/u', ' ', $value));
    if (mb_strlen($value) > $max) {
        refuse_form();
    }
    return $value;
}

// Reads a YYYY-MM-DD date, or null when the field is empty.
function date_field(string $name): ?DateTimeImmutable
{
    $value = field($name, 10);
    if ($value === '') {
        return null;
    }
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
    if (!$date || $date->format('Y-m-d') !== $value) {
        refuse_form();
    }
    return $date;
}

// Counts this message and says whether it stays under the hourly limits.
// The file holds salted hashes, never IP addresses. Apache does not serve names starting with ".ht".
function under_limits(): bool
{
    $folder = dirname($_SERVER['DOCUMENT_ROOT']); // outside the published folder
    if (!is_writable($folder)) {
        $folder = sys_get_temp_dir();
    }
    $path = $folder . '/.htenvois-ferme-basso.json';
    $file = fopen($path, 'c+');
    if (!$file || !flock($file, LOCK_EX)) {
        throw new RuntimeException('rate limit file not writable');
    }
    chmod($path, 0600);
    $state = json_decode((string) stream_get_contents($file), true);
    $salt = $state['salt'] ?? bin2hex(random_bytes(16));
    $recent = array_filter($state['sent'] ?? [], fn($entry) => $entry[0] > time() - 3600);

    // One IPv6 visitor owns a whole /64 network, so only that part counts.
    $ip = (string) inet_pton($_SERVER['REMOTE_ADDR']);
    $visitor = hash_hmac('sha256', strlen($ip) === 16 ? substr($ip, 0, 8) : $ip, $salt);
    $same = array_filter($recent, fn($entry) => $entry[1] === $visitor);
    $total_reached = count($recent) >= MAX_TOTAL;
    $allowed = !$total_reached && count($same) < MAX_PER_VISITOR;
    if ($allowed) {
        $recent[] = [time(), $visitor];
    }
    ftruncate($file, 0);
    rewind($file);
    fwrite($file, json_encode(['salt' => $salt, 'sent' => array_values($recent)]));
    fclose($file); // also releases the lock
    if ($total_reached) {
        throw new RuntimeException('hourly limit of the site reached'); // site.js then offers the visitor's own mail app
    }
    return $allowed;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    answer(405, 'Cette adresse ne sert qu\'aux formulaires du site.');
}

// Robots fill the hidden field, or post from another site.
$origin = $_SERVER['HTTP_ORIGIN'] ?? null;
$other_site = $origin !== null && preg_replace('~^https?://~i', '', $origin) !== ($_SERVER['HTTP_HOST'] ?? '');
if ($other_site || field('site_web', 200) !== '') {
    answer(403, 'Votre message a été pris pour celui d\'un robot. Appelez le ' . PHONE . '.');
}

$message = field('message', 5000, true);
$lines = ['Nom' => field('nom', 100)];
$reply_to = '';

switch (field('formulaire', 20)) {
    case 'contact':
        $subject = 'Question sur les gîtes';
        $reply_to = field('email', 254);
        $phone = field('telephone', 30);
        $gites = $_POST['gite'] ?? [];
        $arrival = date_field('arrivee');
        $departure = date_field('depart');
        $people = field('personnes', 2);
        if (!filter_var($reply_to, FILTER_VALIDATE_EMAIL)
            || ($phone !== '' && !preg_match('~^[\d\s+().,/-]+$~', $phone))
            || !is_array($gites) || array_diff_key($gites, GITES) || array_filter($gites, fn($g) => !in_array($g, GITES, true))
            || ($arrival && $departure && $departure <= $arrival)
            || ($people !== '' && (!ctype_digit($people) || $people < 1 || $people > 38))) {
            refuse_form();
        }
        $lines += [
            'E-mail' => $reply_to,
            'Téléphone' => $phone,
            'Gîte' => implode(', ', $gites),
            'Arrivée' => $arrival ? $arrival->format('d/m/Y') : '',
            'Départ' => $departure ? $departure->format('d/m/Y') : '',
            'Personnes' => $people,
        ];
        $thanks = 'Merci, votre message est envoyé.';
        break;

    case 'livre-dor':
        $subject = 'Un mot pour le livre d\'or';
        if ($message === '' || field('accord', 10) === '') {
            refuse_form();
        }
        $lines += ['Séjour' => field('sejour', 150), 'Accord de publication' => 'oui'];
        $thanks = 'Merci, votre mot est envoyé.';
        break;

    default:
        refuse_form();
}

if ($lines['Nom'] === '') {
    refuse_form();
}
if (preg_match_all('~https?://|www\.|\[url|<a\s~i', implode("\n", $lines) . "\n" . $message) > MAX_LINKS) {
    answer(422, 'Votre message contient trop de liens. Retirez-les, puis renvoyez-le.');
}

try {
    if (!under_limits()) {
        answer(429, 'Trop de messages envoyés depuis votre connexion. Réessayez dans une heure, ou appelez le ' . PHONE . '.');
    }
    $body = '';
    foreach (array_filter($lines, 'strlen') as $label => $value) {
        $body .= "$label : $value\n";
    }
    $headers = [
        'From' => SENDER,
        'MIME-Version' => '1.0',
        'Content-Type' => 'text/plain; charset=UTF-8',
        'Content-Transfer-Encoding' => 'base64', // no line is ever read as a header
    ];
    if ($reply_to !== '') {
        $headers['Reply-To'] = $reply_to;
    }
    $sent = mail(RECIPIENT, mb_encode_mimeheader($subject, 'UTF-8', 'B'), chunk_split(base64_encode("$body\n$message\n")), $headers);
    if (!$sent) {
        throw new RuntimeException('mail() refused the message');
    }
} catch (Throwable $error) {
    error_log('envoi.php: ' . $error->getMessage()); // no personal data in the log
    answer(503, 'L\'envoi n\'a pas fonctionné. Appelez le ' . PHONE . '.');
}
answer(200, $thanks);
