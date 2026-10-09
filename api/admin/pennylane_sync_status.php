<?php

declare(strict_types=1);

// "En cours" tant que la sentinelle de fin n'est pas écrite. Un log figé depuis
// 10 min (process tué, fatal error) n'est plus considéré actif — sinon la sync ne
// pourrait plus jamais être relancée depuis Paramètres.
function pennylane_sync_state(): array
{
    if (!file_exists(PENNYLANE_SYNC_LOG)) {
        return ['running' => false, 'lines' => []];
    }

    $content = (string)file_get_contents(PENNYLANE_SYNC_LOG);
    $lines   = array_values(array_filter(explode("\n", $content)));

    $tail    = implode("\n", array_slice($lines, -5));
    $stale   = time() - (int)filemtime(PENNYLANE_SYNC_LOG) > 600;
    $running = !empty($lines) && !$stale && !preg_match('/Pennylane Sync (OK|ERROR)/', $tail);

    return ['running' => $running, 'lines' => $lines];
}

function handle_pennylane_sync_status(string $method, array $params, ?array $user): void
{
    if ($method !== 'GET') {
        json_error('Méthode non supportée', 405);
    }

    json_success(pennylane_sync_state());
}
