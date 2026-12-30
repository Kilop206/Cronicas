namespace Chronicles.Domain;

public sealed record ThreatGuideRange(int Minimum, int Maximum);
public sealed record ThreatDurability(decimal EffectiveHealth, decimal Rounds, ThreatGuideRange Expected, string Comparison);
public sealed record ThreatBaseline(int Vd, int Health, int Defense, int AttackDice, int AttackBonus, int Difficulty, int DamagePerRound);
public sealed record ThreatAttributeGuide(ThreatGuideRange Total, int Maximum, int WeakSave, int AverageSave, int StrongSave);
public sealed record ThreatProtectionGuide(ThreatGuideRange MundaneReduction, ThreatGuideRange ElementalReduction,
    ThreatGuideRange Regeneration, int SlowSpeed, int NormalSpeed, int FastSpeed);
public sealed record ThreatGuidePresence(int Difficulty, string Damage, int? ImmuneNex);
public sealed record ThreatActionGuide(ThreatGuideRange Turns, int ThreatPoints, ThreatGuideRange Reactions);
public sealed record ThreatRepertoireGuide(ThreatGuideRange Passives, ThreatGuideRange Actions, ThreatGuideRange Reactions, ThreatGuideRange Phases);
public sealed record ThreatGuideRecommendation(ThreatBaseline Baseline, ThreatBaseline Reference, ThreatAttributeGuide Attributes,
    ThreatProtectionGuide Protections, ThreatGuidePresence? Presence, ThreatActionGuide SoloBoss, ThreatRepertoireGuide Repertoire,
    string Classification, string EncounterMechanic, string? RealityReductionSource);
public sealed record ThreatHordeGuide(int Health, int Vd, int Active, int DamageMultiplier);
public sealed record ThreatEncounterBudget(int GroupVd, decimal DifficultyFactor, decimal CapacityFactor, decimal RecommendedVd);
public sealed record ThreatControlBudget(ThreatGuideRange Percent, decimal MinimumCost, decimal MaximumCost,
    decimal RemainingAtMinimum, decimal RemainingAtMaximum, bool NeedsAdjustment);

public static partial class ParanormalThreatGuide
{
    // Guia v0.2, pp. 8–9. Area, duration and absent saves have no numerical adjustment in the guide.
    public static ThreatControlBudget Control(int damagePerRound, string? severity, bool area, bool lasting, bool noSave)
    {
        RuleState.Require(damagePerRound is >= 0 and <= 10000, "Informe um orçamento inteiro de dano por rodada entre 0 e 10.000.");
        ThreatGuideRange percent = severity switch
        {
            "leve" => new(5, 10), "moderada" => new(10, 20), "grave" => new(20, 30),
            "severa" => new(30, 50), "extrema" => new(50, 100),
            _ => throw new ArgumentException("Selecione a gravidade do controle.")
        };
        var minimum = damagePerRound * percent.Minimum / 100m;
        var maximum = damagePerRound * percent.Maximum / 100m;
        return new(percent, minimum, maximum, damagePerRound - minimum, damagePerRound - maximum, area || lasting || noSave);
    }

    private static readonly Dictionary<string, decimal> Difficulties = new(StringComparer.Ordinal)
    {
        ["trivial"] = 0.25m, ["facil"] = 0.5m, ["moderada"] = 0.75m, ["equilibrada"] = 1m,
        ["desafiadora"] = 1.25m, ["dificil"] = 1.5m, ["extrema"] = 1.75m, ["letal"] = 2m
    };

    // Guia v0.2, p. 2. This is an encounter total, separate from the individual VD table.
    public static ThreatEncounterBudget Encounter(int[]? levels, string? difficulty, decimal capacityFactor, decimal? insuperableFactor)
    {
        RuleState.Require(levels is { Length: >= 1 and <= 100 } && levels.All(level => level is >= 1 and <= 20),
            "Informe de 1 a 100 participantes com níveis de 1 a 20.");
        RuleState.Require(capacityFactor > 0, "Informe o fator de capacidade acima de zero.");
        var factor = difficulty == "insuperavel" && insuperableFactor is > 2
            ? insuperableFactor.Value : Difficulties.GetValueOrDefault(difficulty ?? "");
        RuleState.Require(factor > 0, "Selecione a dificuldade. Para Insuperável, informe um fator acima de 2.");
        var groupVd = 5 * levels!.Sum();
        try { return new(groupVd, factor, capacityFactor, groupVd * factor * capacityFactor); }
        catch (OverflowException) { throw new ArgumentException("O orçamento excede a capacidade numérica do cálculo."); }
    }

    private static readonly Dictionary<string, (int Health, int Defense, int Damage, int Difficulty)> Roles = new(StringComparer.Ordinal)
    {
        ["none"] = (100, 0, 100, 0),
        ["brutamontes"] = (130, -2, 120, -2),
        ["assassino"] = (75, 2, 125, 0),
        ["guardiao"] = (120, 3, 70, 0),
        ["controlador"] = (85, 0, 70, 2),
        ["predador"] = (100, 1, 110, 0),
        ["artilheiro"] = (80, -1, 115, 0),
        ["suporte"] = (90, 0, 60, 1),
        ["invocador"] = (80, 0, 60, 1),
        ["sabotador"] = (90, 1, 75, 1),
        ["atormentador"] = (85, 0, 70, 2),
        ["infiltrador"] = (75, 2, 90, 1),
        ["adaptativo"] = (115, 0, 85, 0)
    };

    private static readonly (int MaximumVd, string Classification, string Mechanic)[] Scale =
    [
        (0, "Insignificante", "Sem relevância de combate"),
        (20, "Inferior", "Combate convencional"),
        (60, "Menor", "Combate convencional"),
        (100, "Comum", "Combate convencional"),
        (160, "Superior", "Fraquezas específicas"),
        (200, "Avançada", "Fraquezas específicas"),
        (300, "Excepcional", "Objetivos secundários"),
        (400, "Extrema", "Enigmas e fases"),
        (500, "Calamitosa", "Proteções desativáveis"),
        (600, "Catastrófica", "Âncoras ou partes destrutíveis"),
        (700, "Colossal", "Combate e investigação simultâneos"),
        (800, "Transcendente", "Alterações da Realidade"),
        (900, "Apocalíptica", "Múltiplos estágios"),
        (1000, "Absoluta", "Condições especiais de resolução")
    ];

    public static ThreatGuideRecommendation Recommend(int vd, string role = "none", string kind = "paranormal")
    {
        RuleState.Require(vd is >= 0 and <= 1000, "O Guia cobre VD inteiro de 0 a 1000.");
        RuleState.Require(Roles.TryGetValue(role, out var roleAdjustment), "Função de combate desconhecida.");
        (int Health, int Defense, int Damage, string? Reduction) reality = kind switch
        {
            "paranormal" => (100, 0, 100, null),
            "human" => (60, 0, 85, "Equipamento"),
            "animal" => (80, -2, 100, "Natural"),
            "machine" => (100, 2, 100, "Estrutural"),
            _ => throw new ArgumentException("Tipo de ameaça desconhecido no Guia.")
        };
        var upper = Array.FindIndex(Anchors, row => row.Vd >= vd);
        var baseline = Anchors[upper];
        if (baseline.Vd != vd)
        {
            var lower = Anchors[upper - 1];
            int Interpolate(int start, int end) => Round(start + (end - start) * (decimal)(vd - lower.Vd) / (baseline.Vd - lower.Vd));
            baseline = new(vd, Interpolate(lower.Health, baseline.Health), Interpolate(lower.Defense, baseline.Defense),
                Interpolate(lower.AttackDice, baseline.AttackDice), Interpolate(lower.AttackBonus, baseline.AttackBonus),
                Interpolate(lower.Difficulty, baseline.Difficulty), Interpolate(lower.DamagePerRound, baseline.DamagePerRound));
        }
        var reference = baseline with
        {
            Health = Round(baseline.Health * roleAdjustment.Health * reality.Health / 10000m),
            Defense = baseline.Defense + roleAdjustment.Defense + reality.Defense,
            Difficulty = baseline.Difficulty + roleAdjustment.Difficulty,
            DamagePerRound = Round(baseline.DamagePerRound * roleAdjustment.Damage * reality.Damage / 10000m)
        };
        var scale = Scale.First(row => vd <= row.MaximumVd);
        return new(baseline, reference, At(Attributes, vd), At(Protections, vd), kind == "paranormal" ? At(Presence, vd) : null,
            At(ActionEconomy, vd), At(Repertoire, vd), scale.Classification, scale.Mechanic, reality.Reduction);
    }

    public static ThreatHordeGuide Horde(int individualHealth, int individualVd, int count, int remainingHealth)
    {
        RuleState.Require(individualHealth is >= 1 and <= 9999 && individualVd is >= 1 and <= 1000 &&
            count is >= 1 and <= 9999, "Informe PV, VD individual positivo e número inicial de integrantes.");
        var health = individualHealth * count;
        RuleState.Require(remainingHealth >= 0 && remainingHealth <= health, "PV restantes fora do total da horda.");
        var active = (int)Math.Ceiling(remainingHealth / (decimal)individualHealth);
        return new(health, individualVd * count, active, HordeDamageMultiplier(active));
    }

    internal static int HordeDamageMultiplier(int active) =>
        active switch { 0 => 0, 1 => 1, <= 3 => 2, <= 7 => 3, <= 15 => 4, <= 31 => 5, _ => 6 };

    public static int AdditionalPresenceDice(int additionalCreatures)
    {
        RuleState.Require(additionalCreatures >= 0, "Informe o número de criaturas adicionais.");
        return additionalCreatures switch { 0 => 0, 1 => 1, <= 3 => 2, <= 7 => 3, <= 15 => 4, <= 31 => 5, _ => 6 };
    }

    public static double HitProbability(int dice, int bonus, int defense)
    {
        RuleState.Require(dice is >= 1 and <= 40 && bonus is >= -9999 and <= 9999 && defense is >= 0 and <= 9999,
            "Informe dados, bônus e Defesa dentro dos limites.");
        return 1 - Math.Pow(Math.Clamp(defense - bonus - 1, 0, 19) / 20.0, dice);
    }

    public static int NarrativeInitiative(int dice, int bonus) => ParanormalNarrativeCombat.Initiative(dice, bonus);
    // Guide v0.2 pp. 5 and 9. Use raw party DPR here, as reduction is already in effective HP.
    public static ThreatDurability Durability(int health, int healing, decimal percent, decimal damagePerRound, string? category)
    {
        RuleState.Require(percent is >= 0.01m and <= 100 && damagePerRound is >= 0.01m and <= 1000000 &&
            health is >= 0 and <= 9999 && healing is >= 0 and <= 1000000,
            "Confira os PV, a cura total, o percentual recebido e o dano médio do grupo.");
        ThreatGuideRange expected = category switch
        {
            "minion" => new(1,1), "common" => new(2,3), "elite" => new(3,5),
            "boss" => new(5,7), "phases" => new(6,10),
            _ => throw new ArgumentException("Escolha o porte do encontro.")
        };
        var effective = EffectiveHealth(health, healing, percent / 100m);
        var rounds = effective / damagePerRound;
        return new(effective, rounds, expected, rounds < expected.Minimum ? "abaixo" : rounds > expected.Maximum ? "acima" : "dentro");
    }
    public static decimal EffectiveHealth(int health, int expectedHealing, decimal damageFraction)
    {
        RuleState.Require(health >= 0 && expectedHealing >= 0 && damageFraction is > 0 and <= 1, "Informe PV, cura e fração de dano recebido.");
        return (health + (decimal)expectedHealing) / damageFraction;
    }

    private static T At<T>((int MaximumVd, T Value)[] rows, int vd) => rows.First(row => vd <= row.MaximumVd).Value;
    private static int Round(decimal value) => (int)Math.Round(value, MidpointRounding.AwayFromZero);
}
