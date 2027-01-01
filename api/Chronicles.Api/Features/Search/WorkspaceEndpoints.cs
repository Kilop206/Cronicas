using Chronicles.Application.CharacterSheets;
using System.Security.Claims;
using System.Text.Json;
using Chronicles.Api.Data;
using Chronicles.Domain;
using Chronicles.Infrastructure.Characters;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Api;

public static class WorkspaceEndpoints
{
    public sealed record Cover(string? Url);

    public static void MapWorkspace(this RouteGroupBuilder api)
    {
        api.MapPatch("/campaigns/{id:guid}/cover", async Task<IResult> (Guid id, Cover input, HttpContext http, AppDbContext db) =>
        {
            if (!Guid.TryParse(http.User.FindFirstValue(ClaimTypes.NameIdentifier), out var actor)) return Results.Unauthorized();
            var url = input.Url?.Trim();
            if (!string.IsNullOrEmpty(url) && (url.Length > 1500 || !Uri.TryCreate(url, UriKind.Absolute, out var uri) ||
                uri.Scheme != Uri.UriSchemeHttps || uri.UserInfo.Length > 0))
                return Results.BadRequest(new { message = "Use um endereço HTTPS para a capa." });
            var changed = await db.Campaigns.Where(c => c.Id == id && c.OwnerId == actor)
                .ExecuteUpdateAsync(set => set.SetProperty(c => c.CoverUrl, url).SetProperty(c => c.UpdatedAt, DateTime.UtcNow), http.RequestAborted);
            return changed == 1 ? Results.NoContent() : Results.NotFound();
        });
        api.MapGet("/workspace", async Task<IResult> (Guid? campaign, HttpContext http, AppDbContext db) =>
        {
            if (!Guid.TryParse(http.User.FindFirstValue(ClaimTypes.NameIdentifier), out var actor)) return Results.Unauthorized();
            var ct = http.RequestAborted;
            var visible = NarrativeEndpoints.Visible(db.NarrativeEntries.AsNoTracking(), actor)
                .Where(x => campaign == null || x.CampaignId == campaign);
            var campaigns = await db.CampaignMemberships.AsNoTracking().Where(x => x.UserId == actor &&
                    (campaign == null || x.CampaignId == campaign)).OrderByDescending(x => x.Campaign.UpdatedAt)
                .Select(x => new { x.Campaign.Id, x.Campaign.Name, x.Campaign.Description, x.Campaign.Status, x.Campaign.CoverUrl,
                    x.Campaign.AccentColor, x.Role, x.Campaign.UpdatedAt, x.Campaign.SystemId, x.Campaign.WorldId,
                    SystemName = x.Campaign.System == null ? null : x.Campaign.System.Name,
                    NextSession = visible.Where(e => e.CampaignId == x.CampaignId && e.Kind == "sessions" && e.EventAt >= DateTime.UtcNow)
                        .OrderBy(e => e.EventAt).Select(e => e.EventAt).FirstOrDefault() }).ToArrayAsync(ct);
            if (campaign != null && campaigns.Length == 0) return Results.NotFound();
            var activity = await visible.OrderByDescending(e => e.UpdatedAt).Take(15)
                .Select(e => new { e.Id, e.Title, e.Kind, e.CampaignId, e.UpdatedAt, CampaignName = e.Campaign.Name }).ToListAsync(ct);
            var quests = await visible.Where(e => e.Kind == "quests").OrderByDescending(e => e.UpdatedAt).Take(10)
                .Select(e => new { e.Id, e.Title, e.Kind, e.CampaignId, e.UpdatedAt, CampaignName = e.Campaign.Name }).ToListAsync(ct);
            return Results.Ok(new { campaigns, activity, quests });
        });
        api.MapGet("/workspace/sheets", async Task<IResult> (Guid? campaign, bool? ordem, HttpContext http, AppDbContext db) =>
        {
            if (!Guid.TryParse(http.User.FindFirstValue(ClaimTypes.NameIdentifier), out var actor)) return Results.Unauthorized();
            var rows = await CharacterSheetPersistence.Access(db, actor).AsNoTracking()
                .Where(x => campaign == null || x.Character.CampaignId == campaign)
                .OrderByDescending(x => x.Character.UpdatedAt)
                .Select(x => new { x.Character, x.Role, Player = x.Character.Owner.DisplayName,
                    Portrait = db.CharacterImages.Any(img => img.CharacterId == x.Character.Id && img.Kind == "portrait"),
                    CampaignSystem = x.Character.Campaign == null ? (Guid?)null : x.Character.Campaign.SystemId,
                    CampaignName = x.Character.Campaign == null ? null : x.Character.Campaign.Name,
                    SystemName = x.Character.SystemVersion == null ? x.Character.Campaign!.System!.Name : x.Character.SystemVersion.Name,
                    Revision = x.Character.SystemVersion == null ? (int?)null : x.Character.SystemVersion.SourceRevision,
                    Favorite = db.CharacterFavorites.Any(f => f.UserId == actor && f.CharacterId == x.Character.Id) })
                .ToArrayAsync(http.RequestAborted);
            var versions = new HashSet<Guid>();
            var systems = new HashSet<Guid>();
            if (ordem == true)
            {
                // Only resolve the distinct systems represented in this user's readable set.
                static bool Supported(string json) => SystemDefinition.Read(json) is
                    { TemplateId: "ordem_paranormal", RulesetVersion: "1.3", TemplateVersion: >= 6, RendererMode: not "generic" };
                var pinned = rows.Select(x => x.Character.SystemVersionId).OfType<Guid>().Distinct().ToArray();
                var legacy = rows.Where(x => x.Character.SystemVersionId == null)
                    .Select(x => x.CampaignSystem).OfType<Guid>().Distinct().ToArray();
                foreach (var row in await db.RpgSystemVersions.Where(v => pinned.Contains(v.Id))
                    .Select(v => new { v.Id, v.DefinitionJson }).ToArrayAsync(http.RequestAborted))
                    if (Supported(row.DefinitionJson)) versions.Add(row.Id);
                foreach (var row in await db.RpgSystems.Where(v => legacy.Contains(v.Id))
                    .Select(v => new { v.Id, v.SchemaJson }).ToArrayAsync(http.RequestAborted))
                    if (Supported(row.SchemaJson)) systems.Add(row.Id);
            }
            return Results.Ok(rows.Where(x => ordem != true || (x.Character.SystemVersionId is {} version
                ? versions.Contains(version) : x.CampaignSystem is {} system && systems.Contains(system))).Select(x =>
            {
                var c = x.Character;
                using var fields = JsonDocument.Parse(c.FieldsJson);
                string? Read(string key) => fields.RootElement.TryGetProperty(key, out var value) &&
                    value.ValueKind is JsonValueKind.Number or JsonValueKind.String && value.ToString().Length <= 120 ? value.ToString() : null;
                return new { c.Id, c.Name, c.OwnerId, c.CampaignId, PortraitUrl = x.Portrait ? $"/api/characters/{c.Id}/images/portrait" : c.PortraitUrl, c.Health, c.MaxHealth, c.Mana, c.MaxMana,
                    c.Sanity, c.MaxSanity, c.ArchivedAt, c.Version, c.UpdatedAt, x.Player, x.CampaignName, x.SystemName,
                    x.Favorite, SystemRevision = x.Revision, CanEdit = CharacterAccessPolicy.CanEdit(c.OwnerId, actor, x.Role),
                    CanManage = CharacterAccessPolicy.CanManage(c.OwnerId, actor, x.Role),
                    ClassName = Read("classe") ?? Read("especializacao"), Origin = Read("origem"), Path = Read("trilha"),
                    Level = Read("nivel"), Nex = Read("nex") };
            }));
        });
        api.MapGet("/compendium", async Task<IResult> (string? q, string? kind, string? source, string? keys, int? page,
            Guid? systemId, AppDbContext db, HttpContext http) =>
        {
            if (!Guid.TryParse(http.User.FindFirstValue(ClaimTypes.NameIdentifier), out var actor)) return Results.Unauthorized();
            if (q?.Length > 100 || keys?.Length > 5500) return Results.BadRequest();
            var id = systemId ?? SystemCatalog.Ordem;
            if (id == SystemCatalog.Ordem) return Results.Ok(Compendium.Find(q, kind, source, page, keys));
            var definition = SystemCatalog.ReleaseOne.FirstOrDefault(e => e.Id == id);
            if (definition is not null)
                return Results.Ok(Compendium.ForEdition(id, definition.Name, definition.Definition, q, kind, source, page, keys));
            var entry = await Chronicles.Infrastructure.RpgSystems.SystemAccess.Usable(db, actor)
                .Where(x => x.Id == id).Select(x => new { x.Name, x.SchemaJson }).SingleOrDefaultAsync(http.RequestAborted);
            if (entry is null) return Results.NotFound();
            return Results.Ok(Compendium.ForEdition(id, entry.Name, SystemDefinition.Read(entry.SchemaJson), q, kind, source, page, keys));
        });
    }
}
