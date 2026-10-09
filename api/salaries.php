<?php

declare(strict_types=1);

function validate_salarie_input(array $body): array
{
    $nom          = trim((string)($body['nom'] ?? ''));
    $prenom       = trim((string)($body['prenom'] ?? ''));
    $cout_horaire = $body['cout_horaire'] ?? null;
    $date_sortie  = trim((string)($body['date_sortie'] ?? ''));

    $errors = [];
    if ($nom === '') {
        $errors['nom'] = 'Nom requis';
    }
    if ($prenom === '') {
        $errors['prenom'] = 'Prénom requis';
    }
    if (!is_numeric($cout_horaire) || (float)$cout_horaire < 0) {
        $errors['cout_horaire'] = 'Coût horaire invalide';
    }
    if ($date_sortie !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $date_sortie)) {
        $errors['date_sortie'] = 'Date de sortie invalide';
    }

    if ($errors) {
        json_error('Données invalides', 400, $errors);
    }

    return [$nom, $prenom, (float)$cout_horaire, $date_sortie ?: null];
}

// GET /salaries — liste tous les salariés
function handle_salaries_list(string $method, array $params, ?array $user): void
{
    $rows = get_pdo()->query(
        'SELECT id, nom, prenom, cout_horaire, date_sortie, created_at, updated_at FROM salaries ORDER BY nom ASC, prenom ASC'
    )->fetchAll();
    json_success($rows);
}

// POST /salaries — crée un salarié
function handle_salaries_create(string $method, array $params, ?array $user): void
{
    [$nom, $prenom, $cout_horaire, $date_sortie] = validate_salarie_input(request_body());

    $pdo = get_pdo();
    $pdo->prepare('INSERT INTO salaries (nom, prenom, cout_horaire, date_sortie) VALUES (?, ?, ?, ?)')
        ->execute([$nom, $prenom, $cout_horaire, $date_sortie]);
    $id = (int)$pdo->lastInsertId();

    $stmt = $pdo->prepare('SELECT id, nom, prenom, cout_horaire, date_sortie, created_at, updated_at FROM salaries WHERE id = ?');
    $stmt->execute([$id]);
    json_success($stmt->fetch(), 'Salarié créé', 201);
}

// PUT /salaries/{id} — met à jour un salarié
function handle_salaries_update(string $method, array $params, ?array $user): void
{
    $id = (int)($params['id'] ?? 0);
    if (!$id) {
        json_error('Identifiant invalide', 400);
    }

    $pdo    = get_pdo();
    $exists = $pdo->prepare('SELECT id FROM salaries WHERE id = ?');
    $exists->execute([$id]);
    if (!$exists->fetch()) {
        json_error('Salarié introuvable', 404);
    }

    [$nom, $prenom, $cout_horaire, $date_sortie] = validate_salarie_input(request_body());

    $pdo->prepare('UPDATE salaries SET nom = ?, prenom = ?, cout_horaire = ?, date_sortie = ? WHERE id = ?')
        ->execute([$nom, $prenom, $cout_horaire, $date_sortie, $id]);

    $stmt = $pdo->prepare('SELECT id, nom, prenom, cout_horaire, date_sortie, created_at, updated_at FROM salaries WHERE id = ?');
    $stmt->execute([$id]);
    json_success($stmt->fetch(), 'Salarié mis à jour');
}

// DELETE /salaries/{id} — supprime un salarié
function handle_salaries_delete(string $method, array $params, ?array $user): void
{
    $id = (int)($params['id'] ?? 0);
    if (!$id) {
        json_error('Identifiant invalide', 400);
    }

    $stmt = get_pdo()->prepare('DELETE FROM salaries WHERE id = ?');
    $stmt->execute([$id]);

    if ($stmt->rowCount() === 0) {
        json_error('Salarié introuvable', 404);
    }

    json_success(null, 'Salarié supprimé');
}
