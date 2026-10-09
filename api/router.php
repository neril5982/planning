<?php

declare(strict_types=1);

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/middleware/auth.php';

set_api_headers();

// OPTIONS preflight (CORS)
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];
$uri    = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?? '/';
// Strip /api prefix, normalise trailing slash
$path   = rtrim(preg_replace('#^/api#', '', $uri), '/') ?: '/';

// ── Route table ──────────────────────────────────────────────────────────────
// [ HTTP_METHOD, regex_pattern, include_file, handler_fn, require_auth, min_role ]
$routes = [
    // ── Auth (public) ────────────────────────────────────────────────────────
    ['POST', '#^/auth/login$#',           'auth/login.php',           'handle_login',           false, null],
    ['POST', '#^/auth/logout$#',          'auth/logout.php',          'handle_logout',          true,  null],
    ['POST', '#^/auth/forgot-password$#', 'auth/forgot_password.php', 'handle_forgot_password', false, null],
    ['POST', '#^/auth/reset-password$#',  'auth/reset_password.php',  'handle_reset_password',  false, null],

    // ── Session (sanity check) ──────────────────────────────────────────────
    ['GET',  '#^/me$#',                   'me.php',                   'handle_me',              true,  null],

    // ── Chantiers (planning) ─────────────────────────────────────────────────
    ['GET',    '#^/chantiers$#',              'chantiers.php', 'handle_chantiers_list',   true, null],
    ['POST',   '#^/chantiers$#',              'chantiers.php', 'handle_chantiers_create', true, null],
    ['PUT',    '#^/chantiers/(?P<id>\d+)$#',  'chantiers.php', 'handle_chantiers_update', true, null],
    ['DELETE', '#^/chantiers/(?P<id>\d+)$#',  'chantiers.php', 'handle_chantiers_delete', true, null],
    ['PUT',    '#^/chantiers/(?P<id>\d+)/prix-vente$#', 'chantiers.php', 'handle_chantiers_update_prix_vente', true, 'direction'],

    // ── Devis (admin + direction) ────────────────────────────────────────────
    ['GET',    '#^/devis$#',                          'devis.php', 'handle_devis_list',          true, 'direction'],
    ['POST',   '#^/devis$#',                          'devis.php', 'handle_devis_create',        true, 'direction'],
    ['GET',    '#^/devis/(?P<id>\d+)$#',              'devis.php', 'handle_devis_get',           true, 'direction'],
    ['PUT',    '#^/devis/(?P<id>\d+)$#',              'devis.php', 'handle_devis_update',        true, 'direction'],
    ['DELETE', '#^/devis/(?P<id>\d+)$#',              'devis.php', 'handle_devis_delete',        true, 'direction'],
    ['PUT',    '#^/devis/(?P<id>\d+)/statut$#',       'devis.php', 'handle_devis_update_statut', true, 'direction'],
    ['POST',   '#^/devis/(?P<id>\d+)/dupliquer$#',    'devis.php', 'handle_devis_duplicate',     true, 'direction'],

    // ── Salariés (admin + direction) ─────────────────────────────────────────
    ['GET',    '#^/salaries$#',              'salaries.php', 'handle_salaries_list',   true, 'direction'],
    ['POST',   '#^/salaries$#',              'salaries.php', 'handle_salaries_create', true, 'direction'],
    ['PUT',    '#^/salaries/(?P<id>\d+)$#',  'salaries.php', 'handle_salaries_update', true, 'direction'],
    ['DELETE', '#^/salaries/(?P<id>\d+)$#',  'salaries.php', 'handle_salaries_delete', true, 'direction'],

    // ── Prévisionnel chantier (admin + direction) ────────────────────────────
    ['GET',    '#^/chantiers/(?P<id>\d+)/previsionnel$#', 'previsionnel.php', 'handle_previsionnel_list',   true, 'direction'],
    ['POST',   '#^/chantiers/(?P<id>\d+)/previsionnel$#', 'previsionnel.php', 'handle_previsionnel_create', true, 'direction'],
    ['PUT',    '#^/previsionnel/(?P<id>\d+)$#',           'previsionnel.php', 'handle_previsionnel_update', true, 'direction'],
    ['DELETE', '#^/previsionnel/(?P<id>\d+)$#',           'previsionnel.php', 'handle_previsionnel_delete', true, 'direction'],

    // ── Achats prévisionnels chantier (admin + direction) ────────────────────
    ['GET',    '#^/chantiers/(?P<id>\d+)/achats$#', 'achats.php', 'handle_achats_list',   true, 'direction'],
    ['POST',   '#^/chantiers/(?P<id>\d+)/achats$#', 'achats.php', 'handle_achats_create', true, 'direction'],
    ['PUT',    '#^/achats/(?P<id>\d+)$#',            'achats.php', 'handle_achats_update', true, 'direction'],
    ['DELETE', '#^/achats/(?P<id>\d+)$#',            'achats.php', 'handle_achats_delete', true, 'direction'],

    // ── Locations prévisionnelles chantier (admin + direction) ───────────────
    ['GET',    '#^/chantiers/(?P<id>\d+)/locations$#', 'locations.php', 'handle_locations_list',   true, 'direction'],
    ['POST',   '#^/chantiers/(?P<id>\d+)/locations$#', 'locations.php', 'handle_locations_create', true, 'direction'],
    ['PUT',    '#^/locations/(?P<id>\d+)$#',            'locations.php', 'handle_locations_update', true, 'direction'],
    ['DELETE', '#^/locations/(?P<id>\d+)$#',            'locations.php', 'handle_locations_delete', true, 'direction'],

    // ── Sous-traitants prévisionnels chantier (admin + direction) ────────────
    ['GET',    '#^/chantiers/(?P<id>\d+)/sous-traitants$#', 'sous_traitants.php', 'handle_sous_traitants_list',   true, 'direction'],
    ['POST',   '#^/chantiers/(?P<id>\d+)/sous-traitants$#', 'sous_traitants.php', 'handle_sous_traitants_create', true, 'direction'],
    ['PUT',    '#^/sous-traitants/(?P<id>\d+)$#',            'sous_traitants.php', 'handle_sous_traitants_update', true, 'direction'],
    ['DELETE', '#^/sous-traitants/(?P<id>\d+)$#',            'sous_traitants.php', 'handle_sous_traitants_delete', true, 'direction'],

    // ── Main d'œuvre réelle chantier (admin + direction) ──────────────────────
    ['GET',    '#^/chantiers/(?P<id>\d+)/reel-mainoeuvre$#',      'reel_mainoeuvre.php', 'handle_reel_mo_list',   true, 'direction'],
    ['POST',   '#^/chantiers/(?P<id>\d+)/reel-mainoeuvre$#',      'reel_mainoeuvre.php', 'handle_reel_mo_create', true, 'direction'],
    ['POST',   '#^/chantiers/(?P<id>\d+)/reel-mainoeuvre/init$#', 'reel_mainoeuvre.php', 'handle_reel_mo_init',   true, 'direction'],
    ['PUT',    '#^/reel-mainoeuvre/(?P<id>\d+)$#',                'reel_mainoeuvre.php', 'handle_reel_mo_update', true, 'direction'],
    ['DELETE', '#^/reel-mainoeuvre/(?P<id>\d+)$#',                'reel_mainoeuvre.php', 'handle_reel_mo_delete', true, 'direction'],

    // ── Factures fournisseurs Pennylane (admin + direction) ──────────────────
    ['GET',    '#^/pennylane-achats$#',                         'pennylane_achats.php', 'handle_pennylane_achats_list',        true, 'direction'],
    ['PUT',    '#^/pennylane-achats/(?P<id>\d+)$#',             'pennylane_achats.php', 'handle_pennylane_achats_update',      true, 'direction'],
    ['GET',    '#^/pennylane-achats/(?P<id>\d+)/facture$#',     'pennylane_achats.php', 'handle_pennylane_achat_facture',      true, 'direction'],
    ['GET',    '#^/chantiers/(?P<id>\d+)/pennylane-achats$#',   'pennylane_achats.php', 'handle_pennylane_achats_by_chantier', true, 'direction'],

    // ── Sync Pennylane (admin uniquement) ────────────────────────────────────
    ['POST',   '#^/admin/pennylane-sync$#',        'admin/pennylane_sync.php', 'handle_pennylane_sync',        true, 'admin'],
    ['GET',    '#^/admin/pennylane-sync-status$#', 'admin/pennylane_sync_status.php', 'handle_pennylane_sync_status', true, 'admin'],

    // ── Administration utilisateurs (admin uniquement) ───────────────────────
    ['GET',    '#^/admin/users$#',             'admin/users.php', 'handle_admin_users_list',   true, 'admin'],
    ['POST',   '#^/admin/users$#',             'admin/users.php', 'handle_admin_users_create', true, 'admin'],
    ['PUT',    '#^/admin/users/(?P<id>\d+)$#', 'admin/users.php', 'handle_admin_users_update', true, 'admin'],
    ['DELETE', '#^/admin/users/(?P<id>\d+)$#', 'admin/users.php', 'handle_admin_users_delete', true, 'admin'],
];

foreach ($routes as [$routeMethod, $pattern, $file, $handler, $needsAuth, $minRole]) {
    if ($routeMethod !== $method) {
        continue;
    }
    if (!preg_match($pattern, $path, $matches)) {
        continue;
    }

    $params = array_filter($matches, fn($k) => is_string($k), ARRAY_FILTER_USE_KEY);
    $user   = $needsAuth ? require_auth($minRole) : null;

    require_once __DIR__ . '/' . $file;
    $handler($method, $params, $user);
    exit;
}

json_error('Route introuvable', 404);
