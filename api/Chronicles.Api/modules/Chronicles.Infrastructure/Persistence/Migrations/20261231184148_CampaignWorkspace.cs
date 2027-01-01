using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Chronicles.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class CampaignWorkspace : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "DetailsJson",
                table: "narrative_entries",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "GroupId",
                table: "narrative_entries",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CoverUrl",
                table: "campaigns",
                type: "text",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "campaign_groups",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CampaignId = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    Revision = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_campaign_groups", x => x.Id);
                    table.UniqueConstraint("AK_campaign_groups_CampaignId_Id", x => new { x.CampaignId, x.Id });
                    table.ForeignKey(
                        name: "FK_campaign_groups_campaigns_CampaignId",
                        column: x => x.CampaignId,
                        principalTable: "campaigns",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "narrative_versions",
                columns: table => new
                {
                    EntryId = table.Column<Guid>(type: "uuid", nullable: false),
                    Revision = table.Column<int>(type: "integer", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Snapshot = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_narrative_versions", x => new { x.EntryId, x.Revision });
                    table.ForeignKey(
                        name: "FK_narrative_versions_narrative_entries_EntryId",
                        column: x => x.EntryId,
                        principalTable: "narrative_entries",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "campaign_group_members",
                columns: table => new
                {
                    CampaignId = table.Column<Guid>(type: "uuid", nullable: false),
                    GroupId = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_campaign_group_members", x => new { x.CampaignId, x.GroupId, x.UserId });
                    table.ForeignKey(
                        name: "FK_campaign_group_members_campaign_groups_CampaignId_GroupId",
                        columns: x => new { x.CampaignId, x.GroupId },
                        principalTable: "campaign_groups",
                        principalColumns: new[] { "CampaignId", "Id" },
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_campaign_group_members_campaign_memberships_CampaignId_User~",
                        columns: x => new { x.CampaignId, x.UserId },
                        principalTable: "campaign_memberships",
                        principalColumns: new[] { "CampaignId", "UserId" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_narrative_entries_CampaignId_GroupId",
                table: "narrative_entries",
                columns: new[] { "CampaignId", "GroupId" });

            migrationBuilder.CreateIndex(
                name: "IX_campaign_group_members_CampaignId_UserId",
                table: "campaign_group_members",
                columns: new[] { "CampaignId", "UserId" });

            migrationBuilder.AddForeignKey(
                name: "FK_narrative_entries_campaign_groups_CampaignId_GroupId",
                table: "narrative_entries",
                columns: new[] { "CampaignId", "GroupId" },
                principalTable: "campaign_groups",
                principalColumns: new[] { "CampaignId", "Id" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DO $guard$ BEGIN
                IF EXISTS (SELECT 1 FROM campaign_groups) OR EXISTS (SELECT 1 FROM narrative_versions)
                   OR EXISTS (SELECT 1 FROM campaigns WHERE "CoverUrl" IS NOT NULL)
                   OR EXISTS (SELECT 1 FROM narrative_entries WHERE "DetailsJson" IS NOT NULL OR "Visibility" = 'group') THEN
                    RAISE EXCEPTION 'Preserve campaign workspace data before downgrading.';
                END IF;
                END $guard$;
                """);
            migrationBuilder.DropForeignKey(
                name: "FK_narrative_entries_campaign_groups_CampaignId_GroupId",
                table: "narrative_entries");

            migrationBuilder.DropTable(
                name: "campaign_group_members");

            migrationBuilder.DropTable(
                name: "narrative_versions");

            migrationBuilder.DropTable(
                name: "campaign_groups");

            migrationBuilder.DropIndex(
                name: "IX_narrative_entries_CampaignId_GroupId",
                table: "narrative_entries");

            migrationBuilder.DropColumn(
                name: "DetailsJson",
                table: "narrative_entries");

            migrationBuilder.DropColumn(
                name: "GroupId",
                table: "narrative_entries");

            migrationBuilder.DropColumn(
                name: "CoverUrl",
                table: "campaigns");
        }
    }
}
