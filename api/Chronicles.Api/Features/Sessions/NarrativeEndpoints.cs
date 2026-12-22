using System.Security.Claims;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Api;

public static class NarrativeEndpoints
{
    private static readonly string[] Kinds = ["sessions", "documents", "wiki", "journal", "timeline", "quests"];
    private static readonly string[] Visibility = ["campaign", "private", "gm"];

    public static void MapNarrativeEndpoints(this RouteGroupBuilder api)
    {
        api.MapGet("/campaigns/{campaignId:guid}/entries/{kind}", async Task<IResult> (Guid campaignId, string kind, int? page, string? search, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            if (!Kinds.Contains(kind)) return Results.NotFound();
            var role = await Role(db, campaignId, userId);
            if (role is null) return Results.NotFound();
            var currentPage = Math.Clamp(page ?? 1, 1, 100000);
            var query = Visible(db.NarrativeEntries.AsNoTracking(), userId).Where(x => x.CampaignId == campaignId && x.Kind == kind);
            if (!string.IsNullOrWhiteSpace(search))
            {
                var term = search.Trim();
                if (term.Length > 120) return Results.ValidationProblem(new Dictionary<string, string[]> { ["search"] = ["Busca muito longa."] });
                var pattern = SearchEndpoints.ContainsPattern(term);
                query = query.Where(x => EF.Functions.ILike(x.Title, pattern, "\\") || EF.Functions.ILike(x.Body, pattern, "\\"));
            }
            var total = await query.CountAsync();
            var entries = await query.OrderByDescending(x => x.EventAt ?? x.UpdatedAt).ThenByDescending(x => x.UpdatedAt).ThenBy(x => x.Id)
                .Skip((currentPage - 1) * 20).Take(20).ToListAsync();
            return Results.Ok(new { items = entries.Select(View), total, page = currentPage });
        });

        api.MapPost("/campaigns/{campaignId:guid}/entries/{kind}", async Task<IResult> (Guid campaignId, string kind, EntryInput input, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            if (!Kinds.Contains(kind)) return Results.NotFound();
            var role = await Role(db, campaignId, userId);
            if (role is null) return Results.NotFound();
            if (role == "spectator" || (MasterKind(kind) || input.Visibility == "gm") && !Master(role)) return Results.Problem("Sem permissão para criar este conteúdo.", statusCode: 403);
            var errors = Validate(input, kind);
            if (errors.Count > 0) return Results.ValidationProblem(errors);
            var entry = new NarrativeEntry { CampaignId = campaignId, AuthorId = userId, Kind = kind, Title = input.Title.Trim() };
            Apply(entry, input);
            db.NarrativeEntries.Add(entry);
            await db.SaveChangesAsync();
            return Results.Created($"/api/entries/{entry.Id}", View(entry));
        });

        api.MapGet("/entries/{id:guid}", async Task<IResult> (Guid id, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var entry = await Visible(db.NarrativeEntries.AsNoTracking(), userId).SingleOrDefaultAsync(x => x.Id == id);
            return entry is null ? Results.NotFound() : Results.Ok(View(entry));
        });

        api.MapPut("/entries/{id:guid}", async Task<IResult> (Guid id, EntryInput input, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var entry = await db.NarrativeEntries.SingleOrDefaultAsync(x => x.Id == id);
            if (entry is null) return Results.NotFound();
            var role = await Role(db, entry.CampaignId, userId);
            if (role is null || !CanSee(entry, userId, role)) return Results.NotFound();
            if (!CanEdit(entry, userId, role) || input.Visibility == "gm" && !Master(role)) return Results.Problem("Sem permissão para editar este conteúdo.", statusCode: 403);
            if (input.Revision != entry.Revision) return Conflict();
            var errors = Validate(input, entry.Kind);
            if (errors.Count > 0) return Results.ValidationProblem(errors);
            Apply(entry, input);
            entry.Revision++;
            if (!await TrySave(db, http.RequestAborted)) return Conflict();
            return Results.Ok(View(entry));
        });

        api.MapDelete("/entries/{id:guid}", async Task<IResult> (Guid id, int? revision, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var entry = await db.NarrativeEntries.SingleOrDefaultAsync(x => x.Id == id);
            if (entry is null) return Results.NotFound();
            var role = await Role(db, entry.CampaignId, userId);
            if (role is null || !CanSee(entry, userId, role)) return Results.NotFound();
            if (!CanEdit(entry, userId, role)) return Results.Problem("Sem permissão para excluir este conteúdo.", statusCode: 403);
            if (revision.HasValue && revision != entry.Revision) return Conflict();
            db.NarrativeEntries.Remove(entry);
            if (!await TrySave(db, http.RequestAborted)) return Conflict();
            return Results.NoContent();
        });

        api.MapPost("/entries/{id:guid}/reveal", async Task<IResult> (Guid id, int? revision, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var entry = await db.NarrativeEntries.SingleOrDefaultAsync(x => x.Id == id);
            if (entry is null) return Results.NotFound();
            var role = await Role(db, entry.CampaignId, userId);
            if (role is null) return Results.NotFound();
            if (entry.Visibility == "private" && entry.AuthorId != userId) return Results.NotFound();
            if (!Master(role)) return Results.Problem("Apenas mestres podem revelar conteúdo.", statusCode: 403);
            if (revision.HasValue && revision != entry.Revision) return Conflict();
            if (entry.Visibility == "campaign") return Results.Ok(View(entry));
            entry.Visibility = "campaign";
            entry.RevealedAt = DateTime.UtcNow;
            entry.UpdatedAt = DateTime.UtcNow;
            entry.Revision++;
            if (!await TrySave(db, http.RequestAborted)) return Conflict();
            return Results.Ok(View(entry));
        });
        MapLinks(api);
    }

    private static void MapLinks(RouteGroupBuilder api)
    {
        api.MapGet("/entries/{id:guid}/link-targets", async Task<IResult> (Guid id, string? q, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } actor) return Results.Unauthorized();
            var term = q?.Trim() ?? "";
            if (term.Length is < 2 or > 120) return Results.ValidationProblem(new Dictionary<string, string[]> { ["q"] = ["Digite entre 2 e 120 caracteres."] });
            var pattern = SearchEndpoints.ContainsPattern(term);
            var visible = Visible(db.NarrativeEntries.AsNoTracking(), actor);
            var candidates = await visible.Where(target => target.Id != id && EF.Functions.ILike(target.Title, pattern, "\\") &&
                    visible.Any(source => source.Id == id && source.CampaignId == target.CampaignId))
                .OrderBy(target => target.Title).ThenBy(target => target.Id).Take(20)
                .Select(target => new { target.Id, target.Kind, target.Title }).ToArrayAsync(http.RequestAborted);
            return Results.Ok(candidates);
        });

        api.MapGet("/entries/{id:guid}/links", async Task<IResult> (Guid id, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } actor) return Results.Unauthorized();
            var visible = Visible(db.NarrativeEntries.AsNoTracking(), actor);
            if (!await visible.AnyAsync(entry => entry.Id == id, http.RequestAborted)) return Results.NotFound();
            var neighbors = db.NarrativeLinks.Where(link => link.FirstId == id || link.SecondId == id)
                .Select(link => link.FirstId == id ? link.SecondId : link.FirstId);
            var links = await visible.Where(entry => neighbors.Contains(entry.Id) && visible.Any(source => source.Id == id && source.CampaignId == entry.CampaignId))
                .OrderBy(entry => entry.Title).ThenBy(entry => entry.Id).Take(100)
                .Select(entry => new { entry.Id, entry.Kind, entry.Title }).ToArrayAsync(http.RequestAborted);
            return Results.Ok(links);
        });

        api.MapPut("/entries/{id:guid}/links/{targetId:guid}",
            (Guid id, Guid targetId, HttpContext http, AppDbContext db) => ChangeLink(id, targetId, false, http, db)).RequireRateLimiting("account");
        api.MapDelete("/entries/{id:guid}/links/{targetId:guid}",
            (Guid id, Guid targetId, HttpContext http, AppDbContext db) => ChangeLink(id, targetId, true, http, db)).RequireRateLimiting("account");
    }

    private static async Task<IResult> ChangeLink(Guid id, Guid targetId, bool remove, HttpContext http, AppDbContext db)
    {
        if (UserId(http) is not { } actor) return Results.Unauthorized();
        if (id == targetId) return Results.ValidationProblem(new Dictionary<string, string[]> { ["targetId"] = ["Escolha outro registro."] });
        var ct = http.RequestAborted;
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var (first, second) = id.CompareTo(targetId) < 0 ? (id, targetId) : (targetId, id);
        await db.NarrativeEntries.FromSqlInterpolated($"SELECT * FROM narrative_entries WHERE \"Id\" IN ({first}, {second}) ORDER BY \"Id\" FOR UPDATE")
            .AsNoTracking().ToArrayAsync(ct);
        var entries = await Visible(db.NarrativeEntries.AsNoTracking(), actor).Where(x => x.Id == id || x.Id == targetId).ToArrayAsync(ct);
        if (entries.Length != 2 || entries[0].CampaignId != entries[1].CampaignId) return Results.NotFound();
        var role = await Role(db, entries[0].CampaignId, actor);
        if (role is null) return Results.NotFound();
        if (!CanEdit(entries.Single(x => x.Id == id), actor, role)) return Results.Problem("Sem permissão para alterar referências.", statusCode: 403);
        if (remove)
            await db.NarrativeLinks.Where(link => link.FirstId == first && link.SecondId == second).ExecuteDeleteAsync(ct);
        else if (!await db.NarrativeLinks.AnyAsync(link => link.FirstId == first && link.SecondId == second, ct))
        {
            var overLimit = await db.NarrativeLinks.CountAsync(link => link.FirstId == first || link.SecondId == first, ct) >= 100 ||
                await db.NarrativeLinks.CountAsync(link => link.FirstId == second || link.SecondId == second, ct) >= 100;
            if (overLimit) return Results.Conflict(new { message = "Um dos registros atingiu o limite de referências." });
            db.NarrativeLinks.Add(new() { FirstId = first, SecondId = second });
            await db.SaveChangesAsync(ct);
        }
        await transaction.CommitAsync(ct);
        return Results.NoContent();
    }

    private static Guid? UserId(HttpContext http) => Guid.TryParse(http.User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;
    private static Task<string?> Role(AppDbContext db, Guid campaignId, Guid userId) => db.CampaignMemberships.AsNoTracking().Where(x => x.CampaignId == campaignId && x.UserId == userId).Select(x => x.Role).SingleOrDefaultAsync();
    private static bool Master(string role) => role is "owner" or "gm" or "co-gm";
    private static bool MasterKind(string kind) => kind is "sessions" or "quests" or "timeline";
    private static bool CanSee(NarrativeEntry entry, Guid userId, string role) => entry.Visibility == "campaign" || entry.Visibility == "private" && entry.AuthorId == userId || entry.Visibility == "gm" && Master(role);
    private static bool CanEdit(NarrativeEntry entry, Guid userId, string role) => role != "spectator" &&
        (!MasterKind(entry.Kind) || Master(role)) && (entry.AuthorId == userId || Master(role) && entry.Visibility != "private");
    internal static IQueryable<NarrativeEntry> Visible(IQueryable<NarrativeEntry> query, Guid userId) => query.Where(x =>
        x.Campaign.Memberships.Any(m => m.UserId == userId && (x.Visibility == "campaign" ||
            x.Visibility == "private" && x.AuthorId == userId || x.Visibility == "gm" &&
            (m.Role == "owner" || m.Role == "gm" || m.Role == "co-gm"))));
    private static IResult Conflict() => Results.Conflict(new { message = "Este registro mudou. Abra a versão mais recente e revise suas alterações." });
    private static async Task<bool> TrySave(AppDbContext db, CancellationToken ct)
    {
        try { await db.SaveChangesAsync(ct); return true; }
        catch (DbUpdateConcurrencyException) { return false; }
    }
    private static object View(NarrativeEntry x) => new { x.Id, x.CampaignId, x.AuthorId, x.Kind, x.Title, x.Body, x.Category, x.Visibility, x.EventAt, x.RevealedAt, x.CreatedAt, x.UpdatedAt, x.Revision };
    private static Dictionary<string, string[]> Validate(EntryInput input, string kind)
    {
        var errors = new Dictionary<string, string[]>();
        if (input.Title?.Trim().Length is not (>= 2 and <= 160)) errors["title"] = ["Título deve ter entre 2 e 160 caracteres."];
        if (input.Body is null || input.Body.Length > 40000) errors["body"] = ["Conteúdo deve ter até 40.000 caracteres."];
        if (input.Category?.Length is not (>= 1 and <= 40) || !input.Category.All(c => char.IsLetterOrDigit(c) || c is '-' or '_')) errors["category"] = ["Categoria inválida."];
        if (kind == "quests" && input.Category is not ("main" or "side")) errors["category"] = ["Escolha uma missão principal ou secundária."];
        if (!Visibility.Contains(input.Visibility)) errors["visibility"] = ["Visibilidade inválida."];
        if (input.EventAt?.Year is < 1 or > 9998) errors["eventAt"] = ["Data inválida."];
        return errors;
    }
    private static void Apply(NarrativeEntry entry, EntryInput input)
    {
        entry.Title = input.Title.Trim();
        entry.Body = input.Body.Trim();
        entry.Category = input.Category.Trim().ToLowerInvariant();
        entry.Visibility = input.Visibility;
        entry.EventAt = input.EventAt?.ToUniversalTime();
        entry.UpdatedAt = DateTime.UtcNow;
        entry.RevealedAt = entry.Visibility == "campaign" ? entry.RevealedAt ?? entry.UpdatedAt : null;
    }
    public sealed record EntryInput(string Title, string Body, string Category, string Visibility, DateTime? EventAt, int Revision);
}
