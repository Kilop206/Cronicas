START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20270101001617_NarrativeCollaboration') THEN
    CREATE TABLE campaign_group_characters (
        "GroupId" uuid NOT NULL,
        "CharacterId" uuid NOT NULL,
        CONSTRAINT "PK_campaign_group_characters" PRIMARY KEY ("GroupId", "CharacterId"),
        CONSTRAINT "FK_campaign_group_characters_campaign_groups_GroupId" FOREIGN KEY ("GroupId") REFERENCES campaign_groups ("Id") ON DELETE CASCADE,
        CONSTRAINT "FK_campaign_group_characters_characters_CharacterId" FOREIGN KEY ("CharacterId") REFERENCES characters ("Id") ON DELETE CASCADE
    );
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20270101001617_NarrativeCollaboration') THEN
    CREATE TABLE narrative_attachments (
        "Id" uuid NOT NULL,
        "EntryId" uuid NOT NULL,
        "AuthorId" uuid NOT NULL,
        "Name" character varying(120) NOT NULL,
        "MediaType" character varying(32) NOT NULL,
        "Bytes" bytea NOT NULL,
        CONSTRAINT "PK_narrative_attachments" PRIMARY KEY ("Id"),
        CONSTRAINT "FK_narrative_attachments_narrative_entries_EntryId" FOREIGN KEY ("EntryId") REFERENCES narrative_entries ("Id") ON DELETE CASCADE,
        CONSTRAINT "FK_narrative_attachments_users_AuthorId" FOREIGN KEY ("AuthorId") REFERENCES users ("Id") ON DELETE RESTRICT
    );
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20270101001617_NarrativeCollaboration') THEN
    CREATE TABLE narrative_comments (
        "Id" uuid NOT NULL,
        "EntryId" uuid NOT NULL,
        "AuthorId" uuid NOT NULL,
        "Body" character varying(2000) NOT NULL,
        "CreatedAt" timestamp with time zone NOT NULL,
        CONSTRAINT "PK_narrative_comments" PRIMARY KEY ("Id"),
        CONSTRAINT "FK_narrative_comments_narrative_entries_EntryId" FOREIGN KEY ("EntryId") REFERENCES narrative_entries ("Id") ON DELETE CASCADE,
        CONSTRAINT "FK_narrative_comments_users_AuthorId" FOREIGN KEY ("AuthorId") REFERENCES users ("Id") ON DELETE RESTRICT
    );
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20270101001617_NarrativeCollaboration') THEN
    CREATE INDEX "IX_campaign_group_characters_CharacterId" ON campaign_group_characters ("CharacterId");
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20270101001617_NarrativeCollaboration') THEN
    CREATE INDEX "IX_narrative_attachments_AuthorId" ON narrative_attachments ("AuthorId");
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20270101001617_NarrativeCollaboration') THEN
    CREATE INDEX "IX_narrative_attachments_EntryId" ON narrative_attachments ("EntryId");
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20270101001617_NarrativeCollaboration') THEN
    CREATE INDEX "IX_narrative_comments_AuthorId" ON narrative_comments ("AuthorId");
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20270101001617_NarrativeCollaboration') THEN
    CREATE INDEX "IX_narrative_comments_EntryId_CreatedAt" ON narrative_comments ("EntryId", "CreatedAt");
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20270101001617_NarrativeCollaboration') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20270101001617_NarrativeCollaboration', '10.0.13');
    END IF;
END $EF$;
COMMIT;
