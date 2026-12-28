using System.Security.Claims;
using System.Security.Cryptography;
using System.Text.Json;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Chronicles.Api;

public static class DiceEndpoints
{
    public static void MapDiceEndpoints(this RouteGroupBuilder api)
    {
        api.MapGet("/campaigns/{campaignId:guid}/rolls", (Guid campaignId, long? after, Guid? subject, HttpContext http, AppDbContext db) =>
            History(campaignId, after, subject, http, db));
        api.MapGet("/rolls", (Guid? subject, HttpContext http, AppDbContext db) => History(null, null, subject, http, db));

        api.MapPost("/campaigns/{campaignId:guid}/rolls", (Guid campaignId, RollInput input, HttpContext http, AppDbContext db) =>
            Roll(campaignId, input, http, db)).RequireRateLimiting("rolls");
        api.MapPost("/rolls", (RollInput input, HttpContext http, AppDbContext db) =>
            Roll(null, input with { Visibility = "private" }, http, db)).RequireRateLimiting("rolls");

        api.MapPost("/campaigns/{campaignId:guid}/percentile-rolls", (Guid campaignId, PercentileRollInput input, HttpContext http, AppDbContext db) =>
            Percentile(campaignId, input, http, db)).RequireRateLimiting("rolls");
        api.MapPost("/percentile-rolls", (PercentileRollInput input, HttpContext http, AppDbContext db) =>
            Percentile(null, input with { Visibility = "private" }, http, db)).RequireRateLimiting("rolls");
    }

    private static async Task<IResult> History(Guid? campaignId, long? after, Guid? subject, HttpContext http, AppDbContext db)
    {
        if (UserId(http) is not { } actor) return Results.Unauthorized();
        var ct = http.RequestAborted;
        var query = db.DiceRolls.AsNoTracking().Where(roll => roll.CampaignId == campaignId);
        if (subject is { } id) query = query.Where(roll => roll.SubjectId == id);
        if (campaignId is null) query = query.Where(roll => roll.UserId == actor);
        else
        {
            if (!await db.CampaignMemberships.AnyAsync(member => member.CampaignId == campaignId && member.UserId == actor, ct))
                return Results.NotFound();
            query = query.Where(roll => roll.Campaign!.Memberships.Any(member => member.UserId == actor &&
                (roll.Visibility == "campaign" || roll.Visibility == "private" && roll.UserId == actor ||
                 roll.Visibility == "gm" && (member.Role == "owner" || member.Role == "gm" || member.Role == "co-gm"))));
            query = query.Where(roll => !db.Characters.Any(character => character.Id == roll.SubjectId &&
                character.PrivateInCampaign && character.OwnerId != actor));
        }
        if (after is > 0 && after < DateTimeOffset.MaxValue.ToUnixTimeMilliseconds())
        {
            var since = DateTimeOffset.FromUnixTimeMilliseconds(after.Value).UtcDateTime;
            query = query.Where(roll => roll.CreatedAt > since);
        }
        var rolls = await query.OrderByDescending(roll => roll.CreatedAt).ThenByDescending(roll => roll.Id)
            .Take(50).Include(roll => roll.User).ToArrayAsync(ct);
        return Results.Ok(rolls.Reverse().Select(View));
    }

    private static async Task<IResult> Roll(Guid? campaignId, RollInput input, HttpContext http, AppDbContext db)
    {
        if (UserId(http) is not { } actor) return Results.Unauthorized();
        var ct = http.RequestAborted;
        if (await WriteError(db, campaignId, actor, input.Visibility, ct) is { } error) return error;
        if (input.RequestId == Guid.Empty || input.Visibility is not ("campaign" or "private" or "gm") ||
            !DiceExpression.TryParseRoll(input.Expression, out var dice))
            return Results.ValidationProblem(new Dictionary<string, string[]>
                { ["roll"] = ["Use uma expressão como 2d6+1d4-2 ou 4d6kh3, com até 40 dados. Informe visibilidade e ID válidos."] });
        return await Persist(db, campaignId, actor, input.RequestId, input.Expression.Trim().ToLowerInvariant(),
            input.Visibility, dice!.Modifier, () => dice.Roll(sides => RandomNumberGenerator.GetInt32(1, sides + 1)), ct);
    }

    private static async Task<IResult> Percentile(Guid? campaignId, PercentileRollInput input, HttpContext http, AppDbContext db)
    {
        if (UserId(http) is not { } actor) return Results.Unauthorized();
        var ct = http.RequestAborted;
        if (await WriteError(db, campaignId, actor, input.Visibility, ct) is { } error) return error;
        if (input.RequestId == Guid.Empty || input.Visibility is not ("campaign" or "private" or "gm") ||
            input.BonusDice is < -2 or > 2 || input.Target is < 0 or > 9999)
            return Results.ValidationProblem(new Dictionary<string, string[]>
                { ["roll"] = ["Informe alvo entre 0 e 9999, de 0 a 2 dados de bônus ou penalidade, visibilidade e ID válido."] });
        var expression = input.BonusDice == 0 ? $"d100 alvo {input.Target}" : $"d100 {input.BonusDice:+#;-#} alvo {input.Target}";
        return await Persist(db, campaignId, actor, input.RequestId, expression, input.Visibility, 0, () =>
        {
            var result = PercentileDice.Roll(input.BonusDice, () => RandomNumberGenerator.GetInt32(0, 10));
            return new DiceResult(result.Rolls, result.KeptIndexes, result.Total);
        }, ct);
    }

    private static async Task<IResult?> WriteError(AppDbContext db, Guid? campaignId, Guid actor, string visibility, CancellationToken ct)
    {
        if (campaignId is null) return null;
        var role = await db.CampaignMemberships.AsNoTracking().Where(m => m.CampaignId == campaignId && m.UserId == actor)
            .Select(m => m.Role).SingleOrDefaultAsync(ct);
        if (role is null) return Results.NotFound();
        return role == "spectator" || visibility == "gm" && role is not ("owner" or "gm" or "co-gm")
            ? Results.Problem("Sem permissão para esta rolagem.", statusCode: 403) : null;
    }

    private static async Task<IResult> Persist(AppDbContext db, Guid? campaignId, Guid actor, Guid requestId,
        string expression, string visibility, int modifier, Func<DiceResult> draw, CancellationToken ct)
    {
        var matching = db.DiceRolls.AsNoTracking().Include(roll => roll.User)
            .Where(roll => roll.CampaignId == campaignId && roll.UserId == actor && roll.RequestId == requestId);
        if (await matching.SingleOrDefaultAsync(ct) is { } existing) return Results.Ok(View(existing));

        var result = draw();
        var roll = new DiceRoll { CampaignId = campaignId, UserId = actor, RequestId = requestId, Expression = expression,
            RollsJson = JsonSerializer.Serialize(result.Rolls), KeptIndexesJson = JsonSerializer.Serialize(result.KeptIndexes),
            Modifier = modifier, Total = result.Total, Visibility = visibility };
        db.DiceRolls.Add(roll);
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException error) when (error.InnerException is PostgresException
            { SqlState: PostgresErrorCodes.UniqueViolation, ConstraintName: "IX_dice_rolls_CampaignId_UserId_RequestId" or "IX_dice_rolls_UserId_RequestId" })
        {
            db.Entry(roll).State = EntityState.Detached;
            return Results.Ok(View(await matching.SingleAsync(ct)));
        }
        roll.User = await db.Users.SingleAsync(user => user.Id == actor, ct);
        return Results.Created(campaignId is null ? "/api/rolls" : $"/api/campaigns/{campaignId}/rolls", View(roll));
    }

    private static Guid? UserId(HttpContext http) => Guid.TryParse(http.User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;
    private static object View(DiceRoll roll) => new { roll.Id, roll.CampaignId, roll.UserId, userName = roll.User.DisplayName,
        roll.Expression, rolls = JsonSerializer.Deserialize<int[]>(roll.RollsJson), keptIndexes = JsonSerializer.Deserialize<int[]>(roll.KeptIndexesJson),
        roll.Modifier, roll.Total, roll.Visibility, roll.CreatedAt, roll.SubjectId, roll.SubjectName, roll.Source };
    public sealed record RollInput(Guid RequestId, string Expression, string Visibility);
    public sealed record PercentileRollInput(Guid RequestId, int Target, int BonusDice, string Visibility);
}
