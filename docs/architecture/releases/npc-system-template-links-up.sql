START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227194500_NpcSystemTemplateLinks') THEN
    ALTER TABLE npcs ADD "TemplateId" character varying(40);
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227194500_NpcSystemTemplateLinks') THEN
    ALTER TABLE npcs ADD "TemplateSystemId" uuid;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227194500_NpcSystemTemplateLinks') THEN
    CREATE INDEX "IX_npcs_TemplateSystemId" ON npcs ("TemplateSystemId");
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227194500_NpcSystemTemplateLinks') THEN
    ALTER TABLE npcs ADD CONSTRAINT "CK_npc_template_link" CHECK (("TemplateSystemId" IS NULL) = ("TemplateId" IS NULL));
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227194500_NpcSystemTemplateLinks') THEN
    ALTER TABLE npcs ADD CONSTRAINT "FK_npcs_rpg_systems_TemplateSystemId" FOREIGN KEY ("TemplateSystemId") REFERENCES rpg_systems ("Id") ON DELETE RESTRICT;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227194500_NpcSystemTemplateLinks') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261227194500_NpcSystemTemplateLinks', '10.0.13');
    END IF;
END $EF$;
COMMIT;
