using System.Text.Json;

namespace Chronicles.Domain;

public static class ParanormalIdentity
{
    public static readonly RuleChoice[] Classes = [new("combatente", "Combatente"),
        new("especialista", "Especialista"), new("ocultista", "Ocultista")];

    public static RuleChoice[] Available(ParanormalCampaignRules? rules) =>
        (ParanormalSurvivor.Available(rules) ? Classes.Append(new(ParanormalSurvivor.Id, "Sobrevivente")) : Classes.AsEnumerable())
            .Where(c => rules?.AllowedClasses is not { Length: > 0 } ids || ids.Contains(c.Value)).ToArray();

    private static string Text(Dictionary<string, JsonElement>? values, string key) =>
        values?.TryGetValue(key, out var value) == true && value.ValueKind == JsonValueKind.String ? value.GetString()!.Trim() : "";

    private static string Resolve(string name) =>
        Classes.FirstOrDefault(c => string.Equals(name, c.Value, StringComparison.OrdinalIgnoreCase))?.Value ?? "";

    // Legacy sheets may only have a display name. Keep existing mechanical choices until explicitly reconciled.
    public static string Class(RuleState state) => ParanormalSurvivor.Stage(state) > 0 ? ParanormalSurvivor.Id : state.Text("classe_regra") is { Length: > 0 } id ? id : Resolve(state.Text("classe").Trim());

    public static string? Synchronize(SystemDefinition? system, Dictionary<string, JsonElement> values,
        Dictionary<string, JsonElement>? previous, ParanormalCampaignRules? rules)
    {
        if (system?.TemplateId != "ordem_paranormal" || system.RulesetVersion != "1.3" ||
            !system.Fields.Any(f => f.Key == "classe_regra" && f.Type == "select")) return null;
        var id = Text(values, "classe_regra");
        var name = Text(values, "classe");
        var changed = name != Text(previous, "classe");
        var mechanicalChanged = id != Text(previous, "classe_regra");
        if (previous is not null && !changed && !mechanicalChanged) return null;
        if (changed && mechanicalChanged && name.Length > 0 && Resolve(name) != id)
            return "A classe do agente diverge da classe de regras. Selecione uma única classe.";
        if (changed && !mechanicalChanged) id = Resolve(name);
        if (rules?.AllowedClasses is { Length: > 0 } allowed && !allowed.Contains(id))
            return "Selecione uma classe permitida pela campanha.";
        if (previous is not null)
        {
            var prior = new RuleState(new CharacterSheetState("", null, null, 0, 0, 0, 0, 0, 0, previous));
            if (Class(prior) != id && ParanormalTraining.Registered(prior))
                return "A classe está vinculada ao treinamento registrado.";
        }
        if (id.Length > 0)
        {
            values["classe_regra"] = JsonSerializer.SerializeToElement(id);
            if (system.Fields.Any(f => f.Key == "classe" && f.Type == "text") && Classes.FirstOrDefault(c => c.Value == id) is { } selected)
                values["classe"] = JsonSerializer.SerializeToElement(selected.Label);
        }
        else if (changed) values.Remove("classe_regra");
        else if (mechanicalChanged && Resolve(name) != "") values.Remove("classe");
        return null;
    }
}
