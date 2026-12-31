using System.Text.Json;

namespace Chronicles.Domain;

public sealed record ParanormalWeaponProfile(string Style, string Proficiency, string Grip, string Damage, string DamageType,
    int Margin = 20, int Multiplier = 2, string? Range = null, string? Ammunition = null, string? TwoHandedDamage = null,
    bool AddsStrength = false);

public static class ParanormalWeaponCatalogue
{
    // Livro de Regras v1.3, tabelas 3.3 e 3.4. Sobrevivendo ao Horror v1.3, tabela 1.4.
    private static readonly ParanormalEquipmentEntry[] Entries =
    [
        Core("faca", "Faca", 0, 1, 56, new("melee", "simple", "light", "1d4", "corte", 19, Range: "curto")),
        Core("martelo", "Martelo", 0, 1, 56, new("melee", "simple", "light", "1d6", "impacto")),
        Core("punhal", "Punhal", 0, 1, 56, new("melee", "simple", "light", "1d4", "perfuracao", Multiplier: 3)),
        Core("bastao", "Bastão", 0, 1, 56, new("melee", "simple", "one", "1d6", "impacto", TwoHandedDamage: "1d8")),
        Core("machete", "Machete", 0, 1, 56, new("melee", "simple", "one", "1d6", "corte", 19)),
        Core("lanca", "Lança", 0, 1, 56, new("melee", "simple", "one", "1d6", "perfuracao", Range: "curto")),
        Core("cajado", "Cajado", 0, 2, 56, new("melee", "simple", "two", "1d6", "impacto")),
        Core("arco", "Arco", 0, 2, 56, new("projectile", "simple", "two", "1d6", "perfuracao", 20, 3, "médio", "flechas")),
        Core("besta", "Besta", 0, 2, 56, new("projectile", "simple", "two", "1d8", "perfuracao", 19, 2, "médio", "flechas")),
        Core("pistola", "Pistola", 1, 1, 56, new("firearm", "simple", "light", "1d12", "balistico", 18, 2, "curto", "balas-curtas")),
        Core("revolver", "Revólver", 1, 1, 56, new("firearm", "simple", "light", "2d6", "balistico", 19, 3, "curto", "balas-curtas")),
        Core("fuzil-de-caca", "Fuzil de caça", 1, 2, 56, new("firearm", "simple", "two", "2d8", "balistico", 19, 3, "médio", "balas-longas")),
        Core("machadinha", "Machadinha", 0, 1, 56, new("melee", "tactical", "light", "1d6", "corte", 20, 3, "curto")),
        Core("nunchaku", "Nunchaku", 0, 1, 56, new("melee", "tactical", "light", "1d8", "impacto")),
        Core("corrente", "Corrente", 0, 1, 56, new("melee", "tactical", "one", "1d8", "impacto")),
        Core("espada", "Espada", 1, 1, 56, new("melee", "tactical", "one", "1d8", "corte", 19, TwoHandedDamage: "1d10")),
        Core("florete", "Florete", 1, 1, 56, new("melee", "tactical", "one", "1d6", "corte", 18)),
        Core("machado", "Machado", 1, 1, 56, new("melee", "tactical", "one", "1d8", "corte", Multiplier: 3)),
        Core("maca", "Maça", 1, 1, 56, new("melee", "tactical", "one", "2d4", "impacto")),
        Core("acha", "Acha", 1, 2, 57, new("melee", "tactical", "two", "1d12", "corte", Multiplier: 3)),
        Core("gadanho", "Gadanho", 1, 2, 57, new("melee", "tactical", "two", "2d4", "corte", Multiplier: 4)),
        Core("katana", "Katana", 1, 2, 57, new("melee", "tactical", "two", "1d10", "corte", 19)),
        Core("marreta", "Marreta", 1, 2, 57, new("melee", "tactical", "two", "3d4", "impacto")),
        Core("montante", "Montante", 1, 2, 57, new("melee", "tactical", "two", "2d6", "corte", 19)),
        Core("motosserra", "Motosserra", 1, 2, 57, new("melee", "tactical", "two", "3d6", "corte")),
        Core("arco-composto", "Arco composto", 1, 2, 57, new("projectile", "tactical", "two", "1d10", "perfuracao", 20, 3, "médio", "flechas", AddsStrength: true)),
        Core("balestra", "Balestra", 1, 2, 57, new("projectile", "tactical", "two", "1d12", "perfuracao", 19, 2, "médio", "flechas")),
        Core("submetralhadora", "Submetralhadora", 1, 1, 57, new("firearm", "tactical", "one", "2d6", "balistico", 19, 3, "curto", "balas-curtas")),
        Core("espingarda", "Espingarda", 1, 2, 57, new("firearm", "tactical", "two", "4d6", "balistico", 20, 3, "curto", "cartuchos")),
        Core("fuzil-de-assalto", "Fuzil de assalto", 2, 2, 57, new("firearm", "tactical", "two", "2d10", "balistico", 19, 3, "médio", "balas-longas")),
        Core("fuzil-de-precisao", "Fuzil de precisão", 3, 2, 57, new("firearm", "tactical", "two", "2d10", "balistico", 19, 3, "longo", "balas-longas")),
        Core("bazuca", "Bazuca", 3, 2, 57, new("firearm", "heavy", "two", "10d8", "impacto", 20, 2, "médio", "foguete")),
        Core("lanca-chamas", "Lança-chamas", 3, 2, 57, new("firearm", "heavy", "two", "6d6", "fogo", 20, 2, "curto", "combustivel")),
        Core("metralhadora", "Metralhadora", 2, 2, 57, new("firearm", "heavy", "two", "2d12", "balistico", 19, 3, "médio", "balas-longas")),
        Ammo("balas-curtas", "Balas curtas", 0, 2), Ammo("balas-longas", "Balas longas", 1, 1),
        Ammo("cartuchos", "Cartuchos", 1, 1), Ammo("combustivel", "Combustível", 1, 1),
        Ammo("flechas", "Flechas", 0, null, "missão"), Ammo("foguete", "Foguete", 1, null, "disparo"),
        Horror("pregador-pneumatico", "Pregador pneumático", 0, 1, new("projectile", "simple", "one", "1d4", "perfuracao", 20, 4, "curto")),
        Horror("estilingue", "Estilingue", 0, 1, new("projectile", "simple", "two", "1d4", "impacto", Range: "curto",
            Ammunition: "sh-bolinhas-estilingue", AddsStrength: true)),
        Horror("revolver-compacto", "Revólver compacto", 1, 1, new("firearm", "simple", "light", "2d4", "perfuracao", 19, 3, "curto", "balas-curtas")),
        Horror("baioneta", "Baioneta", 0, 1, new("melee", "tactical", "light", "1d4", "perfuracao", 19)),
        Horror("faca-tatica", "Faca tática", 1, 1, new("melee", "tactical", "light", "1d6", "corte", 19, Range: "curto")),
        Horror("gancho-de-carne", "Gancho de carne", 0, 1, new("melee", "tactical", "light", "1d4", "perfuracao", Multiplier: 4)),
        Horror("bastao-policial", "Bastão policial", 1, 1, new("melee", "tactical", "one", "1d6", "impacto", Range: "curto")),
        Horror("picareta", "Picareta", 0, 1, new("melee", "tactical", "one", "1d6", "perfuracao", Multiplier: 4)),
        Horror("shuriken", "Shuriken", 1, 0.5m, new("thrown", "tactical", "light", "1d4", "perfuracao", Range: "curto")),
        Horror("pistola-pesada", "Pistola pesada", 1, 1, new("firearm", "tactical", "one", "2d8", "balistico", 18, 2, "curto", "balas-curtas")),
        Horror("espingarda-cano-duplo", "Espingarda de cano duplo", 2, 2, new("firearm", "tactical", "two", "4d6", "balistico", 20, 3, "curto", "cartuchos")),
        new("sh-bolinhas-estilingue", "Bolinhas para estilingue", ParanormalOriginCatalogue.Horror, 37, 0, 1, AmmoUse: "1 missão")
    ];

    public static IEnumerable<ParanormalEquipmentEntry> Equipment => Entries;
    public static bool RequiresMaster(ParanormalCampaignRules? rules, string? reference, WeaponModifications? modifications)
    {
        if (rules?.ApprovalRequired is not { Length: > 0 } approvals) return false;
        var entry = Entries.FirstOrDefault(item => item.Id == reference);
        return entry is not null && (approvals.Contains(entry.Id) || approvals.Contains(entry.Material) ||
            (modifications is not null && (modifications.Weapon ?? []).Concat(modifications.Ammunition ?? [])
                .Any(id => approvals.Contains(id) || approvals.Contains(ParanormalOriginCatalogue.Core))));
    }

    public static bool CanAdd(SystemDefinition system)
    {
        var columns = system.Fields.FirstOrDefault(field => field.Key == WeaponActions.FieldKey)?.Columns;
        return columns?.Any(column => column.Key == "nome" && column.Type == "text") == true &&
            columns.Any(column => column.Key == "base" && column.Type == "text") &&
            columns.Any(column => column.Key == "dano" && column.Type == "text") &&
            columns.Any(column => column.Key == "margem" && column.Type == "number") &&
            columns.Any(column => column.Key == "multiplicador" && column.Type == "number");
    }

    public static string Add(SystemDefinition system, RuleState state, string? reference, string? mode, WeaponModifications? modifications)
    {
        var input = state.Fields.GetValueOrDefault(WeaponActions.FieldKey);
        var rows = input.ValueKind == JsonValueKind.Array ? input.EnumerateArray().ToList() : [];
        RuleState.Require(rows.Count < 30, "O modelo comporta até 30 ataques.");
        var row = CreateRow(system, state, reference, mode, modifications, out var message);
        rows.Add(row);
        state.Fields[WeaponActions.FieldKey] = JsonSerializer.SerializeToElement(rows);
        return message;
    }

    internal static JsonElement CreateRow(SystemDefinition system, RuleState state, string? reference, string? mode,
        WeaponModifications? modifications, out string message)
    {
        var entry = Entries.FirstOrDefault(item => item.Id == reference);
        RuleState.Require(entry?.Weapon is not null && ParanormalEquipmentCatalogue.Available(state.CampaignRules).Any(item => item.Id == reference),
            "Selecione uma arma permitida pelos materiais da campanha.");
        var weapon = entry!.Weapon!;
        var thrown = mode == "thrown";
        var twoHands = mode == "two-handed";
        RuleState.Require(mode is null or "standard" || thrown && weapon.Style == "melee" && weapon.Range is not null ||
            twoHands && weapon.TwoHandedDamage is not null, "A empunhadura ou modo de ataque não é oferecido por esta arma.");
        var melee = weapon.Style == "melee" && !thrown;
        var baseKey = melee ? "per_luta" : "per_pontaria";
        RuleState.Require(system.Fields.Any(field => field.Key == baseKey && field.RollExpression is not null),
            "A ficha precisa da perícia de ataque correspondente.");
        var name = entry.Label + (thrown ? " (arremesso)" : twoHands ? " (duas mãos)" : "");
        var weaponMods = ParanormalWeaponModifications.Select(entry, modifications?.Weapon);
        var ammunition = ParanormalEquipmentCatalogue.Find(weapon.Ammunition);
        var ammoMods = ParanormalWeaponModifications.Select(ammunition, modifications?.Ammunition);
        if (weaponMods.Length + ammoMods.Length > 0)
            RuleState.Require(ParanormalWeaponModifications.MaterialAllowed(state.CampaignRules),
                "As modificações exigem o Livro de Regras na campanha.");
        var damage = ParanormalWeaponModifications.WeaponDamage(twoHands ? weapon.TwoHandedDamage! : weapon.Damage, weaponMods);
        if (melee || thrown || weapon.Style == "thrown" || weapon.AddsStrength) damage += "+{forca}";
        var upgrades = weaponMods.Concat(ammoMods).Select(item => item.Label).ToArray();
        if (upgrades.Length > 0) name += $" · {string.Join(", ", upgrades)}";
        var margin = weapon.Margin - (weaponMods.Any(item => item.Id is "perigosa" or "mira-laser") ? 2 : 0);
        var multiplier = weapon.Multiplier + (ammoMods.Any(item => item.Id == "dum-dum") ? 1 : 0);
        var values = new Dictionary<string, object> { ["nome"] = name, ["base"] = baseKey, ["dano"] = damage,
            ["margem"] = margin, ["multiplicador"] = multiplier };
        var columns = system.Fields.Single(field => field.Key == WeaponActions.FieldKey).Columns!;
        if (ammoMods.Any(item => item.Id == "explosiva"))
        {
            RuleState.Require(columns.Any(column => column.Key == "dano_extra" && column.Type == "text"), "A munição explosiva exige a coluna Dano extra na ficha.");
            values["dano_extra"] = "2d6";
        }
        if (columns.Any(column => column.Key == "municao" && column.Type == "number"))
            values["municao"] = -1;
        message = $"Ataque registrado: {name}." + (weaponMods.Any(item => item.Id == "calibre-grosso") ? " Use munição de calibre grosso." : "");
        return JsonSerializer.SerializeToElement(values);
    }

    private static ParanormalEquipmentEntry Core(string id, string name, int tier, decimal spaces, int page, ParanormalWeaponProfile profile) =>
        new(id, name, ParanormalOriginCatalogue.Core, page, tier, spaces, Weapon: profile);
    private static ParanormalEquipmentEntry Horror(string id, string name, int tier, decimal spaces, ParanormalWeaponProfile profile) =>
        new($"sh-{id}", name, ParanormalOriginCatalogue.Horror, 38, tier, spaces, Weapon: profile);
    private static ParanormalEquipmentEntry Ammo(string id, string name, int tier, int? scenes, string? unit = null) =>
        new(id, name, ParanormalOriginCatalogue.Core, 59, tier, 1, AmmoUse: scenes is { } count ? $"{count} {(count == 1 ? "cena" : "cenas")}" : $"1 {unit}");
}
