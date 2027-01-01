using System.Text;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Api;

public static partial class NarrativeEndpoints
{
    public sealed record Note(string Text, int Revision);
    private static IQueryable<NarrativeEntry> ReadEntry(AppDbContext db, Guid actor, Guid id) =>
        Visible(db.NarrativeEntries.AsNoTracking(), actor).Where(e => e.Id == id);

    private static void MapCollaboration(RouteGroupBuilder api)
    {
        api.MapGet("/entries/{id:guid}/discussion", async Task<IResult> (Guid id, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not {} actor) return Results.Unauthorized();
            var ct = http.RequestAborted;
            var entry = ReadEntry(db, actor, id);
            if (!await entry.AnyAsync(ct)) return Results.NotFound();
            var comments = await db.NarrativeComments.AsNoTracking().Where(c => c.EntryId == id && entry.Any(e => e.Id == c.EntryId))
                .OrderByDescending(c => c.CreatedAt).Take(100).Select(c => new { c.Id, c.Body, Author = c.Author.DisplayName, c.CreatedAt }).ToArrayAsync(ct);
            var files = await db.NarrativeAttachments.AsNoTracking().Where(a => a.EntryId == id && entry.Any(e => e.Id == a.EntryId))
                .OrderBy(a => a.Name).Select(a => new { a.Id, a.Name, a.MediaType }).ToArrayAsync(ct);
            return Results.Ok(new { comments, files });
        });

        api.MapPost("/entries/{id:guid}/comments", async Task<IResult> (Guid id, Note input, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not {} actor) return Results.Unauthorized();
            if (input.Text?.Trim().Length is not (>= 1 and <= 2000)) return Results.BadRequest();
            var ct = http.RequestAborted;
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            var entry = await Locked(db, id, actor, ct);
            if (entry == null || await Role(db, entry.CampaignId, actor) is null or "spectator") return Results.NotFound();
            if (entry.Revision != input.Revision) return Conflict();
            db.NarrativeComments.Add(new() { EntryId = id, AuthorId = actor, Body = input.Text.Trim() });
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return Results.NoContent();
        }).RequireRateLimiting("account");

        api.MapGet("/entries/{id:guid}/attachments/{file:guid}", async Task<IResult> (Guid id, Guid file, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not {} actor) return Results.Unauthorized();
            var visible = ReadEntry(db, actor, id);
            var row = await db.NarrativeAttachments.AsNoTracking().SingleOrDefaultAsync(f => f.Id == file &&
                f.EntryId == id && visible.Any(e => e.Id == f.EntryId), http.RequestAborted);
            if (row == null) return Results.NotFound();
            http.Response.Headers.CacheControl = "private, no-store";
            http.Response.Headers.XContentTypeOptions = "nosniff";
            return Results.File(row.Bytes, row.MediaType, http.Request.Query.ContainsKey("download") ? row.Name : null);
        });

        api.MapPost("/entries/{id:guid}/attachments", async Task<IResult> (Guid id, string name, int revision, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not {} actor) return Results.Unauthorized();
            var ct = http.RequestAborted;
            var png = http.Request.ContentType == "image/png";
            if (!png && http.Request.ContentType != "text/plain") return Results.StatusCode(415);
            if (name.Trim().Length is not (>= 1 and <= 120) || name.Any(c => char.IsControl(c) || "/\\:\"<>|?*".Contains(c)) ||
                !name.EndsWith(png ? ".png" : ".txt", StringComparison.OrdinalIgnoreCase)) return Results.BadRequest();
            var limit = png ? SheetPng.MaxBytes : 100_000;
            if (http.Request.ContentLength > limit) return Results.StatusCode(413);
            using var raw = new MemoryStream();
            var buffer = new byte[8192];
            int count;
            while ((count = await http.Request.Body.ReadAsync(buffer, ct)) != 0)
            {
                if (raw.Length + count > limit) return Results.StatusCode(413);
                raw.Write(buffer, 0, count);
            }
            var bytes = png ? SheetPng.Normalize(raw.ToArray()) : raw.ToArray();
            if (bytes == null || bytes.Length == 0 || !png && !ValidText(bytes)) return Results.BadRequest(new { message = "Arquivo inválido." });
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            var entry = await Locked(db, id, actor, ct);
            if (entry == null || await Role(db, entry.CampaignId, actor) is not {} role || !CanEdit(entry, actor, role)) return Results.NotFound();
            if (entry.Revision != revision) return Conflict();
            await db.Users.FromSqlInterpolated($"SELECT * FROM users WHERE \"Id\" = {actor} FOR UPDATE").AsNoTracking().ToListAsync(ct);
            if (await db.NarrativeAttachments.CountAsync(x => x.EntryId == id, ct) >= 8 ||
                await db.NarrativeAttachments.CountAsync(x => x.AuthorId == actor, ct) >= 100)
                return Results.Conflict(new { message = "Limite de anexos atingido." });
            var row = new NarrativeAttachment { EntryId = id, AuthorId = actor, Name = name.Trim(), Bytes = bytes, MediaType = png ? "image/png" : "text/plain" };
            db.NarrativeAttachments.Add(row);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return Results.Ok(new { row.Id });
        }).RequireRateLimiting("account");

        api.MapDelete("/entries/{id:guid}/attachments/{file:guid}", async Task<IResult> (Guid id, Guid file, int revision, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not {} actor) return Results.Unauthorized();
            var ct = http.RequestAborted;
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            var entry = await Locked(db, id, actor, ct);
            if (entry == null || await Role(db, entry.CampaignId, actor) is not {} role || !CanEdit(entry, actor, role)) return Results.NotFound();
            if (entry.Revision != revision) return Conflict();
            await db.NarrativeAttachments.Where(a => a.Id == file && a.EntryId == id).ExecuteDeleteAsync(ct);
            await transaction.CommitAsync(ct);
            return Results.NoContent();
        });
    }

    private static async Task<NarrativeEntry?> Locked(AppDbContext db, Guid id, Guid actor, CancellationToken ct)
    {
        await db.NarrativeEntries.FromSqlInterpolated($"SELECT * FROM narrative_entries WHERE \"Id\" = {id} FOR UPDATE")
            .AsNoTracking().ToListAsync(ct);
        return await ReadEntry(db, actor, id).SingleOrDefaultAsync(ct);
    }

    private static bool ValidText(byte[] bytes)
    {
        try { return !new UTF8Encoding(false, true).GetString(bytes).Contains('\0'); }
        catch (DecoderFallbackException) { return false; }
    }
}
