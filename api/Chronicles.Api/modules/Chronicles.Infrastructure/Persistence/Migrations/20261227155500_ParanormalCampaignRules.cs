using Chronicles.Api.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Chronicles.Api.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261227155500_ParanormalCampaignRules")]
public sealed class ParanormalCampaignRules : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(name: "ParanormalRulesJson", table: "campaigns", type: "jsonb", nullable: true);
        migrationBuilder.AddColumn<int>(name: "ParanormalRulesRevision", table: "campaigns", type: "integer", nullable: false, defaultValue: 0);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(name: "ParanormalRulesJson", table: "campaigns");
        migrationBuilder.DropColumn(name: "ParanormalRulesRevision", table: "campaigns");
    }
}
