<?php

declare(strict_types=1);

require_once __DIR__ . '/../config.php';

function sync_log(string $msg): void
{
    echo '[' . date('H:i:s') . '] ' . $msg . PHP_EOL;
}

// ── HTTP helper ───────────────────────────────────────────────────────────────

// Moncomble et RVM sont deux sociétés Pennylane : le token est passé par appel
// (PENNYLANE_API_TOKENS dans config.php) au lieu d'une constante unique.
function pennylane_curl(string $url, string $token): array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER     => [
            'Authorization: Bearer ' . $token,
            'Accept: application/json',
        ],
        CURLOPT_TIMEOUT        => SYNC_TIMEOUT,
        CURLOPT_SSL_VERIFYPEER => true,
    ]);

    $body = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err  = curl_error($ch);
    curl_close($ch);

    if ($body === false) {
        throw new \RuntimeException("Pennylane cURL error: {$err}");
    }
    if ($code >= 400) {
        throw new \RuntimeException("Pennylane API HTTP {$code}: " . substr((string)$body, 0, 200));
    }

    $data = json_decode((string)$body, true);
    if (!is_array($data)) {
        throw new \RuntimeException("Pennylane API: réponse JSON invalide");
    }

    return $data;
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Fetches all supplier invoices of one Pennylane company via cursor pagination
 * and upserts them in DB. Returns the number of rows processed.
 */
function fetch_and_upsert_pennylane_achats(string $entreprise, string $token): int
{
    $url      = PENNYLANE_BASE_URL . '/supplier_invoices';
    $total    = 0;
    $page     = 1;
    $seen_ids = [];

    sync_log("  → Pennylane {$entreprise} — récupération des factures fournisseurs…");

    do {
        $data     = pennylane_curl($url, $token);
        $items    = $data['items']       ?? [];
        $has_more = (bool)($data['has_more'] ?? false);
        $cursor   = $data['next_cursor']  ?? null;

        foreach ($items as $item) {
            $id = $item['id'] ?? null;
            if ($id === null) {
                continue;
            }
            $seen_ids[] = (int)$id;

            try {
                upsert_pennylane_achat($entreprise, $item);
                $total++;
            } catch (\Throwable $e) {
                sync_log("  [WARN] Achat Pennylane #{$id}: " . $e->getMessage());
            }
        }

        sync_log("  → Page {$page} — {$total} achats traités");
        $page++;

        if ($has_more && $cursor !== null) {
            $url = PENNYLANE_BASE_URL . '/supplier_invoices?cursor=' . urlencode($cursor);
        }
    } while ($has_more && $cursor !== null);

    $deleted = delete_pennylane_achats_absents($entreprise, $seen_ids);

    sync_log("  → {$total} achats Pennylane {$entreprise} insérés/mis à jour"
        . ($deleted > 0 ? ", {$deleted} supprimé(s) (absents de l'API)" : ""));

    return $total;
}

/**
 * Supprime les achats en base dont l'id Pennylane n'a pas été revu lors du dernier
 * fetch complet de cette entreprise (facture supprimée/archivée côté Pennylane). Le
 * fetch parcourt tout le curseur sans filtre de date, donc $seen_ids représente
 * l'intégralité des factures actuellement exposées par l'API.
 */
function delete_pennylane_achats_absents(string $entreprise, array $seen_ids): int
{
    if (!$seen_ids) {
        sync_log("  [WARN] Aucune facture reçue de l'API Pennylane — suppression annulée par sécurité");
        return 0;
    }

    $pdo          = get_pdo();
    $placeholders = implode(',', array_fill(0, count($seen_ids), '?'));
    $stmt = $pdo->prepare(
        "SELECT id, pennylane_id, stored_name, chantier_id FROM pennylane_achats
         WHERE entreprise = ? AND pennylane_id NOT IN ({$placeholders})"
    );
    $stmt->execute([$entreprise, ...$seen_ids]);
    $absents = $stmt->fetchAll();

    foreach ($absents as $row) {
        // Une facture rattachée à un chantier disparaît aussi de son Réel : on le trace.
        if ($row['chantier_id'] !== null) {
            sync_log("  [WARN] Achat #{$row['pennylane_id']} supprimé de Pennylane — retiré du chantier #{$row['chantier_id']}");
        }
        if ($row['stored_name']) {
            @unlink(PENNYLANE_STORAGE_DIR . '/' . $row['stored_name']);
        }
        $pdo->prepare("DELETE FROM pennylane_achats WHERE id = ?")->execute([$row['id']]);
    }

    return count($absents);
}

// ── DB upserts ────────────────────────────────────────────────────────────────

function upsert_pennylane_achat(string $entreprise, array $item): void
{
    $id = (int)$item['id'];

    $supplier_id = isset($item['supplier']['id']) ? (int)$item['supplier']['id'] : null;

    $check = get_pdo()->prepare("SELECT 1 FROM pennylane_achats WHERE entreprise = ? AND pennylane_id = ?");
    $check->execute([$entreprise, $id]);
    $isNew = !$check->fetchColumn();

    // chantier_id / rubrique / stored_name absents de l'UPDATE : le rattachement
    // saisi dans l'app et le PDF déjà téléchargé ne sont jamais écrasés par la sync.
    get_pdo()->prepare(
        "INSERT INTO pennylane_achats
             (entreprise, pennylane_id, invoice_number, label, filename,
              date_facture, date_echeance, currency,
              montant_ttc, montant_ht, montant_tva,
              payment_status, accounting_status,
              remaining_amount_with_tax, public_file_url,
              archived_at, pennylane_supplier_id,
              pennylane_created_at, pennylane_updated_at)
         VALUES
             (:entreprise, :id, :invoice_number, :label, :filename,
              :date_facture, :date_echeance, :currency,
              :montant_ttc, :montant_ht, :montant_tva,
              :payment_status, :accounting_status,
              :remaining_with_tax, :public_file_url,
              :archived_at, :supplier_id,
              :pennylane_created_at, :pennylane_updated_at)
         ON DUPLICATE KEY UPDATE
             invoice_number            = VALUES(invoice_number),
             label                     = VALUES(label),
             filename                  = VALUES(filename),
             date_facture              = VALUES(date_facture),
             date_echeance             = VALUES(date_echeance),
             montant_ttc               = VALUES(montant_ttc),
             montant_ht                = VALUES(montant_ht),
             montant_tva               = VALUES(montant_tva),
             payment_status            = VALUES(payment_status),
             accounting_status         = VALUES(accounting_status),
             remaining_amount_with_tax = VALUES(remaining_amount_with_tax),
             public_file_url           = VALUES(public_file_url),
             archived_at               = VALUES(archived_at),
             pennylane_supplier_id     = VALUES(pennylane_supplier_id),
             pennylane_updated_at      = VALUES(pennylane_updated_at)"
    )->execute([
        ':entreprise'           => $entreprise,
        ':id'                   => $id,
        ':invoice_number'       => pennylane_string($item['invoice_number'] ?? null),
        ':label'                => pennylane_string($item['label']          ?? null),
        ':filename'             => pennylane_string($item['filename']       ?? null),
        ':date_facture'         => pennylane_string($item['date']           ?? null),
        ':date_echeance'        => pennylane_string($item['deadline']       ?? null),
        ':currency'             => $item['currency'] ?? 'EUR',
        ':montant_ttc'          => pennylane_amount($item['currency_amount']            ?? null),
        ':montant_ht'           => pennylane_amount($item['currency_amount_before_tax'] ?? null),
        ':montant_tva'          => pennylane_amount($item['currency_tax']               ?? null),
        ':payment_status'       => $item['payment_status']    ?? null,
        ':accounting_status'    => $item['accounting_status'] ?? null,
        ':remaining_with_tax'   => pennylane_amount($item['remaining_amount_with_tax'] ?? null),
        ':public_file_url'      => $item['public_file_url'] ?? null,
        ':archived_at'          => pennylane_datetime($item['archived_at'] ?? null),
        ':supplier_id'          => $supplier_id,
        ':pennylane_created_at' => pennylane_datetime($item['created_at'] ?? null),
        ':pennylane_updated_at' => pennylane_datetime($item['updated_at'] ?? null),
    ]);

    // Nouvel achat d'un fournisseur déjà classé : hérite de sa dernière rubrique
    // connue (achats / locations / sous_traitants). Le chantier reste à choisir à la
    // main. Ne touche jamais un achat déjà en base.
    if ($isNew && $supplier_id !== null) {
        pennylane_apply_known_rubrique($entreprise, $supplier_id, $id);
    }

    pennylane_ensure_facture_pdf($entreprise, $id, $item['public_file_url'] ?? null);
}

// rubrique_updated_at n'est posé que par PUT /pennylane-achats/{id} (choix manuel),
// jamais par la sync — updated_at, lui, bouge à chaque run et ne dit rien du dernier choix.
function pennylane_apply_known_rubrique(string $entreprise, int $supplierId, int $newAchatId): void
{
    $pdo  = get_pdo();
    $stmt = $pdo->prepare(
        "SELECT rubrique
         FROM pennylane_achats
         WHERE entreprise = ? AND pennylane_supplier_id = ? AND rubrique IS NOT NULL
         ORDER BY rubrique_updated_at DESC
         LIMIT 1"
    );
    $stmt->execute([$entreprise, $supplierId]);
    $rubrique = $stmt->fetchColumn();
    if (!$rubrique) {
        return;
    }

    $pdo->prepare(
        "UPDATE pennylane_achats SET rubrique = ? WHERE entreprise = ? AND pennylane_id = ?"
    )->execute([$rubrique, $entreprise, $newAchatId]);
}

// ── PDF de facture ────────────────────────────────────────────────────────────
// Télécharge le PDF pointé par public_file_url et le stocke localement, une seule
// fois par facture (idempotent — la sync repasse sur CHAQUE facture à chaque
// exécution, pagination complète sans filtre de date ; retélécharger à chaque run
// serait inutilement coûteux en réseau/E-S).
function pennylane_ensure_facture_pdf(string $entreprise, int $id, ?string $publicFileUrl): void
{
    if ($publicFileUrl === null || $publicFileUrl === '') {
        return;
    }

    $stmt = get_pdo()->prepare("SELECT stored_name FROM pennylane_achats WHERE entreprise = ? AND pennylane_id = ?");
    $stmt->execute([$entreprise, $id]);
    $existing = $stmt->fetchColumn();
    if ($existing && is_file(PENNYLANE_STORAGE_DIR . '/' . $existing)) {
        return; // déjà téléchargé
    }

    // Petite pause avant chaque téléchargement : lors d'un premier backfill, toutes
    // les factures sont "nouvelles" et seraient sinon téléchargées d'affilée sans
    // délai, déclenchant le rate limit (HTTP 429) dès les premières dizaines.
    usleep(300000);

    try {
        $storedName = pennylane_download_facture_pdf($publicFileUrl);
    } catch (\Throwable $e) {
        sync_log("  [WARN] Téléchargement PDF facture #{$id} ({$entreprise}) : " . $e->getMessage());
        return;
    }

    get_pdo()->prepare("UPDATE pennylane_achats SET stored_name = ? WHERE entreprise = ? AND pennylane_id = ?")
        ->execute([$storedName, $entreprise, $id]);
}

// Nom sur disque généré aléatoirement (bin2hex(random_bytes(16))) — aucun lien avec
// l'URL/le nom d'origine, élimine toute traversée de chemin. public_file_url est un
// lien Pennylane "public" (pré-signé) — pas d'en-tête Authorization envoyé.
//
// Retry avec backoff exponentiel sur HTTP 429 uniquement (rate limit) : 4 tentatives,
// 1s puis 2s puis 4s. Les autres erreurs HTTP échouent immédiatement.
function pennylane_download_facture_pdf(string $url): string
{
    $maxAttempts = 4;
    $delaySec    = 1;

    for ($attempt = 1; $attempt <= $maxAttempts; $attempt++) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => SYNC_TIMEOUT,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_FOLLOWLOCATION => true,
        ]);

        $body = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err  = curl_error($ch);
        curl_close($ch);

        if ($body === false) {
            throw new \RuntimeException("cURL error: {$err}");
        }

        if ($code === 429 && $attempt < $maxAttempts) {
            sleep($delaySec);
            $delaySec *= 2;
            continue;
        }
        if ($code >= 400) {
            throw new \RuntimeException("HTTP {$code}" . ($code === 429 ? " (rate limit après {$maxAttempts} tentatives)" : ""));
        }

        if (!is_dir(PENNYLANE_STORAGE_DIR)) {
            mkdir(PENNYLANE_STORAGE_DIR, 0777, true);
        }

        $storedName = bin2hex(random_bytes(16)) . '.pdf';
        file_put_contents(PENNYLANE_STORAGE_DIR . '/' . $storedName, $body);

        return $storedName;
    }

    throw new \RuntimeException("Échec inattendu du téléchargement"); // inatteignable
}

// ── Type helpers ──────────────────────────────────────────────────────────────

function pennylane_string(mixed $val): ?string
{
    if ($val === null || $val === '') {
        return null;
    }
    return (string)$val;
}

function pennylane_amount(mixed $val): ?float
{
    if ($val === null || $val === '') {
        return null;
    }
    return (float)$val;
}

function pennylane_datetime(?string $val): ?string
{
    if ($val === null || $val === '') {
        return null;
    }
    try {
        return (new \DateTimeImmutable($val))->format('Y-m-d H:i:s');
    } catch (\Exception) {
        return null;
    }
}
