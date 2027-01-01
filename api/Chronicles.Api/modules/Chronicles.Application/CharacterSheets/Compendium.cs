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

    public static object Find(string? q, string? kind, string? source, int? page, string? keys)
    {
        var term = Fold(q?.Trim() ?? "");
        var current = Math.Clamp(page ?? 1, 1, 10000);
        var ids = keys?.Split('|', StringSplitOptions.RemoveEmptyEntries);
        var rows = Catalogue.Value.Where(e => (ids is not {Length: >0} || ids.Contains(e.Kind + ":" + e.Id)) && (string.IsNullOrEmpty(kind) || kind == e.Kind) &&
            (string.IsNullOrEmpty(source) || source == e.Source) && (Fold(e.Name + " " + e.Summary).Contains(term) || Fold(e.Name).Split(' ').Any(w => Near(w, term)))).ToArray();
        return new { Items = rows.Skip((current - 1) * 24).Take(24), Total = rows.Length, Page = current,
            Kinds = Catalogue.Value.Select(e => e.Kind).Distinct().Order(), Sources = Catalogue.Value.Select(e => e.Source).Distinct() };
    }
}
