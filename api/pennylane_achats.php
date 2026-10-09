<?php

declare(strict_types=1);

const PENNYLANE_RUBRIQUES = ['achats', 'locations', 'sous_traitants'];

// stored_name n'est jamais exposé au client : has_facture suffit à afficher l'icône PDF.
const PENNYLANE_ACHAT_SELECT = "
    SELECT a.id, a.entreprise, a.pennylane_id, a.invoice_number, a.label, a.filename,
           a.date_facture, a.date_echeance, a.montant_ht, a.montant_ttc, a.montant_tva,
           a.remaining_amount_with_tax, a.stored_name IS NOT NULL AS has_facture,
           a.chantier_id, a.rubrique, c.nom AS chantier_nom
    FROM pennylane_achats a
    LEFT JOIN chantiers c ON c.id = a.chantier_id";

function pennylane_achat_cast(array $row): array
{
    foreach (['montant_ht', 'montant_ttc', 'montant_tva', 'remaining_amount_with_tax'] as $k) {
        $row[$k] = $row[$k] === null ? null : (float)$row[$k];
    }
    $row['id']          = (int)$row['id'];
    $row['has_facture'] = (bool)$row['has_facture'];
    $row['chantier_id'] = $row['chantier_id'] === null ? null : (int)$row['chantier_id'];
    return $row;
}

// GET /pennylane-achats?q=&entreprise=&statut=a_affecter|affectees&page=
function handle_pennylane_achats_list(string $method, array $params, ?array $user): void
{
    $q          = trim((string)($_GET['q'] ?? ''));
    $entreprise = (string)($_GET['entreprise'] ?? '');
    $statut     = (string)($_GET['statut'] ?? '');
    $page       = max(1, (int)($_GET['page'] ?? 1));
    $per_page   = 50;

    $where = [];
    $binds = [];
    if ($q !== '') {
        $where[] = '(a.label LIKE ? OR a.invoice_number LIKE ? OR a.filename LIKE ?)';
        array_push($binds, "%{$q}%", "%{$q}%", "%{$q}%");
    }
    if (in_array($entreprise, ['Moncomble', 'RVM'], true)) {
        $where[] = 'a.entreprise = ?';
        $binds[] = $entreprise;
    }
    if ($statut === 'a_affecter') {
        $where[] = 'a.chantier_id IS NULL';
    } elseif ($statut === 'affectees') {
        $where[] = 'a.chantier_id IS NOT NULL';
    }
    $sql_where = $where ? 'WHERE ' . implode(' AND ', $where) : '';

    $pdo        = get_pdo();
    $count_stmt = $pdo->prepare("SELECT COUNT(*) FROM pennylane_achats a {$sql_where}");
    $count_stmt->execute($binds);
    $total = (int)$count_stmt->fetchColumn();

    $offset = ($page - 1) * $per_page;
    $stmt   = $pdo->prepare(
        PENNYLANE_ACHAT_SELECT . " {$sql_where}
         ORDER BY a.date_facture DESC, a.id DESC
         LIMIT {$per_page} OFFSET {$offset}"
    );
    $stmt->execute($binds);

    json_success([
        'items' => array_map('pennylane_achat_cast', $stmt->fetchAll()),
        'total' => $total,
        'page'  => $page,
        'pages' => max(1, (int)ceil($total / $per_page)),
    ]);
}

// GET /chantiers/{id}/pennylane-achats — factures rattachées à un chantier (colonne Réel)
function handle_pennylane_achats_by_chantier(string $method, array $params, ?array $user): void
{
    $chantierId = (int)($params['id'] ?? 0);
    if (!$chantierId) {
        json_error('Identifiant invalide', 400);
    }

    $stmt = get_pdo()->prepare(PENNYLANE_ACHAT_SELECT . ' WHERE a.chantier_id = ? ORDER BY a.date_facture ASC, a.id ASC');
    $stmt->execute([$chantierId]);
    json_success(array_map('pennylane_achat_cast', $stmt->fetchAll()));
}

// PUT /pennylane-achats/{id} — rattache/détache une facture : { chantier_id, rubrique }
function handle_pennylane_achats_update(string $method, array $params, ?array $user): void
{
    $id = (int)($params['id'] ?? 0);
    if (!$id) {
        json_error('Identifiant invalide', 400);
    }

    $pdo    = get_pdo();
    $exists = $pdo->prepare('SELECT id FROM pennylane_achats WHERE id = ?');
    $exists->execute([$id]);
    if (!$exists->fetch()) {
        json_error('Facture introuvable', 404);
    }

    $body       = request_body();
    $chantierId = ($body['chantier_id'] ?? null) ? (int)$body['chantier_id'] : null;
    $rubrique   = ($body['rubrique'] ?? '') !== '' ? (string)$body['rubrique'] : null;

    $errors = [];
    if ($rubrique !== null && !in_array($rubrique, PENNYLANE_RUBRIQUES, true)) {
        $errors['rubrique'] = 'Rubrique invalide';
    }
    if ($chantierId !== null) {
        $chantier = $pdo->prepare('SELECT id FROM chantiers WHERE id = ?');
        $chantier->execute([$chantierId]);
        if (!$chantier->fetch()) {
            $errors['chantier_id'] = 'Chantier introuvable';
        } elseif ($rubrique === null) {
            $errors['rubrique'] = 'Rubrique requise pour rattacher la facture à un chantier';
        }
    }
    if ($errors) {
        json_error(reset($errors), 400, $errors);
    }

    // rubrique_updated_at ne bouge que si la rubrique change : c'est la référence de
    // pennylane_apply_known_rubrique() (sync) pour les prochaines factures du fournisseur.
    $pdo->prepare(
        'UPDATE pennylane_achats
         SET rubrique_updated_at = IF(rubrique <=> ?, rubrique_updated_at, NOW()),
             chantier_id = ?, rubrique = ?
         WHERE id = ?'
    )->execute([$rubrique, $chantierId, $rubrique, $id]);

    $stmt = $pdo->prepare(PENNYLANE_ACHAT_SELECT . ' WHERE a.id = ?');
    $stmt->execute([$id]);
    json_success(pennylane_achat_cast($stmt->fetch()), 'Facture mise à jour');
}

// GET /pennylane-achats/{id}/facture[?inline=1]
function handle_pennylane_achat_facture(string $method, array $params, ?array $user): void
{
    serve_pennylane_facture_pdf((int)($params['id'] ?? 0));
}
