START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261231184148_CampaignWorkspace') THEN
    ALTER TABLE narrative_entries ADD "DetailsJson" text;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261231184148_CampaignWorkspace') THEN
    ALTER TABLE narrative_entries ADD "GroupId" uuid;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261231184148_CampaignWorkspace') THEN
    ALTER TABLE campaigns ADD "CoverUrl" text;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261231184148_CampaignWorkspace') THEN
    CREATE TABLE campaign_groups (
        "Id" uuid NOT NULL,
        "CampaignId" uuid NOT NULL,
        "Name" character varying(100) NOT NULL,
        "Revision" integer NOT NULL,
        CONSTRAINT "PK_campaign_groups" PRIMARY KEY ("Id"),
        CONSTRAINT "AK_campaign_groups_CampaignId_Id" UNIQUE ("CampaignId", "Id"),
        CONSTRAINT "FK_campaign_groups_campaigns_CampaignId" FOREIGN KEY ("CampaignId") REFERENCES campaigns ("Id") ON DELETE CASCADE
    );
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261231184148_CampaignWorkspace') THEN
    CREATE TABLE narrative_versions (
        "EntryId" uuid NOT NULL,
        "Revision" integer NOT NULL,
        "UpdatedAt" timestamp with time zone NOT NULL,
        "Snapshot" text NOT NULL,
        CONSTRAINT "PK_narrative_versions" PRIMARY KEY ("EntryId", "Revision"),
        CONSTRAINT "FK_narrative_versions_narrative_entries_EntryId" FOREIGN KEY ("EntryId") REFERENCES narrative_entries ("Id") ON DELETE CASCADE
    );
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261231184148_CampaignWorkspace') THEN
    CREATE TABLE campaign_group_members (
        "CampaignId" uuid NOT NULL,
        "GroupId" uuid NOT NULL,
        "UserId" uuid NOT NULL,
        CONSTRAINT "PK_campaign_group_members" PRIMARY KEY ("CampaignId", "GroupId", "UserId"),
        CONSTRAINT "FK_campaign_group_members_campaign_groups_CampaignId_GroupId" FOREIGN KEY ("CampaignId", "GroupId") REFERENCES campaign_groups ("CampaignId", "Id") ON DELETE CASCADE,
        CONSTRAINT "FK_campaign_group_members_campaign_memberships_CampaignId_User~" FOREIGN KEY ("CampaignId", "UserId") REFERENCES campaign_memberships ("CampaignId", "UserId") ON DELETE CASCADE
    );
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261231184148_CampaignWorkspace') THEN
    CREATE INDEX "IX_narrative_entries_CampaignId_GroupId" ON narrative_entries ("CampaignId", "GroupId");
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261231184148_CampaignWorkspace') THEN
    CREATE INDEX "IX_campaign_group_members_CampaignId_UserId" ON campaign_group_members ("CampaignId", "UserId");
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261231184148_CampaignWorkspace') THEN
    ALTER TABLE narrative_entries ADD CONSTRAINT "FK_narrative_entries_campaign_groups_CampaignId_GroupId" FOREIGN KEY ("CampaignId", "GroupId") REFERENCES campaign_groups ("CampaignId", "Id");
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261231184148_CampaignWorkspace') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261231184148_CampaignWorkspace', '10.0.13');
    END IF;
END $EF$;
COMMIT;
