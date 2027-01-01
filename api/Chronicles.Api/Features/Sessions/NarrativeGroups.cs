using Chronicles.Infrastructure.Characters;
using System.Text.Json;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Api;

public static partial class NarrativeEndpoints
{
    public sealed record NarrativeDetails(string? Status, string? DateLabel, string? Tags, string? Summary,
        string? People, string? Location, int? Duration, int? Number, string? Objectives, string? Folder = null, string? Calendar = null, string? Requirements = null, string? Plan = null);
    public sealed record GroupInput(Guid? Id, string Name, Guid[] Members, int Revision, Guid[]? Characters = null);

    private static NarrativeDetails? Details(NarrativeEntry entry) =>
        entry.DetailsJson == null ? null : JsonSerializer.Deserialize<NarrativeDetails>(entry.DetailsJson);

    private static Task<bool> ValidAudience(AppDbContext db, Guid campaignId, EntryInput input, string role) =>
        input.Visibility != "group" ? Task.FromResult(true) : Master(role) && input.GroupId != null
            ? db.CampaignGroups.AnyAsync(g => g.CampaignId == campaignId && g.Id == input.GroupId)
            : Task.FromResult(false);

    private static void Remember(AppDbContext db, NarrativeEntry entry) =>
        db.NarrativeVersions.Add(new()
        {
            EntryId = entry.Id, Revision = entry.Revision, UpdatedAt = entry.UpdatedAt,
            Snapshot = JsonSerializer.Serialize(new EntryInput(entry.Title, entry.Body, entry.Category,
                entry.Visibility, entry.EventAt, entry.Revision, entry.GroupId, Details(entry)))
        });

    private static void MapGroups(RouteGroupBuilder api)
    {
        api.MapGet("/entries/{id:guid}/versions", async Task<IResult> (Guid id, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not {} actor) return Results.Unauthorized();
            var visible = Visible(db.NarrativeEntries, actor).Where(x => x.Id == id && x.AuthorId == actor);
            if (!await visible.AnyAsync()) return Results.NotFound();
            var isMaster = await visible.AnyAsync(x => x.Campaign.Memberships.Any(m => m.UserId == actor &&
                (m.Role == "owner" || m.Role == "gm" || m.Role == "co-gm")));
            var rows = await db.NarrativeVersions.AsNoTracking()
                .Where(x => x.EntryId == id && visible.Any(e => e.Id == x.EntryId))
                .OrderByDescending(x => x.Revision).Take(20).ToArrayAsync(http.RequestAborted);
            return Results.Ok(rows.Select(x => new { x.UpdatedAt, Value = JsonSerializer.Deserialize<EntryInput>(x.Snapshot) })
                .Where(r => isMaster || r.Value?.Visibility is "private" or "campaign"));
        });
        api.MapGet("/campaigns/{campaignId:guid}/preview/{user:guid}", async Task<IResult> (Guid campaignId, Guid user, int? page, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not {} actor) return Results.Unauthorized();
            if (await Role(db, campaignId, actor) is not {} role || !Master(role)
                || await Role(db, campaignId, user) is not ("player" or "spectator")) return Results.NotFound();
            var shared = Visible(Visible(db.NarrativeEntries.AsNoTracking(), actor), user)
                .Where(x => x.CampaignId == campaignId && x.Visibility != "private");
            const int pageSize = 50;
            if (page is < 1 or > int.MaxValue / pageSize) return Results.BadRequest();
            var ordered = shared.OrderByDescending(e => e.UpdatedAt).ThenBy(e => e.Id)
                .Select(e => new { e.Id, e.Title, e.Kind });
            // Preserve the original array contract for older clients.
            if (page is null) return Results.Ok(await ordered.Take(100).ToArrayAsync(http.RequestAborted));
            var rows = await ordered.Skip((page.Value - 1) * pageSize).Take(pageSize + 1).ToArrayAsync(http.RequestAborted);
            return Results.Ok(new { items = rows.Take(pageSize), more = rows.Length > pageSize });
        });
        api.MapGet("/campaigns/{campaignId:guid}/groups", async Task<IResult> (Guid campaignId, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not {} actor) return Results.Unauthorized();
            if (await Role(db, campaignId, actor) is not {} role || !Master(role)) return Results.NotFound();
            var readable=CharacterSheetPersistence.Readable(db, actor).Where(c=>c.CampaignId==campaignId);
            return Results.Ok(await db.CampaignGroups.AsNoTracking().Where(x => x.CampaignId == campaignId)
                .OrderBy(x => x.Name).Select(x => new { x.Id, x.Name, x.Revision, Characters=x.Characters.Where(c=>readable.Any(s=>s.Id==c.CharacterId)).Select(c=>c.CharacterId).ToArray(), Members = x.Members.Select(m => m.UserId).ToArray() })
                .ToArrayAsync(http.RequestAborted));
        });
        api.MapPost("/campaigns/{campaignId:guid}/groups", async Task<IResult> (Guid campaignId, GroupInput input, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not {} actor) return Results.Unauthorized();
            var ct = http.RequestAborted;
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            var membership = await db.CampaignMemberships.FromSqlInterpolated(
                $"SELECT * FROM campaign_memberships WHERE \"CampaignId\" = {campaignId} AND \"UserId\" = {actor} FOR SHARE").SingleOrDefaultAsync(ct);
            if (membership == null || !Master(membership.Role)) return Results.NotFound();
            if (input.Name?.Trim().Length is not (>= 2 and <= 100) || input.Members is not { Length: <= 200 })
                return Results.BadRequest(new { message = "Revise o nome e os participantes." });
            var members = input.Members.Distinct().ToArray();
            if (await db.CampaignMemberships.CountAsync(m => m.CampaignId == campaignId && members.Contains(m.UserId), ct) != members.Length)
                return Results.NotFound();
            var sheets = input.Characters?.Distinct().ToArray();
            var readable = CharacterSheetPersistence.Readable(db, actor).Where(c => c.CampaignId == campaignId);
            if (sheets != null && (sheets.Length > 200 || await readable.CountAsync(c => sheets.Contains(c.Id), ct) != sheets.Length))
                return Results.NotFound();
            CampaignGroup group;
            if (input.Id is {} id)
            {
                var existing = await db.CampaignGroups.Include(x => x.Members).Include(x => x.Characters).AsSplitQuery().SingleOrDefaultAsync(x => x.CampaignId == campaignId && x.Id == id, ct);
                if (existing == null) return Results.NotFound();
                if (existing.Revision != input.Revision) return Conflict();
                group = existing;
                group.Name = input.Name.Trim();
                group.Revision++;
                group.Members.RemoveAll(m => !members.Contains(m.UserId));
            }
            else
            {
                group = new() { CampaignId = campaignId, Name = input.Name.Trim() };
                db.CampaignGroups.Add(group);
            }
            foreach (var user in members.Except(group.Members.Select(m => m.UserId)).ToArray())
                group.Members.Add(new() { CampaignId = campaignId, UserId = user, GroupId = group.Id });
            if (sheets != null)
            {
                var previous = group.Characters.Select(x => x.CharacterId).ToArray();
                var allowed = await readable.Where(c => previous.Contains(c.Id)).Select(c => c.Id).ToArrayAsync(ct);
                group.Characters.RemoveAll(c => allowed.Contains(c.CharacterId) && !sheets.Contains(c.CharacterId));
                foreach (var character in sheets.Except(previous))
                    group.Characters.Add(new() { GroupId = group.Id, CharacterId = character });
            }
            if (!await TrySave(db, ct)) return Conflict();
            await transaction.CommitAsync(ct);
            return Results.Ok(new { group.Id, group.Name, group.Revision, Members = members, Characters = sheets });
        });
    }
}
