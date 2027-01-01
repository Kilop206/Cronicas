using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Chronicles.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class NarrativeCollaboration : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "campaign_group_characters",
                columns: table => new
                {
                    GroupId = table.Column<Guid>(type: "uuid", nullable: false),
                    CharacterId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_campaign_group_characters", x => new { x.GroupId, x.CharacterId });
                    table.ForeignKey(
                        name: "FK_campaign_group_characters_campaign_groups_GroupId",
                        column: x => x.GroupId,
                        principalTable: "campaign_groups",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_campaign_group_characters_characters_CharacterId",
                        column: x => x.CharacterId,
                        principalTable: "characters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "narrative_attachments",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    EntryId = table.Column<Guid>(type: "uuid", nullable: false),
                    AuthorId = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    MediaType = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Bytes = table.Column<byte[]>(type: "bytea", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_narrative_attachments", x => x.Id);
                    table.ForeignKey(
                        name: "FK_narrative_attachments_narrative_entries_EntryId",
                        column: x => x.EntryId,
                        principalTable: "narrative_entries",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_narrative_attachments_users_AuthorId",
                        column: x => x.AuthorId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "narrative_comments",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    EntryId = table.Column<Guid>(type: "uuid", nullable: false),
                    AuthorId = table.Column<Guid>(type: "uuid", nullable: false),
                    Body = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_narrative_comments", x => x.Id);
                    table.ForeignKey(
                        name: "FK_narrative_comments_narrative_entries_EntryId",
                        column: x => x.EntryId,
                        principalTable: "narrative_entries",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_narrative_comments_users_AuthorId",
                        column: x => x.AuthorId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_campaign_group_characters_CharacterId",
                table: "campaign_group_characters",
                column: "CharacterId");

            migrationBuilder.CreateIndex(
                name: "IX_narrative_attachments_AuthorId",
                table: "narrative_attachments",
                column: "AuthorId");

            migrationBuilder.CreateIndex(
                name: "IX_narrative_attachments_EntryId",
                table: "narrative_attachments",
                column: "EntryId");

            migrationBuilder.CreateIndex(
                name: "IX_narrative_comments_AuthorId",
                table: "narrative_comments",
                column: "AuthorId");

            migrationBuilder.CreateIndex(
                name: "IX_narrative_comments_EntryId_CreatedAt",
                table: "narrative_comments",
                columns: new[] { "EntryId", "CreatedAt" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DO $guard$
                BEGIN
                    IF EXISTS (SELECT 1 FROM narrative_attachments) OR EXISTS (SELECT 1 FROM narrative_comments)
                        OR EXISTS (SELECT 1 FROM campaign_group_characters) THEN
                        RAISE EXCEPTION 'Preserve attachments, comments and character assignments before downgrading.';
                    END IF;
                END $guard$;
                """);

            migrationBuilder.DropTable(
                name: "campaign_group_characters");

            migrationBuilder.DropTable(
                name: "narrative_attachments");

            migrationBuilder.DropTable(
                name: "narrative_comments");
        }
    }
}
