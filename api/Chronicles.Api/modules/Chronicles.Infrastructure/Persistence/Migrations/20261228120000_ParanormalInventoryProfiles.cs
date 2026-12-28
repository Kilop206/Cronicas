using Chronicles.Api.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Chronicles.Api.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261228120000_ParanormalInventoryProfiles")]
public sealed class ParanormalInventoryProfiles : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.AddColumn<string>(
        name: "ParanormalJson", table: "character_inventory_items", type: "jsonb", nullable: true);

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            DO $$
            BEGIN
                IF EXISTS (SELECT 1 FROM character_inventory_items WHERE "ParanormalJson" IS NOT NULL) THEN
                    RAISE EXCEPTION 'Save Ordem inventory profiles before downgrading.';
                END IF;
            END $$;
            """);
        migrationBuilder.DropColumn(name: "ParanormalJson", table: "character_inventory_items");
    }
}
