using System.Text.Json;
using Chronicles.Api;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Chronicles.Domain;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Infrastructure.Characters;

public static class SystemCharacterUpdates
{
    public static async Task<string?> Apply(AppDbContext db, RpgSystem system, SystemDefinition previous,
        SystemDefinition next, Guid actor, CancellationToken ct)
    {
        var characters = await db.Characters.FromSqlInterpolated($"""
            SELECT c.* FROM characters AS c
            WHERE (c."SystemVersionId" IS NULL AND EXISTS (
                SELECT 1 FROM campaigns AS campaign WHERE campaign."Id" = c."CampaignId" AND campaign."SystemId" = {system.Id}))
            OR EXISTS (
                SELECT 1 FROM rpg_system_versions AS v WHERE v."Id" = c."SystemVersionId" AND v."RpgSystemId" = {system.Id})
            ORDER BY c."Id" FOR UPDATE OF c
            """).ToArrayAsync(ct);
        var versionIds = characters.Select(c => c.SystemVersionId).OfType<Guid>().Distinct().ToArray();
        var sourceVersions = await db.RpgSystemVersions.AsNoTracking().Where(v => versionIds.Contains(v.Id))
            .ToDictionaryAsync(v => v.Id, v => SystemDefinition.Read(v.DefinitionJson), ct);
        var revision = versionIds.Length == 0 ? null : await EfCharacterSystemStore.GetOrCreateVersion(db, system, next, ct);
        foreach (var character in characters)
        {
            var source = character.SystemVersionId is { } id ? sourceVersions[id] : previous;
            if (source.TemplateId is not null && next.TemplateId is not null &&
                (source.TemplateId != next.TemplateId || source.RulesetVersion != next.RulesetVersion))
                return "Há fichas vinculadas a outra edição deste sistema. A atualização exige uma conversão de edição.";
            var values = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(character.FieldsJson) ?? [];
            var renames = Renames(source, next);
            var migrated = SheetSchemaMigration.Apply(values, renames, next.Fields);
            if (migrated.Error is not null) return migrated.Error;

            CharacterHistory.Capture(db, character, actor);
            if (migrated.Changed) character.FieldsJson = JsonSerializer.Serialize(migrated.Values);
            if (character.SystemVersionId is not null)
            {
                character.SystemVersion = revision;
                character.SystemVersionId = revision!.Id;
            }
            character.UpdatedAt = system.UpdatedAt;
        }
        return null;
    }

    private static Dictionary<string, string> Renames(SystemDefinition source, SystemDefinition destination)
    {
        var history = destination.History ?? [];
        var renames = new Dictionary<string, string>(StringComparer.Ordinal);
        var targets = destination.Fields.ToDictionary(field => field.Key, StringComparer.Ordinal);
        foreach (var field in source.Fields)
        {
            var key = field.Key;
            foreach (var step in history.Where(step => step.Revision >= source.Revision))
                if (step.FieldRenamesToNext?.TryGetValue(key, out var renamed) == true) key = renamed;
            if (key != field.Key && targets.TryGetValue(key, out var target) && target.Type == field.Type)
                renames[field.Key] = key;
        }
        return renames;
    }

    public static Dictionary<string, string> RestoreRenames(SystemDefinition current, SystemRevision target)
    {
        var restored = new SystemDefinition(current.Fields, null, History: current.History, Revision: current.Revision);
        var earlier = new SystemDefinition(target.Fields, null, Revision: target.Revision);
        var reverse = Renames(earlier, restored).GroupBy(pair => pair.Value, StringComparer.Ordinal);
        return reverse.Where(group => group.Count() == 1)
            .ToDictionary(group => group.Key, group => group.Single().Key, StringComparer.Ordinal);
    }
}
