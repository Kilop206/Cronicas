using System.Globalization;
using System.Text;
using Chronicles.Domain;

namespace Chronicles.Application.CharacterSheets;

public static class Compendium
{
    private sealed record Reference(string Id, string Name, string Kind, string Source, int? Page, string Summary);
    private static readonly Lazy<Reference[]> Catalogue = new(() =>
    {
        var rules = new ParanormalCampaignRules { AllowedMaterials = [ParanormalOriginCatalogue.Core,
            ParanormalOriginCatalogue.Horror, ParanormalOriginCatalogue.Estudos], Options = ["estudos-todas", "estudos-rituais"] };
        var choices = ParanormalChoices.Available(rules);
        return ParanormalOriginCatalogue.Available(rules).Select(x => new Reference(x.Id, x.Label, "Origens", x.Material, null, ""))
            .Concat(choices.Paths.Select(x => new Reference(x.Id, x.Name, "Trilhas", x.Material, x.Page, x.ClassId)))
            .Concat(choices.Powers.Select(x => new Reference(x.Id, x.Name, x.Paranormal ? "Poderes paranormais" : "Poderes", x.Material, x.Page, x.Group + " " + x.Requirement)))
            .Concat(ParanormalEquipmentCatalogue.Available(rules).Select(x => new Reference(x.Id, x.Label, x.Weapon == null ? "Equipamentos" : "Armas",
                x.Material, x.Page, $"Categoria {x.Tier} · Espaços {x.Spaces.ToString(CultureInfo.GetCultureInfo("pt-BR"))}")))
            .Concat(ParanormalRitualCatalogue.Available(rules).Select(x => new Reference(x.Id, x.Name, "Rituais", x.Material, x.Page,
                string.Join(" · ", new[] { x.Element, $"{x.Circle}º círculo", $"{x.BaseEffort} PE", x.Execution, x.Range, x.Duration, x.Resistance }.Where(v => !string.IsNullOrWhiteSpace(v))))))
            .OrderBy(e => e.Name, StringComparer.Create(CultureInfo.GetCultureInfo("pt-BR"), true)).ToArray();
    });

    private static string Fold(string value) => string.Concat(value.Normalize(NormalizationForm.FormD)
        .Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)).ToLowerInvariant();

    private static bool Near(string word, string term)
    {
        if (term.Length < 5 || Math.Abs(term.Length - word.Length) > 1) return false;
        var i = 0;
        while (i < word.Length && i < term.Length && word[i] == term[i]) i++;
        if (i == word.Length || i == term.Length) return true;
        return word.Length == term.Length
            ? word.AsSpan(i + 1).SequenceEqual(term.AsSpan(i + 1)) ||
              i + 1 < word.Length && word[i] == term[i + 1] && word[i + 1] == term[i] &&
              word.AsSpan(i + 2).SequenceEqual(term.AsSpan(i + 2))
            : word.AsSpan(i + (word.Length > term.Length ? 1 : 0)).SequenceEqual(term.AsSpan(i + (term.Length > word.Length ? 1 : 0)));
    }

    // A definition is already authorized by the caller. Never cache a private catalogue across accounts.
    public static object ForEdition(Guid id, string name, SystemDefinition definition, string? q,
        string? kind, string? source, int? page, string? keys)
    {
        var entries = new List<Reference>();
        var origin = definition.RulesetVersion is { } rules ? $"{name} · {rules}" : name;
        foreach (var field in definition.Fields.Where(f => f.EditRole is not ("gm" or "master")))
        {
            var info = new List<string>();
            if (field.Min.HasValue) info.Add($"Mínimo {field.Min}");
            if (field.Max.HasValue) info.Add($"Máximo {field.Max}");
            if (field.Options is { Length: > 0 }) info.Add("Opções · " + string.Join(", ", field.Options));
            if (field.Columns is { Length: > 0 }) info.Add("Colunas · " + string.Join(", ", field.Columns.Select(c => c.Label)));
            if (!string.IsNullOrWhiteSpace(field.Formula)) info.Add("Cálculo · " + field.Formula);
            if (!string.IsNullOrWhiteSpace(field.RollExpression)) info.Add("Rolagem · " + field.RollExpression);
            if (info.Count == 0) info.Add("Campo da ficha · " + field.Section);
            entries.Add(new($"{id:N}/f/{field.Key}", field.Label, field.Section, origin, null, string.Join(" · ", info)));
        }
        foreach (var job in definition.CthulhuOccupations?.Occupations ?? [])
            entries.Add(new($"{id:N}/o/{job.Id}", job.Name, "Ocupações", origin, null,
                $"Pontos · {job.Points} · Crédito {job.CreditMin}–{job.CreditMax} · " + string.Join(", ", job.Slots.Select(s => s.Label))));
        return Filter(entries.OrderBy(e => e.Name, StringComparer.Create(CultureInfo.GetCultureInfo("pt-BR"), true)).ToArray(),
            q, kind, source, page, keys, scoped: true);
    }

    public static object Find(string? q, string? kind, string? source, int? page, string? keys) =>
        Filter(Catalogue.Value, q, kind, source, page, keys, scoped: false);

    private static object Filter(Reference[] references, string? q, string? kind, string? source, int? page, string? keys, bool scoped)
    {
        var term = Fold(q?.Trim() ?? "");
        var current = Math.Clamp(page ?? 1, 1, 10000);
        var ids = keys?.Split('|', StringSplitOptions.RemoveEmptyEntries);
        var rows = references.Where(e => (ids is not {Length: >0} || ids.Contains(scoped ? e.Id : e.Kind + ":" + e.Id)) && (string.IsNullOrEmpty(kind) || kind == e.Kind) &&
            (string.IsNullOrEmpty(source) || source == e.Source) && (Fold(e.Name + " " + e.Summary).Contains(term) || Fold(e.Name).Split(' ').Any(w => Near(w, term)))).ToArray();
        return new { Items = rows.Skip((current - 1) * 24).Take(24), Total = rows.Length, Page = current,
            Kinds = references.Select(e => e.Kind).Distinct().Order(), Sources = references.Select(e => e.Source).Distinct() };
    }
}
