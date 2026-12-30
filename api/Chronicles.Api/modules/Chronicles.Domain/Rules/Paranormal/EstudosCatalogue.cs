using System.Text.Json;

namespace Chronicles.Domain;

// EO, revision 2026-12-27. Item load is a body limit, not an inventory weight.
public sealed record StudyReference(string Id, string Module, string Kind, string Name, Dictionary<string, JsonElement> Stats)
{
    public int? Limit => Kind switch { "Enxerto" => 5, "Parasita" => 4, "Simbionte" => 3, _ => Health };
    public string Counter => Kind switch
    {
        "Enxerto" => "Rejeição", "Parasita" => "Estágio de infestação", "Simbionte" => "Conflito",
        _ => Health is null ? "Marcador manual" : "PV"
    };
    public bool MasterOnly => Kind == "Mutação";
    public int? OverloadDifficulty => Kind == "Implante" ? 15 + 5 * Stats["Carga"].GetInt32() : null;
    public int? Health => Stats.TryGetValue("PV", out var value) ? value.GetInt32() : null;
}
public sealed record StudyRecord(StudyReference Entry, int Amount)
{
    public string? Status => Entry.Kind == "Enxerto" ? Amount switch
    {
        0 => "Integrado", 1 => "Irritado", 2 => "Instável", 3 => "Rejeitado", 4 => "Inoperante", 5 => "Colapso", _ => null
    } : null;
}
public sealed record StudyLimits(int? Load, int? Instability, int Limit, int? Difficulty);

public static class EstudosCatalogue
{
    private const string Prefix = "op_eo_";
    private static readonly IReadOnlyDictionary<string, StudyReference> Entries = Load();
    private static Dictionary<string, StudyReference> Load()
    {
        var assembly = typeof(EstudosCatalogue).Assembly;
        var name = assembly.GetManifestResourceNames().Single(n => n.EndsWith(".estudos-catalogue.json", StringComparison.Ordinal));
        using var stream = assembly.GetManifestResourceStream(name)!;
        return JsonSerializer.Deserialize<StudyReference[]>(stream, JsonSerializerOptions.Web)!.ToDictionary(e => e.Id);
    }

    public static bool Reserved(string key) => key.StartsWith(Prefix, StringComparison.Ordinal);
    public static bool Enabled(ParanormalCampaignRules? rules, string module) => rules?.Has(module) == true &&
        (rules.AllowedMaterials.Length == 0 || rules.AllowedMaterials.Contains(ParanormalOriginCatalogue.Estudos));
    public static StudyReference[] Available(ParanormalCampaignRules? rules) =>
        Entries.Values.Where(e => Enabled(rules, e.Module)).ToArray();

    public static StudyRecord[] Read(RuleState state) => state.State.Where(pair => Reserved(pair.Key))
        .Select(pair => Entries.TryGetValue(pair.Key[Prefix.Length..], out var entry) && Enabled(state.CampaignRules, entry.Module)
            ? new StudyRecord(entry, pair.Value - 1) : null).OfType<StudyRecord>().ToArray();

    public static bool RequiresMaster(ParanormalCampaignRules? rules, string? id) =>
        id is not null && Entries.TryGetValue(id, out var entry) && (entry.MasterOnly ||
            rules?.ApprovalRequired.Any(key => key == id || key == entry.Module || key == ParanormalOriginCatalogue.Estudos) == true);

    // EO, Carga corporal and Instabilidade. These are distinct budgets with the same Vigor reference.
    public static StudyLimits? Limits(RuleState state)
    {
        var items = Read(state);
        var implants = items.Where(r => r.Entry.Kind is "Implante" or "Enxerto" or "Prótese").ToArray();
        var mutations = items.Where(r => r.Entry.Kind == "Mutação").ToArray();
        if (implants.Length == 0 && mutations.Length == 0) return null;
        // A legacy sheet without an allocation cannot distinguish permanent Vigor from a temporary adjustment.
        if (ParanormalAttributes.Read(state, 0).Initial is null) return null;
        var limit = Math.Max(1, 3 + ParanormalAttributes.Permanent(state, "vigor"));
        var instability = mutations.Sum(r => r.Entry.Stats["Grau"].GetInt32());
        return new(implants.Length == 0 ? null : implants.Sum(r => r.Entry.Stats["Carga"].GetInt32()),
            mutations.Length == 0 ? null : instability, limit,
            instability > limit ? Math.Min(40, 15 + 5 * (instability - limit)) : null);
    }

    public static void Add(RuleState state, string? id)
    {
        if (id is null || !Entries.TryGetValue(id, out var entry)) throw new ArgumentException("Referência de Estudos inválida.");
        Record(state, new("study-mark", entry.Health ?? 0, id));
    }

    public static string Record(RuleState state, RuleCommand command)
    {
        if (command.Option is null || !Entries.TryGetValue(command.Option, out var entry) || !Enabled(state.CampaignRules, entry.Module))
            throw new ArgumentException("Registro de Estudos indisponível nesta campanha.");
        var key = Prefix + entry.Id;
        if (command.Action == "study-remove")
        {
            RuleState.Require(state.Get(key) > 0, "O registro não está na ficha.");
            state.Set(key, 0);
            return $"{entry.Name} removido.";
        }
        RuleState.Require(command.Amount is >= 0 and <= 9999 && (entry.Limit is null || command.Amount <= entry.Limit),
            $"Confira o limite de {entry.Counter} para {entry.Name}.");
        if (entry.Kind == "Simbionte")
            RuleState.Require(Read(state).All(r => r.Entry.Kind != entry.Kind || r.Entry.Id == entry.Id),
                "Somente um simbionte pode estar vinculado.");
        state.Set(key, command.Amount + 1);
        return $"{entry.Name} registrado.";
    }
}
