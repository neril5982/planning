<?php

declare(strict_types=1);

function sous_traitant_out(PDO $pdo, int $id): array
{
    $stmt = $pdo->prepare('SELECT id, chantier_id, libelle, prix_ht FROM chantier_sous_traitants WHERE id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch();

    return [
        'id'          => (int)$row['id'],
        'chantier_id' => (int)$row['chantier_id'],
        'libelle'     => $row['libelle'],
        'prix_ht'     => (float)$row['prix_ht'],
    ];
}

function validate_sous_traitant_input(array $body): array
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

// GET /chantiers/{id}/sous-traitants — liste les sous-traitants d'un chantier
function handle_sous_traitants_list(string $method, array $params, ?array $user): void
{
    $chantierId = (int)($params['id'] ?? 0);
    if (!$chantierId) {
        json_error('Identifiant invalide', 400);
    }

    $stmt = get_pdo()->prepare(
        'SELECT id, chantier_id, libelle, prix_ht FROM chantier_sous_traitants WHERE chantier_id = ? ORDER BY id ASC'
    );
    $stmt->execute([$chantierId]);
    json_success($stmt->fetchAll());
}

// POST /chantiers/{id}/sous-traitants — crée un sous-traitant
function handle_sous_traitants_create(string $method, array $params, ?array $user): void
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

    [$libelle, $prixHt] = validate_sous_traitant_input(request_body());

    $pdo->prepare('INSERT INTO chantier_sous_traitants (chantier_id, libelle, prix_ht) VALUES (?, ?, ?)')
        ->execute([$chantierId, $libelle, $prixHt]);

    json_success(sous_traitant_out($pdo, (int)$pdo->lastInsertId()), 'Sous-traitant créé', 201);
}

// PUT /sous-traitants/{id} — met à jour un sous-traitant
function handle_sous_traitants_update(string $method, array $params, ?array $user): void
{
    $id = (int)($params['id'] ?? 0);
    if (!$id) {
        json_error('Identifiant invalide', 400);
    }

    $pdo    = get_pdo();
    $exists = $pdo->prepare('SELECT id FROM chantier_sous_traitants WHERE id = ?');
    $exists->execute([$id]);
    if (!$exists->fetch()) {
        json_error('Sous-traitant introuvable', 404);
    }

    [$libelle, $prixHt] = validate_sous_traitant_input(request_body());

    $pdo->prepare('UPDATE chantier_sous_traitants SET libelle = ?, prix_ht = ? WHERE id = ?')
        ->execute([$libelle, $prixHt, $id]);

    json_success(sous_traitant_out($pdo, $id), 'Sous-traitant mis à jour');
}

// DELETE /sous-traitants/{id} — supprime un sous-traitant
function handle_sous_traitants_delete(string $method, array $params, ?array $user): void
{
    $id = (int)($params['id'] ?? 0);
    if (!$id) {
        json_error('Identifiant invalide', 400);
    }

    $stmt = get_pdo()->prepare('DELETE FROM chantier_sous_traitants WHERE id = ?');
    $stmt->execute([$id]);

    if ($stmt->rowCount() === 0) {
        json_error('Sous-traitant introuvable', 404);
    }

    json_success(null, 'Sous-traitant supprimé');
}
