-- Migration Devis — remises (globale sur le devis et/ou par article)
-- remise_type : 'pct' (pourcentage) ou 'montant' (€ HT déduits du montant de la ligne / du total HT).
-- NULL = pas de remise. Colonnes également présentes dans sql/schema.sql pour les installations neuves.
-- Pour appliquer sur une BDD existante :
-- docker compose exec php php -r "require '/var/www/html/config.php'; get_pdo()->exec(file_get_contents('/var/www/html/sql/migration_devis_remise.sql'));"

ALTER TABLE devis
    ADD COLUMN remise_type   ENUM('pct','montant') DEFAULT NULL AFTER mentions,
    ADD COLUMN remise_valeur DECIMAL(12,2)         DEFAULT NULL AFTER remise_type;

ALTER TABLE devis_lignes
    ADD COLUMN remise_type   ENUM('pct','montant') DEFAULT NULL AFTER prix_unitaire,
    ADD COLUMN remise_valeur DECIMAL(12,2)         DEFAULT NULL AFTER remise_type;
