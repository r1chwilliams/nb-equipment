<?php
// Everything the admin screens ask the server to do. Each answer is JSON.
declare(strict_types=1);
require __DIR__ . '/lib.php';
require __DIR__ . '/check.php';

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function versionFile(mixed $id): string
{
    $file = is_string($id) && preg_match('/^\d{8}-\d{6}-[a-f0-9]{8}$/D', $id) ? DATA . "/versions/$id.php" : '';
    if (!is_file($file)) throw new Refused('That version is no longer kept.', 404);
    return $file;
}

/** Earlier versions, newest first. */
function versions(): array
{
    $ids = array_map(fn($f) => basename($f, '.php'), glob(DATA . '/versions/*.php') ?: []);
    rsort($ids);
    return $ids;
}

function editorState(array $session): array
{
    return ['state' => 'in', 'csrf' => $session['csrf'], 'content' => readContent(currentFile()), 'version' => currentVersion()];
}

function phoneSetup(string $email, string $secret): array
{
    return ['secret' => $secret, 'uri' => 'otpauth://totp/' . rawurlencode("NB Equipment:$email") . "?secret=$secret&issuer=" . rawurlencode('NB Equipment')];
}

function checkSetupCode(mixed $code): void
{
    checkLimit(visitor(), 10);
    if (hash_equals(tidyCode(setupCode()), tidyCode($code))) return;
    countFailure(visitor());
    throw new Refused('That set-up code is not right.', 403);
}

function handle(string $do, array $in): array
{
    $account = readPrivate('account');

    // Open to anyone
    if ($do === 'state') {
        if (!$account) {
            setupCode();
            return ['state' => 'setup'];
        }
        $session = currentSession();
        return $session ? editorState($session) : ['state' => 'login'];
    }
    if ($do === 'setup-start' || $do === 'setup-finish') {
        if ($account) throw new Refused('The admin site is already set up.', 403);
        checkSetupCode($in['setup'] ?? '');
        $email = strtolower(trim(is_string($in['email'] ?? null) ? $in['email'] : ''));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) throw new Refused('Enter your email address.');
        $password = checkNewPassword($in['password'] ?? '');
        if ($do === 'setup-start') {
            $secret = newSecret();
            writePrivate('new-phone', ['secret' => $secret, 'time' => time()]);
            return phoneSetup($email, $secret);
        }
        [$secret, $step] = confirmNewPhone($in['code'] ?? '');
        [$codes, $hashes] = newRecoveryCodes();
        writePrivate('account', [
            'email' => $email, 'password' => password_hash($password, PASSWORD_DEFAULT), 'secret' => $secret,
            'lastStep' => $step, 'recovery' => $hashes, 'deviceKey' => bin2hex(random_bytes(32)),
        ]);
        @unlink(DATA . '/setup-code.php');
        return editorState(startSession(true)) + ['recovery' => $codes];
    }
    if ($do === 'login') {
        if (!$account) throw new Refused('The admin site is not set up yet.', 403);
        checkCredentials($account, is_string($in['email'] ?? null) ? $in['email'] : '', $in['password'] ?? '', $in['code'] ?? '');
        return editorState(startSession());
    }

    // Signed in only, from here down
    requireSession();
    if (!$account) throw new Refused('The admin site is not set up yet.', 403);

    switch ($do) {
        case 'logout':
            endSession();
            return ['state' => 'login'];

        case 'publish':
            if (($in['version'] ?? '') !== currentVersion()) {
                throw new Refused('Someone published other changes while you were editing. Reload the page to get them, then make your changes again.', 409);
            }
            $text = contentText(checkContent(is_array($in['content'] ?? null) ? $in['content'] : []));
            if (!is_dir(DATA . '/versions')) @mkdir(DATA . '/versions', 0755);
            $old = readContent(currentFile());
            writePrivate('versions/' . gmdate('Ymd-His-') . bin2hex(random_bytes(4)), $old);
            foreach (array_slice(versions(), KEEP_VERSIONS) as $id) @unlink(versionFile($id));
            put(LIVE . '/content.js', $text);
            return ['version' => currentVersion(), 'content' => readContent(currentFile())];

        case 'versions':
            return ['versions' => versions()];

        case 'version':
            return ['content' => readPrivate('versions/' . basename(versionFile($in['id'] ?? ''), '.php'))];

        case 'photos':
            $photos = [];
            foreach (['live/photos', 'images'] as $folder) {
                $files = array_merge(glob(ROOT . "/$folder/*.jpg") ?: [], glob(ROOT . "/$folder/*.png") ?: []);
                usort($files, fn($a, $b) => filemtime($b) <=> filemtime($a));
                foreach ($files as $file) $photos[] = "$folder/" . basename($file);
            }
            return ['photos' => $photos];

        case 'upload':
            return ['path' => storePhoto($_FILES['photo'] ?? null)];

        case 'password':
            $account = checkCredentials($account, null, $in['password'] ?? '', $in['code'] ?? '');
            $account['password'] = password_hash(checkNewPassword($in['new'] ?? ''), PASSWORD_DEFAULT);
            writePrivate('account', $account);
            return ['csrf' => startSession(true)['csrf']];

        case 'phone-start':
            $account = checkCredentials($account, null, $in['password'] ?? '', $in['code'] ?? '');
            $secret = newSecret();
            writePrivate('new-phone', ['secret' => $secret, 'time' => time()]);
            return phoneSetup($account['email'], $secret);

        case 'phone-finish':
            [$account['secret'], $account['lastStep']] = confirmNewPhone($in['code'] ?? '');
            [$codes, $account['recovery']] = newRecoveryCodes();
            writePrivate('account', $account);
            return ['csrf' => startSession(true)['csrf'], 'recovery' => $codes];
    }
    throw new Refused('Unknown request.', 404);
}

function confirmNewPhone(mixed $code): array
{
    $new = readPrivate('new-phone');
    if (!$new || $new['time'] < time() - 1800) throw new Refused('That took too long. Start again.');
    checkLimit('new-phone', 10);
    $step = matchPhoneCode($new['secret'], tidyCode($code));
    if ($step === null) {
        countFailure('new-phone');
        throw new Refused('That code is not right. Use the newest code in your phone app.');
    }
    @unlink(DATA . '/new-phone.php');
    return [$new['secret'], $step];
}

try {
    if (!isSecure() && !isLocal()) throw new Refused('Open the admin site with https:// at the start of its address.', 403);
    $do = is_string($_GET['do'] ?? null) ? $_GET['do'] : '';
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') throw new Refused('Unknown request.', 405);
    checkSameSite();
    $in = [];
    if ($do !== 'upload') {
        $raw = (string) file_get_contents('php://input', false, null, 0, 4_000_001);
        if (strlen($raw) > 4_000_000) throw new Refused('That is too much to send at once.', 413);
        $in = json_decode($raw, true, 32);
        if (!is_array($in)) throw new Refused('Unknown request.');
    }
    lock();
    $answer = handle($do, $in);
} catch (Refused $e) {
    http_response_code($e->status);
    $answer = ['error' => $e->getMessage()];
} catch (Throwable $e) {
    error_log('NB Equipment admin: ' . $e->getMessage());
    http_response_code(500);
    $answer = ['error' => 'Something went wrong on the web server. Try again.'];
}
echo json_encode($answer, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
