namespace Chronicles.Domain;

public sealed record ParanormalItemProfile(decimal Spaces, int? Tier, bool Carried = true, bool Requisitioned = false,
    string? Reference = null, string[]? Modifications = null)
{
    public string? Validate()
    {
        if (Spaces is < 0 or > 9999.99m || decimal.Round(Spaces, 2) != Spaces)
            return "Informe espaços de 0 a 9.999,99, com até duas casas decimais.";
        if (Tier is < 0 or > 4 || Requisitioned && Tier is null)
            return "Informe uma categoria efetiva de 0 a IV para itens requisitados.";
        if (Reference is not null && !ParanormalEquipmentCatalogue.Exists(Reference))
            return "A referência do equipamento é inválida.";
        if (Modifications is { Length: > 0 })
        {
            var entry = ParanormalEquipmentCatalogue.Find(Reference);
            try
            {
                var selection = ParanormalWeaponModifications.Select(entry, Modifications);
                if (Tier != entry!.Tier + selection.Length || Spaces != entry.Spaces - selection.Sum(item => item.SpacesReduction))
                    return "Categoria e espaços do equipamento devem refletir as modificações escolhidas.";
            }
            catch (ArgumentException error) { return error.Message; }
        }
        return null;
    }
}

public sealed record ParanormalInventoryTotals(decimal Spaces = 0, int Unclassified = 0,
    int TierOne = 0, int TierTwo = 0, int TierThree = 0, int TierFour = 0, int MilitaryBackpacks = 0)
{
    public ParanormalInventoryTotals Add(int quantity, ParanormalItemProfile? profile)
    {
        if (profile is null) return this with { Unclassified = Unclassified + 1 };
        var carriedBackpack = profile.Carried && profile.Reference == ParanormalEquipmentCatalogue.MilitaryBackpack;
        var next = profile.Carried
            ? this with { Spaces = Spaces + quantity * profile.Spaces, MilitaryBackpacks = MilitaryBackpacks + (carriedBackpack ? quantity : 0) }
            : this;
        if (!profile.Requisitioned) return next;
        return profile.Tier switch
        {
            1 => next with { TierOne = next.TierOne + quantity },
            2 => next with { TierTwo = next.TierTwo + quantity },
            3 => next with { TierThree = next.TierThree + quantity },
            4 => next with { TierFour = next.TierFour + quantity },
            _ => next
        };
    }
}

public sealed record ParanormalRank(string Id, string Name, int Prestige, string Credit, int[] Limits);
public sealed record ParanormalInventoryView(decimal Spaces, int Unclassified, decimal Capacity, decimal Maximum, bool Overloaded,
    bool OverMaximum, ParanormalRank Rank, int[] Requisitioned, ParanormalEquipmentEntry[] Catalogue);

public static class ParanormalInventory
{
    public const string RankKey = "op_patente_inventario";
    // Livro de Regras, pp. 52–53. Quotas represent requisitioned gear, separately from physical load.
    private static readonly ParanormalRank[] Ranks =
    [
        new("recruta", "Recruta", 0, "Baixo", [2, 0, 0, 0]),
        new("operador", "Operador", 20, "Médio", [3, 1, 0, 0]),
        new("agente-especial", "Agente especial", 50, "Médio", [3, 2, 1, 0]),
        new("oficial-de-operacoes", "Oficial de operações", 100, "Alto", [3, 3, 2, 1]),
        new("agente-de-elite", "Agente de elite", 200, "Ilimitado", [3, 3, 3, 2])
    ];
    public static RuleChoice[] RankOptions => Ranks.Select(rank => new RuleChoice(rank.Id, rank.Name)).ToArray();
    public static bool ValidRank(string id) => Ranks.Any(rank => rank.Id == id);
    public static string RankName(string id) => Ranks.FirstOrDefault(rank => rank.Id == id)?.Name ?? "";
    public static bool ValidRecordedRank(int value) => value >= 0 && value <= Ranks.Length;

    public static decimal Capacity(RuleState state, ParanormalInventoryTotals? totals = null) =>
        (state.N("forca") <= 0 ? 2 : state.N("forca") * 5) + state.Get("carga_bonus") + (totals?.MilitaryBackpacks > 0 ? 2 : 0) +
        (state.CampaignRules?.Has("estudos-origens") == true && state.Get(ParanormalOriginCatalogue.EstivadorKey) == 1 ? 2 : 0);

    private static ParanormalRank Rank(RuleState state)
    {
        var index = state.Get(RankKey) - 1;
        if (index >= 0 && index < Ranks.Length) return Ranks[index];
        var legacy = state.Text("patente");
        return Ranks.FirstOrDefault(rank => rank.Id == legacy || string.Equals(rank.Name, legacy, StringComparison.OrdinalIgnoreCase))
            ?? Ranks.FirstOrDefault(rank => rank.Id == state.CampaignRules?.InitialRank) ?? Ranks[0];
    }

    public static ParanormalInventoryView Read(RuleState state, ParanormalInventoryTotals totals)
    {
        var capacity = Capacity(state, totals);
        return new(totals.Spaces, totals.Unclassified, capacity, capacity * 2, totals.Spaces > capacity,
            totals.Spaces > capacity * 2, Rank(state), [totals.TierOne, totals.TierTwo, totals.TierThree, totals.TierFour],
            ParanormalEquipmentCatalogue.Available(state.CampaignRules));
    }

    public static string ChooseRank(RuleState state, string? rank)
    {
        var index = Array.FindIndex(Ranks, item => item.Id == rank);
        RuleState.Require(index >= 0, "Selecione uma patente válida.");
        state.Set(RankKey, index + 1);
        return $"Patente registrada: {Ranks[index].Name}.";
    }
}
