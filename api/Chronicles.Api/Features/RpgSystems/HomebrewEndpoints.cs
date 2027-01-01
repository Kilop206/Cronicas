using System.Text.Json;
using System.Text.RegularExpressions;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Chronicles.Api;

public static partial class HomebrewEndpoints
{
    [GeneratedRegex(@"\A(?:0|[1-9][0-9]{0,3})\.(?:0|[1-9][0-9]{0,3})\.(?:0|[1-9][0-9]{0,3})\z")]
    private static partial Regex VersionPattern();
    [GeneratedRegex(@"\A[a-z0-9][a-z0-9_.-]{1,38}@[a-z0-9][a-z0-9_.-]{0,30}\z")]
    private static partial Regex CustomCompatibility();

    public static void MapHomebrewEndpoints(this RouteGroupBuilder api)
    {
        api.MapGet("/homebrews", Catalog);
        api.MapPost("/homebrews/content", PublishContent).RequireRateLimiting("account");
        api.MapGet("/homebrews/{id:guid}", Details);
        api.MapGet("/homebrews/{id:guid}/export", Export);
        api.MapPost("/systems/{id:guid}/releases", Publish).RequireRateLimiting("account");
        api.MapPatch("/homebrews/{id:guid}/visibility", Visibility).RequireRateLimiting("account");
        api.MapPost("/homebrews/{id:guid}/copy", Copy).RequireRateLimiting("account");
        api.MapPost("/homebrews/{id:guid}/reports", Report).RequireRateLimiting("account");
        api.MapGet("/homebrews/moderation", Moderation);
        api.MapPatch("/homebrews/moderation/{id:guid}", Resolve).RequireRateLimiting("account");
    }

    private static async Task<IResult> Export(Guid id, HttpContext http, AppDbContext db)
    {
        if (CharacterResourceAccess.UserId(http) is not { } actor) return Results.Unauthorized();
        var release = await db.HomebrewReleases.AsNoTracking().SingleOrDefaultAsync(x => x.Id == id && x.Visibility != "withdrawn" && (x.Visibility != "private" || x.AuthorId == actor), http.RequestAborted);
        if (release is null) return Results.NotFound();
        if (!release.AllowCopy && release.AuthorId != actor) return Results.StatusCode(403);
        if (Content(release) is { } content)
        {
            var document = new { format = "cronicas.ordem-content", formatVersion = 1, release.Id, release.Name,
                release.Description, release.Version, release.Compatibility, release.Notes, release.Dependencies, release.ContentKind, content };
            return Results.File(JsonSerializer.SerializeToUtf8Bytes(document, new JsonSerializerOptions(JsonSerializerDefaults.Web)),
                "application/json", $"ordem-{release.Id:D}.json");
        }
        var d = SystemDefinition.Read(release.SchemaJson);
        var file = new { format = "cronicas.sheet-template", formatVersion = 1, release.Name, release.Description, d.Fields, d.Layout, d.TemplateId, d.TemplateVersion,
            d.RulesetVersion, d.RendererMode, d.NpcTemplates, d.CthulhuOccupations, d.CustomEffects,
            homebrew = new { release.Id, release.Version, release.Compatibility, release.Notes, release.Dependencies } };
        var bytes = JsonSerializer.SerializeToUtf8Bytes(file, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        return Results.File(bytes, "application/json", $"homebrew-{release.Id:D}.json");
    }

    private static async Task<IResult> Catalog(HttpContext http, AppDbContext db, string? q, string? system, bool? mine, int? page, string? kind)
    {
        if (CharacterResourceAccess.UserId(http) is not { } actor) return Results.Unauthorized();
        var ct = http.RequestAborted;
        if (q?.Length > 120 || system?.Length > 80) return Invalid("Use uma busca de até 120 caracteres.");
        var query = db.HomebrewReleases.AsNoTracking().Where(x => mine == true ? x.AuthorId == actor : x.Visibility == "public");
        if (!string.IsNullOrEmpty(kind))
        {
            if (kind != "system" && !ParanormalHomebrew.Kind(kind)) return Invalid("Tipo de conteúdo inválido.");
            query = kind == "system" ? query.Where(x => x.ContentKind == null) : query.Where(x => x.ContentKind == kind);
        }
        if (!string.IsNullOrWhiteSpace(q))
        {
            var pattern = SearchEndpoints.ContainsPattern(q.Trim());
            query = query.Where(x => EF.Functions.ILike(x.Name, pattern, "\\") || EF.Functions.ILike(x.Author.DisplayName, pattern, "\\"));
        }
        if (!string.IsNullOrWhiteSpace(system)) query = query.Where(x => x.Compatibility == system);
        var current = Math.Clamp(page ?? 1, 1, 10000);
        var items = await query.OrderByDescending(x => x.PublishedAt).ThenBy(x => x.Id).Skip((current - 1) * 20).Take(21)
            .Select(x => new { x.Id, x.Name, x.Description, x.Version, x.Compatibility, x.ContentKind, x.Visibility, x.PublishedAt, Author = x.Author.DisplayName }).ToArrayAsync(ct);
        return Results.Ok(new { items = items.Take(20), page = current, more = items.Length > 20 });
    }

    private static async Task<IResult> Details(Guid id, HttpContext http, AppDbContext db, IConfiguration configuration)
    {
        if (CharacterResourceAccess.UserId(http) is not { } actor) return Results.Unauthorized();
        var ct = http.RequestAborted;
        var canModerate = await IsModerator(actor, db, configuration, ct);
        var release = await db.HomebrewReleases.AsNoTracking().Include(x => x.Author)
            .SingleOrDefaultAsync(x => x.Id == id && ((x.Visibility != "withdrawn" && x.Visibility != "private") || x.AuthorId == actor || (canModerate && x.Visibility == "withdrawn")), ct);
        if (release is null) return Results.NotFound();
        var dependencies = await db.HomebrewReleases.AsNoTracking().Where(x => release.Dependencies.Contains(x.Id) && x.Visibility == "public")
            .OrderBy(x => x.Name).ThenBy(x => x.Id).Select(x => new { x.Id, x.Name, x.Version }).ToArrayAsync(ct);
        return Results.Ok(new { release.ContentKind, content = Content(release), release.Id, release.Name, release.Description, release.Version, release.Compatibility, release.Notes, release.Visibility,
            release.PublishedAt, Author = release.Author.DisplayName, Owner = release.AuthorId == actor,
            CanReference = release.ContentKind is null && release.Visibility == "public" && release.AllowCopy &&
                release.Dependencies.Length == 0 && release.ModeratedAt is null,
            CanCopy = release.Visibility != "withdrawn" && (release.AllowCopy || release.AuthorId == actor),
            Moderated = release.ModeratedAt != null, dependencies, UnavailableDependencies = release.Dependencies.Length - dependencies.Length });
    }

    private static ParanormalHomebrew? Content(HomebrewRelease release) => release.ContentKind is null
        ? null : JsonSerializer.Deserialize<ParanormalHomebrew>(release.SchemaJson);

    public sealed record ContentInput(string Kind, string Name, string Description, ParanormalHomebrew Content,
        PublishInput Publication, Guid? Previous);

    private static async Task<IResult> PublishContent(ContentInput input, HttpContext http, AppDbContext db)
    {
        if (CharacterResourceAccess.UserId(http) is not { } actor) return Results.Unauthorized();
        var ct = http.RequestAborted;
        if (input.Content?.Valid(input.Kind) != true || input.Name?.Trim().Length is not (>= 2 and <= 120) ||
            input.Description?.Trim().Length is not (>= 2 and <= 2000) || input.Publication is not { DeclaredRights: true } publication ||
            publication.Version is null || !VersionPattern().IsMatch(publication.Version) ||
            publication.Notes?.Trim().Length is not (>= 2 and <= 3000) || publication.Visibility is not ("private" or "link" or "public") ||
            publication.Dependencies?.Length > 12) return Invalid("Confira conteúdo, créditos, autorização, versão e dependências.");
        var projectId = Guid.NewGuid();
        if (input.Previous is { } previous)
        {
            var prior = await db.HomebrewReleases.AsNoTracking().SingleOrDefaultAsync(x => x.Id == previous &&
                x.AuthorId == actor && x.ContentKind == input.Kind && x.ModeratedAt == null, ct);
            if (prior is null || Content(prior)?.ImportedFrom is not null) return Results.NotFound();
            projectId = prior.ProjectId;
        }
        var dependencies = (publication.Dependencies ?? []).Distinct().ToArray();
        if (await ValidateDependencies(db, dependencies, projectId, ParanormalHomebrew.Edition, ct) is { } issue) return Invalid(issue);
        var release = new HomebrewRelease
        {
            ProjectId = projectId, AuthorId = actor, Name = input.Name.Trim(), Description = input.Description.Trim(),
            Compatibility = ParanormalHomebrew.Edition, Version = publication.Version, Notes = publication.Notes.Trim(),
            Visibility = publication.Visibility, AllowCopy = publication.AllowCopy, Dependencies = dependencies,
            ContentKind = input.Kind, SchemaJson = JsonSerializer.Serialize(input.Content)
        };
        return await SaveRelease(db, release, ct);
    }

    private static async Task<IResult> Publish(Guid id, PublishInput input, HttpContext http, AppDbContext db)
    {
        if (CharacterResourceAccess.UserId(http) is not { } actor) return Results.Unauthorized();
        var ct = http.RequestAborted;
        if (input.DeclaredRights != true || input.Version is null || !VersionPattern().IsMatch(input.Version) ||
            input.Notes?.Trim().Length is not (>= 2 and <= 3000) || input.Visibility is not ("public" or "link" or "private") || input.Dependencies?.Length > 12)
            return Invalid("Confirme os direitos de publicação e informe a versão, o changelog, a visibilidade e até 12 dependências.");
        var project = await db.RpgSystems.AsNoTracking().SingleOrDefaultAsync(x => x.Id == id && x.OwnerId == actor, ct);
        if (project is null) return Results.NotFound();
        var definition = SystemDefinition.Read(project.SchemaJson);
        var compatibility = definition.TemplateId is { } name && definition.RulesetVersion is { } edition
            ? $"{name}@{edition}" : input.Compatibility;
        if (compatibility is null || !CustomCompatibility().IsMatch(compatibility)) return Invalid("Informe a compatibilidade em família@versão.");
        var dependencies = (input.Dependencies ?? []).Distinct().ToArray();
        var issue = await ValidateDependencies(db, dependencies, id, compatibility, ct);
        if (issue is not null) return Invalid(issue);
        var snapshot = definition with { History = null, ManagedEdition = null, ForkedFrom = null };
        var release = new HomebrewRelease { ProjectId = id, AuthorId = actor, Name = project.Name, Description = project.Description,
            Compatibility = compatibility, Version = input.Version, Notes = input.Notes.Trim(), Visibility = input.Visibility,
            AllowCopy = input.AllowCopy, Dependencies = dependencies, SchemaJson = JsonSerializer.Serialize(snapshot) };
        return await SaveRelease(db, release, ct);
    }

    private static async Task<IResult> SaveRelease(AppDbContext db, HomebrewRelease release, CancellationToken ct)
    {
        db.HomebrewReleases.Add(release);
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException error) when (error.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        { return Results.Conflict(new { message = "Esta versão já existe. Numere a próxima publicação." }); }
        return Results.Created($"/api/homebrews/{release.Id}", new { release.Id });
    }

    private static async Task<string?> ValidateDependencies(AppDbContext db, Guid[] ids, Guid project, string compatibility, CancellationToken ct)
    {
        var pending = ids;
        var visited = new HashSet<Guid>();
        while (pending.Length > 0)
        {
            if (pending.Length > 64 || visited.Count + pending.Length > 64) return "O conjunto de dependências excede 64 versões.";
            var layer = await db.HomebrewReleases.AsNoTracking().Where(x => pending.Contains(x.Id) && x.Visibility == "public" && x.AllowCopy)
                .Select(x => new { x.ProjectId, x.Compatibility, x.Dependencies }).ToArrayAsync(ct);
            if (layer.Length != pending.Length) return "Há uma versão dependente inexistente, despublicada ou sem permissão de cópia.";
            if (layer.Any(x => x.ProjectId == project)) return "A publicação criaria uma dependência circular entre projetos.";
            if (layer.Any(x => x.Compatibility != compatibility)) return "As dependências precisam ter a mesma compatibilidade de sistema e edição.";
            visited.UnionWith(pending);
            pending = layer.SelectMany(x => x.Dependencies).Where(id => !visited.Contains(id)).Distinct().ToArray();
        }
        return null;
    }

    private static async Task<IResult> Visibility(Guid id, VisibilityInput input, HttpContext http, AppDbContext db)
    {
        if (CharacterResourceAccess.UserId(http) is not { } actor) return Results.Unauthorized();
        if (input.Visibility is not ("public" or "link" or "private" or "withdrawn")) return Invalid("Visibilidade inválida.");
        var ct = http.RequestAborted;
        var release = await db.HomebrewReleases.AsNoTracking().SingleOrDefaultAsync(x => x.Id == id && x.AuthorId == actor, ct);
        if (release is null) return Results.NotFound();
        if (Content(release)?.ImportedFrom is not null && input.Visibility is not ("private" or "withdrawn"))
            return Invalid("A cópia da biblioteca é particular.");
        if (release.ModeratedAt is not null) return Results.Conflict(new { message = "Esta versão foi retirada pela moderação." });
        if (input.Visibility != "withdrawn" && await ValidateDependencies(db, release.Dependencies, release.ProjectId, release.Compatibility, ct) is { } issue) return Invalid(issue);
        var changed = await db.HomebrewReleases.Where(x => x.Id == id && x.AuthorId == actor && x.ModeratedAt == null)
            .ExecuteUpdateAsync(set => set.SetProperty(x => x.Visibility, input.Visibility), ct);
        return changed == 1 ? Results.NoContent() : Results.Conflict(new { message = "A situação da versão mudou." });
    }

    private static async Task<IResult> Copy(Guid id, HttpContext http, AppDbContext db)
    {
        if (CharacterResourceAccess.UserId(http) is not { } actor) return Results.Unauthorized();
        var ct = http.RequestAborted;
        var release = await db.HomebrewReleases.AsNoTracking().SingleOrDefaultAsync(x => x.Id == id && x.Visibility != "withdrawn" && (x.Visibility != "private" || x.AuthorId == actor), ct);
        if (release is null) return Results.NotFound();
        if (!release.AllowCopy && release.AuthorId != actor) return Results.StatusCode(403);
        if (await ValidateDependencies(db, release.Dependencies, release.ProjectId, release.Compatibility, ct) is { } issue) return Invalid(issue);
        if (Content(release) is { } source)
        {
            if (source.ImportedFrom is not null) return Invalid("A versão já é uma cópia particular.");
            var author = await db.Users.Where(u => u.Id == release.AuthorId).Select(u => u.DisplayName).SingleAsync(ct);
            var imported = new HomebrewRelease
            {
                ProjectId = Guid.NewGuid(), AuthorId = actor, Name = release.Name, Description = release.Description,
                Compatibility = release.Compatibility, Version = release.Version, Notes = release.Notes,
                Visibility = "private", AllowCopy = false, Dependencies = release.Dependencies, ContentKind = release.ContentKind,
                SchemaJson = JsonSerializer.Serialize(source with { ImportedFrom = id, Credits = author + " · " + source.Credits })
            };
            db.HomebrewReleases.Add(imported);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/homebrews/{imported.Id}", new { imported.Id, imported.ContentKind });
        }
        var name = release.Name.Length > 105 ? release.Name[..105] : release.Name;
        if (char.IsHighSurrogate(name[^1])) name = name[..^1];
        var copy = new RpgSystem { OwnerId = actor, Name = $"{name} {release.Version}", Description = release.Description,
            SchemaJson = JsonSerializer.Serialize(SystemDefinition.Read(release.SchemaJson) with { ForkedFrom = id }) };
        db.RpgSystems.Add(copy);
        await db.SaveChangesAsync(ct);
        return Results.Created($"/api/systems/{copy.Id}", new { copy.Id });
    }

    private static async Task<IResult> Report(Guid id, ReportInput input, HttpContext http, AppDbContext db)
    {
        if (CharacterResourceAccess.UserId(http) is not { } actor) return Results.Unauthorized();
        if (input.Reason?.Trim().Length is not (>= 10 and <= 1000)) return Invalid("Descreva o motivo da denúncia em 10 a 1000 caracteres.");
        var ct = http.RequestAborted;
        if (!await db.HomebrewReleases.AnyAsync(x => x.Id == id && x.Visibility != "withdrawn" && (x.Visibility != "private" || x.AuthorId == actor), ct)) return Results.NotFound();
        await db.Database.ExecuteSqlInterpolatedAsync($"INSERT INTO homebrew_reports (\"Id\", \"ReleaseId\", \"ReporterId\", \"Reason\", \"CreatedAt\") VALUES ({Guid.NewGuid()}, {id}, {actor}, {input.Reason.Trim()}, {DateTime.UtcNow}) ON CONFLICT (\"ReleaseId\", \"ReporterId\") DO NOTHING", ct);
        return Results.NoContent();
    }

    private static async Task<IResult> Moderation(HttpContext http, AppDbContext db, IConfiguration configuration)
    {
        if (CharacterResourceAccess.UserId(http) is not { } actor) return Results.Unauthorized();
        if (!await IsModerator(actor, db, configuration, http.RequestAborted)) return Results.NotFound();
        var reports = await db.HomebrewReports.AsNoTracking().Where(x => x.ResolvedAt == null).OrderBy(x => x.CreatedAt).Take(50)
            .Select(x => new { x.Id, x.ReleaseId, x.Release.Name, x.Release.Version, x.Reason, x.CreatedAt }).ToArrayAsync(http.RequestAborted);
        return Results.Ok(reports);
    }

    private static async Task<IResult> Resolve(Guid id, ResolveInput input, HttpContext http, AppDbContext db, IConfiguration configuration)
    {
        if (CharacterResourceAccess.UserId(http) is not { } actor) return Results.Unauthorized();
        var ct = http.RequestAborted;
        if (!await IsModerator(actor, db, configuration, ct)) return Results.NotFound();
        if (input.Decision is not ("withdraw" or "dismiss")) return Invalid("Informe a decisão de moderação.");
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var report = await db.HomebrewReports.FromSqlInterpolated($"SELECT * FROM homebrew_reports WHERE \"Id\" = {id} FOR UPDATE").SingleOrDefaultAsync(ct);
        if (report is null) return Results.NotFound();
        if (report.ResolvedAt is not null) return Results.Conflict(new { message = "A denúncia já foi analisada." });
        report.ResolvedAt = DateTime.UtcNow; report.ResolvedById = actor; report.Resolution = input.Decision;
        if (input.Decision == "withdraw")
            await db.HomebrewReleases.Where(x => x.Id == report.ReleaseId).ExecuteUpdateAsync(set => set
                .SetProperty(x => x.Visibility, "withdrawn").SetProperty(x => x.ModeratedAt, report.ResolvedAt), ct);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return Results.NoContent();
    }

    private static Task<bool> IsModerator(Guid actor, AppDbContext db, IConfiguration configuration, CancellationToken ct)
    {
        var ids = (configuration["COMMUNITY_MODERATORS"] ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Where(value => Guid.TryParse(value, out _)).Select(Guid.Parse).ToArray();
        return ids.Contains(actor) ? db.Users.AnyAsync(x => x.Id == actor, ct) : Task.FromResult(false);
    }

    private static IResult Invalid(string message) => Results.ValidationProblem(new Dictionary<string, string[]> { ["homebrew"] = [message] });
    public sealed record PublishInput(string Version, string Notes, string Visibility, bool AllowCopy, bool DeclaredRights, string? Compatibility, Guid[]? Dependencies);
    public sealed record VisibilityInput(string Visibility);
    public sealed record ReportInput(string Reason);
    public sealed record ResolveInput(string Decision);
}
