using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Chronicles.Api.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Api;

public static class AccountClosureEndpoints
{
    public static void MapAccountClosureEndpoints(this RouteGroupBuilder api)
    {
        api.MapGet("/profile/closure", async Task<IResult> (HttpContext http, AppDbContext db, IConfiguration configuration) =>
        {
            if (CharacterResourceAccess.UserId(http) is not { } actor) return Results.Unauthorized();
            var policy = Policy.Read(configuration);
            var pending = await Pending(db, actor).Select(x => new { x.Id, x.PolicyVersion, x.RequestedAt }).SingleOrDefaultAsync(http.RequestAborted);
            return Results.Ok(new { available = policy is not null, policy, pending });
        });
        api.MapPost("/profile/closure", Request).RequireRateLimiting("account");
        api.MapDelete("/profile/closure/{id:guid}", Cancel).RequireRateLimiting("account");
        api.MapPost("/profile/closure/{id:guid}/confirm", Confirm).RequireRateLimiting("auth");
    }

    private static IQueryable<AccountClosure> Pending(AppDbContext db, Guid actor) => db.AccountClosures
        .Where(x => x.UserId == actor && x.CancelledAt == null && x.CompletedAt == null);

    private static async Task<IResult> Request(HttpContext http, AppDbContext db, IConfiguration configuration)
    {
        if (CharacterResourceAccess.UserId(http) is not { } actor) return Results.Unauthorized();
        if (Policy.Read(configuration) is not { } policy) return Unavailable();
        var ct = http.RequestAborted;
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        if (await LockedUser(db, actor, ct) is not { ClosedAt: null }) return Results.Unauthorized();
        var request = await Pending(db, actor).SingleOrDefaultAsync(ct);
        if (request is not null && request.PolicyVersion != policy.Version)
        {
            request.CancelledAt = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
            request = null;
        }
        if (request is null)
        {
            request = new() { UserId = actor, PolicyVersion = policy.Version };
            db.AccountClosures.Add(request);
            await db.SaveChangesAsync(ct);
        }
        await transaction.CommitAsync(ct);
        return Results.Ok(new { request.Id, request.PolicyVersion, request.RequestedAt });
    }

    private static async Task<IResult> Cancel(Guid id, HttpContext http, AppDbContext db)
    {
        if (CharacterResourceAccess.UserId(http) is not { } actor) return Results.Unauthorized();
        var ct = http.RequestAborted;
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        if (await LockedUser(db, actor, ct) is not { ClosedAt: null }) return Results.Unauthorized();
        var cancelled = await Pending(db, actor).Where(x => x.Id == id).ExecuteUpdateAsync(set => set.SetProperty(x => x.CancelledAt, DateTime.UtcNow), ct);
        await transaction.CommitAsync(ct);
        return cancelled == 0 ? Results.NotFound() : Results.NoContent();
    }

    private static async Task<IResult> Confirm(Guid id, CloseInput input, HttpContext http, AppDbContext db, IConfiguration configuration,
        IPasswordHasher<User> passwords, SessionService sessions, RoomAccessService rooms, ILoggerFactory logs)
    {
        if (CharacterResourceAccess.UserId(http) is not { } actor) return Results.Unauthorized();
        if (Policy.Read(configuration) is not { } policy) return Unavailable();
        if (input.Confirmation != "EXCLUIR" || input.Password?.Length is not (>= 1 and <= 128))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["confirmation"] = ["Digite EXCLUIR e confirme sua senha atual."] });
        var ct = http.RequestAborted;
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var user = await LockedUser(db, actor, ct);
        if (user is null || user.ClosedAt != null) return Results.Unauthorized();
        var request = await Pending(db, actor).SingleOrDefaultAsync(x => x.Id == id, ct);
        if (request is null) return Results.NotFound();
        if (request.PolicyVersion != policy.Version) return Results.Conflict(new { message = "A política mudou. Abra uma nova solicitação." });
        if (passwords.VerifyHashedPassword(user, user.PasswordHash, input.Password) == PasswordVerificationResult.Failed)
            return Results.Problem("Senha atual incorreta.", statusCode: 403);
        if (policy.Campaigns == "block" && await db.Campaigns.AnyAsync(c => c.OwnerId == actor && c.Status != "archived", ct))
            return Results.Conflict(new { message = "Arquive as campanhas que você administra antes de encerrar a conta." });

        var now = DateTime.UtcNow;
        await db.UserSessions.Where(x => x.UserId == actor).ExecuteDeleteAsync(ct);
        await db.PasswordResetCodes.Where(x => x.UserId == actor).ExecuteDeleteAsync(ct);
        await db.CampaignInvites.Where(x => x.CreatedById == actor || x.Campaign.OwnerId == actor).ExecuteDeleteAsync(ct);
        await db.Campaigns.Where(x => x.OwnerId == actor && x.Status != "archived").ExecuteUpdateAsync(set => set.SetProperty(x => x.Status, "archived").SetProperty(x => x.UpdatedAt, now), ct);
        await db.CampaignMemberships.Where(x => x.UserId == actor).ExecuteDeleteAsync(ct);
        await db.CharacterFavorites.Where(x => x.UserId == actor).ExecuteDeleteAsync(ct);
        await db.CharacterGrants.Where(x => x.UserId == actor).ExecuteDeleteAsync(ct);
        await db.DetachedCharacterNotes.Where(x => x.UserId == actor).ExecuteDeleteAsync(ct);
        await db.NarrativeEntries.Where(x => x.AuthorId == actor && x.Visibility == "private").ExecuteDeleteAsync(ct);
        await db.WorldArticles.Where(x => x.AuthorId == actor && x.Visibility == "private").ExecuteDeleteAsync(ct);
        await db.DiceRolls.Where(x => x.UserId == actor && (x.CampaignId == null || x.Visibility == "private")).ExecuteDeleteAsync(ct);
        await db.Characters.Where(x => x.OwnerId == actor && x.CampaignId == null).ExecuteDeleteAsync(ct);
        await db.NarrativeAttachments.Where(x => x.AuthorId == actor).ExecuteDeleteAsync(ct);
        await db.CharacterImages.Where(x => x.Character.OwnerId == actor).ExecuteDeleteAsync(ct);
        await db.Characters.Where(x => x.OwnerId == actor || x.TransferRecipientId == actor).ExecuteUpdateAsync(set => set
            .SetProperty(x => x.Published, x => x.OwnerId == actor ? false : x.Published)
            .SetProperty(x => x.PublicBiography, x => x.OwnerId == actor ? "" : x.PublicBiography)
            .SetProperty(x => x.OverlayKeyHash, x => x.OwnerId == actor ? null : x.OverlayKeyHash)
            .SetProperty(x => x.PortraitUrl, x => x.OwnerId == actor ? null : x.PortraitUrl)
            .SetProperty(x => x.BackgroundUrl, x => x.OwnerId == actor ? null : x.BackgroundUrl)
            .SetProperty(x => x.TransferRecipientId, x => x.TransferRecipientId == actor ? null : x.TransferRecipientId), ct);
        if (policy.Community == "withdraw")
            await db.HomebrewReleases.Where(x => x.AuthorId == actor).ExecuteUpdateAsync(set => set.SetProperty(x => x.Visibility, "withdrawn"), ct);

        user.Email = $"closed-{actor:N}@anonymized.invalid";
        user.DisplayName = "Conta encerrada";
        user.PasswordHash = "";
        user.Bio = null;
        user.AvatarUrl = null;
        user.Accent = "gold";
        user.ClosedAt = now;
        request.CompletedAt = now;
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        sessions.Clear(http);
        var logger = logs.CreateLogger("AccountClosure");
        logger.LogInformation("Account closure completed {RequestId} under policy {PolicyVersion}", request.Id, policy.Version);
        try { await rooms.RevokeUser(actor); }
        catch (Exception error) { logger.LogWarning(error, "Room transport cleanup after account closure {RequestId}", request.Id); }
        return Results.NoContent();
    }

    private static Task<User?> LockedUser(AppDbContext db, Guid actor, CancellationToken ct) =>
        db.Users.FromSqlInterpolated($"SELECT * FROM users WHERE \"Id\" = {actor} FOR UPDATE").SingleOrDefaultAsync(ct);

    private static IResult Unavailable() => Results.Problem("A política de encerramento de conta ainda não está habilitada.", statusCode: 503);
    public sealed record CloseInput(string Password, string Confirmation);

    public sealed record Policy(string Version, string Controller, string Contact, string Retention, string Campaigns, string Community)
    {
        public static Policy? Read(IConfiguration configuration)
        {
            if (!configuration.GetValue<bool>("ACCOUNT_CLOSURE_ENABLED")) return null;
            var version = configuration["PRIVACY_POLICY_VERSION"]?.Trim();
            var controller = configuration["PRIVACY_CONTROLLER_NAME"]?.Trim();
            var contact = configuration["PRIVACY_CONTACT"]?.Trim();
            var retention = configuration["PRIVACY_RETENTION_DESCRIPTION"]?.Trim();
            var campaigns = configuration["ACCOUNT_CLOSURE_CAMPAIGNS"];
            var community = configuration["ACCOUNT_CLOSURE_COMMUNITY"];
            return version?.Length is >= 1 and <= 64 && controller?.Length > 0 && contact?.Length > 0 && retention?.Length > 0 &&
                campaigns is "archive" or "block" && community is "withdraw" or "keep" ? new(version, controller, contact, retention, campaigns, community) : null;
        }
    }
}
