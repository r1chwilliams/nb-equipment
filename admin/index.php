<?php
// The page that holds the admin screens. It contains nothing private: admin.js asks api.php what this visitor may see.
declare(strict_types=1);
header("Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: no-cache');
?>
<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Admin | NB Equipment</title>
<link rel="icon" type="image/png" href="../images/logo-red.png">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400..800&amp;display=swap">
<link rel="stylesheet" href="admin.css">
</head>
<body>
<div id="app"><noscript>Turn on JavaScript to use the admin site.</noscript></div>
<div id="toast" role="status"></div>
<script src="qrcode.js"></script>
<script src="admin.js"></script>
</body>
</html>
