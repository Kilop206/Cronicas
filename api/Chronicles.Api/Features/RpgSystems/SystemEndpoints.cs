using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Chronicles.Domain;
using Chronicles.Infrastructure.Characters;
using Chronicles.Infrastructure.RpgSystems;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace Chronicles.Api;

public static class SystemEndpoints
{
    private static readonly Regex KeyPattern = new("^[a-z][a-z0-9_]{1,39}$", RegexOptions.Compiled | RegexOptions.CultureInvariant);

    public static void MapSystemEndpoints(this RouteGroupBuilder api)
    {
        api.MapGet("/systems", async Task<IResult> (HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var systems = await db.RpgSystems.AsNoTracking().Where(x => x.OwnerId == userId).OrderBy(x => x.Name).ToListAsync();
            return Results.Ok(Library(systems));
        });

        // The selector never fetches fields, revision history, custom effects or NPC sheets.
        api.MapGet("/systems/catalog", async Task<IResult> (HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var rows = await db.Database.SqlQuery<CatalogItem>($"""
                SELECT s."Id", s."OwnerId", s."Name", s."Description", s."CreatedAt", s."UpdatedAt",
                    r."ProjectId", r."Version" AS "PublicationVersion", r."Author",
                    "SchemaJson" ->> 'TemplateId' AS "TemplateId",
                    "SchemaJson" ->> 'RulesetVersion' AS "RulesetVersion",
                    "SchemaJson" ->> 'ManagedEdition' AS "ManagedEdition",
                    COALESCE(("SchemaJson" ->> 'TemplateVersion')::integer, 1) AS "TemplateVersion",
                    COALESCE(("SchemaJson" ->> 'Revision')::integer, 1) AS "Revision"
                FROM rpg_systems s LEFT JOIN available_system_releases r ON s."Id"=r."Id"
                WHERE s."OwnerId" = {userId} OR (s."OwnerId" IS NULL AND (s."Id" = ANY({SystemCatalog.Ids}) OR r."Id" IS NOT NULL))
                ORDER BY s."OwnerId" NULLS FIRST, r."ProjectId" NULLS FIRST, s."CreatedAt" DESC, s."Id"
                """).ToListAsync(http.RequestAborted);
            return Results.Ok(rows);
        });

        api.MapGet("/systems/{id:guid}/consolidation", async Task<IResult> (Guid id, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } actor) return Results.Unauthorized();
            var plan = await new CatalogConsolidation(db).Review(id, actor, null, http.RequestAborted);
            return plan is null ? Results.NotFound() : Results.Ok(plan);
        });
        api.MapPost("/systems/{id:guid}/consolidation", async Task<IResult> (Guid id, ConsolidateInput input, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } actor) return Results.Unauthorized();
            if (input.Digest is not { Length: 64 }) return Results.BadRequest(new { message = "Faça a prévia antes de consolidar." });
            var result = await new CatalogConsolidation(db).Review(id, actor, input.Digest, http.RequestAborted);
            if (result is null) return Results.NotFound();
            return result.Applied ? Results.Ok(result) : Results.Conflict(new { message = result.Blocker });
        });

        api.MapPost("/systems/ordem/base", async Task<IResult> (HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var system = await db.RpgSystems.AsNoTracking().SingleAsync(s => s.Id == SystemCatalog.Ordem && s.OwnerId == null, http.RequestAborted);
            return Results.Ok(View(system));
        });

        api.MapGet("/systems/{id:guid}", async Task<IResult> (Guid id, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var system = await db.RpgSystems.AsNoTracking().SingleOrDefaultAsync(x => x.Id == id);
            if (system is null || !await SystemAccess.Usable(db, userId).AnyAsync(s => s.Id == id) && !await db.CampaignMemberships.AnyAsync(x => x.UserId == userId && x.Campaign.SystemId == id)) return Results.NotFound();
            var includeThreats=system.OwnerId==userId || await db.CampaignMemberships.AnyAsync(x=>x.UserId==userId && x.Campaign.SystemId==id && (x.Role=="owner"||x.Role=="gm"||x.Role=="co-gm"));
            return Results.Ok(View(system,includeThreats));
        });

        api.MapPost("/systems", async Task<IResult> (SystemInput input, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var errors = Validate(input);
            if (errors.Count > 0) return Results.ValidationProblem(errors);
            if (input.ForkedFrom is { } sourceId && !SystemCatalog.ReleaseOne.Any(edition =>
                edition.Id == sourceId && edition.Definition.TemplateId == input.TemplateId))
                return Results.BadRequest(new { message = "A origem da variante precisa corresponder ao sistema do catálogo." });
            var system = new RpgSystem { OwnerId = userId, Name = input.Name.Trim(), Description = input.Description.Trim(), SchemaJson = JsonSerializer.Serialize(Definition(input) with { ForkedFrom = input.ForkedFrom }) };
            db.RpgSystems.Add(system);
            await db.SaveChangesAsync();
            return Results.Created($"/api/systems/{system.Id}", View(system));
        });

        api.MapPut("/systems/{id:guid}", async Task<IResult> (Guid id, SystemInput input, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            await using var transaction = await db.Database.BeginTransactionAsync(http.RequestAborted);
            var system = await db.RpgSystems.FromSqlInterpolated($"SELECT * FROM rpg_systems WHERE \"Id\" = {id} AND \"OwnerId\" = {userId} FOR UPDATE").SingleOrDefaultAsync();
            if (system is null) return Results.NotFound();
            var previous = SystemDefinition.Read(system.SchemaJson);
            if (previous.ManagedEdition is not null) return ManagedConflict();
            if (input.Revision is { } expected && expected != previous.Revision)
                return Results.Conflict(new { message = "O modelo mudou. Recarregue antes de salvar." });
            var errors = Validate(input);
            if (errors.Count > 0) return Results.ValidationProblem(errors);
            var next = Definition(input) with { Revision = previous.Revision + 1, ForkedFrom = previous.ForkedFrom,
                NpcTemplates = input.NpcTemplates ?? previous.NpcTemplates,
                CustomEffects = input.CustomEffects ?? previous.CustomEffects,
                CthulhuOccupations = input.CthulhuOccupations ?? (input.TemplateId == previous.TemplateId && input.TemplateVersion == previous.TemplateVersion && input.RulesetVersion == previous.RulesetVersion ? previous.CthulhuOccupations : null) };
            if (DeclarativeEffects.Validate(next.CustomEffects, input.Fields) is { } effectError)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["effects"] = [effectError] });
            if (CthulhuOccupationDefinition.Validate(next.CthulhuOccupations, input.Fields) is { } occupationError)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["occupations"] = [occupationError] });
            if (!ParanormalThreatSchema.CampaignSupports(next) && (next.NpcTemplates ?? []).Any(template => template.Sheet is not null))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["npcTemplates"] = ["Modelos de ameaça exigem Ordem Paranormal 1.3."] });
            var renames = input.FieldRenames ?? new Dictionary<string, string>();
            if (renames.Count > 100 || renames.Values.Distinct(StringComparer.Ordinal).Count() != renames.Count
                || renames.Values.Any(renames.ContainsKey)
                || renames.Any(pair => pair.Key == pair.Value
                    || previous.Fields.FirstOrDefault(field => field.Key == pair.Key) is not { } oldField
                    || input.Fields.FirstOrDefault(field => field.Key == pair.Value) is not { } newField
                    || oldField.Type != newField.Type))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["fieldRenames"] = ["Migração de campos inválida."] });
            next = next with { History = UpdatedHistory(system, previous, renames) };
            return await ApplyRevision(db, transaction, system, previous, next, input.Name.Trim(), input.Description.Trim(), userId, http.RequestAborted);
        });

        api.MapPost("/systems/{id:guid}/revisions/{revision:int}/restore", async Task<IResult> (Guid id, int revision, RestoreSystemInput input, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            await using var transaction = await db.Database.BeginTransactionAsync(http.RequestAborted);
            var system = await db.RpgSystems.FromSqlInterpolated($"SELECT * FROM rpg_systems WHERE \"Id\" = {id} AND \"OwnerId\" = {userId} FOR UPDATE").SingleOrDefaultAsync();
            if (system is null) return Results.NotFound();
            var current = SystemDefinition.Read(system.SchemaJson);
            if (current.ManagedEdition is not null) return ManagedConflict();
            if (input.ExpectedRevision != current.Revision) return Results.Conflict(new { message = "O modelo mudou. Recarregue antes de restaurar." });
            var target = current.History?.LastOrDefault(item => item.Revision == revision);
            if (target is null) return Results.NotFound();
            var history = UpdatedHistory(system, current, SystemCharacterUpdates.RestoreRenames(current, target));
            var next = new SystemDefinition(target.Fields, target.Layout, target.TemplateId,
                target.TemplateVersion, target.RulesetVersion, target.RendererMode, current.Revision + 1, history,
                target.NpcTemplates, target.CthulhuOccupations, target.CustomEffects, ForkedFrom: current.ForkedFrom);
            return await ApplyRevision(db, transaction, system, current, next, target.Name, target.Description, userId, http.RequestAborted);
        });

        api.MapDelete("/systems/{id:guid}", async Task<IResult> (Guid id, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            await using var transaction = await db.Database.BeginTransactionAsync(http.RequestAborted);
            var system = await db.RpgSystems.FromSqlInterpolated($"SELECT * FROM rpg_systems WHERE \"Id\" = {id} AND \"OwnerId\" = {userId} FOR UPDATE").SingleOrDefaultAsync(http.RequestAborted);
            if (system is null) return Results.NotFound();
            if (SystemDefinition.Read(system.SchemaJson).ManagedEdition is not null) return ManagedConflict();
            if (await db.Campaigns.AnyAsync(x => x.SystemId == id)) return Results.Conflict(new { message = "Remova este sistema das campanhas antes de excluí-lo." });
            if (await db.RpgSystemVersions.AnyAsync(x => x.RpgSystemId == id)) return Results.Conflict(new { message = "Este sistema possui versões fixadas em fichas e precisa ser preservado." });
            if (await db.Npcs.AnyAsync(x => x.TemplateSystemId == id)) return Results.Conflict(new { message = "Há NPCs vinculados aos modelos deste sistema." });
            if (await db.HomebrewReleases.AnyAsync(x => x.ProjectId == id)) return Results.Conflict(new { message = "Este projeto possui publicações. Preserve o original e seu histórico." });
            db.RpgSystems.Remove(system); await db.SaveChangesAsync();
            await transaction.CommitAsync(http.RequestAborted);
            return Results.NoContent();
        });
    }

    private static async Task<IResult> ApplyRevision(AppDbContext db, IDbContextTransaction transaction,
        RpgSystem system, SystemDefinition previous, SystemDefinition next, string name, string description, Guid actor, CancellationToken ct)
    {
        system.Name = name;
        system.Description = description;
        system.SchemaJson = JsonSerializer.Serialize(next);
        system.UpdatedAt = DateTime.UtcNow;
        var error = await SystemCharacterUpdates.Apply(db, system, previous, next, actor, ct)
            ?? await SystemNpcUpdates.Apply(db, system, previous, next, actor, ct);
        if (error is not null) return Results.ValidationProblem(new Dictionary<string, string[]> { ["sheets"] = [error] });
        try
        {
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }
        catch (DbUpdateConcurrencyException) { return Results.Conflict(new { message = "Uma ficha ou o modelo mudou. Recarregue antes de salvar." }); }
        return Results.Ok(View(system));
    }

    private static SystemRevision[] UpdatedHistory(RpgSystem system, SystemDefinition previous, Dictionary<string, string> renames)
        => (previous.History ?? []).Append(Snapshot(system, previous) with { FieldRenamesToNext = renames.Count == 0 ? null : renames })
            .TakeLast(10).ToArray();

    private static Guid? UserId(HttpContext http) => Guid.TryParse(http.User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;
    private static SystemDefinition Definition(SystemInput input) => new(input.Fields, input.Layout, input.TemplateId,
        input.TemplateVersion, input.RulesetVersion, input.RendererMode, NpcTemplates: input.NpcTemplates, CthulhuOccupations: input.CthulhuOccupations, CustomEffects: input.CustomEffects);
    private static SystemRevision Snapshot(RpgSystem system, SystemDefinition definition) => new(definition.Revision,
        system.UpdatedAt, system.Name, system.Description, definition.Fields, definition.Layout,
        definition.TemplateId, definition.TemplateVersion, definition.RulesetVersion, definition.RendererMode, definition.NpcTemplates, definition.CthulhuOccupations, definition.CustomEffects);
    public sealed record ConsolidateInput(string Digest);
    public sealed record CatalogItem(Guid Id, Guid? OwnerId, string Name, string Description, DateTime CreatedAt,
        DateTime UpdatedAt, string? TemplateId, string? RulesetVersion, string? ManagedEdition, int TemplateVersion, int Revision,
        Guid? ProjectId, string? PublicationVersion, string? Author);

    private static IResult ManagedConflict() =>
        Results.Conflict(new { message = "A edição do Crônicas é fixa. Crie uma personalização para editar." });

    private static IEnumerable<object> Library(IEnumerable<RpgSystem> systems)
    {
        var seen = new Dictionary<(string, string), List<(Guid Id, JsonNode Schema)>>();
        foreach (var system in systems.OrderBy(s => s.Name).ThenBy(s => s.CreatedAt).ThenBy(s => s.Id))
        {
            var definition = SystemDefinition.Read(system.SchemaJson);
            if (definition.TemplateId != "ordem_paranormal" || definition.ManagedEdition is not null)
            {
                yield return View(system, parsed: definition);
                continue;
            }
            var key = (system.Name, system.Description);
            if (!seen.TryGetValue(key, out var matches)) seen[key] = matches = [];
            var schema = ParanormalEdition.Comparable(definition);
            var equivalent = ParanormalEdition.Current.Matches(system.Name, system.Description, schema);
            var match = matches.FirstOrDefault(item => JsonNode.DeepEquals(schema, item.Schema));
            if (match.Id == Guid.Empty) matches.Add((system.Id, schema));
            yield return View(system, parsed: definition, equivalent: equivalent, duplicateOf: match.Id == Guid.Empty ? null : match.Id);
        }
    }

    private static object View(RpgSystem system, bool includeThreats = true, SystemDefinition? parsed = null,
        bool equivalent = false, Guid? duplicateOf = null)
    {
        var definition = parsed ?? SystemDefinition.Read(system.SchemaJson);
        return new { system.Id, system.OwnerId, system.Name, system.Description, definition.ManagedEdition, definition.ForkedFrom, equivalent, duplicateOf, fields = definition.Fields, layout = definition.Layout,
            definition.TemplateId, definition.TemplateVersion, definition.RulesetVersion, definition.RendererMode,
            definition.Revision, definition.CustomEffects, npcTemplates = (definition.NpcTemplates ?? []).Where(t=>includeThreats||t.Sheet is null), cthulhuOccupations = definition.CthulhuOccupations, revisions = (definition.History ?? []).Select(item => new { item.Revision, item.SavedAt, item.Name }),
            system.CreatedAt, system.UpdatedAt };
    }
    private static Dictionary<string, string[]> Validate(SystemInput input)
    {
        var errors = new Dictionary<string, string[]>();
        if (input.TemplateId is not null && !KeyPattern.IsMatch(input.TemplateId)
            || input.TemplateVersion is < 1 or > 1000
            || input.RulesetVersion is not null && input.RulesetVersion.Length > 40)
            errors["template"] = ["Identificador ou versao do modelo invalidos."];
        if (input.RendererMode is not (null or "specialized" or "layout")) errors["rendererMode"] = ["Modo de ficha invalido."];
        if (input.NpcTemplates is { } templates && (templates.Length > 12 || templates.Any(template => template is null || template.Id is null || !KeyPattern.IsMatch(template.Id)
            || template.Name?.Trim().Length is not (>= 2 and <= 80) || template.Appearance?.Length > 2000 || template.Personality?.Length > 2000
            || template.Motivation?.Length > 2000 || template.Relationships?.Length > 2000 || template.Location?.Length > 160
            || template.Status is not (null or "active" or "missing" or "deceased" or "unknown")
            || template.Visibility is not (null or "gm" or "campaign") || template.MaxHealth is < 1 or > 9999
            || template.Health is < 0 or > 9999 || template.Health > template.MaxHealth
            || (template.Health is null) != (template.MaxHealth is null)
            || template.Sheet is not null && (input.TemplateId!="ordem_paranormal" || input.RulesetVersion!="1.3" ||
                template.Sheet.Horde is not null || template.Sheet.Development is not null || ParanormalThreatSchema.Validate(template.Sheet) is not null))
            || templates.Select(template => template.Id).Distinct(StringComparer.Ordinal).Count() != templates.Length))
            errors["npcTemplates"] = ["Modelo de NPC inválido ou repetido."];
        if (input.Name?.Trim().Length is not (>= 3 and <= 120) || input.Description is null || input.Description.Length > 2000) errors["system"] = ["Nome ou descrição inválidos."];
        if (input.Fields is null || input.Fields.Length > 100) { errors["fields"] = ["Defina até 100 campos."]; return errors; }
        var keys = new HashSet<string>(StringComparer.Ordinal);
        foreach (var field in input.Fields)
        {
            if (field is null || field.Key is null || !KeyPattern.IsMatch(field.Key) || !keys.Add(field.Key) || field.Label?.Trim().Length is not (>= 2 and <= 80)
                || field.Section?.Trim().Length is not (>= 2 and <= 60) || field.Type is not ("text" or "longtext" or "number" or "boolean" or "select" or "list" or "table")
                || field.Span is < 1 or > 12
                || field.Type == "number" && (field.Min is < -999999 or > 999999 || field.Max is < -999999 or > 999999 || field.Min > field.Max)
                || field.Type == "select" && (field.Options is null || field.Options.Length is < 1 or > 30 || field.Options.Any(x => string.IsNullOrWhiteSpace(x) || x.Length > 80))
                || field.Type == "table" && (field.Columns is null || field.Columns.Length is < 1 or > 8
                    || field.Columns.Any(column => column is null || column.Key is null || !KeyPattern.IsMatch(column.Key)
                        || column.Label?.Trim().Length is not (>= 2 and <= 80) || column.Type is not ("text" or "number" or "boolean" or "dice"))
                    || field.Columns.Select(column => column.Key).Distinct(StringComparer.Ordinal).Count() != field.Columns.Length)
                || field.Type != "table" && field.Columns is { Length: > 0 }
                || field.EditRole is not (null or "both" or "gm")
                || !ValidDefault(field))
            { errors["fields"] = ["Campo inválido, chave repetida ou limites fora do intervalo."]; break; }
        }
        if (errors.ContainsKey("fields")) return errors;
        if (input.CthulhuOccupations is not null && (input.TemplateId != "call_of_cthulhu_7e" || input.TemplateVersion != 6 || input.RulesetVersion != "7e")) errors["occupations"] = ["O modelo de ocupações exige Call of Cthulhu 7e, versão 6."];
        if (CthulhuOccupationDefinition.Validate(input.CthulhuOccupations, input.Fields) is { } occupationError) errors["occupations"] = [occupationError];
        if (DeclarativeEffects.Validate(input.CustomEffects, input.Fields) is { } effectError) errors["effects"] = [effectError];
        var formulaError = SheetFormula.Validate(input.Fields);
        if (formulaError is not null) errors["fields"] = [formulaError];
        if (errors.ContainsKey("fields")) return errors;
        var layoutError = SystemDefinition.ValidateLayout(input.Layout, input.Fields);
        if (layoutError is not null) errors["layout"] = [layoutError];
        return errors;
    }
    private static bool ValidDefault(SystemField field)
    {
        if (field.DefaultValue is not { } value) return true;
        return field.Type switch
        {
            "number" => string.IsNullOrWhiteSpace(field.Formula) && value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var number)
                && (field.Min is null || number >= field.Min) && (field.Max is null || number <= field.Max),
            "boolean" => value.ValueKind is JsonValueKind.True or JsonValueKind.False,
            "select" => value.ValueKind == JsonValueKind.String && field.Options?.Contains(value.GetString()) == true,
            "longtext" => value.ValueKind == JsonValueKind.String && value.GetString()?.Length <= 10000,
            "text" => value.ValueKind == JsonValueKind.String && value.GetString()?.Length <= 300,
            "list" => SheetCollectionValues.ValidList(value),
            "table" => SheetCollectionValues.ValidTable(field, value),
            _ => false
        };
    }
    public sealed record SystemInput(string Name, string Description, SystemField[] Fields, SheetLayout? Layout = null,
        string? TemplateId = null, int TemplateVersion = 1, string? RulesetVersion = null,
        string? RendererMode = null, int? Revision = null, Dictionary<string, string>? FieldRenames = null,
        NpcTemplate[]? NpcTemplates = null, CthulhuOccupationDefinition? CthulhuOccupations = null, DeclarativeEffect[]? CustomEffects = null, Guid? ForkedFrom = null);
    public sealed record RestoreSystemInput(int ExpectedRevision);
}
