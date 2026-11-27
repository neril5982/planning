<?php

declare(strict_types=1);

// ── Chargement du .env (fallback hors Docker) ─────────────────────────────────
(static function (): void {
    $file = __DIR__ . '/.env';
    if (!is_file($file)) {
        return;
    }
    foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        $line = trim($line);
        if ($line === '' || $line[0] === '#') {
            continue;
        }
        $pos = strpos($line, '=');
        if ($pos === false) {
            continue;
        }
        $k = trim(substr($line, 0, $pos));
        $v = trim(substr($line, $pos + 1));
        if (strlen($v) >= 2
            && (($v[0] === '"' && str_ends_with($v, '"'))
             || ($v[0] === "'" && str_ends_with($v, "'")))
        ) {
            $v = substr($v, 1, -1);
        }
        // Les variables injectées par Docker ont priorité
        if (getenv($k) === false) {
            putenv("{$k}={$v}");
        }
    }
})();

// ── Database ──────────────────────────────────────────────────────────────────
define('DB_HOST', getenv('DB_HOST') ?: 'db');
define('DB_PORT', (int)(getenv('DB_PORT') ?: 3306));
define('DB_NAME', getenv('DB_NAME') ?: 'planning');
define('DB_USER', getenv('DB_USER') ?: 'planning');
define('DB_PASS', getenv('DB_PASS') ?: '');

// ── JWT ───────────────────────────────────────────────────────────────────────
define('JWT_SECRET', getenv('JWT_SECRET') ?: 'CHANGE_ME_planning_jwt_secret_32chars_min');
define('JWT_TTL',    (int)(getenv('JWT_TTL') ?: 86400));

// ── SMTP (password reset) ─────────────────────────────────────────────────────
define('SMTP_HOST',       getenv('SMTP_HOST')       ?: '');
define('SMTP_PORT',       (int)(getenv('SMTP_PORT') ?: 587));
define('SMTP_SECURE',     getenv('SMTP_SECURE')     ?: 'tls');
define('SMTP_USER',       getenv('SMTP_USER')       ?: '');
define('SMTP_PASS',       getenv('SMTP_PASS')       ?: '');
define('SMTP_FROM_EMAIL', getenv('SMTP_FROM_EMAIL') ?: '');
define('SMTP_FROM_NAME',  getenv('SMTP_FROM_NAME')  ?: 'Planning');
define('APP_URL',         getenv('APP_URL')         ?: 'http://localhost:8080');

// ── Cloudflare Turnstile (anti brute-force login) ─────────────────────────────
define('TURNSTILE_SITE_KEY',   getenv('TURNSTILE_SITE_KEY')   ?: '');
define('TURNSTILE_SECRET_KEY', getenv('TURNSTILE_SECRET_KEY') ?: '');

// ── Pennylane (factures fournisseurs) ─────────────────────────────────────────
// Moncomble et RVM sont deux sociétés Pennylane distinctes : une clé API par
// entreprise. Une clé vide désactive la sync pour cette entreprise.
define('PENNYLANE_BASE_URL', getenv('PENNYLANE_BASE_URL') ?: 'https://app.pennylane.com/api/external/v2');
define('PENNYLANE_API_TOKENS', [
    'Moncomble' => getenv('PENNYLANE_API_TOKEN_MONCOMBLE') ?: '6D9UuLTmsGUdeTK1ZTzYLEnuvf6ewIr_KZV-IGHNqTQ',
    'RVM'       => getenv('PENNYLANE_API_TOKEN_RVM')       ?: '',
]);
// Hors public/ : jamais servi par Nginx, uniquement via /api/pennylane-achats/{id}/facture
define('PENNYLANE_STORAGE_DIR', __DIR__ . '/storage/pennylane');
define('PENNYLANE_SYNC_LOG',    __DIR__ . '/logs/pennylane_sync.log');
define('PENNYLANE_SYNC_PID',    __DIR__ . '/logs/pennylane_sync.pid');
// Binaire PHP CLI utilisé pour lancer la sync en arrière-plan. Par défaut : le `php` installé à
// côté du PHP courant (même version que php-fpm), sinon celui du PATH.
define('PHP_CLI_BINARY', getenv('PHP_CLI_BINARY')
    ?: (is_executable(PHP_BINDIR . '/php') ? PHP_BINDIR . '/php' : 'php'));
define('SYNC_TIMEOUT', 60);

// ── Devis : coordonnées imprimées en en-tête / pied de page, par entreprise ───
// `mediateur` : médiateur de la consommation cité par l'article 13 des CGV
// (phrase omise tant qu'il est vide).
define('DEVIS_EMETTEURS', [
    'Moncomble' => [
        'raison_sociale' => 'SARL Vincent Moncomble',
        'adresse'        => "14 rue du Tuquet\n59152 CHERENG",
        'ville'          => 'CHERENG',
        'telephone'      => '06.19.92.79.00',
        'email'          => '',
        'rm_rcs'         => 'RM 791556624 RM 59 - RC 791556624',
        'tva_intra'      => 'FR80791556624',
        'siret'          => '79155662400025',
        'banque'         => 'CRCA V. D’ASCQ-MONTALEM',
        'iban'           => 'FR76 1670 6050 4816 6533 4921 075',
        'bic'            => 'AGRIFRPP867',
        'mediateur'      => '',
        'logo'           => '/assets/img/logoMoncomble.webp',
        'couleur'        => '#4A6C74',
        'couleur2'       => '#9CB865',
    ],
    'RVM' => [
        'raison_sociale' => 'RVM Énergies Solutions',
        'adresse'        => '',
        'ville'          => '',
        'telephone'      => '',
        'email'          => '',
        'rm_rcs'         => '',
        'tva_intra'      => '',
        'siret'          => '',
        'banque'         => '',
        'iban'           => '',
        'bic'            => '',
        'mediateur'      => '',
        'logo'           => '/assets/img/logoRVM.webp',
        'couleur'        => '#344E9F',
        'couleur2'       => '#84B951',
    ],
]);

// ── Application ───────────────────────────────────────────────────────────────
define('APP_VERSION', '2.1.0');

// ── Timezone ──────────────────────────────────────────────────────────────────
date_default_timezone_set(getenv('TZ') ?: 'Europe/Paris');

// ── PDO factory ───────────────────────────────────────────────────────────────
function get_pdo(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', DB_HOST, DB_PORT, DB_NAME);
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
    }
    return $pdo;
}
