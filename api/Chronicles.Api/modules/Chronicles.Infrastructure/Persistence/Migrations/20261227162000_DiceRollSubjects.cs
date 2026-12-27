using Chronicles.Api.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Chronicles.Api.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261227162000_DiceRollSubjects")]
public sealed class DiceRollSubjects : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<Guid>(name: "SubjectId", table: "dice_rolls", type: "uuid", nullable: true);
        migrationBuilder.AddColumn<string>(name: "SubjectName", table: "dice_rolls", type: "character varying(120)", maxLength: 120, nullable: true);
        migrationBuilder.AddColumn<string>(name: "Source", table: "dice_rolls", type: "character varying(160)", maxLength: 160, nullable: true);
        migrationBuilder.AlterColumn<string>(name: "Expression", table: "dice_rolls", type: "character varying(240)", maxLength: 240, nullable: false,
            oldClrType: typeof(string), oldType: "character varying(80)", oldMaxLength: 80);
        migrationBuilder.AlterColumn<string>(name: "RollsJson", table: "dice_rolls", type: "character varying(400)", maxLength: 400, nullable: false,
            oldClrType: typeof(string), oldType: "character varying(300)", oldMaxLength: 300);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(name: "SubjectId", table: "dice_rolls");
        migrationBuilder.DropColumn(name: "SubjectName", table: "dice_rolls");
        migrationBuilder.DropColumn(name: "Source", table: "dice_rolls");
        migrationBuilder.AlterColumn<string>(name: "Expression", table: "dice_rolls", type: "character varying(80)", maxLength: 80, nullable: false,
            oldClrType: typeof(string), oldType: "character varying(240)", oldMaxLength: 240);
        migrationBuilder.AlterColumn<string>(name: "RollsJson", table: "dice_rolls", type: "character varying(300)", maxLength: 300, nullable: false,
            oldClrType: typeof(string), oldType: "character varying(400)", oldMaxLength: 400);
    }
}
