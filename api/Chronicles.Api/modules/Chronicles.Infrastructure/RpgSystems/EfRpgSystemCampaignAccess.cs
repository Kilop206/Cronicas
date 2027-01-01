using Chronicles.Api.Data;
using Chronicles.Application.RpgSystems;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Infrastructure.RpgSystems;

public sealed class EfRpgSystemCampaignAccess(AppDbContext db) : IRpgSystemCampaignAccess
{
    public async Task<bool> HoldOwnedReference(Guid system, Guid actor, CancellationToken ct)
    {
        if (db.Database.CurrentTransaction is null) throw new InvalidOperationException("Registry references require an active local transaction.");
        await SystemAccess.HoldPublication(db, system, ct);
        var rows = await db.Database.SqlQuery<Guid>($"""
            SELECT "Id" AS "Value" FROM rpg_systems WHERE "Id" = {system} FOR SHARE
            """).ToListAsync(ct);
        return rows.Count == 1 && await SystemAccess.Usable(db, actor).AnyAsync(s => s.Id == system, ct);
    }
}
