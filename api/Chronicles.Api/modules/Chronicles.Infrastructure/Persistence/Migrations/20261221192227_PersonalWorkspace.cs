using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Chronicles.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class PersonalWorkspace : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<string>(
                name: "Expression",
                table: "dice_rolls",
                type: "character varying(80)",
                maxLength: 80,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(40)",
                oldMaxLength: 40);

            migrationBuilder.AlterColumn<Guid>(
                name: "CampaignId",
                table: "dice_rolls",
                type: "uuid",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uuid");

            migrationBuilder.AlterColumn<Guid>(
                name: "CampaignId",
                table: "characters",
                type: "uuid",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uuid");

            migrationBuilder.CreateTable(
                name: "narrative_links",
                columns: table => new
                {
                    FirstId = table.Column<Guid>(type: "uuid", nullable: false),
                    SecondId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_narrative_links", x => new { x.FirstId, x.SecondId });
                    table.CheckConstraint("CK_narrative_link_order", "\"FirstId\" < \"SecondId\"");
                    table.ForeignKey(
                        name: "FK_narrative_links_narrative_entries_FirstId",
                        column: x => x.FirstId,
                        principalTable: "narrative_entries",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_narrative_links_narrative_entries_SecondId",
                        column: x => x.SecondId,
                        principalTable: "narrative_entries",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_dice_rolls_UserId_CreatedAt",
                table: "dice_rolls",
                columns: new[] { "UserId", "CreatedAt" },
                filter: "\"CampaignId\" IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_dice_rolls_UserId_RequestId",
                table: "dice_rolls",
                columns: new[] { "UserId", "RequestId" },
                unique: true,
                filter: "\"CampaignId\" IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_characters_OwnerId_Name",
                table: "characters",
                columns: new[] { "OwnerId", "Name" },
                filter: "\"CampaignId\" IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_narrative_links_SecondId",
                table: "narrative_links",
                column: "SecondId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DO $$ BEGIN
                    IF EXISTS (SELECT 1 FROM characters WHERE "CampaignId" IS NULL)
                        OR EXISTS (SELECT 1 FROM dice_rolls WHERE "CampaignId" IS NULL OR length("Expression") > 40)
                        OR EXISTS (SELECT 1 FROM narrative_links) THEN
                        RAISE EXCEPTION 'PersonalWorkspace contains data that cannot be represented by the previous schema.';
                    END IF;
                END $$;
                """);
            migrationBuilder.DropTable(
                name: "narrative_links");

            migrationBuilder.DropIndex(
                name: "IX_dice_rolls_UserId_CreatedAt",
                table: "dice_rolls");

            migrationBuilder.DropIndex(
                name: "IX_dice_rolls_UserId_RequestId",
                table: "dice_rolls");

            migrationBuilder.DropIndex(
                name: "IX_characters_OwnerId_Name",
                table: "characters");

            migrationBuilder.AlterColumn<string>(
                name: "Expression",
                table: "dice_rolls",
                type: "character varying(40)",
                maxLength: 40,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(80)",
                oldMaxLength: 80);

            migrationBuilder.AlterColumn<Guid>(
                name: "CampaignId",
                table: "dice_rolls",
                type: "uuid",
                nullable: false,
                oldClrType: typeof(Guid),
                oldType: "uuid",
                oldNullable: true);

            migrationBuilder.AlterColumn<Guid>(
                name: "CampaignId",
                table: "characters",
                type: "uuid",
                nullable: false,
                oldClrType: typeof(Guid),
                oldType: "uuid",
                oldNullable: true);

        }
    }
}
