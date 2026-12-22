<?php
// Storage, sign-in and security checks for the admin site. Used by index.php and api.php.
declare(strict_types=1);

const ROOT = __DIR__ . '/..';
const DATA = __DIR__ . '/data';          // private: never served
const LIVE = ROOT . '/live';             // public: the published content and uploaded photos
const PREFIX = 'window.CONTENT = ';
const GUARD = "<?php exit; ?>\n";        // first line of every private file, so opening one in a browser shows nothing
const IDLE = 2 * 3600;                   // signed out after this long without use
const LONGEST = 12 * 3600;               // signed out after this long in any case
const WINDOW = 15 * 60;                  // failed sign-ins are counted, and blocked, over this period
const KEEP_VERSIONS = 30;

class Refused extends Exception
{
    public function __construct(string $message, public int $status = 400)
    {
        parent::__construct($message);
    }
}

/* ---------- Files ---------- */

function put(string $file, string $text): void
{
    $temp = $file . '.' . bin2hex(random_bytes(6)) . '.' . pathinfo($file, PATHINFO_EXTENSION);
    if (@file_put_contents($temp, $text) !== strlen($text) || !@rename($temp, $file)) {
        @unlink($temp);
        throw new Refused('The web server is not allowed to write to the "' . basename(dirname($file)) . '" folder. Ask your web host to make it writable.', 500);
    }
}

function readPrivate(string $name): ?array
{
    $file = DATA . "/$name.php";
    if (!is_file($file)) return null;
    $value = json_decode(substr((string) file_get_contents($file), strlen(GUARD)), true);
    // Never treat a damaged file as a missing one: a missing account file opens the first-time set-up.
    if (!is_array($value)) throw new Refused("The private file $name.php is damaged.", 500);
    return $value;
}

function writePrivate(string $name, array $value): void
{
    put(DATA . "/$name.php", GUARD . json_encode($value, JSON_THROW_ON_ERROR));
}

/** Requests are handled one at a time, so two at once cannot overwrite each other or slip past the sign-in limits. */
function lock(): void
{
    static $handle;
    $handle = @fopen(DATA . '/lock.php', 'c');
    if (!$handle || !flock($handle, LOCK_EX)) {
        throw new Refused('The web server is not allowed to write to the "data" folder inside "admin". Ask your web host to make it writable.', 500);
    }
}

/* ---------- Content ---------- */

function currentFile(): string
{
    return is_file(LIVE . '/content.js') ? LIVE . '/content.js' : ROOT . '/js/content.js';
}

function readContent(string $file): array
{
    $text = trim((string) file_get_contents($file));
    if (!str_starts_with($text, PREFIX)) throw new Refused('The published content is damaged. Delete the file content.js in the "live" folder to go back to the starting content.', 500);
    return json_decode(rtrim(substr($text, strlen(PREFIX)), ';'), true, 32, JSON_THROW_ON_ERROR);
}

function contentText(array $content): string
{
    return PREFIX . json_encode($content, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT) . ";\n";
}

function currentVersion(): string
{
    return hash_file('sha256', currentFile());
}

/* ---------- Connection ---------- */

function isLocal(): bool
{
    return in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true)
        && preg_match('/^(localhost|127\.0\.0\.1)(:\d+)?$/', $_SERVER['HTTP_HOST'] ?? '');
}

function isSecure(): bool
{
    return (!empty($_SERVER['HTTPS']) && strtolower($_SERVER['HTTPS']) !== 'off')
        || strtolower($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
}

/** Another website must not be able to make a signed-in browser act here. */
function checkSameSite(): void
{
    $from = $_SERVER['HTTP_SEC_FETCH_SITE'] ?? null;
    if ($from !== null ? $from === 'same-origin' : ownOrigin()) return;
    throw new Refused('This request did not come from the admin site.', 403);
}

function ownOrigin(): bool
{
    $origin = parse_url($_SERVER['HTTP_ORIGIN'] ?? '');
    if (empty($origin['host'])) return false;
    $host = $origin['host'] . (isset($origin['port']) ? ':' . $origin['port'] : '');
    return strcasecmp($host, $_SERVER['HTTP_HOST'] ?? '') === 0;
}

function setAdminCookie(string $name, string $value, int $expires): void
{
    setcookie($name, $value, [
        'expires' => $expires,
        'path' => rtrim(dirname($_SERVER['SCRIPT_NAME']), '/') . '/',
        'secure' => isSecure(),
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
}

/* ---------- Failed sign-in limits ---------- */

/**
 * Who a failed sign-in counts against. A browser that has signed in before has its own count, so
 * someone else's failures (from a shared address, for example) cannot block the owner.
 */
function visitor(): string
{
    [$id, $mark] = explode('.', (string) ($_COOKIE['nb_device'] ?? '')) + ['', ''];
    if ($id !== '' && hash_equals(deviceMark($id), $mark)) return "device $id";
    $ip = (string) @inet_pton($_SERVER['REMOTE_ADDR'] ?? '');
    return 'address ' . bin2hex(strlen($ip) === 16 ? substr($ip, 0, 8) : $ip);
}

function deviceMark(string $id): string
{
    $account = readPrivate('account');
    return hash_hmac('sha256', $id, $account['deviceKey'] ?? random_bytes(32));
}

function recentFailures(): array
{
    $all = [];
    foreach (readPrivate('failures') ?? [] as $who => $times) {
        $times = array_values(array_filter($times, fn($t) => $t > time() - WINDOW));
        if ($times) $all[$who] = $times;
    }
    return $all;
}

function checkLimit(string $who, int $limit): void
{
    if (count(recentFailures()[$who] ?? []) >= $limit) {
        throw new Refused('Too many failed attempts. Wait 15 minutes, then try again.', 429);
    }
}

function countFailure(string ...$whos): void
{
    $all = recentFailures();
    foreach ($whos as $who) $all[$who][] = time();
    writePrivate('failures', $all);
}

function clearFailures(string ...$whos): void
{
    writePrivate('failures', array_diff_key(recentFailures(), array_flip($whos)));
}

/* ---------- Phone codes (TOTP, RFC 6238) ---------- */

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function newSecret(): string
{
    $secret = '';
    foreach (str_split(random_bytes(32)) as $byte) $secret .= BASE32[ord($byte) & 31];
    return $secret;
}

function phoneCode(string $secret, int $step): string
{
    $bits = '';
    foreach (str_split($secret) as $char) $bits .= str_pad(decbin(strpos(BASE32, $char)), 5, '0', STR_PAD_LEFT);
    $key = implode('', array_map(fn($b) => chr(bindec($b)), str_split($bits, 8)));
    $hash = hash_hmac('sha1', pack('J', $step), $key, true);
    $number = unpack('N', substr($hash, ord($hash[19]) & 15, 4))[1] & 0x7fffffff;
    return str_pad((string) ($number % 1000000), 6, '0', STR_PAD_LEFT);
}

/** The time step a code belongs to, or null. A code is good once, and for about 30 seconds either side. */
function matchPhoneCode(string $secret, string $code, int $lastStep = 0): ?int
{
    $now = intdiv(time(), 30);
    foreach ([$now, $now - 1, $now + 1] as $step) {
        if ($step > $lastStep && hash_equals(phoneCode($secret, $step), $code)) return $step;
    }
    return null;
}

/* ---------- Account ---------- */

function tidyCode(mixed $code): string
{
    return is_string($code) ? strtoupper(preg_replace('/[\s-]+/', '', substr($code, 0, 100))) : '';
}

/** @return array{0: string[], 1: string[]} the codes to show once, and the hashes to keep */
function newRecoveryCodes(): array
{
    $codes = array_map(fn() => implode('-', str_split(substr(newSecret(), 0, 16), 4)), range(1, 8));
    return [$codes, array_map(fn($c) => hash('sha256', tidyCode($c)), $codes)];
}

function checkNewPassword(mixed $password): string
{
    if (!is_string($password) || mb_strlen($password) < 12) throw new Refused('Use a password of at least 12 characters.');
    if (strlen($password) > 72) throw new Refused('Use a password of 72 characters or fewer.');
    if (count(array_unique(str_split($password))) < 5) throw new Refused('That password is too easy to guess.');
    return $password;
}

/** Checks a phone code or a recovery code against the account, and uses it up. */
function useCode(array &$account, string $code): bool
{
    if (preg_match('/^\d{6}$/', $code)) {
        $step = matchPhoneCode($account['secret'], $code, $account['lastStep']);
        if ($step === null) return false;
        $account['lastStep'] = $step;
        return true;
    }
    $left = array_values(array_diff($account['recovery'], [hash('sha256', $code)]));
    if (count($left) === count($account['recovery'])) return false;
    $account['recovery'] = $left;
    return true;
}

/** Checks the password and code together, and never says which one was wrong. */
function checkCredentials(array $account, ?string $email, mixed $password, mixed $code): array
{
    $who = visitor();
    checkLimit($who, 5);
    checkLimit('code', 10);
    $known = $email === null || hash_equals($account['email'], strtolower(trim($email)));
    $right = password_verify(is_string($password) ? $password : '', $account['password']) && $known;
    if (!$right || !useCode($account, tidyCode($code))) {
        // Wrong codes with the right password are also counted for everyone together, because whoever is
        // trying already has the password and could spread guesses over many addresses.
        $right ? countFailure($who, 'code') : countFailure($who);
        throw new Refused('Those details are not right. Check them, and use a fresh code from your phone.', 403);
    }
    writePrivate('account', $account);
    clearFailures($who, 'code');
    return $account;
}

/** The set-up code proves that the person creating the account can open the website's files. */
function setupCode(): string
{
    $file = DATA . '/setup-code.php';
    $text = is_file($file) ? (string) file_get_contents($file) : '';
    if (preg_match('/^Set-up code: ([A-Z2-7-]{19})$/m', $text, $found)) return $found[1];
    $code = newRecoveryCodes()[0][0];
    put($file, GUARD . "Set-up code: $code\n");
    return $code;
}

/* ---------- Sessions ---------- */

function startSession(bool $signOutOthers = false): array
{
    $token = bin2hex(random_bytes(32));
    $sessions = $signOutOthers ? [] : array_filter(readPrivate('sessions') ?? [], 'sessionIsFresh');
    unset($sessions[sessionKey()]);
    $session = ['csrf' => bin2hex(random_bytes(32)), 'started' => time(), 'seen' => time()];
    $sessions[hash('sha256', $token)] = $session;
    writePrivate('sessions', $sessions);
    setAdminCookie('nb_admin', $token, 0);
    $device = bin2hex(random_bytes(16));
    setAdminCookie('nb_device', $device . '.' . deviceMark($device), time() + 180 * 86400);
    return $session;
}

function sessionKey(): string
{
    return hash('sha256', (string) ($_COOKIE['nb_admin'] ?? ''));
}

function sessionIsFresh(array $session): bool
{
    return $session['seen'] > time() - IDLE && $session['started'] > time() - LONGEST;
}

function currentSession(): ?array
{
    $sessions = readPrivate('sessions') ?? [];
    $session = $sessions[sessionKey()] ?? null;
    if (!$session || !sessionIsFresh($session)) return null;
    if ($session['seen'] < time() - 60) {
        $sessions[sessionKey()]['seen'] = time();
        writePrivate('sessions', $sessions);
    }
    return $session;
}

function requireSession(): array
{
    $session = currentSession();
    if (!$session) throw new Refused('You have been signed out. Sign in again to carry on.', 401);
    if ($_SERVER['REQUEST_METHOD'] === 'POST' && !hash_equals($session['csrf'], (string) ($_SERVER['HTTP_X_CSRF'] ?? ''))) {
        throw new Refused('Reload the page and try again.', 403);
    }
    return $session;
}

function endSession(): void
{
    $sessions = readPrivate('sessions') ?? [];
    unset($sessions[sessionKey()]);
    writePrivate('sessions', $sessions);
    setAdminCookie('nb_admin', '', 1);
}
