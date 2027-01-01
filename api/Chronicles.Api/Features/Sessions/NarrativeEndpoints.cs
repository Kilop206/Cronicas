using System.Security.Claims;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Api;

public static partial class NarrativeEndpoints
{
    private static readonly string[] Kinds = ["sessions", "documents", "wiki", "journal", "timeline", "quests"];
    private static readonly string[] Visibility = ["campaign", "private", "gm", "group"];

    public static void MapNarrativeEndpoints(this RouteGroupBuilder api)
    {
        api.MapGet("/campaigns/{campaignId:guid}/entries/{kind}", async Task<IResult> (Guid campaignId, string kind, int? page, string? search, string? status, string? folder, string? audience, bool? chronological, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            if (!Kinds.Contains(kind)) return Results.NotFound();
            var role = await Role(db, campaignId, userId);
            if (role is null) return Results.NotFound();
            var currentPage = Math.Clamp(page ?? 1, 1, 100000);
            if (status?.Length > 40 || folder?.Length > 100 || audience?.Length > 20) return Results.BadRequest();
            IQueryable<NarrativeEntry> source = db.NarrativeEntries;
            if (!string.IsNullOrEmpty(status) || !string.IsNullOrEmpty(folder))
            {
                source = db.NarrativeEntries.FromSqlInterpolated($"""
                    SELECT * FROM narrative_entries
                    WHERE ({status ?? ""} = '' OR "DetailsJson"::jsonb->>'Status' = {status ?? ""})
                      AND ({folder ?? ""} = '' OR "DetailsJson"::jsonb->>'Folder' = {folder ?? ""})
                    """);
            }
            var query = Visible(source.AsNoTracking(), userId).Where(x => x.CampaignId == campaignId && x.Kind == kind);
            if (!string.IsNullOrEmpty(audience)) query = query.Where(x => x.Visibility == audience);
            if (!string.IsNullOrWhiteSpace(search))
            {
                var term = search.Trim();
                if (term.Length > 120) return Results.ValidationProblem(new Dictionary<string, string[]> { ["search"] = ["Busca muito longa."] });
                var pattern = SearchEndpoints.ContainsPattern(term);
                var metadata = SearchEndpoints.ContainsPattern(System.Text.Json.JsonSerializer.Serialize(term)[1..^1]);
                query = query.Where(x => x.DetailsJson != null && EF.Functions.ILike(x.DetailsJson, metadata, "\\") ||
                    EF.Functions.ILike(x.Category, pattern, "\\") || EF.Functions.ILike(x.Title, pattern, "\\") || EF.Functions.ILike(x.Body, pattern, "\\"));
            }
            var total = await query.CountAsync();
            var sorted = chronological == true ? query.OrderBy(x => x.EventAt ?? x.UpdatedAt) :
                query.OrderByDescending(x => x.EventAt ?? x.UpdatedAt);
            var entries = await sorted.ThenByDescending(x => x.UpdatedAt).ThenBy(x => x.Id)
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
            if (!await ValidAudience(db, campaignId, input, role)) return Results.NotFound();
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
            await using var transaction = await db.Database.BeginTransactionAsync(http.RequestAborted);
            var entry = await LockForChange(db, id, http.RequestAborted);
            if (entry is null) return Results.NotFound();
            var role = await Role(db, entry.CampaignId, userId);
            if (role is null || !CanSee(entry, userId, role)) return Results.NotFound();
            if (!CanEdit(entry, userId, role) || input.Visibility == "gm" && !Master(role)) return Results.Problem("Sem permissão para editar este conteúdo.", statusCode: 403);
            if (input.Revision != entry.Revision) return Conflict();
            if (entry.AuthorId != userId && input.Visibility == "private")
                return Results.BadRequest(new { message = "Apenas o autor pode tornar o registro pessoal." });
            var errors = Validate(input, entry.Kind);
            if (errors.Count > 0) return Results.ValidationProblem(errors);
            if (!await ValidAudience(db, entry.CampaignId, input, role)) return Results.NotFound();
            Remember(db, entry);
            Apply(entry, input);
            entry.Revision++;
            if (!await TrySave(db, http.RequestAborted)) return Conflict();
            await transaction.CommitAsync(http.RequestAborted);
            return Results.Ok(View(entry));
        });

        api.MapDelete("/entries/{id:guid}", async Task<IResult> (Guid id, int? revision, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            await using var transaction = await db.Database.BeginTransactionAsync(http.RequestAborted);
            var entry = await LockForChange(db, id, http.RequestAborted);
            if (entry is null) return Results.NotFound();
            var role = await Role(db, entry.CampaignId, userId);
            if (role is null || !CanSee(entry, userId, role)) return Results.NotFound();
            if (!CanEdit(entry, userId, role)) return Results.Problem("Sem permissão para excluir este conteúdo.", statusCode: 403);
            if (revision.HasValue && revision != entry.Revision) return Conflict();
            db.NarrativeEntries.Remove(entry);
            if (!await TrySave(db, http.RequestAborted)) return Conflict();
            await transaction.CommitAsync(http.RequestAborted);
            return Results.NoContent();
        });

        api.MapPost("/entries/{id:guid}/reveal", async Task<IResult> (Guid id, int? revision, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            await using var transaction = await db.Database.BeginTransactionAsync(http.RequestAborted);
            var entry = await LockForChange(db, id, http.RequestAborted);
            if (entry is null) return Results.NotFound();
            var role = await Role(db, entry.CampaignId, userId);
            if (role is null) return Results.NotFound();
            if (entry.Visibility == "private" && entry.AuthorId != userId) return Results.NotFound();
            if (!Master(role)) return Results.Problem("Apenas mestres podem revelar conteúdo.", statusCode: 403);
            if (revision.HasValue && revision != entry.Revision) return Conflict();
            if (entry.Visibility == "campaign") return Results.Ok(View(entry));
            Remember(db, entry);
            entry.GroupId = null;
            entry.Visibility = "campaign";
            UpdateDiscovery(entry);
            entry.RevealedAt = DateTime.UtcNow;
            entry.UpdatedAt = DateTime.UtcNow;
            entry.Revision++;
            if (!await TrySave(db, http.RequestAborted)) return Conflict();
            await transaction.CommitAsync(http.RequestAborted);
            return Results.Ok(View(entry));
        });
        MapLinks(api);
        MapInterchange(api);
        MapGroups(api);
        MapCollaboration(api);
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
    private static bool CanSee(NarrativeEntry entry, Guid userId, string role) => entry.Visibility == "campaign" || entry.Visibility == "private" && entry.AuthorId == userId || entry.Visibility is "gm" or "group" && Master(role);
    private static bool CanEdit(NarrativeEntry entry, Guid userId, string role) => role != "spectator" &&
        (!MasterKind(entry.Kind) || Master(role)) && (entry.AuthorId == userId || Master(role) && entry.Visibility != "private");
    internal static IQueryable<NarrativeEntry> Visible(IQueryable<NarrativeEntry> query, Guid userId) => query.Where(x =>
        x.Campaign.Memberships.Any(m => m.UserId == userId && (x.Visibility == "campaign" ||
            x.Visibility == "private" && x.AuthorId == userId ||
            x.Visibility == "group" && x.Group!.Members.Any(member => member.UserId == userId) ||
            (x.Visibility == "gm" || x.Visibility == "group") &&
            (m.Role == "owner" || m.Role == "gm" || m.Role == "co-gm"))));
    private static IResult Conflict() => Results.Conflict(new { message = "Este registro mudou. Abra a versão mais recente e revise suas alterações." });
    // Lock before checking Revision. A stale writer must never insert the same history key
    // while another transaction is recording the preceding version and updating the entry.
    private static Task<NarrativeEntry?> LockForChange(AppDbContext db, Guid id, CancellationToken ct) =>
        db.NarrativeEntries.FromSqlInterpolated($"SELECT * FROM narrative_entries WHERE \"Id\" = {id} FOR UPDATE")
            .SingleOrDefaultAsync(ct);

    private static async Task<bool> TrySave(AppDbContext db, CancellationToken ct)
    {
        try { await db.SaveChangesAsync(ct); return true; }
        catch (DbUpdateConcurrencyException) { return false; }
    }
    private static object View(NarrativeEntry x) => new { x.Id, x.CampaignId, x.AuthorId, x.Kind, x.Title, x.Body, x.Category, x.Visibility, x.EventAt, x.RevealedAt, x.CreatedAt, x.UpdatedAt, x.Revision, x.GroupId, Details = Details(x) };
    private static Dictionary<string, string[]> Validate(EntryInput input, string kind)
    {
        var errors = new Dictionary<string, string[]>();
        if (input.Title?.Trim().Length is not (>= 2 and <= 160)) errors["title"] = ["Título deve ter entre 2 e 160 caracteres."];
        if (input.Body is null || input.Body.Length > 40000) errors["body"] = ["Conteúdo deve ter até 40.000 caracteres."];
        if (input.Category?.Length is not (>= 1 and <= 40) || !input.Category.All(c => char.IsLetterOrDigit(c) || c is '-' or '_')) errors["category"] = ["Categoria inválida."];
        if (kind == "quests" && input.Category is not ("main" or "side")) errors["category"] = ["Escolha uma missão principal ou secundária."];
        if (input.Details is {} d && (d.Status?.Length > 40 || d.DateLabel?.Length > 120 ||
            d.Tags?.Length > 240 || d.Summary?.Length > 2000 || d.People?.Length > 500 ||
            d.Location?.Length > 160 || d.Duration is < 0 or > 10080 || d.Number is < 0 or > 100000 ||
            d.Folder?.Length > 100 || d.Calendar?.Length > 100 || d.Requirements?.Length > 2000 || d.Plan?.Length > 4000 || d.Objectives?.Length > 4000)) errors["details"] = ["Revise o tamanho dos campos complementares."];
        if (!Visibility.Contains(input.Visibility)) errors["visibility"] = ["Visibilidade inválida."];
        if (input.EventAt?.Year is < 1 or > 9998) errors["eventAt"] = ["Data inválida."];
        return errors;
    }
    private static void Apply(NarrativeEntry entry, EntryInput input)
    {
        entry.Title = input.Title.Trim();
        entry.Body = input.Body.Trim();
        entry.Category = input.Category.Trim().ToLowerInvariant();
        entry.GroupId = input.Visibility == "group" ? input.GroupId : null;
        if (input.Details != null) entry.DetailsJson = System.Text.Json.JsonSerializer.Serialize(input.Details);
        entry.Visibility = input.Visibility;
        UpdateDiscovery(entry);
        entry.EventAt = input.EventAt?.ToUniversalTime();
        entry.UpdatedAt = DateTime.UtcNow;
        entry.RevealedAt = entry.Visibility == "campaign" ? entry.RevealedAt ?? entry.UpdatedAt : null;
    }
    private static void UpdateDiscovery(NarrativeEntry entry)
    {
        if (entry.Visibility is not ("campaign" or "group") || Details(entry) is not {} details) return;
        var status = (entry.Kind, details.Status) switch
        {
            ("quests", "Oculta") => "Disponível",
            ("documents", "Guardado") => "Descoberto",
            _ => details.Status
        };
        if (status != details.Status)
            entry.DetailsJson = System.Text.Json.JsonSerializer.Serialize(details with { Status = status });
    }
    public sealed record EntryInput(string Title, string Body, string Category, string Visibility, DateTime? EventAt, int Revision, Guid? GroupId = null, NarrativeDetails? Details = null);
}
