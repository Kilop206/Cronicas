namespace Chronicles.Domain;

public sealed record WeaponModifications(string[]? Weapon = null, string[]? Ammunition = null);
public sealed record WeaponModification(string Id, string Label, int SpacesReduction = 0);

public static class ParanormalWeaponModifications
{
    // Livro de Regras v1.3, pp. 60–61, tabela 3.5.
    private static readonly WeaponModification Discreet = new("discreta", "Discreta", 1);
    private static readonly WeaponModification[] MeleeAndProjectile = [new("cruel", "Cruel"), new("perigosa", "Perigosa"), Discreet];
    private static readonly WeaponModification[] Firearms = [new("mira-laser", "Mira Laser"), Discreet];
    private static readonly WeaponModification LargeCalibre = new("calibre-grosso", "Calibre Grosso");
    private static readonly WeaponModification[] BulletModifications = [new("dum-dum", "Dum Dum"), new("explosiva", "Explosiva")];

    public static bool MaterialAllowed(ParanormalCampaignRules? rules) =>
        rules?.AllowedMaterials is not { Length: > 0 } materials || materials.Contains(ParanormalOriginCatalogue.Core);

    public static WeaponModification[] Options(ParanormalEquipmentEntry entry)
    {
        var weapon = entry.Weapon;
        if (weapon?.Style is "melee" or "projectile") return MeleeAndProjectile;
        if (weapon?.Style == "firearm")
            return weapon.Ammunition is "balas-curtas" or "balas-longas" or "cartuchos" ? [.. Firearms, LargeCalibre] : Firearms;
        return entry.Id is "balas-curtas" or "balas-longas" ? BulletModifications : [];
    }

    internal static WeaponModification[] Select(ParanormalEquipmentEntry? entry, string[]? requested)
    {
        if (requested is not { Length: > 0 }) return [];
        RuleState.Require(entry is not null, "Escolha uma referência de arma ou munição para aplicar modificações.");
        var options = Options(entry!);
        var matches = options.Where(option => requested.Contains(option.Id, StringComparer.Ordinal)).ToArray();
        RuleState.Require(matches.Length == requested.Length, "A arma ou munição não aceita estas modificações ou contém repetições.");
        RuleState.Require(entry!.Tier + matches.Length <= 4, "As modificações ultrapassam a categoria IV.");
        return matches;
    }

    internal static string WeaponDamage(string dice, WeaponModification[] modifications)
    {
        if (modifications.Any(item => item.Id == "calibre-grosso"))
        {
            var parts = dice.Split('d');
            dice = $"{int.Parse(parts[0], System.Globalization.CultureInfo.InvariantCulture) + 1}d{parts[1]}";
        }
        return modifications.Any(item => item.Id == "cruel") ? $"{dice}+2" : dice;
    }
}
