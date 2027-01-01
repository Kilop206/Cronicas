using System.Text.Json;

namespace Chronicles.Domain;

// TemplateId is the global family. Every published edition has its own permanent foreign key.
// New releases append a new set of ids without changing ReleaseOne or its resources.
public sealed record CatalogEdition(Guid Id, string Name, string Description, SystemDefinition Definition);

public static class SystemCatalog
{
    public static readonly Guid Ordem = new("f5b933e1-d806-4e24-99be-90e8179af001");
    public static readonly IReadOnlyList<CatalogEdition> ReleaseOne = ReadFirstRelease();
    public static readonly Guid[] Ids = ReleaseOne.Select(s => s.Id).ToArray();

    private static CatalogEdition[] ReadFirstRelease()
    {
        using var stream = typeof(SystemCatalog).Assembly.GetManifestResourceStream("catalog-v1.json")
            ?? throw new InvalidOperationException("Catálogo de sistemas indisponível.");
        var others = JsonSerializer.Deserialize<CatalogEdition[]>(stream, new JsonSerializerOptions(JsonSerializerDefaults.Web))!;
        var order = ParanormalEdition.Current;
        return [new(Ordem, order.Name, order.Description, order.Definition), ..others.Select(item =>
        {
            var d = item.Definition;
            if (string.IsNullOrWhiteSpace(d.TemplateId) || string.IsNullOrWhiteSpace(d.RulesetVersion) ||
                d.TemplateVersion < 1 || d.Fields.Length == 0 || SystemDefinition.ValidateLayout(d.Layout, d.Fields) is not null)
                throw new InvalidOperationException("Edição inválida no catálogo.");
            return item with { Definition = d with { ManagedEdition = $"{d.TemplateId}@{d.RulesetVersion}/v{d.TemplateVersion}" } };
        })];
    }
}
