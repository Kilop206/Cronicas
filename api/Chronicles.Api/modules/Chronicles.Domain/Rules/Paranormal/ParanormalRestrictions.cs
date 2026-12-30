using System.Globalization;
using System.Text;

namespace Chronicles.Domain;

public sealed record RestrictionEntry(string Id, string Name, string Source, string Group);

public static class ParanormalRestrictions
{
    private static readonly Lazy<RestrictionEntry[]> Entries = new(Build);
    private static RestrictionEntry[] Build()
    {
        var all = new ParanormalCampaignRules { AllowedMaterials = [], Options = ["estudos-todas"] };
        var choices = ParanormalChoices.Available(all);
        var items = ParanormalEquipmentCatalogue.Available(all);
        return [
            .. ParanormalIdentity.Available(all).Select(c => new RestrictionEntry(c.Value, c.Label,
                c.Value == ParanormalSurvivor.Id ? ParanormalOriginCatalogue.Horror : ParanormalOriginCatalogue.Core, "allowedClasses")),
            .. ParanormalOriginCatalogue.Available(all).Select(c => new RestrictionEntry(c.Id,c.Label,c.Material,"allowedOrigins")),
            .. choices.Paths.Select(c => new RestrictionEntry(c.Id,c.Name + " · " + c.ClassId,c.Material,"allowedPaths")),
            .. items.Select(c => new RestrictionEntry(c.Id,c.Label,c.Material,"allowedEquipment")),
            .. choices.Powers.Select(c => new RestrictionEntry(c.Id,c.Name,c.Material,"powers")),
            .. choices.Studies.Select(c => new RestrictionEntry(c.Id,c.Name + " · " + c.Kind,ParanormalOriginCatalogue.Estudos,"studies")),
            .. ParanormalRitualCatalogue.Available(all).Select(c => new RestrictionEntry(c.Id,c.Name,c.Material,"rituals")),
            .. EstudosEquipment.Curses.Select(c => new RestrictionEntry(c.Id,c.Name,ParanormalOriginCatalogue.Estudos,"curses")),
            .. items.SelectMany(c => c.ModificationOptions).DistinctBy(m => m.Id)
                .Select(m => new RestrictionEntry(m.Id,m.Label,ParanormalOriginCatalogue.Core,"modifications"))
        ];
    }

    private static string Normalize(string value) => string.Concat(value.Trim().ToLowerInvariant().Normalize(NormalizationForm.FormD)
        .Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark));

    public static RestrictionEntry[] Search(string group, string query, int page)
    {
        var text = Normalize(query);
        return Entries.Value.Where(c => group == "approvalRequired" ? c.Group != "allowedClasses" : c.Group == group)
            .Where(c => text.Length == 0 || Normalize(c.Name + " " + c.Id + " " + c.Source).Contains(text, StringComparison.Ordinal))
            .OrderBy(c => c.Name, StringComparer.Create(CultureInfo.GetCultureInfo("pt-BR"), true)).ThenBy(c => c.Id, StringComparer.Ordinal)
            .Skip((page - 1) * 20).Take(21).ToArray();
    }
}
