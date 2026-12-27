using System.Security.Claims;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Api;

internal static class ParanormalClockEndpoints
{
    private sealed record CreateClock(string Name, int Segments, bool Reversible, string Visibility, string Hint = "", string Trigger = "");
    private sealed record MoveClock(int ExpectedRevision, string Operation, int Amount = 1);

    internal static void MapParanormalClocks(this RouteGroupBuilder api)
    {
        var routes = api.MapGroup("/campaigns/{campaignId:guid}/paranormal-clocks");
        routes.MapGet("", async Task<IResult> (Guid campaignId, HttpContext http, AppDbContext db) =>
        {
            if (Actor(http) is not { } actor) return Results.Unauthorized();
            var ct = http.RequestAborted;
            var role = await Role(db, campaignId, actor, ct);
            if (role is null) return Results.NotFound();
            var master = Master(role);
            var clocks = await db.ParanormalClocks.AsNoTracking()
                .Where(clock => clock.CampaignId == campaignId && (master || clock.Visibility != "gm"))
                .OrderBy(clock => clock.Name).ThenBy(clock => clock.Id).ToListAsync(ct);
            return Results.Ok(clocks.Select(clock => View(clock, master)));
        });

        routes.MapPost("", async Task<IResult> (Guid campaignId, CreateClock input, HttpContext http, AppDbContext db) =>
        {
            if (Actor(http) is not { } actor) return Results.Unauthorized();
            var ct = http.RequestAborted;
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            await db.Campaigns.FromSqlInterpolated($"SELECT * FROM campaigns WHERE \"Id\" = {campaignId} FOR UPDATE")
                .AsNoTracking().ToListAsync(ct);
            var role = await Role(db, campaignId, actor, ct);
            if (role is null) return Results.NotFound();
            if (!Master(role)) return Forbidden();
            if (input.Name?.Trim().Length is not (>= 2 and <= 120) || !ParanormalClockRules.ValidCapacity(input.Segments) ||
                input.Visibility is not ("public" or "partial" or "gm") || input.Hint is not { Length: <= 300 } || input.Trigger is not { Length: <= 1000 })
                return Invalid("Informe nome, visibilidade e 3, 4, 6, 8 ou 12 segmentos.");
            if (await db.ParanormalClocks.CountAsync(clock => clock.CampaignId == campaignId, ct) >= 100)
                return Invalid("A campanha comporta até cem relógios.");
            var clock = new ParanormalClock { CampaignId = campaignId, Name = input.Name.Trim(), Segments = input.Segments,
                Reversible = input.Reversible, Visibility = input.Visibility, Hint = input.Hint.Trim(), Trigger = input.Trigger.Trim() };
            db.ParanormalClocks.Add(clock);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return Results.Created($"/api/campaigns/{campaignId}/paranormal-clocks", View(clock, true));
        });

        routes.MapPatch("/{id:guid}", async Task<IResult> (Guid campaignId, Guid id, MoveClock input, HttpContext http, AppDbContext db) =>
        {
            if (Actor(http) is not { } actor) return Results.Unauthorized();
            var ct = http.RequestAborted;
            var role = await Role(db, campaignId, actor, ct);
            if (role is null) return Results.NotFound();
            if (!Master(role)) return Forbidden();
            var clock = await db.ParanormalClocks.SingleOrDefaultAsync(item => item.Id == id && item.CampaignId == campaignId, ct);
            if (clock is null) return Results.NotFound();
            if (input.ExpectedRevision != clock.Revision) return Conflict();
            try { clock.Filled = ParanormalClockRules.Adjust(clock.Filled, clock.Segments, input.Operation, input.Amount, clock.Reversible); }
            catch (ArgumentException error) { return Invalid(error.Message); }
            clock.Revision++;
            try { await db.SaveChangesAsync(ct); }
            catch (DbUpdateConcurrencyException) { return Conflict(); }
            return Results.Ok(View(clock, true));
        });
    }

    private static async Task<string?> Role(AppDbContext db, Guid campaign, Guid actor, CancellationToken ct)
    {
        var row = await db.CampaignMemberships.AsNoTracking().Where(m => m.CampaignId == campaign && m.UserId == actor)
            .Select(m => new { m.Role, m.Campaign.ParanormalRulesJson, Schema = m.Campaign.System == null ? null : m.Campaign.System.SchemaJson })
            .SingleOrDefaultAsync(ct);
        return row?.Schema is { } schema && ParanormalThreatSchema.CampaignSupports(SystemDefinition.Read(schema)) &&
            ParanormalCampaignRuleEndpoints.Read(row.ParanormalRulesJson).Has("estudos-relogios") ? row.Role : null;
    }

    private static object View(ParanormalClock clock, bool master) => new
    {
        clock.Id, clock.Name, clock.Visibility, hint = clock.Hint,
        segments = master || clock.Visibility == "public" ? (int?)clock.Segments : null,
        filled = master || clock.Visibility == "public" ? (int?)clock.Filled : null,
        reversible = master && clock.Reversible, trigger = master ? clock.Trigger : null,
        revision = master ? (int?)clock.Revision : null
    };

    private static Guid? Actor(HttpContext http) => Guid.TryParse(http.User.FindFirstValue(ClaimTypes.NameIdentifier), out var actor) ? actor : null;
    private static bool Master(string role) => role is "owner" or "gm" or "co-gm";
    private static IResult Forbidden() => Results.Problem("Somente mestres controlam relógios.", statusCode: 403);
    private static IResult Invalid(string error) => Results.ValidationProblem(new Dictionary<string, string[]> { ["clock"] = [error] });
    private static IResult Conflict() => Results.Conflict(new { message = "O relógio mudou. Recarregue antes de registrar um novo avanço." });
}
