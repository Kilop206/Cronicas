using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Chronicles.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class CommunityAndPrivacy : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Kind",
                table: "world_article_links",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "related");

            migrationBuilder.AddColumn<DateTime>(
                name: "ClosedAt",
                table: "users",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "WorldEra",
                table: "campaigns",
                type: "text",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "account_closures",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    PolicyVersion = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    RequestedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CancelledAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    CompletedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_account_closures", x => x.Id);
                    table.ForeignKey(
                        name: "FK_account_closures_users_UserId",
                        column: x => x.UserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "homebrew_releases",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ProjectId = table.Column<Guid>(type: "uuid", nullable: false),
                    AuthorId = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Description = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    Version = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Compatibility = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    Notes = table.Column<string>(type: "character varying(3000)", maxLength: 3000, nullable: false),
                    SchemaJson = table.Column<string>(type: "jsonb", nullable: false),
                    Visibility = table.Column<string>(type: "character varying(12)", maxLength: 12, nullable: false),
                    AllowCopy = table.Column<bool>(type: "boolean", nullable: false),
                    PublishedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    ModeratedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    Dependencies = table.Column<Guid[]>(type: "uuid[]", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_homebrew_releases", x => x.Id);
                    table.CheckConstraint("CK_homebrew_visibility", "\"Visibility\" IN ('public', 'link', 'withdrawn')");
                    table.ForeignKey(
                        name: "FK_homebrew_releases_users_AuthorId",
                        column: x => x.AuthorId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "homebrew_reports",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ReleaseId = table.Column<Guid>(type: "uuid", nullable: false),
                    ReporterId = table.Column<Guid>(type: "uuid", nullable: false),
                    Reason = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    ResolvedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    ResolvedById = table.Column<Guid>(type: "uuid", nullable: true),
                    Resolution = table.Column<string>(type: "character varying(12)", maxLength: 12, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_homebrew_reports", x => x.Id);
                    table.ForeignKey(
                        name: "FK_homebrew_reports_homebrew_releases_ReleaseId",
                        column: x => x.ReleaseId,
                        principalTable: "homebrew_releases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_homebrew_reports_users_ReporterId",
                        column: x => x.ReporterId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_homebrew_reports_users_ResolvedById",
                        column: x => x.ResolvedById,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "IX_account_closures_UserId",
                table: "account_closures",
                column: "UserId",
                unique: true,
                filter: "\"CancelledAt\" IS NULL AND \"CompletedAt\" IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_homebrew_releases_AuthorId",
                table: "homebrew_releases",
                column: "AuthorId");

            migrationBuilder.CreateIndex(
                name: "IX_homebrew_releases_ProjectId_Version",
                table: "homebrew_releases",
                columns: new[] { "ProjectId", "Version" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_homebrew_releases_Visibility_PublishedAt",
                table: "homebrew_releases",
                columns: new[] { "Visibility", "PublishedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_homebrew_reports_ReleaseId_ReporterId",
                table: "homebrew_reports",
                columns: new[] { "ReleaseId", "ReporterId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_homebrew_reports_ReporterId",
                table: "homebrew_reports",
                column: "ReporterId");

            migrationBuilder.CreateIndex(
                name: "IX_homebrew_reports_ResolvedById",
                table: "homebrew_reports",
                column: "ResolvedById");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DO $guard$ BEGIN
                    IF EXISTS (SELECT 1 FROM homebrew_releases)
                       OR EXISTS (SELECT 1 FROM homebrew_reports)
                       OR EXISTS (SELECT 1 FROM account_closures)
                       OR EXISTS (SELECT 1 FROM users WHERE "ClosedAt" IS NOT NULL)
                       OR EXISTS (SELECT 1 FROM campaigns WHERE "WorldEra" IS NOT NULL)
                       OR EXISTS (SELECT 1 FROM world_article_links WHERE "Kind" <> 'related') THEN
                        RAISE EXCEPTION 'Community and privacy contain data. Restore a verified backup before downgrading the schema.';
                    END IF;
                END $guard$;
                """);

            migrationBuilder.DropTable(
                name: "account_closures");

            migrationBuilder.DropTable(
                name: "homebrew_reports");

            migrationBuilder.DropTable(
                name: "homebrew_releases");

            migrationBuilder.DropColumn(
                name: "Kind",
                table: "world_article_links");

            migrationBuilder.DropColumn(
                name: "ClosedAt",
                table: "users");

            migrationBuilder.DropColumn(
                name: "WorldEra",
                table: "campaigns");
        }
    }
}
