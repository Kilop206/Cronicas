using System.Text.Json;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Chronicles.Domain;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Infrastructure.Characters;

public sealed class EfParanormalEditionStore(AppDbContext db)
{
    // Materialize only on demand. Keep ownership and the foreign keys used by existing sheets.
    public async Task<RpgSystem> GetOrCreate(Guid ownerId, CancellationToken ct)
    {
        var edition = ParanormalEdition.Current;
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var key = $"{ownerId:D}/{ParanormalEdition.Id}";
        await db.Database.ExecuteSqlInterpolatedAsync($"SELECT pg_advisory_xact_lock(hashtext({key}))", ct);
        var managed = await db.RpgSystems.FromSqlInterpolated($"""
            SELECT * FROM rpg_systems WHERE "OwnerId" = {ownerId}
            AND "SchemaJson" ->> 'ManagedEdition' = {ParanormalEdition.Id}
            """).AsNoTracking().SingleOrDefaultAsync(ct);
        if (managed is null)
        {
            managed = new RpgSystem { OwnerId = ownerId, Name = edition.Name, Description = edition.Description,
                SchemaJson = JsonSerializer.Serialize(edition.Definition) };
            db.RpgSystems.Add(managed);
            await db.SaveChangesAsync(ct);
        }
        await tx.CommitAsync(ct);
        return managed;
    }
}
