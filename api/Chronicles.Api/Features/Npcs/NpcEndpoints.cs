using System.Security.Claims;
using System.Text.Json;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Chronicles.Api;

public static partial class NpcEndpoints
{
    public static void MapNpcEndpoints(this RouteGroupBuilder api)
    {
        MapNpcSheets(api);
        api.MapGet("/campaigns/{campaignId:guid}/npcs", async Task<IResult> (Guid campaignId, int? page, string? search, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var role = await Role(db, campaignId, userId);
            if (role is null) return Results.NotFound();
            if (search?.Length > 120) return Results.ValidationProblem(new Dictionary<string, string[]> { ["search"] = ["Busca muito longa."] });
            var currentPage = Math.Clamp(page ?? 1, 1, 100000);
            var query = db.Npcs.AsNoTracking().Where(x => x.CampaignId == campaignId);
            if (!Master(role)) query = query.Where(x => x.Visibility == "campaign");
            if (!string.IsNullOrWhiteSpace(search))
            {
                var pattern = $"%{search.Trim().Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_")}%";
                query = query.Where(x => EF.Functions.ILike(x.Name, pattern, "\\"));
            }
            var total = await query.CountAsync();
            var npcs = await ForView(query.OrderBy(x => x.Name).Skip((currentPage - 1) * 20).Take(20)).ToListAsync();
            return Results.Ok(new { items = npcs.Select(x => View(x, Master(role))), total, page = currentPage });
        });

        api.MapPost("/campaigns/{campaignId:guid}/npcs", async Task<IResult> (Guid campaignId, NpcInput input, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var role = await Role(db, campaignId, userId);
            if (role is null) return Results.NotFound();
            if (!Master(role)) return Results.Problem("Apenas mestres criam NPCs.", statusCode: 403);
            await using var transaction = await db.Database.BeginTransactionAsync(http.RequestAborted);
            if(await SheetContextError(db,campaignId,input.Sheet,null) is {} sheetError) return SheetError(sheetError);
            input=await BindSheetSystem(db,campaignId,input);
            var errors = Validate(input);
            if (errors.Count > 0) return Results.ValidationProblem(errors);
            var npc = new Npc { CampaignId = campaignId, Name = input.Name!.Trim() };
            if (await BindTemplate(db, npc, input, http.RequestAborted) is { } templateError) return templateError;
            Apply(npc, input);
            db.Npcs.Add(npc);
            await db.SaveChangesAsync();
            await transaction.CommitAsync(http.RequestAborted);
            return Results.Created($"/api/npcs/{npc.Id}", View(npc, true));
        });

        api.MapGet("/npcs/{id:guid}", async Task<IResult> (Guid id, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var npc = await ForView(db.Npcs.AsNoTracking()).SingleOrDefaultAsync(x => x.Id == id);
            if (npc is null) return Results.NotFound();
            var role = await Role(db, npc.CampaignId, userId);
            if (role is null || !Master(role) && npc.Visibility != "campaign") return Results.NotFound();
            return Results.Ok(View(npc, Master(role)));
        });

        api.MapPut("/npcs/{id:guid}", async Task<IResult> (Guid id, NpcInput input, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var npc = await db.Npcs.SingleOrDefaultAsync(x => x.Id == id);
            if (npc is null) return Results.NotFound();
            var role = await Role(db, npc.CampaignId, userId);
            if (role is null) return Results.NotFound();
            if (!Master(role)) return Results.Problem("Apenas mestres editam NPCs.", statusCode: 403);
            if (input.Version != npc.Version) return Results.Conflict(new { message = "O NPC mudou. Atualize antes de salvar." });
            await using var transaction = await db.Database.BeginTransactionAsync(http.RequestAborted);
            if(await SheetContextError(db,npc.CampaignId,input.Sheet,npc.SheetJson) is {} sheetError) return SheetError(sheetError);
            input=await BindSheetSystem(db,npc.CampaignId,input,npc.SheetJson);
            var errors = Validate(input);
            if (errors.Count > 0) return Results.ValidationProblem(errors);
            Capture(npc,userId);
            if (await BindTemplate(db, npc, input, http.RequestAborted) is { } templateError) return templateError;
            Apply(npc, input);
            npc.Version++;
            npc.UpdatedAt = DateTime.UtcNow;
            await SyncNpcParticipants(db,npc);
            try { await db.SaveChangesAsync(); }
            catch (DbUpdateConcurrencyException) { return Results.Conflict(new { message = "O NPC mudou. Atualize antes de salvar." }); }
            await transaction.CommitAsync(http.RequestAborted);
            return Results.Ok(View(npc, true));
        });

        api.MapDelete("/npcs/{id:guid}", async Task<IResult> (Guid id, int? version, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var npc = await db.Npcs.SingleOrDefaultAsync(x => x.Id == id);
            if (npc is null) return Results.NotFound();
            var role = await Role(db, npc.CampaignId, userId);
            if (role is null) return Results.NotFound();
            if (!Master(role)) return Results.Problem("Apenas mestres excluem NPCs.", statusCode: 403);
            if (version != npc.Version) return Results.Conflict(new { message = "O NPC mudou. Atualize antes de excluir." });
            if (await db.EncounterParticipants.AnyAsync(x => x.NpcId == id))
                return Results.Conflict(new { message = "Remova o NPC dos encontros antes de excluir." });
            db.Npcs.Remove(npc);
            try { await db.SaveChangesAsync(); }
            catch (DbUpdateConcurrencyException) { return Results.Conflict(new { message = "O NPC mudou. Atualize antes de excluir." }); }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.ForeignKeyViolation })
            { return Results.Conflict(new { message = "Remova o NPC dos encontros antes de excluir." }); }
            return Results.NoContent();
        });
    }

    private static Guid? UserId(HttpContext http) => Guid.TryParse(http.User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;
    private static Task<string?> Role(AppDbContext db, Guid campaignId, Guid userId) => db.CampaignMemberships.AsNoTracking()
        .Where(x => x.CampaignId == campaignId && x.UserId == userId).Select(x => x.Role).SingleOrDefaultAsync();
    private static bool Master(string role) => role is "owner" or "gm" or "co-gm";
    private static IQueryable<Npc> ForView(IQueryable<Npc> query)=>query.Select(n=>new Npc{Id=n.Id,CampaignId=n.CampaignId,Name=n.Name,PortraitUrl=n.PortraitUrl,Appearance=n.Appearance,Personality=n.Personality,Motivation=n.Motivation,Relationships=n.Relationships,Location=n.Location,Secrets=n.Secrets,Status=n.Status,Visibility=n.Visibility,Health=n.Health,MaxHealth=n.MaxHealth,Version=n.Version,CreatedAt=n.CreatedAt,UpdatedAt=n.UpdatedAt,SheetJson=n.SheetJson,TemplateId=n.TemplateId,TemplateSystemId=n.TemplateSystemId});
    internal static object View(Npc npc, bool master, bool encounterInstance = false)
    {
        var result = new Dictionary<string, object?>
        {
            ["id"] = npc.Id, ["campaignId"] = npc.CampaignId, ["name"] = npc.Name, ["portraitUrl"] = npc.PortraitUrl,
            ["appearance"] = npc.Appearance, ["personality"] = npc.Personality, ["motivation"] = npc.Motivation,
            ["relationships"] = npc.Relationships, ["location"] = npc.Location, ["status"] = npc.Status,
            ["visibility"] = npc.Visibility, ["health"] = npc.Health, ["maxHealth"] = npc.MaxHealth,
            ["version"] = npc.Version, ["createdAt"] = npc.CreatedAt, ["updatedAt"] = npc.UpdatedAt
        };
        if (master)
        {
            result["secrets"] = npc.Secrets;
            var sheet = ParanormalThreatSchema.Read(npc.SheetJson);
            result["sheet"] = sheet;
            if (sheet?.Horde is { } horde) result["horde"] = ParanormalHorde.Read(horde, npc.Health);
            if (encounterInstance && sheet is not null)
                result["threatDevelopment"] = ParanormalThreatDevelopment.Read(sheet, npc.Health, npc.MaxHealth);
            result["templateId"] = npc.TemplateId;
            result["templateSystemId"] = npc.TemplateSystemId;
        }
        return result;
    }
    private static async Task<IResult?> BindTemplate(AppDbContext db, Npc npc, NpcInput input, CancellationToken ct)
    {
        if (input.TemplateId is null) return null;
        if (input.TemplateId.Length == 0)
        {
            npc.TemplateId = null;
            npc.TemplateSystemId = null;
            return null;
        }
        if (input.TemplateId == npc.TemplateId && input.TemplateSystemId == npc.TemplateSystemId) return null;
        var campaign = await db.Campaigns.FromSqlInterpolated($"""
            SELECT * FROM campaigns WHERE "Id" = {npc.CampaignId} FOR SHARE
            """).AsNoTracking().SingleOrDefaultAsync(ct);
        if (campaign?.SystemId is not { } sourceId || input.TemplateSystemId != sourceId)
            return Results.Conflict(new { message = "Atualize a campanha antes de escolher um modelo de NPC." });
        var system = await db.RpgSystems.FromSqlInterpolated($"""
            SELECT * FROM rpg_systems WHERE "Id" = {sourceId} FOR SHARE
            """).AsNoTracking().SingleAsync(ct);
        var definition = SystemDefinition.Read(system.SchemaJson);
        if (input.TemplateRevision != definition.Revision)
            return Results.Conflict(new { message = "O modelo de NPC mudou. Recarregue antes de salvar." });
        if (!(definition.NpcTemplates ?? []).Any(template => template.Id == input.TemplateId))
            return SheetError("O modelo de NPC escolhido não está disponível.");
        npc.TemplateId = input.TemplateId;
        npc.TemplateSystemId = sourceId;
        return null;
    }
    private static void Apply(Npc npc, NpcInput input)
    {
        var previousHealth=npc.Health;var oldSheet=ParanormalThreatSchema.Read(npc.SheetJson);
        npc.Name = input.Name!.Trim();
        npc.PortraitUrl = string.IsNullOrWhiteSpace(input.PortraitUrl) ? null : input.PortraitUrl.Trim();
        npc.Appearance = input.Appearance!.Trim();
        npc.Personality = input.Personality!.Trim();
        npc.Motivation = input.Motivation!.Trim();
        npc.Relationships = input.Relationships!.Trim();
        npc.Location = input.Location!.Trim();
        npc.Secrets = input.Secrets!.Trim();
        npc.Status = input.Status!;
        npc.Visibility = input.Visibility!;
        npc.Health = input.Health;
        npc.MaxHealth = input.MaxHealth;
        var sheet=input.Sheet??ParanormalThreatSchema.Read(npc.SheetJson);
        if(sheet is not null)
        {
            var state=new Dictionary<string,int>(sheet.State);var previousBlocked=state.GetValueOrDefault("cura_impedida");
            var healing=oldSheet is not null && oldSheet.State.GetValueOrDefault("cura_impedida")==previousBlocked?Math.Max(0,input.Health-previousHealth):0;
            var blocked=Math.Clamp(previousBlocked-healing,0,input.MaxHealth-input.Health);
            if(blocked>0)state["cura_impedida"]=blocked;else state.Remove("cura_impedida");
            npc.SheetJson=JsonSerializer.Serialize(sheet with{State=state});
        }
    }
    private static Dictionary<string, string[]> Validate(NpcInput input)
    {
        var errors = new Dictionary<string, string[]>();
        if (input.Name?.Trim().Length is not (>= 2 and <= 120)) errors["name"] = ["Nome deve ter entre 2 e 120 caracteres."];
        if (input.PortraitUrl is { Length: > 0 } url && (url.Length > 2048 || !Uri.TryCreate(url, UriKind.Absolute, out var parsed) || parsed.Scheme != Uri.UriSchemeHttps))
            errors["portraitUrl"] = ["Use uma URL HTTPS de até 2048 caracteres."];
        if (input.Appearance is null || input.Appearance.Length > 2000 || input.Personality is null || input.Personality.Length > 2000 ||
            input.Motivation is null || input.Motivation.Length > 2000 || input.Relationships is null || input.Relationships.Length > 2000 ||
            input.Location is null || input.Location.Length > 160 || input.Secrets is null || input.Secrets.Length > 10000)
            errors["details"] = ["Um ou mais campos excedem o limite permitido."];
        if (input.Status is not ("active" or "missing" or "deceased" or "unknown")) errors["status"] = ["Status inválido."];
        if (input.Visibility is not ("gm" or "campaign")) errors["visibility"] = ["Visibilidade inválida."];
        if (input.MaxHealth is < 1 or > 9999 || input.Health < 0 || input.Health > input.MaxHealth) errors["health"] = ["Vida fora do limite."];
        if(input.Sheet is not null && ParanormalThreatSchema.Validate(input.Sheet) is {} sheetError)errors["sheet"]=[sheetError];
        return errors;
    }
    public sealed record NpcInput(string? Name, string? PortraitUrl, string? Appearance, string? Personality,
        string? Motivation, string? Relationships, string? Location, string? Secrets, string? Status,
        string? Visibility, int Health, int MaxHealth, int Version, ParanormalThreatSheet? Sheet = null,
        string? TemplateId = null, Guid? TemplateSystemId = null, int? TemplateRevision = null);
}
