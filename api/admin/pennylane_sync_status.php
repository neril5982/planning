<?php

declare(strict_types=1);

function pennylane_sync_pid_alive(int $pid): bool
{
    if ($pid <= 0) {
        return false;
    }
    // Linux : /proc/{pid}/stat donne l'état. Un processus terminé mais pas encore récupéré par
    // son parent (zombie « Z », fréquent quand php-fpm est PID 1 dans Docker) n'est pas vivant.
    $stat = @file_get_contents("/proc/{$pid}/stat");
    if ($stat !== false) {
        $state = substr(trim(substr($stat, (int)strrpos($stat, ')') + 1)), 0, 1);
        return $state !== 'Z' && $state !== 'X';
    }
    if (is_dir('/proc/self')) {
        return false; // /proc disponible mais PID absent → terminé
    }
    return function_exists('posix_kill') && posix_kill($pid, 0);
}

// "En cours" tant que la sentinelle de fin n'est pas écrite ET que le processus lancé
// (PID dans PENNYLANE_SYNC_PID) est vivant. Un processus mort sans sentinelle (php CLI
// introuvable, fatal error, droits…) = échec : relançable immédiatement, le log montre la cause.
// Sans fichier PID (ancien lancement), repli sur l'heuristique « log figé depuis 10 min ».
function pennylane_sync_state(): array
{
    if (!file_exists(PENNYLANE_SYNC_LOG)) {
        return ['running' => false, 'failed' => false, 'lines' => []];
    }

    $content = (string)file_get_contents(PENNYLANE_SYNC_LOG);
    $lines   = array_values(array_filter(explode("\n", $content)));
    $tail    = implode("\n", array_slice($lines, -5));
    $done    = (bool)preg_match('/Pennylane Sync (OK|ERROR)/', $tail);

    if ($done || !$lines) {
        return ['running' => false, 'failed' => false, 'lines' => $lines];
    }

    $pid = is_file(PENNYLANE_SYNC_PID) ? (int)file_get_contents(PENNYLANE_SYNC_PID) : 0;
    if ($pid > 0) {
        $alive = pennylane_sync_pid_alive($pid);
    } else {
        $alive = time() - (int)filemtime(PENNYLANE_SYNC_LOG) <= 600;
    }

    if (!$alive) {
        $lines[] = '[ERROR] Le processus de synchronisation s\'est arrêté sans terminer (voir les lignes ci-dessus).';
    }

    return ['running' => $alive, 'failed' => !$alive, 'lines' => $lines];
}

function handle_pennylane_sync_status(string $method, array $params, ?array $user): void
{
    if ($method !== 'GET') {
        json_error('Méthode non supportée', 405);
    }

    json_success(pennylane_sync_state());
}
