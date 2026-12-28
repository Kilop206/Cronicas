using System.Text.Json;
using System.Text.Json.Nodes;

namespace Chronicles.Domain;

public static class NpcTemplateChanges
{
    public static ParanormalThreatSheet? Apply(ParanormalThreatSheet? local, ParanormalThreatSheet? before,
        ParanormalThreatSheet? after, Guid systemId, int health, int maximum)
    {
        if (after is null) return local;
        if (local is null)
            return before is null ? InitialSheet(after) with { SystemId = systemId } : null;
        if (before is null) return local;

        var original = JsonSerializer.SerializeToNode(InitialSheet(before));
        var incoming = JsonSerializer.SerializeToNode(InitialSheet(after));
        var current = JsonSerializer.SerializeToNode(local);
        var merged = Merge(current, original, incoming)!.Deserialize<ParanormalThreatSheet>()!;
        var state = new Dictionary<string, int>(local.State);
        var blocked = Math.Min(state.GetValueOrDefault("cura_impedida"), maximum - health);
        if (blocked > 0) state["cura_impedida"] = blocked;
        else state.Remove("cura_impedida");

        // These values belong to the ongoing scene. A template change does not replenish resources.
        var attacks = local.Attacks.ToDictionary(attack => attack.Id, StringComparer.Ordinal);
        var abilities = local.Abilities.ToDictionary(ability => ability.Id, StringComparer.Ordinal);
        return merged with
        {
            SystemId = local.SystemId ?? systemId,
            State = state,
            SensoryContext = local.SensoryContext,
            ManeuverLog = local.ManeuverLog,
            PresenceTargets = local.PresenceTargets,
            EnigmaSolved = local.EnigmaSolved,
            Effort = Math.Min(local.Effort, merged.MaxEffort),
            Attacks = merged.Attacks.Select(attack => attacks.TryGetValue(attack.Id, out var existing) &&
                existing.Ammunition >= 0 && attack.Ammunition >= 0
                ? attack with { Ammunition = Math.Min(existing.Ammunition, attack.Ammunition) }
                : attack).ToArray(),
            Abilities = merged.Abilities.Select(ability => abilities.TryGetValue(ability.Id, out var existing)
                ? ability with { RemainingUses = Math.Min(existing.RemainingUses, ability.MaximumUses) }
                : ability).ToArray()
        };
    }

    private static ParanormalThreatSheet InitialSheet(ParanormalThreatSheet template) => template with
    {
        SystemId = null, State = [], SensoryContext = new(), ManeuverLog = [], PresenceTargets = [],
        EnigmaSolved = false, Effort = template.MaxEffort,
        Abilities = template.Abilities.Select(ability => ability with { RemainingUses = ability.MaximumUses }).ToArray()
    };

    private static JsonNode? Merge(JsonNode? local, JsonNode? before, JsonNode? after)
    {
        if (JsonNode.DeepEquals(local, before)) return after?.DeepClone();
        if (JsonNode.DeepEquals(before, after)) return local?.DeepClone();
        if (local is JsonObject own && before is JsonObject original && after is JsonObject incoming)
        {
            var result = new JsonObject();
            foreach (var key in own.Select(pair => pair.Key).Union(incoming.Select(pair => pair.Key)))
                result[key] = Merge(own[key], original[key], incoming[key]);
            return result;
        }
        if (local is JsonArray localList && before is JsonArray beforeList && after is JsonArray afterList &&
            TryIndex(localList, out var currentItems) && TryIndex(beforeList, out var originalItems) &&
            TryIndex(afterList, out var incomingItems))
        {
            var result = new JsonArray();
            foreach (var id in incomingItems.Keys.Union(currentItems.Keys))
            {
                var item = Merge(currentItems.GetValueOrDefault(id), originalItems.GetValueOrDefault(id), incomingItems.GetValueOrDefault(id));
                if (item is not null) result.Add(item);
            }
            return result;
        }
        return local?.DeepClone();
    }

    private static bool TryIndex(JsonArray list, out Dictionary<string, JsonNode> items)
    {
        items = new(StringComparer.Ordinal);
        foreach (var node in list)
            if (node is not JsonObject entry || entry["Id"]?.GetValue<string>() is not { } id || !items.TryAdd(id, entry)) return false;
        return true;
    }
}
