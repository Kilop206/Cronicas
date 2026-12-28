START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261228120000_ParanormalInventoryProfiles') THEN
    ALTER TABLE character_inventory_items ADD "ParanormalJson" jsonb;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261228120000_ParanormalInventoryProfiles') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261228120000_ParanormalInventoryProfiles', '10.0.13');
    END IF;
END $EF$;
COMMIT;
