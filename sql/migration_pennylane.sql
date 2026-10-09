-- Migration Pennylane — Achats fournisseurs (Moncomble + RVM, une société Pennylane chacune)
-- Source : API externe Pennylane v2 (supplier_invoices), sync/fetch_pennylane_achats.php
-- Table également présente dans sql/schema.sql pour les installations neuves.
-- Pour appliquer sur une BDD existante :
-- docker compose exec php php -r "require '/var/www/html/config.php'; get_pdo()->exec(file_get_contents('/var/www/html/sql/migration_pennylane.sql'));"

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
