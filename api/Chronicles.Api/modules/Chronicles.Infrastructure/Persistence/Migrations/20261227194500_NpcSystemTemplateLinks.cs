using System;
using Chronicles.Api.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Chronicles.Api.Migrations
{
    /// <inheritdoc />
    [DbContext(typeof(AppDbContext))]
    [Migration("20261227194500_NpcSystemTemplateLinks")]
    public sealed class NpcSystemTemplateLinks : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "TemplateId",
                table: "npcs",
                type: "character varying(40)",
                maxLength: 40,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "TemplateSystemId",
                table: "npcs",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_npcs_TemplateSystemId",
                table: "npcs",
                column: "TemplateSystemId");

            migrationBuilder.AddCheckConstraint(
                name: "CK_npc_template_link",
                table: "npcs",
                sql: "(\"TemplateSystemId\" IS NULL) = (\"TemplateId\" IS NULL)");

            migrationBuilder.AddForeignKey(
                name: "FK_npcs_rpg_systems_TemplateSystemId",
                table: "npcs",
                column: "TemplateSystemId",
                principalTable: "rpg_systems",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DO $templates$
                BEGIN
                    IF EXISTS (SELECT 1 FROM npcs WHERE "TemplateSystemId" IS NOT NULL) THEN
                        RAISE EXCEPTION 'NPC template links must be preserved before downgrading.';
                    END IF;
                END $templates$;
                """);

            migrationBuilder.DropForeignKey(
                name: "FK_npcs_rpg_systems_TemplateSystemId",
                table: "npcs");

            migrationBuilder.DropIndex(
                name: "IX_npcs_TemplateSystemId",
                table: "npcs");

            migrationBuilder.DropCheckConstraint(
                name: "CK_npc_template_link",
                table: "npcs");

            migrationBuilder.DropColumn(
                name: "TemplateId",
                table: "npcs");

            migrationBuilder.DropColumn(
                name: "TemplateSystemId",
                table: "npcs");
        }
    }
}
