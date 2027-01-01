using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Api;

public static partial class NarrativeEndpoints
{
    private const string ExchangeFormat = "cronicas.narrativa/1";
    private const int PackageLimit = 896 * 1024;
    private static readonly JsonSerializerOptions ExchangeJson = new(JsonSerializerDefaults.Web)
    {
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow, MaxDepth = 12,
        AllowDuplicateProperties = false
    };
    public sealed record RecordFile(string Key, string Kind, string Title, string Body, string Category = "general",
        DateTime? EventAt = null, NarrativeDetails? Details = null);
    public sealed record Edge(string From, string To);
    public sealed record Package(string Format, RecordFile[] Entries, Edge[] Links);
    public sealed record Decision(string Key, string Action, int Revision);
    private sealed record Review(string Key, string Status, int Revision, bool CanUpdate);

    private static void MapInterchange(RouteGroupBuilder api)
    {
        var group = api.MapGroup("/campaigns/{campaignId:guid}/interchange");
        group.MapGet("", ExportEntries);
        group.MapPost("/preview", (Guid campaignId, HttpContext http, AppDbContext db) =>
            ImportEntries(campaignId, http, db, false));
        group.MapPost("/confirm", (Guid campaignId, HttpContext http, AppDbContext db) =>
            ImportEntries(campaignId, http, db, true));
    }

    private static IResult InvalidPackage(string message) => Results.BadRequest(new { message });

    // ZIP files are never extracted to disk. Only a single, bounded manifest is supported.
    private static async Task<byte[]> ReadLimited(Stream stream, CancellationToken ct, int limit = PackageLimit)
    {
        using var output = new MemoryStream();
        var buffer = new byte[16384];
        int count;
        while ((count = await stream.ReadAsync(buffer, ct)) > 0)
        {
            if (output.Length + count > limit) throw new InvalidDataException();
            output.Write(buffer, 0, count);
        }
        return output.ToArray();
    }

    private static async Task<Package?> ReadPackage(HttpRequest request, CancellationToken ct)
    {
        if (request.ContentLength > PackageLimit) throw new InvalidDataException();
        var bytes = await ReadLimited(request.Body, ct);
        if (request.ContentType == "application/zip")
        {
            using var archive = new ZipArchive(new MemoryStream(bytes), ZipArchiveMode.Read);
            if (archive.Entries.Count != 1) throw new InvalidDataException();
            var entry = archive.Entries[0];
            if (entry.FullName != "manifest.json" || entry.Length > PackageLimit ||
                entry.Length > 100 * entry.CompressedLength || entry.IsEncrypted) throw new InvalidDataException();
            await using var stream = entry.Open();
            bytes = await ReadLimited(stream, ct);
            if (bytes.Length != entry.Length) throw new InvalidDataException();
        }
        else if (!request.HasJsonContentType()) throw new InvalidDataException();
        return JsonSerializer.Deserialize<Package>(bytes, ExchangeJson);
    }

    private static bool ValidKey(string key) => key is {Length: > 0 and <= 100} &&
        key.All(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '_');

    private static string? ValidatePackage(Package? data)
    {
        if (data is not {Format: ExchangeFormat, Entries.Length: > 0 and <= 500, Links.Length: <= 2000})
            return "Confira a versão do manifesto, os registros (1 a 500) e as referências (até 2.000).";
        var keys = new HashSet<string>();
        var number = 0;
        foreach (var item in data.Entries)
        {
            number++;
            if (item is null || !ValidKey(item.Key) || !keys.Add(item.Key) || !Kinds.Contains(item.Kind))
                return $"Registro {number} com chave repetida, chave inválida ou tipo desconhecido.";
            if (item.EventAt is {Kind: DateTimeKind.Unspecified})
                return $"Registro {number} sem fuso horário na data.";
            var errors = Validate(ToInput(item), item.Kind);
            if (errors.Count > 0) return $"Registro {number}. {errors.First().Value.First()}";
            if (JsonSerializer.Serialize(item).Contains("\\u0000", StringComparison.OrdinalIgnoreCase))
                return $"Registro {number} com caracteres não admitidos.";
        }
        var counts = keys.ToDictionary(k => k, _ => 0);
        var links = new HashSet<(string,string)>();
        foreach (var link in data.Links)
        {
            if (link is null || !keys.Contains(link.From) || !keys.Contains(link.To) || link.From == link.To ||
                !links.Add(string.CompareOrdinal(link.From,link.To) < 0 ? (link.From,link.To) : (link.To,link.From)) ||
                ++counts[link.From] > 100 || ++counts[link.To] > 100)
                return "Confira as referências. Use pares distintos de registros do pacote e até 100 referências por registro.";
        }
        return null;
    }

    private static EntryInput ToInput(RecordFile row) =>
        new(row.Title, row.Body, row.Category, "private", row.EventAt, 1, Details:row.Details);

    // Stable within one author's campaign. A package cannot choose an existing database id.
    private static Guid ImportedKey(Guid campaign, Guid actor, string key) =>
        new(SHA256.HashData(Encoding.UTF8.GetBytes($"narrativa/1/{campaign:D}/{actor:D}/{key}")).AsSpan(0,16));

    private static async Task<IResult> ImportEntries(Guid campaignId, HttpContext http, AppDbContext db, bool commit)
    {
        if (UserId(http) is not { } actor) return Results.Unauthorized();
        if (await Role(db,campaignId,actor) is not { } role || !Master(role)) return Results.NotFound();
        var ct = http.RequestAborted;
        Package? data;
        Decision[]? decisions = null;
        try
        {
            if (commit)
            {
                if (!http.Request.HasJsonContentType()) return InvalidPackage("Confirmação inválida.");
                var payload = JsonSerializer.Deserialize<Confirmation>(await ReadLimited(http.Request.Body,ct,1024 * 1024),ExchangeJson);
                data = payload?.Package;
                decisions = payload?.Decisions;
            }
            else data = await ReadPackage(http.Request,ct);
        }
        catch (Exception ex) when (ex is JsonException or InvalidDataException or NotSupportedException or ArgumentException)
        { return InvalidPackage("Arquivo inválido. Use JSON ou ZIP com apenas manifest.json e até 896 KiB."); }
        if (data is null) return InvalidPackage("Manifesto ausente.");
        if (ValidatePackage(data) is { } reason) return InvalidPackage(reason);
        // Leave space for the per-entry decisions in the confirmation request through the proxy.
        if (JsonSerializer.SerializeToUtf8Bytes(data, ExchangeJson).Length > PackageLimit)
            return InvalidPackage("O manifesto excede 896 KiB após a leitura. Divida os registros em pacotes menores.");
        var ids = data.Entries.ToDictionary(r => r.Key, r => ImportedKey(campaignId, actor, r.Key));
        var keys = ids.Values.ToArray();
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var existing = await db.NarrativeEntries.Where(x => x.CampaignId == campaignId && x.AuthorId == actor &&
            keys.Contains(x.Id)).ToDictionaryAsync(x => x.Id, ct);
        var reviews = data.Entries.Select(r =>
        {
            if (!existing.TryGetValue(ids[r.Key], out var stored)) return new Review(r.Key,"new",0,false);
            var same = stored.Kind == r.Kind && stored.Title == r.Title.Trim() && stored.Body == r.Body &&
                stored.Category == r.Category.ToLowerInvariant() && stored.EventAt == r.EventAt?.ToUniversalTime() &&
                Details(stored) == r.Details;
            return new Review(r.Key,same ? "same" : "conflict",stored.Revision,
                !same && stored.Visibility == "private" && stored.Kind == r.Kind);
        }).ToArray();
        if (!commit) return Results.Ok(new { package = data, reviews });
        if (decisions is null || decisions.Length != reviews.Length) return InvalidPackage("Revise todos os registros.");
        var created = 0;
        var updated = 0;
        var imported = new HashSet<string>();
        for (var i = 0; i < reviews.Length; i++)
        {
            var review = reviews[i];
            var choice = decisions[i];
            var row = data.Entries[i];
            if (choice is null || choice.Key != review.Key || choice.Revision != review.Revision) return Conflict();
            if (choice.Action == "skip") continue;
            NarrativeEntry target;
            if (choice.Action == "create" && review.Status == "new")
            {
                target = new NarrativeEntry { Id = ids[row.Key], CampaignId = campaignId, AuthorId = actor,
                    Kind = row.Kind, Title = row.Title };
                db.NarrativeEntries.Add(target);
                created++;
            }
            else if (choice.Action == "update" && review.CanUpdate)
            {
                target = existing[ids[row.Key]];
                Remember(db,target);
                target.Revision++;
                updated++;
            }
            else return Conflict();
            Apply(target,ToInput(row));
            target.Body = row.Body;
            if (row.Details is null) target.DetailsJson = null;
            imported.Add(row.Key);
        }
        var addedLinks = 0;
        foreach (var edge in data.Links)
        {
            if (!imported.Contains(edge.From) || !imported.Contains(edge.To)) continue;
            var a = ids[edge.From]; var b = ids[edge.To];
            // Do not change existing graphs or bypass the per-entry reference limit.
            if (existing.ContainsKey(a) || existing.ContainsKey(b)) continue;
            var pair = a.CompareTo(b) < 0 ? (a,b) : (b,a);
            db.NarrativeLinks.Add(new() { FirstId = pair.Item1, SecondId = pair.Item2 });
            addedLinks++;
        }
        try
        {
            if (!await TrySave(db,ct)) return Conflict();
            await tx.CommitAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is Npgsql.PostgresException { SqlState: "23505" })
        { return Conflict(); }
        return Results.Ok(new {created, updated, skipped = reviews.Length-created-updated, addedLinks, skippedLinks = data.Links.Length-addedLinks});
    }

    public sealed record Confirmation(Package Package, Decision[] Decisions);

    private static async Task<IResult> ExportEntries(Guid campaignId, string? kind, bool? zip, HttpContext http, AppDbContext db)
    {
        if (UserId(http) is not { } actor) return Results.Unauthorized();
        if (await Role(db,campaignId,actor) is not { } role || !Master(role)) return Results.NotFound();
        if (kind is not null && !Kinds.Contains(kind)) return Results.NotFound();
        var ct = http.RequestAborted;
        http.Response.Headers.CacheControl = "private, no-store";
        var rows = await Visible(db.NarrativeEntries.AsNoTracking(),actor)
            .Where(x => x.CampaignId == campaignId && (kind == null || x.Kind == kind))
            .OrderBy(x => x.Id).Take(501).ToArrayAsync(ct);
        if (rows.Length == 0) return InvalidPackage("Nenhum registro disponível para exportar.");
        if (rows.Length > 500) return InvalidPackage("Selecione uma categoria com até 500 registros.");
        var ids = rows.Select(x => x.Id).ToArray();
        var links = await db.NarrativeLinks.AsNoTracking().Where(x => ids.Contains(x.FirstId) && ids.Contains(x.SecondId))
            .Take(2001).ToArrayAsync(ct);
        var data = new Package(ExchangeFormat, rows.Select(x => new RecordFile(x.Id.ToString(),x.Kind,x.Title,x.Body,
            x.Category,x.EventAt,Details(x))).ToArray(),links.Select(x => new Edge(x.FirstId.ToString(),x.SecondId.ToString())).ToArray());
        if (ValidatePackage(data) is { } message) return InvalidPackage(message);
        var json = JsonSerializer.SerializeToUtf8Bytes(data,ExchangeJson);
        if (json.Length > PackageLimit - 65536) return InvalidPackage("Pacote grande demais. Exporte por categoria.");
        if (zip != true) return Results.File(json,"application/json","narrativa.json");
        using var output = new MemoryStream();
        using (var archive = new ZipArchive(output, ZipArchiveMode.Create,true))
        {
            using var manifest = archive.CreateEntry("manifest.json",CompressionLevel.NoCompression).Open();
            manifest.Write(json);
        }
        return Results.File(output.ToArray(),"application/zip","narrativa.zip");
    }
}
