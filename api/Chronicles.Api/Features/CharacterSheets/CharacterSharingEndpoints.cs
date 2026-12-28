using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Chronicles.Infrastructure.Characters;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Api;

public static partial class CharacterEndpoints
{
    private static void MapCharacterSharing(RouteGroupBuilder api)
    {
        api.MapGet("/public/sheets/{id:guid}", async Task<IResult> (Guid id, HttpContext http, AppDbContext db) =>
        {
            http.Response.Headers.CacheControl = "no-store";
            var sheet = await CharacterSheetPersistence.PublicSheets(db).AsNoTracking().Where(c => c.Id == id)
                .Select(c => new { c.Name, Biography = c.PublicBiography, c.PortraitUrl, c.Health, c.MaxHealth, c.Sanity, c.MaxSanity, c.Mana, c.MaxMana,
                    HasPortrait = c.Images.Any(x => x.Kind == "portrait"), HasToken = c.Images.Any(x => x.Kind == "token") })
                .SingleOrDefaultAsync(http.RequestAborted);
            return sheet is null ? Results.NotFound() : Results.Ok(sheet);
        }).RequireRateLimiting("account");

        api.MapGet("/characters/transfers", async Task<IResult> (HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } actor) return Results.Unauthorized();
            var offers = await db.Characters.AsNoTracking().Where(c => c.CampaignId == null && c.TransferRecipientId == actor)
                .OrderBy(c => c.Name).ThenBy(c => c.Id).Take(100)
                .Select(c => new { c.Id, c.Name, c.Version, Owner = c.Owner.DisplayName }).ToArrayAsync(http.RequestAborted);
            return Results.Ok(offers);
        });

        api.MapGet("/characters/{id:guid}/management", async Task<IResult> (Guid id, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } actor) return Results.Unauthorized();
            var sheet = await CharacterSheetPersistence.Access(db, actor).AsNoTracking().Where(x => x.Character.Id == id)
                .SingleOrDefaultAsync(http.RequestAborted);
            if (sheet is null) return Results.NotFound();
            if (!CharacterAccessPolicy.CanManage(sheet.Character.OwnerId, actor, sheet.Role)) return Results.StatusCode(StatusCodes.Status403Forbidden);
            return Results.Ok(await Management(db, sheet.Character, actor, http.RequestAborted));
        });

        api.MapPatch("/characters/{id:guid}/management", ChangeManagement).RequireRateLimiting("account");
    }

    private static async Task<IResult> ChangeManagement(Guid id, SheetManagementInput input, HttpContext http, AppDbContext db, ILoggerFactory logs)
    {
        if (UserId(http) is not { } actor) return Results.Unauthorized();
        var ct = http.RequestAborted;
        if (input.Version < 1) return ManagementError("Informe a revisão da ficha.");
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var character = await db.Characters.FromSqlInterpolated($"SELECT * FROM characters WHERE \"Id\" = {id} FOR UPDATE").SingleOrDefaultAsync(ct);
        if (character is null) return Results.NotFound();
        var owner = character.OwnerId == actor;
        var personal = character.CampaignId is null;
        var accepting = input.Action is "accept-transfer" or "decline-transfer";
        if (accepting)
        {
            if (!personal || character.TransferRecipientId != actor) return Results.NotFound();
        }
        else
        {
            var role = await CharacterSheetPersistence.Access(db, actor).Where(x => x.Character.Id == id).Select(x => x.Role).SingleOrDefaultAsync(ct);
            if (role is null) return Results.NotFound();
            if (!CharacterAccessPolicy.CanManage(character.OwnerId, actor, role)) return Results.StatusCode(StatusCodes.Status403Forbidden);
            if (input.Action == "visibility" && !owner || input.Action is not ("archive" or "unarchive" or "visibility") && (!owner || !personal))
                return Results.StatusCode(StatusCodes.Status403Forbidden);
        }
        if (character.Version != input.Version) return ManagementConflict("A ficha mudou. Recarregue antes de confirmar.");

        switch (input.Action)
        {
            case "archive":
            case "unarchive":
                CharacterHistory.Capture(db, character, actor);
                character.ArchivedAt = input.Action == "archive" ? DateTime.UtcNow : null;
                break;
            case "visibility":
                if (input.Mode is not ("public" or "private" or "campaign") || input.Biography?.Length > 3000)
                    return ManagementError("Informe uma visibilidade e uma apresentação de até 3000 caracteres.");
                if (input.Mode == "campaign" && personal) return ManagementError("Vincule a ficha a uma campanha para usar esta visibilidade.");
                var wasVisible = CharacterSheetPersistence.Visibility(character) != "private";
                CharacterHistory.Capture(db, character, actor);
                character.Published = input.Mode == "public";
                character.PrivateInCampaign = input.Mode == "private" && !personal;
                if (input.Mode == "private" && wasVisible) character.OverlayKeyHash = null;
                character.PublicBiography = input.Biography?.Trim() ?? character.PublicBiography;
                break;
            case "grant":
            case "offer-transfer":
                var email = input.Email?.Trim().ToLowerInvariant();
                if (string.IsNullOrEmpty(email) || email.Length > 320) return ManagementError("Informe o email da conta de destino.");
                var recipient = await db.Users.Where(u => u.Email == email && u.Id != actor).Select(u => (Guid?)u.Id).SingleOrDefaultAsync(ct);
                if (recipient is null) return ManagementError("A conta de destino está indisponível.");
                if (input.Action == "offer-transfer")
                {
                    CharacterHistory.Capture(db, character, actor);
                    character.TransferRecipientId = recipient;
                    break;
                }
                if (input.Mode is not ("reader" or "editor")) return ManagementError("Escolha leitura ou edição.");
                var grant = await db.CharacterGrants.FindAsync([id, recipient.Value], ct);
                if (grant is null)
                {
                    if (await db.CharacterGrants.CountAsync(x => x.CharacterId == id, ct) >= 50) return ManagementError("A ficha atingiu o limite de compartilhamentos.");
                    db.CharacterGrants.Add(new() { CharacterId = id, UserId = recipient.Value, Role = input.Mode });
                }
                else grant.Role = input.Mode;
                CharacterHistory.Capture(db, character, actor);
                break;
            case "revoke":
                if (input.Target is not { } target) return ManagementError("Selecione uma conta compartilhada.");
                await db.CharacterGrants.Where(x => x.CharacterId == id && x.UserId == target).ExecuteDeleteAsync(ct);
                CharacterHistory.Capture(db, character, actor);
                break;
            case "cancel-transfer":
            case "decline-transfer":
                CharacterHistory.Capture(db, character, actor);
                character.TransferRecipientId = null;
                break;
            case "accept-transfer":
                if (input.Confirmation != character.Name) return ManagementError("Digite o nome exato da ficha para aceitar a transferência.");
                CharacterHistory.Capture(db, character, actor);
                await DetachPersonalAccess(db, character, ct);
                character.OwnerId = actor;
                break;
            case "link":
                if (input.Target is not { } campaignId || input.Confirmation != character.Name)
                    return ManagementError("Selecione uma campanha e digite o nome da ficha para confirmar a publicação à mesa.");
                var campaign = await db.CampaignMemberships.AsNoTracking().Where(m => m.CampaignId == campaignId && m.UserId == actor && m.Role != "spectator")
                    .Select(m => new { m.Campaign.Status, m.Campaign.SystemId, Schema = m.Campaign.System == null ? null : m.Campaign.System.SchemaJson }).SingleOrDefaultAsync(ct);
                if (campaign is null) return Results.NotFound();
                if (campaign.Status == "archived") return ManagementConflict("A campanha está arquivada.");
                if (!await Compatible(db, character.SystemVersionId, campaign.SystemId, campaign.Schema, ct))
                    return ManagementConflict("O sistema da ficha precisa ser compatível com o da campanha.");
                CharacterHistory.Capture(db, character, actor);
                await DetachPersonalAccess(db, character, ct);
                character.CampaignId = campaignId;
                character.ArchivedAt = null;
                break;
            default:
                return ManagementError("Ação inválida.");
        }

        character.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        logs.CreateLogger("CharacterManagement").LogInformation("Sheet management {Action} by {ActorId} on {CharacterId}", input.Action, actor, id);
        return Results.NoContent();
    }

    private static async Task<object> Management(AppDbContext db, Character character, Guid actor, CancellationToken ct)
    {
        var personalOwner = character.CampaignId is null && character.OwnerId == actor;
        var grants = personalOwner
            ? await db.CharacterGrants.AsNoTracking().Where(g => g.CharacterId == character.Id).OrderBy(g => g.User.DisplayName).ThenBy(g => g.UserId)
                .Select(g => new { g.UserId, g.User.DisplayName, g.Role }).ToArrayAsync(ct)
            : [];
        return new { character.Version, character.ArchivedAt, Personal = personalOwner, character.Published, Biography = character.PublicBiography,
            Visibility = CharacterSheetPersistence.Visibility(character), CanChangeVisibility = character.OwnerId == actor,
            TransferPending = personalOwner && character.TransferRecipientId != null, grants };
    }

    private static async Task DetachPersonalAccess(AppDbContext db, Character character, CancellationToken ct)
    {
        var secret = await db.CharacterSecrets.FindAsync([character.Id], ct);
        if (secret is not null)
        {
            db.DetachedCharacterNotes.Add(new() { UserId = character.OwnerId, CharacterId = character.Id, CharacterName = character.Name, Notes = secret.Notes });
            db.CharacterSecrets.Remove(secret);
        }
        await db.CharacterGrants.Where(g => g.CharacterId == character.Id).ExecuteDeleteAsync(ct);
        character.Published = false;
        character.PrivateInCampaign = false;
        character.PublicBiography = "";
        character.TransferRecipientId = null;
        character.OverlayKeyHash = null;
    }

    private static async Task<bool> Compatible(AppDbContext db, Guid? versionId, Guid? systemId, string? campaignSchema, CancellationToken ct)
    {
        if (versionId is null) return systemId is null;
        if (systemId is null || campaignSchema is null) return false;
        var frozen = await db.RpgSystemVersions.AsNoTracking().SingleAsync(v => v.Id == versionId, ct);
        if (frozen.RpgSystemId == systemId) return true;
        var from = SystemDefinition.Read(frozen.DefinitionJson);
        var to = SystemDefinition.Read(campaignSchema);
        return from.TemplateId is not null && from.RulesetVersion is not null &&
            from.TemplateId == to.TemplateId && from.RulesetVersion == to.RulesetVersion;
    }

    private static IResult ManagementError(string message) => Results.ValidationProblem(new Dictionary<string, string[]> { ["management"] = [message] });
    private static IResult ManagementConflict(string message) => Results.Conflict(new { message });
    public sealed record SheetManagementInput(string Action, int Version, string? Mode, string? Email, Guid? Target, string? Biography, string? Confirmation);
}
