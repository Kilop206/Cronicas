using Chronicles.Api.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Chronicles.Api.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261227193000_CharacterSheetPrivacy")]
public sealed class CharacterSheetPrivacy : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<bool>(name: "PrivateInCampaign", table: "characters", type: "boolean", nullable: false, defaultValue: false);
        migrationBuilder.AddCheckConstraint(name: "CK_character_private_in_campaign", table: "characters",
            sql: "NOT \"PrivateInCampaign\" OR (\"CampaignId\" IS NOT NULL AND NOT \"Published\")");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        // The former schema would make these sheets visible to the entire campaign.
        migrationBuilder.Sql("""
            DO $privacy$
            BEGIN
                IF EXISTS (SELECT 1 FROM characters WHERE "PrivateInCampaign" OR ("CampaignId" IS NOT NULL AND "Published")) THEN
                    RAISE EXCEPTION 'Review campaign sheet visibility before downgrading.';
                END IF;
            END
            $privacy$;
            """);
        migrationBuilder.DropCheckConstraint(name: "CK_character_private_in_campaign", table: "characters");
        migrationBuilder.DropColumn(name: "PrivateInCampaign", table: "characters");
    }
}
