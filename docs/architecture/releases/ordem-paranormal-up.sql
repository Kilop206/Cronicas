START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227155500_ParanormalCampaignRules') THEN
    ALTER TABLE campaigns ADD "ParanormalRulesJson" jsonb;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227155500_ParanormalCampaignRules') THEN
    ALTER TABLE campaigns ADD "ParanormalRulesRevision" integer NOT NULL DEFAULT 0;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227155500_ParanormalCampaignRules') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261227155500_ParanormalCampaignRules', '10.0.13');
    END IF;
END $EF$;
COMMIT;

START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227161000_EncounterThreatInstances') THEN
    ALTER TABLE encounter_participants ADD "ThreatInstanceJson" jsonb;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227161000_EncounterThreatInstances') THEN
    ALTER TABLE encounter_participants ADD "Revision" integer NOT NULL DEFAULT 0;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227161000_EncounterThreatInstances') THEN
    DROP INDEX "IX_encounter_participants_EncounterId_NpcId";
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227161000_EncounterThreatInstances') THEN
    CREATE UNIQUE INDEX "IX_encounter_participants_EncounterId_NpcId" ON encounter_participants ("EncounterId", "NpcId") WHERE "ThreatInstanceJson" IS NULL;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227161000_EncounterThreatInstances') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261227161000_EncounterThreatInstances', '10.0.13');
    END IF;
END $EF$;
COMMIT;

START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227162000_DiceRollSubjects') THEN
    ALTER TABLE dice_rolls ADD "SubjectId" uuid;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227162000_DiceRollSubjects') THEN
    ALTER TABLE dice_rolls ADD "SubjectName" character varying(120);
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227162000_DiceRollSubjects') THEN
    ALTER TABLE dice_rolls ADD "Source" character varying(160);
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227162000_DiceRollSubjects') THEN
    ALTER TABLE dice_rolls ALTER COLUMN "Expression" TYPE character varying(240);
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227162000_DiceRollSubjects') THEN
    ALTER TABLE dice_rolls ALTER COLUMN "RollsJson" TYPE character varying(400);
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227162000_DiceRollSubjects') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261227162000_DiceRollSubjects', '10.0.13');
    END IF;
END $EF$;
COMMIT;

START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227163000_ParanormalClocks') THEN
    CREATE TABLE paranormal_clocks (
        "Id" uuid NOT NULL,
        "CampaignId" uuid NOT NULL,
        "Name" character varying(120) NOT NULL,
        "Segments" integer NOT NULL,
        "Filled" integer NOT NULL,
        "Reversible" boolean NOT NULL,
        "Visibility" character varying(12) NOT NULL,
        "Hint" character varying(300) NOT NULL,
        "Trigger" character varying(1000) NOT NULL,
        "Revision" integer NOT NULL,
        CONSTRAINT "PK_paranormal_clocks" PRIMARY KEY ("Id"),
        CONSTRAINT "FK_paranormal_clocks_campaigns_CampaignId" FOREIGN KEY ("CampaignId") REFERENCES campaigns ("Id") ON DELETE CASCADE
    );
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227163000_ParanormalClocks') THEN
    CREATE INDEX "IX_paranormal_clocks_CampaignId" ON paranormal_clocks ("CampaignId");
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227163000_ParanormalClocks') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261227163000_ParanormalClocks', '10.0.13');
    END IF;
END $EF$;
COMMIT;
