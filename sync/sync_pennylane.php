<?php

declare(strict_types=1);

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/fetch_pennylane_achats.php';

$start = microtime(true);
sync_log("=== Pennylane Sync START — " . date('Y-m-d H:i:s') . " ===");

$counts = [];
$errors = [];

// Une entreprise en échec n'empêche pas la sync de l'autre (sociétés Pennylane distinctes).
foreach (PENNYLANE_API_TOKENS as $entreprise => $token) {
    if ($token === '') {
        sync_log("  [WARN] {$entreprise} : PENNYLANE_API_TOKEN_" . strtoupper($entreprise) . " vide — ignorée");
        continue;
    }
    try {
        $counts[] = "{$entreprise} " . fetch_and_upsert_pennylane_achats($entreprise, $token);
    } catch (\Throwable $e) {
        $errors[] = $entreprise;
        sync_log("[ERROR] {$entreprise} : " . $e->getMessage());
    }
}

$duree = round(microtime(true) - $start, 2);

if ($errors) {
    sync_log("=== Pennylane Sync ERROR — " . implode(', ', $errors) . " en échec — {$duree}s ===");
    exit(1);
}

sync_log("=== Pennylane Sync OK — " . ($counts ? implode(' · ', $counts) . " achats" : "aucune entreprise configurée") . " — {$duree}s ===");
