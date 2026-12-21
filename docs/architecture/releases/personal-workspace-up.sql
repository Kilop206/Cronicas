START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221192227_PersonalWorkspace') THEN
    ALTER TABLE dice_rolls ALTER COLUMN "Expression" TYPE character varying(80);
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221192227_PersonalWorkspace') THEN
    ALTER TABLE dice_rolls ALTER COLUMN "CampaignId" DROP NOT NULL;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221192227_PersonalWorkspace') THEN
    ALTER TABLE characters ALTER COLUMN "CampaignId" DROP NOT NULL;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221192227_PersonalWorkspace') THEN
    CREATE TABLE narrative_links (
        "FirstId" uuid NOT NULL,
        "SecondId" uuid NOT NULL,
        CONSTRAINT "PK_narrative_links" PRIMARY KEY ("FirstId", "SecondId"),
        CONSTRAINT "CK_narrative_link_order" CHECK ("FirstId" < "SecondId"),
        CONSTRAINT "FK_narrative_links_narrative_entries_FirstId" FOREIGN KEY ("FirstId") REFERENCES narrative_entries ("Id") ON DELETE CASCADE,
        CONSTRAINT "FK_narrative_links_narrative_entries_SecondId" FOREIGN KEY ("SecondId") REFERENCES narrative_entries ("Id") ON DELETE CASCADE
    );
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221192227_PersonalWorkspace') THEN
    CREATE INDEX "IX_dice_rolls_UserId_CreatedAt" ON dice_rolls ("UserId", "CreatedAt") WHERE "CampaignId" IS NULL;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221192227_PersonalWorkspace') THEN
    CREATE UNIQUE INDEX "IX_dice_rolls_UserId_RequestId" ON dice_rolls ("UserId", "RequestId") WHERE "CampaignId" IS NULL;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221192227_PersonalWorkspace') THEN
    CREATE INDEX "IX_characters_OwnerId_Name" ON characters ("OwnerId", "Name") WHERE "CampaignId" IS NULL;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221192227_PersonalWorkspace') THEN
    CREATE INDEX "IX_narrative_links_SecondId" ON narrative_links ("SecondId");
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221192227_PersonalWorkspace') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261221192227_PersonalWorkspace', '10.0.13');
    END IF;
END $EF$;
COMMIT;

