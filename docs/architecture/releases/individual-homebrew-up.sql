START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261230153000_IndividualHomebrew') THEN
    ALTER TABLE homebrew_releases ADD "ContentKind" character varying(32);
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261230153000_IndividualHomebrew') THEN
    ALTER TABLE homebrew_releases DROP CONSTRAINT "CK_homebrew_visibility";
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261230153000_IndividualHomebrew') THEN
    ALTER TABLE homebrew_releases ADD CONSTRAINT "CK_homebrew_visibility" CHECK ("Visibility" IN ('public', 'link', 'private', 'withdrawn'));
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261230153000_IndividualHomebrew') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261230153000_IndividualHomebrew', '10.0.13');
    END IF;
END $EF$;
COMMIT;
