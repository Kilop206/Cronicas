namespace Chronicles.Domain;

public sealed record ParanormalResources(int Pv, int Pe, int San);
public sealed record ParanormalDefensiveReactions(int? BlockReduction, int? DodgeBonus, bool Counterattack);
public sealed record ParanormalProgressionView(int Level, int Nex, bool IndependentNex, ParanormalResources? BaseResources,
    ParanormalAttributeUses? ExtraAttributes = null, int ExposureEffort = 0, ParanormalAttributeProgression? AttributeProgression = null,
    EstudosLanguagesView? Languages = null, ParanormalTrainingView? Training = null, EstudosMasteryView? Mastery = null,
    bool NarrativeCombat = false, ParanormalInventoryView? Inventory = null, ParanormalRitualView? Rituals = null,
    PursuitView? Pursuit = null, EngineeringTier[]? Engineering = null, bool DamageSteps = false,
    ParanormalDefensiveReactions? DefensiveReactions = null, ConsciousnessView? Consciousness = null,
    ToxicologyView? Toxicology = null, ParanormalBenefits? Benefits = null, int? Determination = null, bool NegativeAttributes = false, StudyRecord[]? Studies = null, StudyLimits? StudyLimits = null,
    int SurvivorStage = 0, int EffortLimit = 0, int OriginDefense = 0, bool CountAmmo = false, RuleChoice[]? SpecialTraining = null, int FormerStage = 0, int BaseMovement = ParanormalCreation.BaseMovement);

public static class ParanormalProgression
{
    public const string GuidedKey = "op_limites_guiados";

    public static bool IsPinnedKey(string key) => key is "op_fixo_pv" or "op_fixo_pe" or "op_fixo_san";

    // Confirming progression never heals or spends. Only aligned maxima follow the new calculation.
    internal static void UpdateMaxima(RuleState state, ParanormalResources? previous)
    {
        if (previous is null || state.Get(GuidedKey) == 0 || state.Fields.ContainsKey(EstudosConsciousness.Field)) return;
        var next = Read(state, state.CampaignRules).BaseResources;
        if (next is null) return;
        int Updated(string key, int current, int maximum, int expected, int calculated) =>
            state.Get(key) == 0 && maximum == expected && calculated >= current && calculated <= 9999 ? calculated : maximum;
        state.ConfirmLimits(new(Updated("op_fixo_pv", state.Health, state.MaxHealth, previous.Pv, next.Pv),
            Updated("op_fixo_pe", state.Mana, state.MaxMana, previous.Pe, next.Pe),
            Updated("op_fixo_san", state.Sanity, state.MaxSanity, previous.San, next.San)));
    }

    public const string LevelKey = "nivel_experiencia";
    internal const string ExposureLevelKey = "op_nivel_base_exposicao";
    private sealed record Advancement(int InitialPv, int InitialPe, int InitialSan, int StepPv, int StepPe, int StepSan);
    private static readonly Dictionary<string, Advancement> Classes = new(StringComparer.Ordinal)
    {
        ["combatente"] = new(20, 2, 12, 4, 2, 3),
        ["especialista"] = new(16, 3, 16, 3, 3, 4),
        ["ocultista"] = new(12, 4, 20, 2, 4, 5)
    };

    public static int CoreLevel(int nex) => nex == 99 ? 20 : Math.Clamp(nex / 5, 0, 19);
    public static ParanormalProgressionView Read(RuleState state, ParanormalCampaignRules? rules = null)
    {
        var nex = state.N("nex");
        var stage = ParanormalSurvivor.Stage(state);
        var independent = stage == 0 && rules?.Has("nex-experiencia") == true;
        var level = stage > 0 ? 0 : independent ? state.Get(LevelKey, state.Get(ExposureLevelKey,
            Math.Clamp(CoreLevel(nex), rules!.InitialLevel, rules.MaximumLevel))) : CoreLevel(nex);
        var resources = stage > 0 ? ParanormalSurvivor.Resources(state, stage) : BaseResources(ParanormalIdentity.Class(state), level, state.N("vigor"), state.N("presenca"));
        if (resources is not null && ParanormalSurvivor.FormerStage(state) > 0)
            resources = ParanormalSurvivor.AgentResources(state, resources);
        if (resources is not null) resources = ParanormalOriginBenefits.Apply(state, level, ParanormalChoices.WithPassives(state, level, resources));
        // OP p. 114. A class slot spent on Transcender forfeits the SAN gain at that milestone.
        if (resources is not null && Classes.TryGetValue(ParanormalIdentity.Class(state), out var progression))
            resources = resources with { San = resources.San - progression.StepSan * ParanormalChoices.Transcendences(state, level) };
        var attributes = rules?.Has("estudos-atributos") == true
            ? EstudosAttributeRules.Project(state.N("forca"), state.N("agilidade"), state.N("intelecto"), state.N("presenca"), state.N("vigor"))
            : null;
        if (attributes is not null && resources is not null) resources = resources with { San = resources.San + attributes.SanityBonus };
        var exposureEffort = ParanormalExposureRules.EffortBonus(state);
        if (resources is not null) resources = resources with { Pe = resources.Pe + exposureEffort };
        var determination = rules?.Has("determinacao") == true && resources is not null
            ? stage > 0 ? 4 + state.N("presenca") + (stage - 1) * 2 : BaseDetermination(ParanormalIdentity.Class(state), level, state.N("presenca")) : null;
        return new(level, nex, independent, resources, attributes, exposureEffort, Determination: determination,
            NegativeAttributes: D20Checks.SupportsNegative(rules), SurvivorStage: stage,
            EffortLimit: ParanormalOriginBenefits.EffortLimit(state, level), OriginDefense: ParanormalOriginBenefits.Defense(state));
    }

    // SH, Jogando sem Sanidade. The table can consult PD without converting existing PE/SAN balances.
    public static int? BaseDetermination(string id, int level, int presence)
    {
        var step = id switch { "combatente" => 3, "especialista" => 4, "ocultista" => 5, _ => 0 };
        return level is >= 1 and <= 20 && step != 0 ? step * (level + 1) + level * presence : null;
    }

    // Livro de Regras pp. 23, 25, 31 e 37. Totais de classe antes de benefícios ou perdas de outras fontes.
    public static ParanormalResources? BaseResources(string characterClass, int level, int vigor, int presence)
    {
        if (!Classes.TryGetValue(characterClass, out var values) || level is < 1 or > 20 || vigor is < 0 or > 20 || presence is < 0 or > 20)
            return null;
        var steps = level - 1;
        return new(values.InitialPv + vigor + steps * (values.StepPv + vigor),
            values.InitialPe + presence + steps * (values.StepPe + presence),
            values.InitialSan + steps * values.StepSan);
    }

    // Sobrevivendo ao Horror pp. 98–100. O mestre confirma a exposição e decide reduções para exposições repetidas.
    public static int Exposure(string grade, int ritualCircle = 0) => grade switch
    {
        "branda" => 0, "moderada" => 1, "profunda" => 2, "total" => 5,
        "ritual" when ritualCircle is >= 1 and <= 4 => ritualCircle,
        _ => throw new ArgumentException("Informe um grau de exposição ou círculo válido.")
    };

    public static int ProgressNex(int currentNex, int exposure, int maximum)
    {
        RuleState.Require(currentNex >= 0 && currentNex <= maximum && maximum <= 99 && exposure is >= 0 and <= 5,
            "NEX atual, teto ou exposição fora dos limites.");
        return Math.Min(currentNex + exposure, maximum);
    }

    internal static void ApplyExposure(RuleState state, int level, int nex)
    {
        if (nex != state.N("nex") && state.Get(LevelKey) == 0 && state.Get(ExposureLevelKey) == 0)
            state.Set(ExposureLevelKey, level);
        state.Field("nex", nex);
    }

    public static string? ValidateNex(int nex, ParanormalCampaignRules rules, bool creating)
    {
        var maximum = creating ? rules.CreationNexLimit : rules.MaximumNex;
        if (nex < 0 || nex > maximum) return $"Informe NEX entre 0 e {maximum}%.";
        if (!rules.Has("nex-experiencia") && nex != 99 && nex % 5 != 0) return "Use NEX em múltiplos de 5 ou 99%.";
        return null;
    }
}
