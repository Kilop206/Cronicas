using Chronicles.Api.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Chronicles.Api.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261227163000_ParanormalClocks")]
public sealed class ParanormalClocks : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(name: "paranormal_clocks", columns: table => new
        {
            Id = table.Column<Guid>(type: "uuid", nullable: false),
            CampaignId = table.Column<Guid>(type: "uuid", nullable: false),
            Name = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
            Segments = table.Column<int>(type: "integer", nullable: false),
            Filled = table.Column<int>(type: "integer", nullable: false),
            Reversible = table.Column<bool>(type: "boolean", nullable: false),
            Visibility = table.Column<string>(type: "character varying(12)", maxLength: 12, nullable: false),
            Hint = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
            Trigger = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: false),
            Revision = table.Column<int>(type: "integer", nullable: false)
        }, constraints: table =>
        {
            table.PrimaryKey("PK_paranormal_clocks", x => x.Id);
            table.ForeignKey("FK_paranormal_clocks_campaigns_CampaignId", x => x.CampaignId, "campaigns", "Id", onDelete: ReferentialAction.Cascade);
        });
        migrationBuilder.CreateIndex(name: "IX_paranormal_clocks_CampaignId", table: "paranormal_clocks", column: "CampaignId");
    }

    protected override void Down(MigrationBuilder migrationBuilder) => migrationBuilder.DropTable(name: "paranormal_clocks");
}
