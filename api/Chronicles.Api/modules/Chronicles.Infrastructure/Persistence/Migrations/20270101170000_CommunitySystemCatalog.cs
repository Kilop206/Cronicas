using Chronicles.Api.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Chronicles.Api.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20270101170000_CommunitySystemCatalog")]
public sealed class CommunitySystemCatalog : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        // A release gets one stable FK target for all campaigns. A withdrawal removes
        // eligibility immediately, never the frozen definition behind existing bindings.
        migrationBuilder.Sql("""
            CREATE VIEW public_system_releases AS
            SELECT "Id","ProjectId","AuthorId","Name","Description","Version","PublishedAt","SchemaJson"
            FROM homebrew_releases
            WHERE "Visibility" = 'public' AND "ModeratedAt" IS NULL AND "AllowCopy"
                AND "ContentKind" IS NULL AND cardinality("Dependencies") = 0
                AND jsonb_typeof("SchemaJson" -> 'Fields') = 'array';

            CREATE FUNCTION publish_system_reference() RETURNS trigger LANGUAGE plpgsql AS $publish$
            BEGIN
                INSERT INTO rpg_systems ("Id","OwnerId","Name","Description","SchemaJson","CreatedAt","UpdatedAt")
                SELECT "Id",NULL,"Name","Description",
                    "SchemaJson" || jsonb_build_object('ManagedEdition','community@' || "Id"::text),"PublishedAt","PublishedAt"
                FROM public_system_releases WHERE "Id" = NEW."Id"
                ON CONFLICT ("Id") DO NOTHING;
                RETURN NEW;
            END;
            $publish$;

            CREATE TRIGGER system_reference_published AFTER INSERT OR UPDATE OF "Visibility" ON homebrew_releases
            FOR EACH ROW EXECUTE FUNCTION publish_system_reference();

            INSERT INTO rpg_systems ("Id","OwnerId","Name","Description","SchemaJson","CreatedAt","UpdatedAt")
            SELECT "Id",NULL,"Name","Description",
                "SchemaJson" || jsonb_build_object('ManagedEdition','community@' || "Id"::text),"PublishedAt","PublishedAt"
            FROM public_system_releases ON CONFLICT ("Id") DO NOTHING;

            CREATE VIEW available_system_releases AS
            SELECT h."Id",h."ProjectId",h."Version",u."DisplayName" AS "Author"
            FROM public_system_releases h JOIN users u ON u."Id" = h."AuthorId"
            JOIN rpg_systems s ON s."Id"=h."Id" AND s."OwnerId" IS NULL AND
                s."SchemaJson"->>'ManagedEdition'='community@' || h."Id"::text;
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            DROP VIEW available_system_releases;
            DROP TRIGGER system_reference_published ON homebrew_releases;
            DROP FUNCTION publish_system_reference();
            DROP VIEW public_system_releases;
            """);
    }
}
