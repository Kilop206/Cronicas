using System.Text.Json;
using System.Text.Json.Nodes;

namespace Chronicles.Domain;

public sealed record ParanormalEdition(string Name, string Description, SystemDefinition Definition)
{
    public const string Id = "ordem_paranormal@1.3/v8";
    private static readonly Lazy<ParanormalEdition> Edition = new(Read);
    public static ParanormalEdition Current => Edition.Value;

    private static ParanormalEdition Read()
    {
        using var source = typeof(ParanormalEdition).Assembly.GetManifestResourceStream("ordem-1.3-v8.json")
            ?? throw new InvalidOperationException("Base de Ordem ausente.");
        var edition = JsonSerializer.Deserialize<ParanormalEdition>(source, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        if (edition?.Definition is not { TemplateId: "ordem_paranormal", TemplateVersion: 8, RulesetVersion: "1.3" })
            throw new InvalidOperationException("Edição de Ordem incompatível.");
        return edition with { Definition = edition.Definition with { ManagedEdition = Id } };
    }

    // Ignore revision bookkeeping only. Layout, NPCs, effects and field order are part of the comparison.
    public static JsonNode Comparable(SystemDefinition system) => JsonSerializer.SerializeToNode(system with
    {
        Revision = 1, History = null, ManagedEdition = null,
        CustomEffects = system.CustomEffects is { Length: > 0 } ? system.CustomEffects : null,
        NpcTemplates = system.NpcTemplates ?? []
    })!;

    public bool Matches(string name, string description, JsonNode schema) =>
        Name == name && Description == description && JsonNode.DeepEquals(schema, Comparable(Definition));
}
