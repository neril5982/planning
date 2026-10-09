-- Migration Devis — générateur de devis (Gestion → Devis)
-- Tables également présentes dans sql/schema.sql pour les installations neuves.
-- Pour appliquer sur une BDD existante :
-- docker compose exec php php -r "require '/var/www/html/config.php'; get_pdo()->exec(file_get_contents('/var/www/html/sql/migration_devis.sql'));"

CREATE TABLE IF NOT EXISTS devis (
    id                    INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    numero                VARCHAR(50)   NOT NULL,
    entreprise            ENUM('Moncomble','RVM') NOT NULL DEFAULT 'Moncomble',
    statut                ENUM('brouillon','finalise') NOT NULL DEFAULT 'brouillon',
    date_devis            DATE          NOT NULL,
    date_validite         DATE          DEFAULT NULL,
    client_nom            VARCHAR(255)  NOT NULL DEFAULT '',
    client_adresse        TEXT          DEFAULT NULL,
    chantier_adresse      VARCHAR(255)  DEFAULT NULL,
    objet                 VARCHAR(255)  DEFAULT NULL,
    taux_tva              DECIMAL(5,2)  NOT NULL DEFAULT 10.00,
    moyen_reglement       VARCHAR(255)  DEFAULT NULL,
    echeancier            JSON          DEFAULT NULL,
    date_limite_reglement DATE          DEFAULT NULL,
    mentions              TEXT          DEFAULT NULL,
    total_ht              DECIMAL(12,2) NOT NULL DEFAULT 0,
    total_ttc             DECIMAL(12,2) NOT NULL DEFAULT 0,
    created_by            INT UNSIGNED  DEFAULT NULL,
    finalise_at           DATETIME      DEFAULT NULL,
    created_at            DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at            DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_devis_numero (numero),
    KEY idx_devis_date (date_devis),
    CONSTRAINT fk_devis_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Lignes ordonnées par position : 'section' (titre de lot + sous-total), 'article'
-- (désignation / unité / quantité / prix unitaire), 'texte' (note libre sans montant).
CREATE TABLE IF NOT EXISTS devis_lignes (
    id            INT UNSIGNED      NOT NULL AUTO_INCREMENT,
    devis_id      INT UNSIGNED      NOT NULL,
    position      SMALLINT UNSIGNED NOT NULL,
    type          ENUM('section','article','texte') NOT NULL DEFAULT 'article',
    designation   TEXT              NOT NULL,
    unite         VARCHAR(20)       DEFAULT NULL,
    quantite      DECIMAL(12,3)     DEFAULT NULL,
    prix_unitaire DECIMAL(12,2)     DEFAULT NULL,
    PRIMARY KEY (id),
    KEY idx_devis_lignes_devis (devis_id, position),
    CONSTRAINT fk_devis_ligne_devis FOREIGN KEY (devis_id) REFERENCES devis (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
