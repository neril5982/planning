<?php

declare(strict_types=1);

require_once __DIR__ . '/pennylane_sync_status.php';

function handle_pennylane_sync(string $method, array $params, ?array $user): void
{
    if ($method !== 'POST') {
        json_error('Méthode non supportée', 405);
    }
    if (pennylane_sync_state()['running']) {
        json_error('Une synchronisation Pennylane est déjà en cours', 409);
    }

    file_put_contents(PENNYLANE_SYNC_LOG, '');

    $sync_script = escapeshellarg(__DIR__ . '/../../sync/sync_pennylane.php');
    $log_file    = escapeshellarg(PENNYLANE_SYNC_LOG);
    exec("php {$sync_script} >> {$log_file} 2>&1 &");

    json_success(
        ['sync_launched' => true],
        'Synchronisation Pennylane lancée en arrière-plan.'
    );
}
