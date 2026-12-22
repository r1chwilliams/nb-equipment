<?php
// Checks everything sent for publishing. Only the fields listed here are kept, so nothing unexpected reaches the website.
declare(strict_types=1);

function checkText(array $from, string $key, string $label, int $max, bool $needed = true): string
{
    $value = $from[$key] ?? '';
    if (!is_string($value)) throw new Refused("$label: this must be text.");
    $value = trim(preg_replace('/[\x00-\x08\x0B-\x1F\x7F]/', '', $value));
    if ($needed && $value === '') throw new Refused("$label is empty.");
    if (mb_strlen($value) > $max) throw new Refused("$label is too long. The limit is $max characters.");
    return $value;
}

function checkList(array $from, string $key, string $label, int $min, int $max): array
{
    $list = $from[$key] ?? null;
    if (!is_array($list) || !array_is_list($list) || array_filter($list, 'is_array') !== $list) throw new Refused("$label: this must be a list.");
    if (count($list) < $min) throw new Refused("$label: keep at least $min.");
    if (count($list) > $max) throw new Refused("$label: the limit is $max.");
    return $list;
}

function checkImage(array $from, string $key, string $label): string
{
    $path = $from[$key] ?? '';
    if ($path === '') throw new Refused("$label: choose a photo.");
    if (!is_string($path) || !preg_match('#^(images|live/photos)/[\w-]+\.(jpg|png)$#D', $path) || !is_file(ROOT . "/$path")) {
        throw new Refused("$label: that photo is missing. Choose another.");
    }
    return $path;
}

function checkId(array $from, string $label, array &$seen): string
{
    $id = $from['id'] ?? '';
    if (!is_string($id) || !preg_match('/^[a-z0-9]+(-[a-z0-9]+)*$/D', $id) || strlen($id) > 80) throw new Refused("$label: its web address is not valid.");
    if (isset($seen[$id])) throw new Refused("$label: another entry has the same web address.");
    $seen[$id] = true;
    return $id;
}

function checkLink(array $from, string $label, array $machines, array $news): string
{
    $link = checkText($from, 'link', "$label: the link", 500);
    if (in_array($link, ['#top', '#machines', '#news', '#customers', '#people', '#/news'], true)) return $link;
    if (preg_match('~^#/(machines|news)/([\w-]+)$~D', $link, $found)) {
        if (isset(($found[1] === 'news' ? $news : $machines)[$found[2]])) return $link;
        throw new Refused("$label: it links to a page that no longer exists.");
    }
    if (preg_match('~^https?://[^\s/?#]+\S*$~Di', $link) || preg_match('~^(mailto:[^\s@]+@[^\s@]+|tel:\+?[\d ]+)$~D', $link)) return $link;
    throw new Refused("$label: use a full web address that starts with https://");
}

function checkContent(array $in): array
{
    $out = [];
    $home = is_array($in['home'] ?? null) ? $in['home'] : [];
    foreach ([
        'heroTitle' => ['Main heading', 90], 'heroText' => ['Opening text', 300], 'finderTitle' => ['Finder heading', 80],
        'machinesTitle' => ['Products heading', 80], 'machinesText' => ['Products text', 400], 'newsTitle' => ['News heading', 80],
        'customersTitle' => ['Customer quotes heading', 80], 'teamTitle' => ['Team heading', 80], 'teamText' => ['Team text', 1000],
    ] as $key => [$label, $max]) {
        $out['home'][$key] = checkText($home, $key, "Home page: $label", $max);
    }

    $machines = $news = $quotes = [];
    $out['machines'] = [];
    foreach (checkList($in, 'machines', 'Products', 1, 60) as $i => $m) {
        $name = checkText($m, 'name', 'Product ' . ($i + 1) . ': the name', 80);
        $out['machines'][] = [
            'id' => checkId($m, $name, $machines),
            'name' => $name,
            'maker' => checkText($m, 'maker', "$name: the manufacturer", 100),
            'img' => checkImage($m, 'img', $name),
            'line' => checkText($m, 'line', "$name: the one-line summary", 160),
            'intro' => checkText($m, 'intro', "$name: the introduction", 600),
            'models' => array_map(fn($d) => [
                'name' => checkText($d, 'name', "$name: a model name", 120),
                'text' => checkText($d, 'text', "$name: a model description", 600),
            ], checkList($m, 'models', "$name: models", 0, 40)),
        ];
    }

    $out['news'] = [];
    foreach (checkList($in, 'news', 'News', 0, 500) as $i => $n) {
        $title = checkText($n, 'title', 'News story ' . ($i + 1) . ': the headline', 140);
        $date = checkText($n, 'date', "$title: the date", 10, false);
        if ($date !== '' && (!preg_match('/^(\d{4})-(\d\d)-(\d\d)$/D', $date, $d) || !checkdate((int) $d[2], (int) $d[3], (int) $d[1]))) {
            throw new Refused("$title: the date is not valid.");
        }
        $body = $n['body'] ?? null;
        if (!is_array($body) || !array_is_list($body) || !$body || count($body) > 60) throw new Refused("$title: write the story.");
        $out['news'][] = [
            'id' => checkId($n, $title, $news),
            'title' => $title,
            'date' => $date,
            'img' => checkImage($n, 'img', $title),
            'short' => checkText($n, 'short', "$title: the summary", 300),
            'body' => array_map(fn($p) => checkText(['p' => $p], 'p', "$title: a paragraph", 5000), $body),
        ];
    }

    $out['quotes'] = [];
    foreach (checkList($in, 'quotes', 'Customer quotes', 0, 30) as $i => $q) {
        $company = checkText($q, 'company', 'Customer quote ' . ($i + 1) . ': the company', 80);
        $out['quotes'][] = [
            'id' => checkId($q, $company, $quotes),
            'company' => $company,
            'logo' => checkImage($q, 'logo', $company),
            'text' => checkText($q, 'text', "$company: the quote", 600),
            'who' => checkText($q, 'who', "$company: the person", 80),
            'role' => checkText($q, 'role', "$company: the person's role", 200),
        ];
    }

    $out['team'] = array_map(function ($p) {
        $name = checkText($p, 'name', 'Team: a name', 80);
        return ['name' => $name, 'role' => checkText($p, 'role', "$name: the job title", 80), 'img' => checkImage($p, 'img', $name)];
    }, checkList($in, 'team', 'Team', 0, 12));

    $out['needs'] = array_map(function ($n) use ($machines) {
        $label = checkText($n, 'label', 'Finder button: the text', 40);
        if (!is_string($n['machine'] ?? null) || !isset($machines[$n['machine']])) throw new Refused("Finder button \"$label\": choose a product.");
        return ['label' => $label, 'machine' => $n['machine']];
    }, checkList($in, 'needs', 'Finder buttons', 0, 12));

    $links = function (array $from, string $key, string $label, int $max) use ($machines, $news) {
        return array_map(function ($l) use ($label, $machines, $news) {
            $name = checkText($l, 'label', "$label: the text of a link", 40);
            return ['label' => $name, 'link' => checkLink($l, "$label link \"$name\"", $machines, $news)];
        }, checkList($from, $key, $label, 0, $max));
    };
    $out['menu'] = $links($in, 'menu', 'Menu', 7);

    $footer = is_array($in['footer'] ?? null) ? $in['footer'] : [];
    $phone = checkText($footer, 'phone', 'Footer: the phone number', 30);
    if (!preg_match('/^\+?[\d ()]+$/D', $phone)) throw new Refused('Footer: the phone number can only have numbers, spaces and brackets.');
    $out['footer'] = [
        'title' => checkText($footer, 'title', 'Footer: the heading', 100),
        'phone' => $phone,
        'company' => checkText($footer, 'company', 'Footer: the company details', 300),
        'links' => $links($footer, 'links', 'Footer', 10),
    ];
    return $out;
}

/** Draws an uploaded photo again from its pixels, so nothing hidden in the file is kept. Returns its path. */
function storePhoto(?array $file): string
{
    if (!$file || $file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) {
        throw new Refused(in_array($file['error'] ?? 0, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) ? 'That photo is too large for the web server.' : 'The photo did not arrive. Try again.');
    }
    if (!function_exists('imagecreatefromjpeg')) throw new Refused('The web server cannot handle photos. Ask your web host to turn on the PHP "gd" extension.', 500);
    $size = @getimagesize($file['tmp_name']);
    $type = $size[2] ?? 0;
    if (!in_array($type, [IMAGETYPE_JPEG, IMAGETYPE_PNG], true)) throw new Refused('Use a JPEG or PNG photo.');
    if ($size[0] * $size[1] > 12_000_000) throw new Refused('That photo has too many pixels.');
    $image = $type === IMAGETYPE_JPEG ? @imagecreatefromjpeg($file['tmp_name']) : @imagecreatefrompng($file['tmp_name']);
    if (!$image) throw new Refused('That photo is damaged.');
    $name = bin2hex(random_bytes(10)) . ($type === IMAGETYPE_JPEG ? '.jpg' : '.png');
    if (!is_dir(LIVE . '/photos')) @mkdir(LIVE . '/photos', 0755, true);
    imagesavealpha($image, true);
    $saved = $type === IMAGETYPE_JPEG ? @imagejpeg($image, LIVE . "/photos/$name", 86) : @imagepng($image, LIVE . "/photos/$name", 9);
    if (!$saved) throw new Refused('The web server is not allowed to write to the "live" folder. Ask your web host to make it writable.', 500);
    return "live/photos/$name";
}
