using System.Security.Claims;
using System.Text.Json;
using Chronicles.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Api;

internal static class ParanormalCampaignRuleEndpoints
{
    private sealed record RuleInput(int ExpectedRevision, ParanormalCampaignRules? Settings);
    private sealed record EncounterInput(int[]? Levels, string? Difficulty, decimal CapacityFactor = 1m, decimal? InsuperableFactor = null);

    internal static void MapParanormalCampaignRules(this RouteGroupBuilder api)
    {
        var group = api.MapGroup("/campaigns/{id:guid}/paranormal-rules");
        group.MapGet("", async Task<IResult> (Guid id, HttpContext http, AppDbContext db) =>
        {
            if (Actor(http) is not { } actor) return Results.Unauthorized();
            var ct = http.RequestAborted;
            var campaign = await db.Campaigns.AsNoTracking().Include(c => c.System)
                .SingleOrDefaultAsync(c => c.Id == id && c.Memberships.Any(m => m.UserId == actor), ct);
            if (campaign?.System is null || !ParanormalThreatSchema.CampaignSupports(SystemDefinition.Read(campaign.System.SchemaJson)))
                return Results.NotFound();
            return Results.Ok(new { revision = campaign.ParanormalRulesRevision, settings = Read(campaign.ParanormalRulesJson) });
        });

        group.MapGet("/approved", async Task<IResult> (Guid id, int page, HttpContext http, AppDbContext db) =>
        {
            if (Actor(http) is not { } actor) return Results.Unauthorized();
            if (page is < 1 or > 10) return Invalid("Página de versões inválida.");
            var ct = http.RequestAborted;
            var campaign = await db.Campaigns.AsNoTracking()
                .Where(c => c.Id == id && c.System != null && c.Memberships.Any(m => m.UserId == actor))
                .Select(c => new { c.System!.SchemaJson, c.ParanormalRulesJson, c.ParanormalRulesRevision }).SingleOrDefaultAsync(ct);
            if (campaign is null || !ParanormalThreatSchema.CampaignSupports(SystemDefinition.Read(campaign.SchemaJson)))
                return Results.NotFound();
            // Page the pinned ids, not the public feed. Withdrawal does not promote a different version.
            var approved = Read(campaign.ParanormalRulesJson).ApprovedReleases;
            var keys = approved.Skip((page - 1) * 5).Take(5).ToArray();
            var releases = await db.HomebrewReleases.AsNoTracking()
                .Where(x => keys.Contains(x.Id) && x.Visibility == "public" && x.ModeratedAt == null &&
                    x.ContentKind != null && x.Compatibility == ParanormalHomebrew.Edition)
                .OrderBy(x => x.Name).ThenBy(x => x.Id)
                .Select(x => new { x.Id, x.Name, x.Version, Author = x.Author.DisplayName, x.SchemaJson,
                    CanCopy = x.AllowCopy || x.AuthorId == actor }).ToArrayAsync(ct);
            return Results.Ok(new { revision = campaign.ParanormalRulesRevision, more = approved.Length > page * 5,
                unavailable = keys.Length - releases.Length, items = releases.Select(x => new
                {
                    x.Id, x.Name, x.Version, x.Author, x.CanCopy, Content = JsonSerializer.Deserialize<ParanormalHomebrew>(x.SchemaJson)
                }) });
        });

        group.MapGet("/content", async Task<IResult> (Guid id, string category, string? q, int page, HttpContext http, AppDbContext db) =>
        {
            if (Actor(http) is not { } actor) return Results.Unauthorized();
            var schema = await db.Campaigns.AsNoTracking()
                .Where(c => c.Id == id && c.System != null && c.Memberships.Any(m => m.UserId == actor))
                .Select(c => c.System!.SchemaJson).SingleOrDefaultAsync(http.RequestAborted);
            if (schema is null || !ParanormalThreatSchema.CampaignSupports(SystemDefinition.Read(schema))) return Results.NotFound();
            if (page is < 1 or > 1000 || q?.Length > 90 || category is not
                ("allowedClasses" or "allowedEquipment" or "allowedOrigins" or "allowedPaths" or "approvalRequired"))
                return Invalid("Confira a categoria, a busca e a página.");
            var matches = ParanormalRestrictions.Search(category, q ?? "", page);
            return Results.Ok(new { items = matches.Take(20), more = matches.Length > 20 });
        });

        group.MapPut("", async Task<IResult> (Guid id, RuleInput input, HttpContext http, AppDbContext db) =>
        {
            if (Actor(http) is not { } actor) return Results.Unauthorized();
            var ct = http.RequestAborted;
            var campaign = await db.Campaigns.Include(c => c.System).Include(c => c.Memberships.Where(m => m.UserId == actor))
                .SingleOrDefaultAsync(c => c.Id == id && c.Memberships.Any(m => m.UserId == actor), ct);
            var role = campaign?.Memberships.SingleOrDefault()?.Role;
            if (role is null || campaign?.System is null || !ParanormalThreatSchema.CampaignSupports(SystemDefinition.Read(campaign.System.SchemaJson)))
                return Results.NotFound();
            if (role is not ("owner" or "gm" or "co-gm")) return Results.Problem("Somente mestres alteram regras de Ordem.", statusCode: 403);
            if (input.ExpectedRevision != campaign.ParanormalRulesRevision) return Conflict();
            if (input.Settings is null) return Invalid("Informe a configuração.");
            if (input.Settings.Validate() is { } error) return Invalid(error);
            var added = input.Settings.ApprovedReleases.Except(Read(campaign.ParanormalRulesJson).ApprovedReleases).ToArray();
            if (added.Length > 0 && await db.HomebrewReleases.AsNoTracking().CountAsync(release =>
                added.Contains(release.Id) && release.ModeratedAt == null && release.Visibility == "public" && release.ContentKind != null &&
                release.Compatibility == ParanormalHomebrew.Edition, ct) != added.Length)
                return Invalid("Aprove somente versões públicas de conteúdo avulso de Ordem 1.3.");
            campaign.ParanormalRulesJson = JsonSerializer.Serialize(input.Settings);
            campaign.ParanormalRulesRevision++;
            try { await db.SaveChangesAsync(ct); }
            catch (DbUpdateConcurrencyException) { return Conflict(); }
            return Results.Ok(new { revision = campaign.ParanormalRulesRevision, settings = input.Settings });
        });

        group.MapGet("/threat-guide", async Task<IResult> (Guid id, int vd, string? role, string? kind, HttpContext http, AppDbContext db) =>
        {
            if (Actor(http) is not { } actor) return Results.Unauthorized();
            if (await GuideAccessError(db, id, actor, http.RequestAborted) is { } denied) return denied;
            try { return Results.Ok(ParanormalThreatGuide.Recommend(vd, role ?? "none", kind ?? "paranormal")); }
            catch (ArgumentException error) { return Invalid(error.Message); }
        });

        group.MapGet("/threat-guide/horde", async Task<IResult> (Guid id, int individualHealth, int individualVd, int count,
            int remainingHealth, int additionalPresence, HttpContext http, AppDbContext db) =>
        {
            if (Actor(http) is not { } actor) return Results.Unauthorized();
            if (await GuideAccessError(db, id, actor, http.RequestAborted) is { } denied) return denied;
            try
            {
                var horde = ParanormalThreatGuide.Horde(individualHealth, individualVd, count, remainingHealth);
                var presenceDice = ParanormalThreatGuide.AdditionalPresenceDice(additionalPresence);
                return Results.Ok(new { horde.Health, horde.Vd, horde.Active, horde.DamageMultiplier, presenceDice });
            }
            catch (ArgumentException error) { return Invalid(error.Message); }
        });

        group.MapPost("/threat-guide/encounter", async Task<IResult> (Guid id, EncounterInput input, HttpContext http, AppDbContext db) =>
        {
            if (Actor(http) is not { } actor) return Results.Unauthorized();
            if (await GuideAccessError(db, id, actor, http.RequestAborted) is { } denied) return denied;
            try { return Results.Ok(ParanormalThreatGuide.Encounter(input.Levels, input.Difficulty, input.CapacityFactor, input.InsuperableFactor)); }
            catch (ArgumentException error) { return Invalid(error.Message); }
        });

        group.MapGet("/threat-guide/accuracy", async Task<IResult> (Guid id, int dice, int bonus, int defense, HttpContext http, AppDbContext db) =>
        {
            if (Actor(http) is not { } actor) return Results.Unauthorized();
            if (await GuideAccessError(db, id, actor, http.RequestAborted) is { } denied) return denied;
            try
            {
                var hitProbability = ParanormalThreatGuide.HitProbability(dice, bonus, defense);
                return Results.Ok(new { hitProbability, narrativeInitiative = ParanormalThreatGuide.NarrativeInitiative(dice, bonus) });
            }
            catch (ArgumentException error) { return Invalid(error.Message); }
        });
        group.MapGet("/threat-guide/durability", async Task<IResult> (Guid id, int health, int healing, decimal percent,
            decimal damagePerRound, string? category, HttpContext http, AppDbContext db) =>
        {
            if (Actor(http) is not { } actor) return Results.Unauthorized();
            if (await GuideAccessError(db, id, actor, http.RequestAborted) is { } denied) return denied;
            try { return Results.Ok(ParanormalThreatGuide.Durability(health, healing, percent, damagePerRound, category)); }
            catch (ArgumentException error) { return Invalid(error.Message); }
        });
        group.MapGet("/threat-guide/control", async Task<IResult> (Guid id, int damagePerRound, string? severity,
            bool area, bool lasting, bool noSave, HttpContext http, AppDbContext db) =>
        {
            if (Actor(http) is not { } actor) return Results.Unauthorized();
            if (await GuideAccessError(db, id, actor, http.RequestAborted) is { } denied) return denied;
            try { return Results.Ok(ParanormalThreatGuide.Control(damagePerRound, severity, area, lasting, noSave)); }
            catch (ArgumentException error) { return Invalid(error.Message); }
        });
    }

    private static async Task<IResult?> GuideAccessError(AppDbContext db, Guid id, Guid actor, CancellationToken ct)
    {
        var context = await db.CampaignMemberships.AsNoTracking().Where(m => m.CampaignId == id && m.UserId == actor)
            .Select(m => new { m.Role, m.Campaign.ParanormalRulesJson, Schema = m.Campaign.System == null ? null : m.Campaign.System.SchemaJson })
            .SingleOrDefaultAsync(ct);
        if (context is null) return Results.NotFound();
        if (context.Role is not ("owner" or "gm" or "co-gm")) return Results.Problem("O Guia é reservado aos mestres.", statusCode: 403);
        return context.Schema is null || !ParanormalThreatSchema.CampaignSupports(SystemDefinition.Read(context.Schema)) ||
            !Read(context.ParanormalRulesJson).Has("guia-ameacas") ? Results.NotFound() : null;
    }

    internal static async Task<bool> AttackAttributes(AppDbContext db, Guid campaignId, ThreatCommand command, CancellationToken ct) =>
        command.Action is "attack" or "attack-damage" or "attack-critical" &&
        await OptionEnabled(db, campaignId, "estudos-atributos", ct);

    internal static async Task<bool> NarrativeEnabled(AppDbContext db, Guid campaignId, ThreatCommand command, CancellationToken ct)
    {
        if (!command.Narrative && command.Action != "initiative-narrative") return false;
        return await OptionEnabled(db, campaignId, ParanormalNarrativeCombat.Option, ct);
    }

    internal static async Task<bool> OptionEnabled(AppDbContext db, Guid campaignId, string option, CancellationToken ct)
    {
        var settings = await db.Campaigns.Where(c => c.Id == campaignId).Select(c => c.ParanormalRulesJson).SingleOrDefaultAsync(ct);
        return Read(settings).Has(option);
    }

    internal static ParanormalCampaignRules Read(string? json) => json is null ? new() : JsonSerializer.Deserialize<ParanormalCampaignRules>(json)!;
    private static Guid? Actor(HttpContext http) => Guid.TryParse(http.User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;
    private static IResult Invalid(string message) => Results.ValidationProblem(new Dictionary<string, string[]> { ["rules"] = [message] });
    private static IResult Conflict() => Results.Conflict(new { message = "As regras da campanha mudaram. Recarregue antes de salvar." });
}
