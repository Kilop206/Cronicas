using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Chronicles.Domain;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Infrastructure.RpgSystems;

public static class SystemAccess
{
    public static IQueryable<RpgSystem> Usable(AppDbContext db, Guid actor) =>
        db.RpgSystems.FromSqlInterpolated($"""
            SELECT s.* FROM rpg_systems s
            WHERE s."OwnerId" = {actor} OR (s."OwnerId" IS NULL AND
                (s."Id" = ANY({SystemCatalog.Ids}) OR EXISTS
                    (SELECT 1 FROM available_system_releases a WHERE a."Id" = s."Id")))
            """).AsNoTracking();

    // Coordinate new references with withdrawal/moderation. Existing campaign and
    // character reads use their own ACL and their pinned source.
    public static async Task HoldPublication(AppDbContext db, Guid id, CancellationToken ct)
    {
        if (SystemCatalog.Ids.Contains(id)) return;
        await db.Database.SqlQuery<Guid>($"""
            SELECT "Id" AS "Value" FROM homebrew_releases WHERE "Id" = {id} FOR SHARE
            """).ToListAsync(ct);
    }
}
