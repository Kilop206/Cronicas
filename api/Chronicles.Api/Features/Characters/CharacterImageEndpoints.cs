using Chronicles.Api.Data;
using Chronicles.Infrastructure.Characters;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Api;

public static partial class CharacterEndpoints
{
    private static void MapCharacterImages(RouteGroupBuilder api)
    {
        api.MapGet("/characters/{id:guid}/images", async Task<IResult> (Guid id, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } actor) return Results.Unauthorized();
            var result = await CharacterSheetPersistence.Readable(db, actor).Where(c => c.Id == id)
                .Select(c => new { kinds = c.Images.Select(x => x.Kind).ToArray() }).SingleOrDefaultAsync(http.RequestAborted);
            return result is null ? Results.NotFound() : Results.Ok(result.kinds);
        });
        api.MapGet("/characters/{id:guid}/images/{kind}", async Task<IResult> (Guid id, string kind, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } actor) return Results.Unauthorized();
            var allowed = CharacterSheetPersistence.Readable(db, actor).Where(c => c.Id == id).Select(c => c.Id);
            return await Image(db, kind, allowed, http.RequestAborted);
        });
        api.MapGet("/public/sheets/{id:guid}/images/{kind}", (Guid id, string kind, HttpContext http, AppDbContext db) =>
            Image(db, kind, db.Characters.Where(c => c.Id == id && c.CampaignId == null && c.Published && c.ArchivedAt == null).Select(c => c.Id), http.RequestAborted));
        api.MapGet("/overlay/{key}/portrait", (string key, HttpContext http, AppDbContext db) =>
        {
            if (!OverlayCapability.IsValid(key)) return Task.FromResult(Results.NotFound());
            var hash = OverlayCapability.Hash(key);
            return Image(db, "portrait", db.Characters.Where(c => c.OverlayKeyHash == hash).Select(c => c.Id), http.RequestAborted);
        });
        api.MapPut("/characters/{id:guid}/images/{kind}", SaveImage).RequireRateLimiting("account");
        api.MapDelete("/characters/{id:guid}/images/{kind}", SaveImage).RequireRateLimiting("account");
    }

    private static async Task<IResult> Image(AppDbContext db, string kind, IQueryable<Guid> allowed, CancellationToken ct)
    {
        if (kind is not ("portrait" or "token")) return Results.NotFound();
        var png = await db.CharacterImages.AsNoTracking().Where(i => i.Kind == kind && allowed.Contains(i.CharacterId))
            .Select(i => i.Png).SingleOrDefaultAsync(ct);
        return png is null ? Results.NotFound() : Results.File(png, "image/png");
    }

    private static async Task<IResult> SaveImage(Guid id, string kind, HttpContext http, AppDbContext db)
    {
        if (UserId(http) is not { } actor) return Results.Unauthorized();
        if (kind is not ("portrait" or "token")) return Results.NotFound();
        var ct = http.RequestAborted;
        var access = CharacterSheetPersistence.Access(db, actor).Where(x => x.Character.Id == id && x.Character.OwnerId == actor && x.Role != "spectator");
        if (!await access.AnyAsync(ct)) return Results.NotFound();
        byte[]? png = null;
        if (HttpMethods.IsPut(http.Request.Method))
        {
            if (http.Request.ContentType != "image/png") return Results.StatusCode(StatusCodes.Status415UnsupportedMediaType);
            if (http.Request.ContentLength > SheetPng.MaxBytes) return Results.StatusCode(StatusCodes.Status413PayloadTooLarge);
            using var raw = new MemoryStream();
            var buffer = new byte[8192];
            int bytes;
            while ((bytes = await http.Request.Body.ReadAsync(buffer, ct)) > 0)
            {
                if (raw.Length + bytes > SheetPng.MaxBytes) return Results.StatusCode(StatusCodes.Status413PayloadTooLarge);
                raw.Write(buffer, 0, bytes);
            }
            png = SheetPng.Normalize(raw.ToArray());
            if (png is null) return Results.ValidationProblem(new Dictionary<string, string[]> { ["image"] = ["Use um PNG RGB ou RGBA com até 768 pixels de lado e 1 MiB."] });
        }

        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        await db.Users.FromSqlInterpolated($"SELECT * FROM users WHERE \"Id\" = {actor} FOR UPDATE").AsNoTracking().ToArrayAsync(ct);
        var character = await db.Characters.FromSqlInterpolated($"SELECT * FROM characters WHERE \"Id\" = {id} FOR UPDATE").SingleOrDefaultAsync(ct);
        if (character is null || !await access.AnyAsync(ct)) return Results.NotFound();
        var existing = await db.CharacterImages.FindAsync([id, kind], ct);
        if (png is null)
        {
            if (existing is null) return Results.NoContent();
            db.CharacterImages.Remove(existing);
        }
        else
        {
            var retained = await db.CharacterImages.Where(i => i.Character.OwnerId == actor && (i.CharacterId != id || i.Kind != kind))
                .SumAsync(i => (long)i.Png.Length, ct);
            if (retained + png.Length > 12L * SheetPng.MaxBytes) return ManagementConflict("O limite de imagens desta conta foi atingido.");
            if (existing is null) db.CharacterImages.Add(new() { CharacterId = id, Kind = kind, Png = png });
            else existing.Png = png;
        }
        CharacterHistory.Capture(db, character, actor);
        character.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return Results.NoContent();
    }
}
