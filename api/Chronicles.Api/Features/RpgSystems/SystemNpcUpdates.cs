using System.Text.Json;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Chronicles.Domain;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Api;

internal static class SystemNpcUpdates
{
    internal static async Task<string?> Apply(AppDbContext db, RpgSystem system, SystemDefinition previous,
        SystemDefinition next, Guid actor, CancellationToken ct)
    {
        var before = (previous.NpcTemplates ?? []).ToDictionary(t => t.Id, StringComparer.Ordinal);
        var after = (next.NpcTemplates ?? []).ToDictionary(t => t.Id, StringComparer.Ordinal);
        var different = before.Keys.Union(after.Keys).Where(id => !JsonElement.DeepEquals(
            JsonSerializer.SerializeToElement(before.GetValueOrDefault(id)), JsonSerializer.SerializeToElement(after.GetValueOrDefault(id)))).ToArray();
        if (different.Length == 0) return null;
        var npcs = await db.Npcs.Where(n => n.TemplateSystemId == system.Id && different.Contains(n.TemplateId!))
            .OrderBy(n => n.Id).ToArrayAsync(ct);
        foreach (var npc in npcs)
        {
            NpcEndpoints.Capture(npc, actor);
            var prior = before.GetValueOrDefault(npc.TemplateId!);
            var updated = after.GetValueOrDefault(npc.TemplateId!);
            if (updated is null)
            {
                npc.TemplateId = null;
                npc.TemplateSystemId = null;
            }
            else if (prior is not null)
            {
                npc.Appearance = Text(npc.Appearance, prior.Appearance, updated.Appearance);
                npc.Personality = Text(npc.Personality, prior.Personality, updated.Personality);
                npc.Motivation = Text(npc.Motivation, prior.Motivation, updated.Motivation);
                npc.Relationships = Text(npc.Relationships, prior.Relationships, updated.Relationships);
                npc.Location = Text(npc.Location, prior.Location, updated.Location);
                if (npc.MaxHealth == (prior.MaxHealth ?? 10)) npc.MaxHealth = updated.MaxHealth ?? 10;
                npc.Health = Math.Min(npc.Health, npc.MaxHealth);
                var sheet = NpcTemplateChanges.Apply(ParanormalThreatSchema.Read(npc.SheetJson), prior.Sheet, updated.Sheet,
                    system.Id, npc.Health, npc.MaxHealth);
                if (sheet is not null && ParanormalThreatSchema.Validate(sheet) is { } error) return error;
                npc.SheetJson = sheet is null ? null : JsonSerializer.Serialize(sheet);
                await NpcEndpoints.SyncNpcParticipants(db, npc);
            }
            npc.Version++;
            npc.UpdatedAt = system.UpdatedAt;
        }
        return null;
    }

    private static string Text(string local, string? prior, string? updated)
        => local == (prior ?? "").Trim() ? (updated ?? "").Trim() : local;
}
