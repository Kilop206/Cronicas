START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221203348_CommunityAndPrivacy') THEN
    ALTER TABLE world_article_links ADD "Kind" character varying(20) NOT NULL DEFAULT 'related';
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221203348_CommunityAndPrivacy') THEN
    ALTER TABLE users ADD "ClosedAt" timestamp with time zone;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221203348_CommunityAndPrivacy') THEN
    ALTER TABLE campaigns ADD "WorldEra" text;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221203348_CommunityAndPrivacy') THEN
    CREATE TABLE account_closures (
        "Id" uuid NOT NULL,
        "UserId" uuid NOT NULL,
        "PolicyVersion" character varying(64) NOT NULL,
        "RequestedAt" timestamp with time zone NOT NULL,
        "CancelledAt" timestamp with time zone,
        "CompletedAt" timestamp with time zone,
        CONSTRAINT "PK_account_closures" PRIMARY KEY ("Id"),
        CONSTRAINT "FK_account_closures_users_UserId" FOREIGN KEY ("UserId") REFERENCES users ("Id") ON DELETE RESTRICT
    );
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221203348_CommunityAndPrivacy') THEN
    CREATE TABLE homebrew_releases (
        "Id" uuid NOT NULL,
        "ProjectId" uuid NOT NULL,
        "AuthorId" uuid NOT NULL,
        "Name" character varying(120) NOT NULL,
        "Description" character varying(2000) NOT NULL,
        "Version" character varying(32) NOT NULL,
        "Compatibility" character varying(80) NOT NULL,
        "Notes" character varying(3000) NOT NULL,
        "SchemaJson" jsonb NOT NULL,
        "Visibility" character varying(12) NOT NULL,
        "AllowCopy" boolean NOT NULL,
        "PublishedAt" timestamp with time zone NOT NULL,
        "ModeratedAt" timestamp with time zone,
        "Dependencies" uuid[] NOT NULL,
        CONSTRAINT "PK_homebrew_releases" PRIMARY KEY ("Id"),
        CONSTRAINT "CK_homebrew_visibility" CHECK ("Visibility" IN ('public', 'link', 'withdrawn')),
        CONSTRAINT "FK_homebrew_releases_users_AuthorId" FOREIGN KEY ("AuthorId") REFERENCES users ("Id") ON DELETE RESTRICT
    );
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221203348_CommunityAndPrivacy') THEN
    CREATE TABLE homebrew_reports (
        "Id" uuid NOT NULL,
        "ReleaseId" uuid NOT NULL,
        "ReporterId" uuid NOT NULL,
        "Reason" character varying(1000) NOT NULL,
        "CreatedAt" timestamp with time zone NOT NULL,
        "ResolvedAt" timestamp with time zone,
        "ResolvedById" uuid,
        "Resolution" character varying(12),
        CONSTRAINT "PK_homebrew_reports" PRIMARY KEY ("Id"),
        CONSTRAINT "FK_homebrew_reports_homebrew_releases_ReleaseId" FOREIGN KEY ("ReleaseId") REFERENCES homebrew_releases ("Id") ON DELETE RESTRICT,
        CONSTRAINT "FK_homebrew_reports_users_ReporterId" FOREIGN KEY ("ReporterId") REFERENCES users ("Id") ON DELETE RESTRICT,
        CONSTRAINT "FK_homebrew_reports_users_ResolvedById" FOREIGN KEY ("ResolvedById") REFERENCES users ("Id") ON DELETE SET NULL
    );
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221203348_CommunityAndPrivacy') THEN
    CREATE UNIQUE INDEX "IX_account_closures_UserId" ON account_closures ("UserId") WHERE "CancelledAt" IS NULL AND "CompletedAt" IS NULL;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221203348_CommunityAndPrivacy') THEN
    CREATE INDEX "IX_homebrew_releases_AuthorId" ON homebrew_releases ("AuthorId");
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221203348_CommunityAndPrivacy') THEN
    CREATE UNIQUE INDEX "IX_homebrew_releases_ProjectId_Version" ON homebrew_releases ("ProjectId", "Version");
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221203348_CommunityAndPrivacy') THEN
    CREATE INDEX "IX_homebrew_releases_Visibility_PublishedAt" ON homebrew_releases ("Visibility", "PublishedAt");
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221203348_CommunityAndPrivacy') THEN
    CREATE UNIQUE INDEX "IX_homebrew_reports_ReleaseId_ReporterId" ON homebrew_reports ("ReleaseId", "ReporterId");
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221203348_CommunityAndPrivacy') THEN
    CREATE INDEX "IX_homebrew_reports_ReporterId" ON homebrew_reports ("ReporterId");
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221203348_CommunityAndPrivacy') THEN
    CREATE INDEX "IX_homebrew_reports_ResolvedById" ON homebrew_reports ("ResolvedById");
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221203348_CommunityAndPrivacy') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261221203348_CommunityAndPrivacy', '10.0.13');
    END IF;
END $EF$;
COMMIT;
