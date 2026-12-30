using System.Text.Json;

namespace Chronicles.Domain;

public sealed record RitualSecondary(string Formula, string Kind, string Label);
public sealed record RitualVariant(int ExtraEffort, int MinimumCircle = 0, bool Affinity = false, string? Formula = null,
    RitualSecondary? Secondary = null);
public sealed record RitualDefinition(string Id, string Name, string Material, int Page, string Element, int Circle,
    string? Execution = null, string? Range = null, string? Duration = null, string? Resistance = null,
    RitualVariant? Discente = null, RitualVariant? Verdadeiro = null, string? RequiredPath = null,
    string? Formula = null, string? FormulaKind = null, string? Target = null, string? Area = null, string? Effect = null,
    RitualSecondary? Secondary = null)
{
    public int BaseEffort => Circle switch { 1 => 1, 2 => 3, 3 => 6, 4 => 10, _ => throw new InvalidOperationException("Círculo inválido.") };
}

public static class ParanormalRitualCatalogue
{
    private static readonly IReadOnlyDictionary<string, RitualDefinition> Entries = Load();

    public static RitualDefinition? Get(string? id) => id is null ? null : Entries.GetValueOrDefault(id);

    public static bool Available(RitualDefinition ritual, ParanormalCampaignRules? campaign) =>
        (campaign?.AllowedMaterials is not { Length: > 0 } materials || materials.Contains(ritual.Material)) &&
        (ritual.Material != ParanormalOriginCatalogue.Estudos || campaign is null || campaign.Has("estudos-rituais"));

    public static RitualDefinition[] Available(ParanormalCampaignRules? campaign) =>
        Entries.Values.Where(ritual => Available(ritual, campaign)).ToArray();

    private static Dictionary<string, RitualDefinition> Load()
    {
        using var stream = typeof(ParanormalRitualCatalogue).Assembly.GetManifestResourceNames()
            .Where(name => name.EndsWith(".Paranormal.ritual-catalogue.json", StringComparison.Ordinal))
            .Select(name => typeof(ParanormalRitualCatalogue).Assembly.GetManifestResourceStream(name)).Single()
            ?? throw new InvalidOperationException("Catálogo de rituais indisponível.");
        var rituals = JsonSerializer.Deserialize<RitualDefinition[]>(stream, new JsonSerializerOptions(JsonSerializerDefaults.Web))
            ?? throw new InvalidOperationException("Catálogo de rituais inválido.");
        return rituals.ToDictionary(ritual => ritual.Id, StringComparer.Ordinal);
    }
}
