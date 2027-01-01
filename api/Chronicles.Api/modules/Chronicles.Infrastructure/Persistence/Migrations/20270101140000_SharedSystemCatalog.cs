using System.Text.Json;
using Chronicles.Api.Data;
using Chronicles.Domain;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Chronicles.Api.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20270101140000_SharedSystemCatalog")]
public sealed class SharedSystemCatalog : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        // Only signed-off application resources enter this statement. A collision on the id
        // with different content fails the transaction instead of publishing an existing row.
        static string Literal(string value) => "'" + value.Replace("'", "''") + "'";
        foreach (var edition in SystemCatalog.ReleaseOne)
        {
            var name = Literal(edition.Name);
            var description = Literal(edition.Description);
            var schema = Literal(JsonSerializer.Serialize(edition.Definition));
            migrationBuilder.Sql($"""
                INSERT INTO rpg_systems ("Id","OwnerId","Name","Description","SchemaJson","CreatedAt","UpdatedAt")
                SELECT '{edition.Id}', NULL, {name}, {description}, {schema}::jsonb, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
                WHERE NOT EXISTS (SELECT 1 FROM rpg_systems WHERE "Id" = '{edition.Id}' AND "OwnerId" IS NULL
                    AND "Name" = {name} AND "Description" = {description} AND "SchemaJson" = {schema}::jsonb);
                """);
        }
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        // Old builds ignore unowned systems. Keep rows and every referencing campaign and archive.
    }
}
