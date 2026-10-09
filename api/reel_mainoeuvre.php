<?php

declare(strict_types=1);

const REEL_MO_PERIODES = ['journee', 'matin', 'apres-midi'];

function reel_mo_out(PDO $pdo, int $id): array
{
    $stmt = $pdo->prepare('SELECT id, chantier_id, salarie_id, date, periode FROM chantier_reel_mainoeuvre WHERE id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch();

    return [
        'id'          => (int)$row['id'],
        'chantier_id' => (int)$row['chantier_id'],
        'salarie_id'  => (int)$row['salarie_id'],
        'date'        => $row['date'],
        'periode'     => $row['periode'],
    ];
}

// GET /chantiers/{id}/reel-mainoeuvre — liste les affectations réelles d'un chantier
function handle_reel_mo_list(string $method, array $params, ?array $user): void
{
    $chantierId = (int)($params['id'] ?? 0);
    if (!$chantierId) {
        json_error('Identifiant invalide', 400);
    }

    $stmt = get_pdo()->prepare(
        'SELECT id, chantier_id, salarie_id, date, periode FROM chantier_reel_mainoeuvre WHERE chantier_id = ? ORDER BY date ASC, id ASC'
    );
    $stmt->execute([$chantierId]);
    json_success($stmt->fetchAll());
}

// POST /chantiers/{id}/reel-mainoeuvre — crée une affectation réelle
function handle_reel_mo_create(string $method, array $params, ?array $user): void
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

    $body      = request_body();
    $salarieId = (int)($body['salarie_id'] ?? 0);
    $date      = trim((string)($body['date'] ?? ''));
    $periode   = in_array($body['periode'] ?? '', REEL_MO_PERIODES, true) ? $body['periode'] : 'journee';

    $errors = [];
    if (!$salarieId) {
        $errors['salarie_id'] = 'Salarié requis';
    }
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
        $errors['date'] = 'Date invalide';
    }
    if ($errors) {
        json_error('Données invalides', 400, $errors);
    }

    $dup = $pdo->prepare('SELECT id FROM chantier_reel_mainoeuvre WHERE chantier_id = ? AND date = ? AND salarie_id = ?');
    $dup->execute([$chantierId, $date, $salarieId]);
    if ($dup->fetch()) {
        json_error('Ce salarié est déjà affecté ce jour-là', 409);
    }

    $pdo->prepare(
        'INSERT INTO chantier_reel_mainoeuvre (chantier_id, salarie_id, date, periode) VALUES (?, ?, ?, ?)'
    )->execute([$chantierId, $salarieId, $date, $periode]);

    json_success(reel_mo_out($pdo, (int)$pdo->lastInsertId()), 'Affectation créée', 201);
}

// PUT /reel-mainoeuvre/{id} — met à jour le salarié et/ou la période d'une affectation
function handle_reel_mo_update(string $method, array $params, ?array $user): void
{
    $id = (int)($params['id'] ?? 0);
    if (!$id) {
        json_error('Identifiant invalide', 400);
    }

    $pdo  = get_pdo();
    $stmt = $pdo->prepare('SELECT chantier_id, date FROM chantier_reel_mainoeuvre WHERE id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) {
        json_error('Affectation introuvable', 404);
    }

    $body      = request_body();
    $salarieId = (int)($body['salarie_id'] ?? 0);
    $periode   = in_array($body['periode'] ?? '', REEL_MO_PERIODES, true) ? $body['periode'] : 'journee';

    if (!$salarieId) {
        json_error('Données invalides', 400, ['salarie_id' => 'Salarié requis']);
    }

    $dup = $pdo->prepare(
        'SELECT id FROM chantier_reel_mainoeuvre WHERE chantier_id = ? AND date = ? AND salarie_id = ? AND id != ?'
    );
    $dup->execute([$row['chantier_id'], $row['date'], $salarieId, $id]);
    if ($dup->fetch()) {
        json_error('Ce salarié est déjà affecté ce jour-là', 409);
    }

    $pdo->prepare('UPDATE chantier_reel_mainoeuvre SET salarie_id = ?, periode = ? WHERE id = ?')
        ->execute([$salarieId, $periode, $id]);

    json_success(reel_mo_out($pdo, $id), 'Affectation mise à jour');
}

// DELETE /reel-mainoeuvre/{id} — supprime une affectation réelle
function handle_reel_mo_delete(string $method, array $params, ?array $user): void
{
    $id = (int)($params['id'] ?? 0);
    if (!$id) {
        json_error('Identifiant invalide', 400);
    }

    $stmt = get_pdo()->prepare('DELETE FROM chantier_reel_mainoeuvre WHERE id = ?');
    $stmt->execute([$id]);

    if ($stmt->rowCount() === 0) {
        json_error('Affectation introuvable', 404);
    }

    json_success(null, 'Affectation supprimée');
}

// POST /chantiers/{id}/reel-mainoeuvre/init — remplace le réel par une copie du prévisionnel
function handle_reel_mo_init(string $method, array $params, ?array $user): void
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

    $pdo->beginTransaction();
    try {
        $pdo->prepare('DELETE FROM chantier_reel_mainoeuvre WHERE chantier_id = ?')->execute([$chantierId]);
        $pdo->prepare(
            'INSERT INTO chantier_reel_mainoeuvre (chantier_id, salarie_id, date, periode)
             SELECT chantier_id, salarie_id, date, periode FROM chantier_previsionnel WHERE chantier_id = ?'
        )->execute([$chantierId]);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    $stmt = $pdo->prepare(
        'SELECT id, chantier_id, salarie_id, date, periode FROM chantier_reel_mainoeuvre WHERE chantier_id = ? ORDER BY date ASC, id ASC'
    );
    $stmt->execute([$chantierId]);
    json_success($stmt->fetchAll(), 'Main d\'œuvre réelle initialisée depuis le prévisionnel');
}
