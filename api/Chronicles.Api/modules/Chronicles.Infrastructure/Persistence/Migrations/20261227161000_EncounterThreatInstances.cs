using Chronicles.Api.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Chronicles.Api.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261227161000_EncounterThreatInstances")]
public sealed class EncounterThreatInstances : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(name: "ThreatInstanceJson", table: "encounter_participants", type: "jsonb", nullable: true);
        migrationBuilder.AddColumn<int>(name: "Revision", table: "encounter_participants", type: "integer", nullable: false, defaultValue: 0);
        migrationBuilder.DropIndex(name: "IX_encounter_participants_EncounterId_NpcId", table: "encounter_participants");
        migrationBuilder.CreateIndex(name: "IX_encounter_participants_EncounterId_NpcId", table: "encounter_participants",
            columns: ["EncounterId", "NpcId"], unique: true, filter: "\"ThreatInstanceJson\" IS NULL");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        // PostgreSQL rejects a rollback with duplicates, preserving all live instances.
        migrationBuilder.DropIndex(name: "IX_encounter_participants_EncounterId_NpcId", table: "encounter_participants");
        migrationBuilder.CreateIndex(name: "IX_encounter_participants_EncounterId_NpcId", table: "encounter_participants",
            columns: ["EncounterId", "NpcId"], unique: true);
        migrationBuilder.DropColumn(name: "Revision", table: "encounter_participants");
        migrationBuilder.DropColumn(name: "ThreatInstanceJson", table: "encounter_participants");
    }
}
