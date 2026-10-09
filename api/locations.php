<?php

declare(strict_types=1);

function location_out(PDO $pdo, int $id): array
{
    $stmt = $pdo->prepare('SELECT id, chantier_id, libelle, prix_ht FROM chantier_locations WHERE id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch();

    return [
        'id'          => (int)$row['id'],
        'chantier_id' => (int)$row['chantier_id'],
        'libelle'     => $row['libelle'],
        'prix_ht'     => (float)$row['prix_ht'],
    ];
}

function validate_location_input(array $body): array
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

// GET /chantiers/{id}/locations — liste les locations d'un chantier
function handle_locations_list(string $method, array $params, ?array $user): void
{
    $chantierId = (int)($params['id'] ?? 0);
    if (!$chantierId) {
        json_error('Identifiant invalide', 400);
    }

    $stmt = get_pdo()->prepare(
        'SELECT id, chantier_id, libelle, prix_ht FROM chantier_locations WHERE chantier_id = ? ORDER BY id ASC'
    );
    $stmt->execute([$chantierId]);
    json_success($stmt->fetchAll());
}

// POST /chantiers/{id}/locations — crée une location
function handle_locations_create(string $method, array $params, ?array $user): void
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

    [$libelle, $prixHt] = validate_location_input(request_body());

    $pdo->prepare('INSERT INTO chantier_locations (chantier_id, libelle, prix_ht) VALUES (?, ?, ?)')
        ->execute([$chantierId, $libelle, $prixHt]);

    json_success(location_out($pdo, (int)$pdo->lastInsertId()), 'Location créée', 201);
}

// PUT /locations/{id} — met à jour une location
function handle_locations_update(string $method, array $params, ?array $user): void
{
    $id = (int)($params['id'] ?? 0);
    if (!$id) {
        json_error('Identifiant invalide', 400);
    }

    $pdo    = get_pdo();
    $exists = $pdo->prepare('SELECT id FROM chantier_locations WHERE id = ?');
    $exists->execute([$id]);
    if (!$exists->fetch()) {
        json_error('Location introuvable', 404);
    }

    [$libelle, $prixHt] = validate_location_input(request_body());

    $pdo->prepare('UPDATE chantier_locations SET libelle = ?, prix_ht = ? WHERE id = ?')
        ->execute([$libelle, $prixHt, $id]);

    json_success(location_out($pdo, $id), 'Location mise à jour');
}

// DELETE /locations/{id} — supprime une location
function handle_locations_delete(string $method, array $params, ?array $user): void
{
    $id = (int)($params['id'] ?? 0);
    if (!$id) {
        json_error('Identifiant invalide', 400);
    }

    $stmt = get_pdo()->prepare('DELETE FROM chantier_locations WHERE id = ?');
    $stmt->execute([$id]);

    if ($stmt->rowCount() === 0) {
        json_error('Location introuvable', 404);
    }

    json_success(null, 'Location supprimée');
}
