<?php

declare(strict_types=1);

const DEVIS_LIGNE_TYPES = ['section', 'article', 'texte'];
const DEVIS_ENTREPRISES = ['Moncomble', 'RVM'];
const DEVIS_TAUX_TVA    = [0.0, 5.5, 10.0, 20.0];
const DEVIS_REMISE_TYPES = ['pct', 'montant'];

const DEVIS_ECHEANCIER_DEFAUT = [
    ['libelle' => 'Acompte à la commande',          'pourcentage' => 30],
    ['libelle' => 'Situation début d\'avancement',  'pourcentage' => 30],
    ['libelle' => 'Situation avancement',           'pourcentage' => 30],
    ['libelle' => 'À réception des travaux',        'pourcentage' => 10],
];

const DEVIS_MENTIONS_DEFAUT = 'Non repris tous travaux non explicitement décrits dans le présent devis.';

const DEVIS_COLUMNS = 'id, numero, entreprise, statut, date_devis, date_validite, client_nom, client_adresse,
    chantier_adresse, objet, taux_tva, moyen_reglement, echeancier, date_limite_reglement, mentions,
    remise_type, remise_valeur, total_ht, total_ttc, finalise_at, created_at, updated_at';

function devis_row_out(array $row): array
{
    return [
        'id'                    => (int)$row['id'],
        'numero'                => $row['numero'],
        'entreprise'            => $row['entreprise'],
        'statut'                => $row['statut'],
        'date_devis'            => $row['date_devis'],
        'date_validite'         => $row['date_validite'],
        'client_nom'            => $row['client_nom'],
        'client_adresse'        => $row['client_adresse'] ?? '',
        'chantier_adresse'      => $row['chantier_adresse'] ?? '',
        'objet'                 => $row['objet'] ?? '',
        'taux_tva'              => (float)$row['taux_tva'],
        'moyen_reglement'       => $row['moyen_reglement'] ?? '',
        'echeancier'            => $row['echeancier'] ? json_decode($row['echeancier'], true) : [],
        'date_limite_reglement' => $row['date_limite_reglement'],
        'mentions'              => $row['mentions'] ?? '',
        'remise_type'           => $row['remise_type'],
        'remise_valeur'         => $row['remise_valeur'] !== null ? (float)$row['remise_valeur'] : null,
        'total_ht'              => (float)$row['total_ht'],
        'total_ttc'             => (float)$row['total_ttc'],
        'finalise_at'           => $row['finalise_at'],
        'created_at'            => $row['created_at'],
        'updated_at'            => $row['updated_at'],
    ];
}

// Recharge toujours le devis + ses lignes depuis la base (même pattern que chantier_out()).
function devis_out(PDO $pdo, int $id): ?array
{
    $stmt = $pdo->prepare('SELECT ' . DEVIS_COLUMNS . ' FROM devis WHERE id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }

    $out = devis_row_out($row);

    $stmt = $pdo->prepare(
        'SELECT type, designation, unite, quantite, prix_unitaire, remise_type, remise_valeur
         FROM devis_lignes WHERE devis_id = ? ORDER BY position ASC'
    );
    $stmt->execute([$id]);
    $out['lignes'] = array_map(fn($l) => [
        'type'          => $l['type'],
        'designation'   => $l['designation'],
        'unite'         => $l['unite'] ?? '',
        'quantite'      => $l['quantite'] !== null ? (float)$l['quantite'] : null,
        'prix_unitaire' => $l['prix_unitaire'] !== null ? (float)$l['prix_unitaire'] : null,
        'remise_type'   => $l['remise_type'],
        'remise_valeur' => $l['remise_valeur'] !== null ? (float)$l['remise_valeur'] : null,
    ], $stmt->fetchAll());

    return $out;
}

function devis_find_or_404(PDO $pdo, int $id): array
{
    $devis = $id ? devis_out($pdo, $id) : null;
    if (!$devis) {
        json_error('Devis introuvable', 404);
    }
    return $devis;
}

// Numéro par défaut : AAAAMMJJ-NN (NN = rang du devis créé ce jour-là). Modifiable ensuite.
function devis_next_numero(PDO $pdo, string $date): string
{
    $prefix = str_replace('-', '', $date) . '-';
    $stmt   = $pdo->prepare('SELECT numero FROM devis WHERE numero LIKE ?');
    $stmt->execute([$prefix . '%']);
    $taken = array_flip($stmt->fetchAll(PDO::FETCH_COLUMN));

    for ($n = 1; ; $n++) {
        $numero = $prefix . str_pad((string)$n, 2, '0', STR_PAD_LEFT);
        if (!isset($taken[$numero])) {
            return $numero;
        }
    }
}

// Montant de la remise sur une base HT : 'pct' = pourcentage, 'montant' = € déduits.
// Même calcul que devisRemise() côté JS (devis_doc.js).
function devis_remise(float $base, ?string $type, ?float $valeur): float
{
    if (!$type || !$valeur) {
        return 0.0;
    }
    return round($type === 'pct' ? $base * $valeur / 100 : $valeur, 2);
}

// Montant net d'un article (quantité × P.U. − remise de ligne). Même calcul que devisCompute().
function devis_ligne_montant(array $l): float
{
    $brut = round((float)$l['quantite'] * (float)$l['prix_unitaire'], 2);
    return round($brut - devis_remise($brut, $l['remise_type'] ?? null, $l['remise_valeur'] ?? null), 2);
}

// [HT net, TTC] : somme des articles nets, moins la remise globale, puis TVA.
function devis_totaux(array $lignes, float $tauxTva, ?string $remiseType = null, ?float $remiseValeur = null): array
{
    $ht = 0.0;
    foreach ($lignes as $l) {
        if ($l['type'] === 'article') {
            $ht += devis_ligne_montant($l);
        }
    }
    $ht = round($ht, 2);
    $ht = round($ht - devis_remise($ht, $remiseType, $remiseValeur), 2);
    return [$ht, round($ht + round($ht * $tauxTva / 100, 2), 2)];
}

// Valide une remise (type + valeur) saisie ; renvoie [type, valeur] (null/null si pas de remise)
// ou un message d'erreur.
function devis_parse_remise(mixed $type, mixed $valeur): array|string
{
    $v = devis_nullable_number($valeur);
    if ($v === null || $v == 0) {
        return [null, null];
    }
    if (is_nan($v) || $v < 0) {
        return 'Remise invalide';
    }
    if (!in_array($type, DEVIS_REMISE_TYPES, true)) {
        return 'Type de remise invalide';
    }
    if ($type === 'pct' && $v > 100) {
        return 'Remise supérieure à 100 %';
    }
    return [$type, round($v, 2)];
}

function devis_valid_date(string $v): bool
{
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) {
        return false;
    }
    [$y, $m, $d] = array_map('intval', explode('-', $v));
    return checkdate($m, $d, $y);
}

function devis_nullable_number(mixed $v): ?float
{
    if ($v === null || $v === '') {
        return null;
    }
    return is_numeric($v) ? (float)$v : NAN;
}

// Validation « brouillon » : formats uniquement. Les champs obligatoires sont vérifiés
// au passage en Finalisé (devis_check_finalisable()).
function validate_devis_input(array $body): array
{
    $errors = [];

    $numero = trim((string)($body['numero'] ?? ''));
    if ($numero === '' || mb_strlen($numero) > 50) {
        $errors['numero'] = 'Numéro de devis requis (50 caractères max.)';
    }

    $entreprise = (string)($body['entreprise'] ?? '');
    if (!in_array($entreprise, DEVIS_ENTREPRISES, true)) {
        $errors['entreprise'] = 'Entreprise invalide';
    }

    $dateDevis = (string)($body['date_devis'] ?? '');
    if (!devis_valid_date($dateDevis)) {
        $errors['date_devis'] = 'Date du devis invalide';
    }
    $dates = [];
    foreach (['date_validite', 'date_limite_reglement'] as $k) {
        $v = trim((string)($body[$k] ?? ''));
        if ($v !== '' && !devis_valid_date($v)) {
            $errors[$k] = 'Date invalide';
        }
        $dates[$k] = $v ?: null;
    }

    $tauxTva = $body['taux_tva'] ?? null;
    if (!is_numeric($tauxTva) || !in_array((float)$tauxTva, DEVIS_TAUX_TVA, true)) {
        $errors['taux_tva'] = 'Taux de TVA invalide';
    }

    $echeancier = [];
    foreach ((array)($body['echeancier'] ?? []) as $i => $e) {
        $libelle = trim((string)($e['libelle'] ?? ''));
        $pct     = $e['pourcentage'] ?? null;
        if (!is_numeric($pct) || (float)$pct < 0 || (float)$pct > 100) {
            $errors["echeancier.$i"] = 'Pourcentage invalide';
            continue;
        }
        $echeancier[] = ['libelle' => $libelle, 'pourcentage' => (float)$pct];
    }

    $remise = devis_parse_remise($body['remise_type'] ?? null, $body['remise_valeur'] ?? null);
    if (is_string($remise)) {
        $errors['remise_valeur'] = $remise;
        $remise = [null, null];
    }

    $lignes = [];
    foreach ((array)($body['lignes'] ?? []) as $i => $l) {
        $type = (string)($l['type'] ?? '');
        if (!in_array($type, DEVIS_LIGNE_TYPES, true)) {
            $errors["lignes.$i"] = 'Type de ligne invalide';
            continue;
        }
        $ligne = [
            'type'          => $type,
            'designation'   => rtrim((string)($l['designation'] ?? '')),
            'unite'         => null,
            'quantite'      => null,
            'prix_unitaire' => null,
            'remise_type'   => null,
            'remise_valeur' => null,
        ];
        if ($type === 'article') {
            $ligne['unite']         = mb_substr(trim((string)($l['unite'] ?? '')), 0, 20) ?: null;
            $ligne['quantite']      = devis_nullable_number($l['quantite'] ?? null);
            $ligne['prix_unitaire'] = devis_nullable_number($l['prix_unitaire'] ?? null);
            if (is_float($ligne['quantite']) && is_nan($ligne['quantite'])) {
                $errors["lignes.$i.quantite"] = 'Quantité invalide';
            }
            if (is_float($ligne['prix_unitaire']) && is_nan($ligne['prix_unitaire'])) {
                $errors["lignes.$i.prix_unitaire"] = 'Prix unitaire invalide';
            }
            $r = devis_parse_remise($l['remise_type'] ?? null, $l['remise_valeur'] ?? null);
            if (is_string($r)) {
                $errors["lignes.$i.remise_valeur"] = $r;
            } else {
                [$ligne['remise_type'], $ligne['remise_valeur']] = $r;
            }
        }
        $lignes[] = $ligne;
    }
    if (count($lignes) > 1000) {
        $errors['lignes'] = 'Trop de lignes';
    }

    if ($errors) {
        json_error('Données invalides', 400, $errors);
    }

    $fields = [
        'numero'                => $numero,
        'entreprise'            => $entreprise,
        'date_devis'            => $dateDevis,
        'date_validite'         => $dates['date_validite'],
        'client_nom'            => mb_substr(trim((string)($body['client_nom'] ?? '')), 0, 255),
        'client_adresse'        => trim((string)($body['client_adresse'] ?? '')),
        'chantier_adresse'      => mb_substr(trim((string)($body['chantier_adresse'] ?? '')), 0, 255),
        'objet'                 => mb_substr(trim((string)($body['objet'] ?? '')), 0, 255),
        'taux_tva'              => (float)$tauxTva,
        'moyen_reglement'       => mb_substr(trim((string)($body['moyen_reglement'] ?? '')), 0, 255),
        'echeancier'            => json_encode($echeancier, JSON_UNESCAPED_UNICODE),
        'date_limite_reglement' => $dates['date_limite_reglement'],
        'mentions'              => trim((string)($body['mentions'] ?? '')),
        'remise_type'           => $remise[0],
        'remise_valeur'         => $remise[1],
    ];

    return [$fields, $lignes];
}

function devis_check_finalisable(array $devis): void
{
    $errors = [];
    if (trim($devis['client_nom']) === '') {
        $errors['client_nom'] = 'Nom du client requis';
    }
    if (trim($devis['objet']) === '') {
        $errors['objet'] = 'Objet du devis requis';
    }

    $articles = array_filter($devis['lignes'], fn($l) => $l['type'] === 'article');
    if (!$articles) {
        $errors['lignes'] = 'Au moins un article est requis';
    }
    foreach ($devis['lignes'] as $i => $l) {
        if ($l['type'] === 'article') {
            if (trim($l['designation']) === '') {
                $errors["lignes.$i.designation"] = 'Désignation requise';
            }
            if ($l['quantite'] === null || $l['prix_unitaire'] === null) {
                $errors["lignes.$i.montant"] = 'Quantité et prix unitaire requis';
            } elseif (devis_ligne_montant($l) < 0) {
                $errors["lignes.$i.remise_valeur"] = 'Remise supérieure au montant de la ligne';
            }
        } elseif ($l['type'] === 'section' && trim($l['designation']) === '') {
            $errors["lignes.$i.designation"] = 'Titre de section requis';
        }
    }

    if ($articles && devis_totaux($devis['lignes'], 0, $devis['remise_type'], $devis['remise_valeur'])[0] < 0) {
        $errors['remise_valeur'] = 'Remise globale supérieure au total HT';
    }

    if ($devis['echeancier']) {
        $total = array_sum(array_column($devis['echeancier'], 'pourcentage'));
        if (abs($total - 100) > 0.001) {
            $errors['echeancier'] = 'L\'échéancier doit totaliser 100 %';
        }
    }

    if ($errors) {
        json_error('Le devis est incomplet', 422, $errors);
    }
}

function devis_save_lignes(PDO $pdo, int $devisId, array $lignes): void
{
    $pdo->prepare('DELETE FROM devis_lignes WHERE devis_id = ?')->execute([$devisId]);
    $ins = $pdo->prepare(
        'INSERT INTO devis_lignes (devis_id, position, type, designation, unite, quantite, prix_unitaire,
            remise_type, remise_valeur)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    foreach (array_values($lignes) as $pos => $l) {
        $ins->execute([
            $devisId, $pos, $l['type'], $l['designation'], $l['unite'], $l['quantite'], $l['prix_unitaire'],
            $l['remise_type'] ?? null, $l['remise_valeur'] ?? null,
        ]);
    }
}

function devis_insert(PDO $pdo, array $fields, array $lignes, ?int $userId): int
{
    [$ht, $ttc] = devis_totaux($lignes, $fields['taux_tva'], $fields['remise_type'], $fields['remise_valeur']);

    $pdo->beginTransaction();
    try {
        $pdo->prepare(
            'INSERT INTO devis (numero, entreprise, statut, date_devis, date_validite, client_nom, client_adresse,
                chantier_adresse, objet, taux_tva, moyen_reglement, echeancier, date_limite_reglement, mentions,
                remise_type, remise_valeur, total_ht, total_ttc, created_by)
             VALUES (?, ?, \'brouillon\', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $fields['numero'], $fields['entreprise'], $fields['date_devis'], $fields['date_validite'],
            $fields['client_nom'], $fields['client_adresse'], $fields['chantier_adresse'], $fields['objet'],
            $fields['taux_tva'], $fields['moyen_reglement'], $fields['echeancier'],
            $fields['date_limite_reglement'], $fields['mentions'], $fields['remise_type'], $fields['remise_valeur'],
            $ht, $ttc, $userId,
        ]);
        $id = (int)$pdo->lastInsertId();
        devis_save_lignes($pdo, $id, $lignes);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    return $id;
}

function devis_numero_taken(PDO $pdo, string $numero, int $exceptId = 0): bool
{
    $stmt = $pdo->prepare('SELECT id FROM devis WHERE numero = ? AND id <> ?');
    $stmt->execute([$numero, $exceptId]);
    return (bool)$stmt->fetch();
}

// GET /devis — liste (sans les lignes)
function handle_devis_list(string $method, array $params, ?array $user): void
{
    $rows = get_pdo()->query(
        'SELECT ' . DEVIS_COLUMNS . ' FROM devis ORDER BY date_devis DESC, id DESC'
    )->fetchAll();
    json_success(array_map('devis_row_out', $rows));
}

// GET /devis/{id}
function handle_devis_get(string $method, array $params, ?array $user): void
{
    json_success(devis_find_or_404(get_pdo(), (int)($params['id'] ?? 0)));
}

// POST /devis — crée un brouillon pré-rempli (date du jour, validité 30 j, échéancier type)
function handle_devis_create(string $method, array $params, ?array $user): void
{
    $body       = request_body();
    $entreprise = in_array($body['entreprise'] ?? '', DEVIS_ENTREPRISES, true) ? $body['entreprise'] : 'Moncomble';

    $pdo   = get_pdo();
    $today = date('Y-m-d');

    $fields = [
        'numero'                => devis_next_numero($pdo, $today),
        'entreprise'            => $entreprise,
        'date_devis'            => $today,
        'date_validite'         => date('Y-m-d', strtotime('+30 days')),
        'client_nom'            => '',
        'client_adresse'        => '',
        'chantier_adresse'      => '',
        'objet'                 => '',
        'taux_tva'              => 10.0,
        'moyen_reglement'       => 'Chèque ou virement bancaire',
        'echeancier'            => json_encode(DEVIS_ECHEANCIER_DEFAUT, JSON_UNESCAPED_UNICODE),
        'date_limite_reglement' => null,
        'mentions'              => DEVIS_MENTIONS_DEFAUT,
        'remise_type'           => null,
        'remise_valeur'         => null,
    ];
    $lignes = [
        ['type' => 'section', 'designation' => '', 'unite' => null, 'quantite' => null, 'prix_unitaire' => null],
        ['type' => 'article', 'designation' => '', 'unite' => 'Forfait', 'quantite' => 1, 'prix_unitaire' => null],
    ];

    $id = devis_insert($pdo, $fields, $lignes, isset($user['sub']) ? (int)$user['sub'] : null);

    json_success(devis_out($pdo, $id), 'Devis créé', 201);
}

// PUT /devis/{id} — remplace l'intégralité du devis (champs + lignes). Brouillon uniquement.
function handle_devis_update(string $method, array $params, ?array $user): void
{
    $id    = (int)($params['id'] ?? 0);
    $pdo   = get_pdo();
    $devis = devis_find_or_404($pdo, $id);

    if ($devis['statut'] === 'finalise') {
        json_error('Devis finalisé : repassez-le en brouillon pour le modifier', 409);
    }

    [$fields, $lignes] = validate_devis_input(request_body());

    if (devis_numero_taken($pdo, $fields['numero'], $id)) {
        json_error('Données invalides', 409, ['numero' => 'Ce numéro de devis existe déjà']);
    }

    [$ht, $ttc] = devis_totaux($lignes, $fields['taux_tva'], $fields['remise_type'], $fields['remise_valeur']);

    $pdo->beginTransaction();
    try {
        $pdo->prepare(
            'UPDATE devis SET numero = ?, entreprise = ?, date_devis = ?, date_validite = ?, client_nom = ?,
                client_adresse = ?, chantier_adresse = ?, objet = ?, taux_tva = ?, moyen_reglement = ?,
                echeancier = ?, date_limite_reglement = ?, mentions = ?, remise_type = ?, remise_valeur = ?,
                total_ht = ?, total_ttc = ?
             WHERE id = ?'
        )->execute([
            $fields['numero'], $fields['entreprise'], $fields['date_devis'], $fields['date_validite'],
            $fields['client_nom'], $fields['client_adresse'], $fields['chantier_adresse'], $fields['objet'],
            $fields['taux_tva'], $fields['moyen_reglement'], $fields['echeancier'],
            $fields['date_limite_reglement'], $fields['mentions'], $fields['remise_type'], $fields['remise_valeur'],
            $ht, $ttc, $id,
        ]);
        devis_save_lignes($pdo, $id, $lignes);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    json_success(devis_out($pdo, $id), 'Devis enregistré');
}

// PUT /devis/{id}/statut — { statut: 'finalise' | 'brouillon' }
function handle_devis_update_statut(string $method, array $params, ?array $user): void
{
    $id     = (int)($params['id'] ?? 0);
    $pdo    = get_pdo();
    $devis  = devis_find_or_404($pdo, $id);
    $statut = (string)(request_body()['statut'] ?? '');

    if ($statut === 'finalise') {
        devis_check_finalisable($devis);
        $pdo->prepare('UPDATE devis SET statut = \'finalise\', finalise_at = NOW() WHERE id = ?')->execute([$id]);
        json_success(devis_out($pdo, $id), 'Devis finalisé');
    }
    if ($statut === 'brouillon') {
        $pdo->prepare('UPDATE devis SET statut = \'brouillon\', finalise_at = NULL WHERE id = ?')->execute([$id]);
        json_success(devis_out($pdo, $id), 'Devis repassé en brouillon');
    }

    json_error('Statut invalide', 400);
}

// POST /devis/{id}/dupliquer — copie en nouveau brouillon daté du jour
function handle_devis_duplicate(string $method, array $params, ?array $user): void
{
    $pdo   = get_pdo();
    $src   = devis_find_or_404($pdo, (int)($params['id'] ?? 0));
    $today = date('Y-m-d');

    $fields = [
        'numero'                => devis_next_numero($pdo, $today),
        'entreprise'            => $src['entreprise'],
        'date_devis'            => $today,
        'date_validite'         => date('Y-m-d', strtotime('+30 days')),
        'client_nom'            => $src['client_nom'],
        'client_adresse'        => $src['client_adresse'],
        'chantier_adresse'      => $src['chantier_adresse'],
        'objet'                 => $src['objet'],
        'taux_tva'              => $src['taux_tva'],
        'moyen_reglement'       => $src['moyen_reglement'],
        'echeancier'            => json_encode($src['echeancier'], JSON_UNESCAPED_UNICODE),
        'date_limite_reglement' => null,
        'mentions'              => $src['mentions'],
        'remise_type'           => $src['remise_type'],
        'remise_valeur'         => $src['remise_valeur'],
    ];

    $id = devis_insert($pdo, $fields, $src['lignes'], isset($user['sub']) ? (int)$user['sub'] : null);

    json_success(devis_out($pdo, $id), 'Devis dupliqué', 201);
}

// DELETE /devis/{id} — brouillons uniquement (un devis finalisé a pu être envoyé au client)
function handle_devis_delete(string $method, array $params, ?array $user): void
{
    $id    = (int)($params['id'] ?? 0);
    $pdo   = get_pdo();
    $devis = devis_find_or_404($pdo, $id);

    if ($devis['statut'] === 'finalise') {
        json_error('Un devis finalisé ne peut pas être supprimé : repassez-le d\'abord en brouillon', 409);
    }

    $pdo->prepare('DELETE FROM devis WHERE id = ?')->execute([$id]);
    json_success(null, 'Devis supprimé');
}

