namespace Chronicles.Domain;

// Sobrevivendo ao Horror 1.3, pp. 30–32, table 1.2 and p. 104.
public static class ParanormalSurvivor
{
    public const string Id = "sobrevivente";
    public const string StageKey = "op_sobrevivente_estagio";
    public static int Stage(RuleState state) => state.Get(StageKey);
    public static bool Available(ParanormalCampaignRules? rules) =>
        rules is not null && (rules.AllowedMaterials.Length == 0 || rules.AllowedMaterials.Contains(ParanormalOriginCatalogue.Horror));
    public static int InitialPoints(RuleState state) => Stage(state) > 0 ? 8 : 9;
    public static bool Path(RuleState state, string id) => Stage(state) >= 2 && state.Get("op_trilha_sh-" + id) > 0;

    public static ParanormalResources Resources(RuleState state, int stage)
    {
        var gained = stage - 1;
        var bonus = Path(state, "durao") ? (stage >= 3 ? 6 : 4) : 0;
        return new(8 + state.N("vigor") + 2 * gained + bonus, 2 + state.N("presenca") + gained, 8 + 2 * gained);
    }

    public static string Advance(RuleState state, int target)
    {
        var stage = Stage(state);
        RuleState.Require(stage is >= 1 and < 5 && target == stage + 1, "Avance um estágio por missão, até o quinto.");
        state.Set(StageKey, target);
        return $"Missão confirmada. Estágio {target} registrado.";
    }

    public static string? Validate(RuleState state)
    {
        if (Stage(state) == 0) return null;
        if (Stage(state) is < 1 or > 5 || state.N("nex") != 0 || state.Get(ParanormalProgression.LevelKey) != 0 ||
            state.Text("classe_regra").Length != 0 || state.Text("classe") != "Sobrevivente")
            return "O Sobrevivente progride por estágio e mantém NEX e nível em zero.";
        return null;
    }
}
