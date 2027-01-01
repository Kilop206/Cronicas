using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Nodes;
using Chronicles.Api;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Chronicles.Application.CharacterSheets;
using Chronicles.Domain;
using Chronicles.Infrastructure.Characters;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Infrastructure.RpgSystems;

public sealed record CatalogReview(Guid Source, Guid? Destination, string Classification,
    int Campaigns, int PersonalSheets, string? Blocker, string? Digest, bool Applied = false);

/// <summary>Only a system owner can review or move their own references. The source remains available.</summary>
public sealed class CatalogConsolidation(AppDbContext db)
{
    // Compare the stored JSON, including unknown fields, order of arrays, revision and layout.
    // The publication stamp alone has no mechanical effect.
    private static JsonNode? Comparable(string json)
    {
        var node = JsonNode.Parse(json);
        if (node is JsonObject obj) obj.Remove(nameof(SystemDefinition.ManagedEdition));
        return node;
    }

    private static bool Matches(string name, string description, string json, string targetName, string targetDescription, string target) =>
        name == targetName && description == targetDescription && JsonNode.DeepEquals(Comparable(json), Comparable(target));

    public async Task<CatalogReview?> Review(Guid id, Guid actor, string? confirmation, CancellationToken ct)
    {
        try { return await Execute(id, actor, confirmation, ct); }
        catch (Exception error) when (CharacterSheetPersistence.IsConflict(error))
        {
            db.ChangeTracker.Clear();
            return new(id, null, "conflict", 0, 0, "Os vínculos mudaram. Faça outra prévia.", null);
        }
    }

    private async Task<CatalogReview?> Execute(Guid id, Guid actor, string? confirmation, CancellationToken ct)
    {
        var apply = confirmation is not null;
        await using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.RepeatableRead, ct);
        var source = apply
            ? await db.RpgSystems.FromSqlInterpolated($"SELECT * FROM rpg_systems WHERE \"Id\" = {id} AND \"OwnerId\" = {actor} FOR UPDATE").SingleOrDefaultAsync(ct)
            : await db.RpgSystems.AsNoTracking().SingleOrDefaultAsync(s => s.Id == id && s.OwnerId == actor, ct);
        if (source is null) return null;
        var target = SystemCatalog.ReleaseOne.SingleOrDefault(item =>
            Matches(source.Name, source.Description, source.SchemaJson, item.Name, item.Description, JsonSerializer.Serialize(item.Definition)));
        var campaigns = await db.Campaigns.Where(c => c.SystemId == id && c.OwnerId == actor &&
            c.Memberships.Any(m => m.UserId == actor && m.Role == "owner")).OrderBy(c => c.Id).ToListAsync(ct);
        var sheets = await db.Characters.Where(c => c.SystemVersion!.RpgSystemId == id && c.OwnerId == actor && c.CampaignId == null)
            .OrderBy(c => c.Id).ToListAsync(ct);
        var classification = target is null ? "variant" : JsonNode.DeepEquals(JsonNode.Parse(source.SchemaJson),
            JsonSerializer.SerializeToNode(target.Definition)) ? "identical" : "equivalent";
        CatalogReview Block(string reason) => new(id, target?.Id, classification, campaigns.Count, sheets.Count, reason, null);
        if (target is null) return Block("A definição difere do catálogo. A variante e seus vínculos serão preservados.");
        if (campaigns.Count + sheets.Count == 0) return Block("Não há vínculos próprios a transferir.");
        if (await db.Npcs.AnyAsync(n => n.TemplateSystemId == id, ct) || await db.HomebrewReleases.AnyAsync(h => h.ProjectId == id, ct))
            return Block("Há dependências de modelos ou publicações. Mantenha o projeto original.");
        var central = await db.RpgSystems.SingleAsync(s => s.Id == target.Id && s.OwnerId == null, ct);
        if (!JsonNode.DeepEquals(JsonNode.Parse(central.SchemaJson), JsonSerializer.SerializeToNode(target.Definition)) ||
            central.Name != target.Name || central.Description != target.Description)
            return Block("A edição central precisa de revisão.");
        var published = SystemDefinition.Read(central.SchemaJson);
        var captured = FrozenSystemTemplate.Capture(target.Name, target.Description, published);
        var versionIds = sheets.Select(s => s.SystemVersionId!.Value).Distinct().ToArray();
        var versions = await db.RpgSystemVersions.Where(v => versionIds.Contains(v.Id)).AsNoTracking().ToListAsync(ct);
        if (versions.Count != versionIds.Length || versions.Any(v => v.RpgSystemId != id ||
            !Matches(v.Name, v.Description, v.DefinitionJson, captured.Name, captured.Description, JsonSerializer.Serialize(captured.Definition))))
            return Block("Há uma ficha fixada em outra definição. Revise o histórico antes de consolidar.");

        var digest = Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new
        {
            actor, sourceId = id, source.UpdatedAt, destinationId = central.Id, hash = captured.Fingerprint(),
            campaigns = campaigns.Select(c => new { c.Id, c.UpdatedAt, c.ParanormalRulesRevision }),
            sheets = sheets.Select(c => new { c.Id, c.Version, c.SystemVersionId })
        })));
        var review = new CatalogReview(id, central.Id, classification, campaigns.Count, sheets.Count, null, digest);
        if (!apply) return review;
        if (confirmation != digest) return Block("Os vínculos mudaram. Faça outra prévia.");

        foreach (var campaign in campaigns)
        {
            campaign.SystemId = central.Id;
            campaign.UpdatedAt = DateTime.UtcNow;
        }
        if (sheets.Count > 0)
        {
            await CharacterSheetPersistence.LockContext(db, null, actor, central.Id, ct, exclusiveSystem: true);
            var next = await EfCharacterSystemStore.GetOrCreateVersion(db, central, published, ct);
            foreach (var sheet in sheets)
            {
                CharacterHistory.Capture(db, sheet, actor,
                    new SystemMigrationReceipt(sheet.SystemVersionId!.Value, next.Id, digest, new(), [], DateTime.UtcNow));
                sheet.SystemVersionId = next.Id;
                sheet.UpdatedAt = DateTime.UtcNow;
            }
        }
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return review with { Applied = true };
    }
}
