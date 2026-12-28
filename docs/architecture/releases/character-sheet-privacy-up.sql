START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227193000_CharacterSheetPrivacy') THEN
    ALTER TABLE characters ADD "PrivateInCampaign" boolean NOT NULL DEFAULT FALSE;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227193000_CharacterSheetPrivacy') THEN
    ALTER TABLE characters ADD CONSTRAINT "CK_character_private_in_campaign" CHECK (NOT "PrivateInCampaign" OR ("CampaignId" IS NOT NULL AND NOT "Published"));
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227193000_CharacterSheetPrivacy') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261227193000_CharacterSheetPrivacy', '10.0.13');
    END IF;
END $EF$;
COMMIT;
