<?php

declare(strict_types=1);

function achat_out(PDO $pdo, int $id): array
{
    $stmt = $pdo->prepare('SELECT id, chantier_id, libelle, prix_ht FROM chantier_achats WHERE id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch();

    return [
        'id'          => (int)$row['id'],
        'chantier_id' => (int)$row['chantier_id'],
        'libelle'     => $row['libelle'],
        'prix_ht'     => (float)$row['prix_ht'],
    ];
}

function validate_achat_input(array $body): array
{
    $libelle = trim((string)($body['libelle'] ?? ''));
    $prixHt  = $body['prix_ht'] ?? null;

    $errors = [];
    if ($libelle === '') {
        $errors['libelle'] = 'Libellé requis';
    }
    if (!is_numeric($prixHt) || (float)$prixHt < 0) {
        $errors['prix_ht'] = 'Montant invalide';
    }
    if ($errors) {
        json_error('Données invalides', 400, $errors);
    }

    return [$libelle, (float)$prixHt];
}

// GET /chantiers/{id}/achats — liste les achats d'un chantier
function handle_achats_list(string $method, array $params, ?array $user): void
{
    $chantierId = (int)($params['id'] ?? 0);
    if (!$chantierId) {
        json_error('Identifiant invalide', 400);
    }

    $stmt = get_pdo()->prepare(
        'SELECT id, chantier_id, libelle, prix_ht FROM chantier_achats WHERE chantier_id = ? ORDER BY id ASC'
    );
    $stmt->execute([$chantierId]);
    json_success($stmt->fetchAll());
}

// POST /chantiers/{id}/achats — crée un achat
function handle_achats_create(string $method, array $params, ?array $user): void
{
    $chantierId = (int)($params['id'] ?? 0);
    if (!$chantierId) {
        json_error('Identifiant invalide', 400);
    }

    $pdo    = get_pdo();
    $exists = $pdo->prepare('SELECT id FROM chantiers WHERE id = ?');
    $exists->execute([$chantierId]);
    if (!$exists->fetch()) {
        json_error('Chantier introuvable', 404);
    }

    [$libelle, $prixHt] = validate_achat_input(request_body());

    $pdo->prepare('INSERT INTO chantier_achats (chantier_id, libelle, prix_ht) VALUES (?, ?, ?)')
        ->execute([$chantierId, $libelle, $prixHt]);

    json_success(achat_out($pdo, (int)$pdo->lastInsertId()), 'Achat créé', 201);
}

// PUT /achats/{id} — met à jour un achat
function handle_achats_update(string $method, array $params, ?array $user): void
{
    $id = (int)($params['id'] ?? 0);
    if (!$id) {
        json_error('Identifiant invalide', 400);
    }

    $pdo    = get_pdo();
    $exists = $pdo->prepare('SELECT id FROM chantier_achats WHERE id = ?');
    $exists->execute([$id]);
    if (!$exists->fetch()) {
        json_error('Achat introuvable', 404);
    }

    [$libelle, $prixHt] = validate_achat_input(request_body());

    $pdo->prepare('UPDATE chantier_achats SET libelle = ?, prix_ht = ? WHERE id = ?')
        ->execute([$libelle, $prixHt, $id]);

    json_success(achat_out($pdo, $id), 'Achat mis à jour');
}

// DELETE /achats/{id} — supprime un achat
function handle_achats_delete(string $method, array $params, ?array $user): void
{
    $id = (int)($params['id'] ?? 0);
    if (!$id) {
        json_error('Identifiant invalide', 400);
    }

    $stmt = get_pdo()->prepare('DELETE FROM chantier_achats WHERE id = ?');
    $stmt->execute([$id]);

    if ($stmt->rowCount() === 0) {
        json_error('Achat introuvable', 404);
    }

    json_success(null, 'Achat supprimé');
}
