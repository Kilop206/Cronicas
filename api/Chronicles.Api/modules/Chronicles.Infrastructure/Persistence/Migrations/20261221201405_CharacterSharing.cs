using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Chronicles.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class CharacterSharing : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "ArchivedAt",
                table: "characters",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PublicBiography",
                table: "characters",
                type: "character varying(3000)",
                maxLength: 3000,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<bool>(
                name: "Published",
                table: "characters",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<Guid>(
                name: "TransferRecipientId",
                table: "characters",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "character_grants",
                columns: table => new
                {
                    CharacterId = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Role = table.Column<string>(type: "character varying(12)", maxLength: 12, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_character_grants", x => new { x.CharacterId, x.UserId });
                    table.CheckConstraint("CK_character_grant_role", "\"Role\" IN ('reader', 'editor')");
                    table.ForeignKey(
                        name: "FK_character_grants_characters_CharacterId",
                        column: x => x.CharacterId,
                        principalTable: "characters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_character_grants_users_UserId",
                        column: x => x.UserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "character_images",
                columns: table => new
                {
                    CharacterId = table.Column<Guid>(type: "uuid", nullable: false),
                    Kind = table.Column<string>(type: "character varying(12)", maxLength: 12, nullable: false),
                    Png = table.Column<byte[]>(type: "bytea", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_character_images", x => new { x.CharacterId, x.Kind });
                    table.CheckConstraint("CK_character_image_kind", "\"Kind\" IN ('portrait', 'token')");
                    table.ForeignKey(
                        name: "FK_character_images_characters_CharacterId",
                        column: x => x.CharacterId,
                        principalTable: "characters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "detached_character_notes",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    CharacterId = table.Column<Guid>(type: "uuid", nullable: false),
                    CharacterName = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Notes = table.Column<string>(type: "text", nullable: false),
                    DetachedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_detached_character_notes", x => x.Id);
                    table.ForeignKey(
                        name: "FK_detached_character_notes_users_UserId",
                        column: x => x.UserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_characters_TransferRecipientId",
                table: "characters",
                column: "TransferRecipientId",
                filter: "\"TransferRecipientId\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_character_grants_UserId",
                table: "character_grants",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_detached_character_notes_UserId",
                table: "detached_character_notes",
                column: "UserId");

            migrationBuilder.AddForeignKey(
                name: "FK_characters_users_TransferRecipientId",
                table: "characters",
                column: "TransferRecipientId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DO $guard$ BEGIN
                    IF EXISTS (SELECT 1 FROM character_grants)
                       OR EXISTS (SELECT 1 FROM character_images)
                       OR EXISTS (SELECT 1 FROM detached_character_notes)
                       OR EXISTS (SELECT 1 FROM characters WHERE "ArchivedAt" IS NOT NULL OR "Published"
                                  OR "TransferRecipientId" IS NOT NULL OR "PublicBiography" <> '') THEN
                        RAISE EXCEPTION 'Character sharing contains data. Restore a verified backup before downgrading the schema.';
                    END IF;
                END $guard$;
                """);

            migrationBuilder.DropForeignKey(
                name: "FK_characters_users_TransferRecipientId",
                table: "characters");

            migrationBuilder.DropTable(
                name: "character_grants");

            migrationBuilder.DropTable(
                name: "character_images");

            migrationBuilder.DropTable(
                name: "detached_character_notes");

            migrationBuilder.DropIndex(
                name: "IX_characters_TransferRecipientId",
                table: "characters");

            migrationBuilder.DropColumn(
                name: "ArchivedAt",
                table: "characters");

            migrationBuilder.DropColumn(
                name: "PublicBiography",
                table: "characters");

            migrationBuilder.DropColumn(
                name: "Published",
                table: "characters");

            migrationBuilder.DropColumn(
                name: "TransferRecipientId",
                table: "characters");
        }
    }
}
