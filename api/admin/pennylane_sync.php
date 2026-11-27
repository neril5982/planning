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

    if (@file_put_contents(PENNYLANE_SYNC_LOG, '') === false) {
        json_error('Le fichier de log n\'est pas accessible en écriture : ' . PENNYLANE_SYNC_LOG
            . ' (droits du dossier logs/ pour l\'utilisateur PHP)', 500);
    }
    @unlink(PENNYLANE_SYNC_PID);

    $php         = escapeshellarg(PHP_CLI_BINARY);
    $sync_script = escapeshellarg(__DIR__ . '/../../sync/sync_pennylane.php');
    $log_file    = escapeshellarg(PENNYLANE_SYNC_LOG);
    $out         = [];
    exec("{$php} {$sync_script} >> {$log_file} 2>&1 & echo \$!", $out);

    $pid = (int)($out[0] ?? 0);
    if ($pid > 0) {
        file_put_contents(PENNYLANE_SYNC_PID, (string)$pid);
    }

    json_success(
        ['sync_launched' => true, 'pid' => $pid],
        'Synchronisation Pennylane lancée en arrière-plan.'
    );
}
