START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221201405_CharacterSharing') THEN
    ALTER TABLE characters ADD "ArchivedAt" timestamp with time zone;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221201405_CharacterSharing') THEN
    ALTER TABLE characters ADD "PublicBiography" character varying(3000) NOT NULL DEFAULT '';
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221201405_CharacterSharing') THEN
    ALTER TABLE characters ADD "Published" boolean NOT NULL DEFAULT FALSE;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221201405_CharacterSharing') THEN
    ALTER TABLE characters ADD "TransferRecipientId" uuid;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221201405_CharacterSharing') THEN
    CREATE TABLE character_grants (
        "CharacterId" uuid NOT NULL,
        "UserId" uuid NOT NULL,
        "Role" character varying(12) NOT NULL,
        CONSTRAINT "PK_character_grants" PRIMARY KEY ("CharacterId", "UserId"),
        CONSTRAINT "CK_character_grant_role" CHECK ("Role" IN ('reader', 'editor')),
        CONSTRAINT "FK_character_grants_characters_CharacterId" FOREIGN KEY ("CharacterId") REFERENCES characters ("Id") ON DELETE CASCADE,
        CONSTRAINT "FK_character_grants_users_UserId" FOREIGN KEY ("UserId") REFERENCES users ("Id") ON DELETE CASCADE
    );
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221201405_CharacterSharing') THEN
    CREATE TABLE character_images (
        "CharacterId" uuid NOT NULL,
        "Kind" character varying(12) NOT NULL,
        "Png" bytea NOT NULL,
        CONSTRAINT "PK_character_images" PRIMARY KEY ("CharacterId", "Kind"),
        CONSTRAINT "CK_character_image_kind" CHECK ("Kind" IN ('portrait', 'token')),
        CONSTRAINT "FK_character_images_characters_CharacterId" FOREIGN KEY ("CharacterId") REFERENCES characters ("Id") ON DELETE CASCADE
    );
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221201405_CharacterSharing') THEN
    CREATE TABLE detached_character_notes (
        "Id" uuid NOT NULL,
        "UserId" uuid NOT NULL,
        "CharacterId" uuid NOT NULL,
        "CharacterName" character varying(120) NOT NULL,
        "Notes" text NOT NULL,
        "DetachedAt" timestamp with time zone NOT NULL,
        CONSTRAINT "PK_detached_character_notes" PRIMARY KEY ("Id"),
        CONSTRAINT "FK_detached_character_notes_users_UserId" FOREIGN KEY ("UserId") REFERENCES users ("Id") ON DELETE CASCADE
    );
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221201405_CharacterSharing') THEN
    CREATE INDEX "IX_characters_TransferRecipientId" ON characters ("TransferRecipientId") WHERE "TransferRecipientId" IS NOT NULL;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221201405_CharacterSharing') THEN
    CREATE INDEX "IX_character_grants_UserId" ON character_grants ("UserId");
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221201405_CharacterSharing') THEN
    CREATE INDEX "IX_detached_character_notes_UserId" ON detached_character_notes ("UserId");
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221201405_CharacterSharing') THEN
    ALTER TABLE characters ADD CONSTRAINT "FK_characters_users_TransferRecipientId" FOREIGN KEY ("TransferRecipientId") REFERENCES users ("Id") ON DELETE SET NULL;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221201405_CharacterSharing') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261221201405_CharacterSharing', '10.0.13');
    END IF;
END $EF$;
COMMIT;
