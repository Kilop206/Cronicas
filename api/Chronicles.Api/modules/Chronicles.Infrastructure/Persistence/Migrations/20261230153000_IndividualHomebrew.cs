using Chronicles.Api.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Chronicles.Api.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261230153000_IndividualHomebrew")]
public sealed class IndividualHomebrew : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>("ContentKind", "homebrew_releases", type: "character varying(32)", maxLength: 32, nullable: true);
        migrationBuilder.DropCheckConstraint("CK_homebrew_visibility", "homebrew_releases");
        migrationBuilder.AddCheckConstraint("CK_homebrew_visibility", "homebrew_releases",
            "\"Visibility\" IN ('public', 'link', 'private', 'withdrawn')");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            DO $$
            BEGIN
                IF EXISTS (SELECT 1 FROM homebrew_releases WHERE "ContentKind" IS NOT NULL OR "Visibility" = 'private') THEN
                    RAISE EXCEPTION 'Preserve individual and private homebrews before downgrading.';
                END IF;
            END $$;
            """);
        migrationBuilder.DropCheckConstraint("CK_homebrew_visibility", "homebrew_releases");
        migrationBuilder.AddCheckConstraint("CK_homebrew_visibility", "homebrew_releases",
            "\"Visibility\" IN ('public', 'link', 'withdrawn')");
        migrationBuilder.DropColumn("ContentKind", "homebrew_releases");
    }
}
