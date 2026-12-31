namespace Chronicles.Domain;

public sealed record ParanormalItemProfile(decimal Spaces, int? Tier, bool Carried = true, bool Requisitioned = false,
    string? Reference = null, string[]? Modifications = null, string[]? Curses = null, bool? Equipped = null)
{
    public string? ValidateSelection(ParanormalItemProfile? previous, ParanormalCampaignRules? rules, bool master)
    {
        if (Reference is { } reference && reference != previous?.Reference &&
            !ParanormalEquipmentCatalogue.Available(rules).Any(entry => entry.Id == reference))
            return "A referência pertence a um material indisponível nesta campanha.";
        if (!master && rules?.ApprovalRequired is { Length: > 0 } approvals)
        {
            var changed = Reference != previous?.Reference;
            if (changed && ParanormalEquipmentCatalogue.Find(Reference) is { } item &&
                (approvals.Contains(item.Material) || approvals.Contains(item.Id)))
                return "O mestre precisa confirmar este equipamento.";
            if (Modifications?.Any(id => (changed || previous?.Modifications?.Contains(id) != true) &&
                (approvals.Contains(id) || approvals.Contains(ParanormalOriginCatalogue.Core))) == true)
                return "O mestre precisa confirmar esta modificação.";
        }
        if (Modifications is { Length: > 0 } modifications && !ParanormalWeaponModifications.MaterialAllowed(rules) &&
            (Reference != previous?.Reference || !modifications.SequenceEqual(previous?.Modifications ?? [])))
            return "As modificações exigem o Livro de Regras na campanha.";
        if (Curses is { Length: > 0 } curses &&
            (Reference != previous?.Reference || !curses.SequenceEqual(previous?.Curses ?? [])))
        {
            if (!EstudosCatalogue.Enabled(rules, EstudosEquipment.CursesOption))
                return "A campanha não permite maldições de Estudos.";
            if (!master && rules!.ApprovalRequired.Any(key =>
                key == ParanormalOriginCatalogue.Estudos || curses.Contains(key))) return "O mestre precisa confirmar esta maldição.";
        }
        return null;
    }

    public string? Validate()
    {
        if (Spaces is < 0 or > 9999.99m || decimal.Round(Spaces, 2) != Spaces)
            return "Informe espaços de 0 a 9.999,99, com até duas casas decimais.";
        if (Tier is < 0 or > 4 || Requisitioned && Tier is null)
            return "Informe uma categoria efetiva de 0 a IV para itens requisitados.";
        if (Reference is not null && !ParanormalEquipmentCatalogue.Exists(Reference))
            return "A referência do equipamento é inválida.";
        if (Equipped == true && (!Carried || Reference is not ("protecao-leve" or "protecao-pesada" or "escudo") &&
            ParanormalEquipmentCatalogue.Find(Reference)?.Weapon is null))
            return "Equipe apenas armas, proteções e escudos carregados.";
        if (Modifications is { Length: > 0 } || Curses is { Length: > 0 })
        {
            var entry = ParanormalEquipmentCatalogue.Find(Reference);
            try
            {
                var selection = ParanormalWeaponModifications.Select(entry, Modifications);
                var increase = EstudosEquipment.CategoryIncrease(entry, Curses);
                if (Tier != entry!.Tier + selection.Length + increase || Spaces != entry.Spaces - selection.Sum(item => item.SpacesReduction))
                    return "Categoria e espaços do equipamento devem refletir as modificações escolhidas.";
            }
            catch (ArgumentException error) { return error.Message; }
        }
        return null;
    }
}

public sealed record EquippedWeapon(Guid Id, int Version, string Name, string Reference, string[]? Modifications)
{
    public string Option => $"item:{Id:N}:{Version}";
}

public sealed record ParanormalInventoryTotals(decimal Spaces = 0, int Unclassified = 0,
    int TierOne = 0, int TierTwo = 0, int TierThree = 0, int TierFour = 0, int MilitaryBackpacks = 0, int Armor = 0, int Shield = 0, EquippedWeapon[]? Equipped = null)
{
    public static bool SameSnapshot(ParanormalInventoryTotals? first, ParanormalInventoryTotals? second)
    {
        if (first is null || second is null) return first is null && second is null;
        return first with { Equipped = null } == second with { Equipped = null } &&
            (first.Equipped ?? []).Select(w => w.Option).SequenceEqual((second.Equipped ?? []).Select(w => w.Option));
    }

    public ParanormalInventoryTotals Add(int quantity, ParanormalItemProfile? profile)
    {
        if (profile is null) return this with { Unclassified = Unclassified + 1 };
        var carriedBackpack = profile.Carried && profile.Reference == ParanormalEquipmentCatalogue.MilitaryBackpack;
        var next = profile.Carried
            ? this with { Spaces = Spaces + quantity * profile.Spaces, MilitaryBackpacks = MilitaryBackpacks + (carriedBackpack ? quantity : 0) }
            : this;
        if (profile is { Equipped: true, Carried: true })
            next = profile.Reference switch
            {
                "protecao-leve" => next with { Armor = Math.Max(next.Armor,5) },
                "protecao-pesada" => next with { Armor = 10 },
                "escudo" => next with { Shield = 2 },
                _ => next
            };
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
    bool OverMaximum, ParanormalRank Rank, int[] Requisitioned, ParanormalEquipmentEntry[] Catalogue, int DefenseBonus = 0, RuleChoice[]? Equipped = null);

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

    private static ParanormalRank EffectiveRank(RuleState state) => ParanormalSurvivor.Stage(state) > 0
        ? new ParanormalRank("sobrevivente", "Sem patente", 0, "—", [1,0,0,0]) : Rank(state);

    private static int[] Counts(ParanormalInventoryTotals totals) =>
        [totals.TierOne, totals.TierTwo, totals.TierThree, totals.TierFour];

    public static string? ValidateChange(RuleState state, bool master, ParanormalInventoryTotals before, ParanormalInventoryTotals after)
    {
        if (!master && state.CampaignRules?.RequireRequisitionApproval == true)
        {
            var rank = EffectiveRank(state);
            var old = Counts(before);
            var current = Counts(after);
            for (var i = 0; i < rank.Limits.Length; i++)
                if (current[i] > old[i] && current[i] > rank.Limits[i])
                    return $"Categoria {i+1} · {rank.Name} permite {rank.Limits[i]} requisições. Peça ao mestre para registrar o excedente.";
        }
        var maximum = Capacity(state, after) * 2;
        if (after.Spaces > maximum && after.Spaces - maximum > before.Spaces - Capacity(state, before) * 2 &&
            !(master && state.CampaignRules?.AllowMasterOverload == true))
            return $"O item excederia o máximo de {maximum:0.##} espaços carregados. Guarde algum equipamento antes de continuar.";
        return null;
    }

    public static ParanormalInventoryView Read(RuleState state, ParanormalInventoryTotals totals)
    {
        var capacity = Capacity(state, totals);
        return new(totals.Spaces, totals.Unclassified, capacity, capacity * 2, totals.Spaces > capacity,
            totals.Spaces > capacity * 2, EffectiveRank(state), Counts(totals),
            ParanormalEquipmentCatalogue.Available(state.CampaignRules), totals.Armor + totals.Shield);
    }

    public static string ChooseRank(RuleState state, string? rank)
    {
        var index = Array.FindIndex(Ranks, item => item.Id == rank);
        RuleState.Require(index >= 0, "Selecione uma patente válida.");
        state.Set(RankKey, index + 1);
        return $"Patente registrada: {Ranks[index].Name}.";
    }
}
