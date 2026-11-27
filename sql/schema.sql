CREATE TABLE IF NOT EXISTS users (
    id                     INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    email                  VARCHAR(255)  NOT NULL,
    password               VARCHAR(255)  NOT NULL,
    nom                    VARCHAR(128)  DEFAULT NULL,
    prenom                 VARCHAR(128)  DEFAULT NULL,
    role                   ENUM('admin','direction','user') NOT NULL DEFAULT 'user',
    reset_token            VARCHAR(128)  DEFAULT NULL,
    reset_token_expires_at DATETIME      DEFAULT NULL,
    last_login_at          DATETIME      DEFAULT NULL,
    created_at             DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at             DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS chantiers (
    id          INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    nom         VARCHAR(255)  NOT NULL,
    ville       VARCHAR(255)  DEFAULT NULL,
    entreprise  ENUM('Moncomble','RVM') NOT NULL DEFAULT 'Moncomble',
    couleur     CHAR(7)       NOT NULL DEFAULT '#ADBF5E',
    prix_vente  DECIMAL(12,2) DEFAULT NULL,
    created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS chantier_creneaux (
    id          INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    chantier_id INT UNSIGNED  NOT NULL,
    date_debut  DATE          NOT NULL,
    date_fin    DATE          NOT NULL,
    PRIMARY KEY (id),
    KEY idx_dates (date_debut, date_fin),
    CONSTRAINT fk_creneau_chantier FOREIGN KEY (chantier_id) REFERENCES chantiers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS salaries (
    id            INT UNSIGNED   NOT NULL AUTO_INCREMENT,
    nom           VARCHAR(128)   NOT NULL,
    prenom        VARCHAR(128)   NOT NULL,
    cout_horaire  DECIMAL(8,2)   NOT NULL,
    date_sortie   DATE           DEFAULT NULL,
    created_at    DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS chantier_previsionnel (
    id          INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    chantier_id INT UNSIGNED  NOT NULL,
    salarie_id  INT UNSIGNED  NOT NULL,
    date        DATE          NOT NULL,
    periode     ENUM('journee','matin','apres-midi') NOT NULL DEFAULT 'journee',
    created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_chantier_date_salarie (chantier_id, date, salarie_id),
    KEY idx_date (date),
    CONSTRAINT fk_previsionnel_chantier FOREIGN KEY (chantier_id) REFERENCES chantiers (id) ON DELETE CASCADE,
    CONSTRAINT fk_previsionnel_salarie  FOREIGN KEY (salarie_id)  REFERENCES salaries (id)   ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS chantier_reel_mainoeuvre (
    id          INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    chantier_id INT UNSIGNED  NOT NULL,
    salarie_id  INT UNSIGNED  NOT NULL,
    date        DATE          NOT NULL,
    periode     ENUM('journee','matin','apres-midi') NOT NULL DEFAULT 'journee',
    created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_reel_mo_chantier_date_salarie (chantier_id, date, salarie_id),
    KEY idx_reel_mo_date (date),
    CONSTRAINT fk_reel_mo_chantier FOREIGN KEY (chantier_id) REFERENCES chantiers (id) ON DELETE CASCADE,
    CONSTRAINT fk_reel_mo_salarie  FOREIGN KEY (salarie_id)  REFERENCES salaries (id)   ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS chantier_achats (
    id          INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    chantier_id INT UNSIGNED  NOT NULL,
    libelle     VARCHAR(255)  NOT NULL,
    prix_ht     DECIMAL(12,2) NOT NULL,
    created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT fk_achat_chantier FOREIGN KEY (chantier_id) REFERENCES chantiers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS chantier_locations (
    id          INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    chantier_id INT UNSIGNED  NOT NULL,
    libelle     VARCHAR(255)  NOT NULL,
    prix_ht     DECIMAL(12,2) NOT NULL,
    created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT fk_location_chantier FOREIGN KEY (chantier_id) REFERENCES chantiers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS chantier_sous_traitants (
    id          INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    chantier_id INT UNSIGNED  NOT NULL,
    libelle     VARCHAR(255)  NOT NULL,
    prix_ht     DECIMAL(12,2) NOT NULL,
    created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT fk_sous_traitant_chantier FOREIGN KEY (chantier_id) REFERENCES chantiers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Factures fournisseurs importées de Pennylane (une société Pennylane par entreprise,
-- d'où l'unicité sur (entreprise, pennylane_id)). chantier_id/rubrique sont saisis à la
-- main dans l'app et ne sont jamais écrasés par la sync.
CREATE TABLE IF NOT EXISTS pennylane_achats (
    id                        INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    entreprise                ENUM('Moncomble','RVM') NOT NULL,
    pennylane_id              BIGINT        NOT NULL,
    pennylane_supplier_id     BIGINT        DEFAULT NULL,
    invoice_number            VARCHAR(100)  DEFAULT NULL,
    label                     TEXT          DEFAULT NULL,
    filename                  VARCHAR(255)  DEFAULT NULL,
    date_facture              DATE          DEFAULT NULL,
    date_echeance             DATE          DEFAULT NULL,
    currency                  VARCHAR(3)    NOT NULL DEFAULT 'EUR',
    montant_ttc               DECIMAL(12,2) DEFAULT NULL,
    montant_ht                DECIMAL(12,2) DEFAULT NULL,
    montant_tva               DECIMAL(12,2) DEFAULT NULL,
    remaining_amount_with_tax DECIMAL(12,2) DEFAULT NULL,
    payment_status            VARCHAR(50)   DEFAULT NULL,
    accounting_status         VARCHAR(50)   DEFAULT NULL,
    public_file_url           TEXT          DEFAULT NULL,
    stored_name               VARCHAR(255)  DEFAULT NULL,
    archived_at               DATETIME      DEFAULT NULL,
    pennylane_created_at      DATETIME      DEFAULT NULL,
    pennylane_updated_at      DATETIME      DEFAULT NULL,
    chantier_id               INT UNSIGNED  DEFAULT NULL,
    rubrique                  ENUM('achats','locations','sous_traitants') DEFAULT NULL,
    rubrique_updated_at       DATETIME      DEFAULT NULL,
    created_at                DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at                DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_pa_entreprise_pennylane (entreprise, pennylane_id),
    KEY idx_pa_date_facture (date_facture),
    KEY idx_pa_supplier (entreprise, pennylane_supplier_id),
    CONSTRAINT fk_pa_chantier FOREIGN KEY (chantier_id) REFERENCES chantiers (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Devis (Gestion → Devis) — voir aussi sql/migration_devis.sql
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
    remise_type           ENUM('pct','montant') DEFAULT NULL,  -- remise globale sur le total HT
    remise_valeur         DECIMAL(12,2) DEFAULT NULL,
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
    remise_type   ENUM('pct','montant') DEFAULT NULL,  -- remise sur le montant de l'article
    remise_valeur DECIMAL(12,2)     DEFAULT NULL,
    PRIMARY KEY (id),
    KEY idx_devis_lignes_devis (devis_id, position),
    CONSTRAINT fk_devis_ligne_devis FOREIGN KEY (devis_id) REFERENCES devis (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
