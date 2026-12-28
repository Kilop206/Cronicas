namespace Chronicles.Domain;

public sealed record EstudosMasteryView(int DefenseBonus, int? PushSquares, decimal? ExtraMoveMetres,
    int? AdvancedAllies, string? IntellectSkill, RuleChoice[] IntellectChoices);

public static class EstudosMastery
{
    private const string IntellectPrefix = "op_estudos_intelecto_";

    public static bool Reserved(string key) => key.StartsWith(IntellectPrefix, StringComparison.Ordinal);
    private static bool Attained(RuleState state, string attribute) => ParanormalAttributes.Permanent(state, attribute) >= 5;
    private static int ActiveValue(RuleState state, string attribute) => Attained(state, attribute) && state.N(attribute) >= 5 ? state.N(attribute) : 0;
    private static string? ChosenSkill(RuleState state) => state.State.Keys.FirstOrDefault(Reserved)?[IntellectPrefix.Length..];
    private static RuleChoice[] Choices(SystemDefinition system) => system.Fields
        .Where(field => field.Key.StartsWith("per_", StringComparison.Ordinal) && field.Key is not ("per_luta" or "per_pontaria") &&
            field.Type == "number" && field.RollExpression is not null && field.Key.Length + IntellectPrefix.Length <= 64)
        .Select(field => new RuleChoice(field.Key, field.Label)).ToArray();

    // Estudos do Outro Lado, Atingindo 5 em um Atributo. The ledger excludes other sources.
    public static EstudosMasteryView Read(SystemDefinition system, RuleState state)
    {
        var strength = ActiveValue(state, "forca");
        var agility = ActiveValue(state, "agilidade");
        var presence = ActiveValue(state, "presenca");
        var chosen = ChosenSkill(state);
        var choices = Attained(state, "intelecto") && chosen is null ? Choices(system) : [];
        return new(ActiveValue(state, "vigor"), strength == 0 ? null : strength / 2,
            agility == 0 ? null : 1.5m * (agility / 2), presence == 0 ? null : presence / 2,
            chosen is null ? null : system.Fields.FirstOrDefault(field => field.Key == chosen)?.Label, choices);
    }

    public static string Choose(SystemDefinition system, RuleState state, string? skill)
    {
        RuleState.Require(Attained(state, "intelecto") && ChosenSkill(state) is null &&
            Choices(system).Any(option => option.Value == skill), "A escolha exige Intelecto 5 por Aumentos de Atributo e uma perícia diferente de Luta ou Pontaria.");
        state.Set(IntellectPrefix + skill, 1);
        return "Perícia de Intelecto confirmada pelo mestre.";
    }

    public static int SkillBonus(RuleState state, string skill) =>
        state.CampaignRules?.Has("estudos-atributos") == true && state.Get(IntellectPrefix + skill) == 1
            ? ActiveValue(state, "intelecto") : 0;

    public static string? Validate(SystemDefinition system, RuleState state)
    {
        var entries = state.State.Where(pair => Reserved(pair.Key)).ToArray();
        if (entries.Length == 0) return null;
        return entries.Length == 1 && entries[0].Value == 1 && Attained(state, "intelecto") &&
            Choices(system).Any(skill => IntellectPrefix + skill.Value == entries[0].Key)
            ? null : "A perícia de Intelecto registrada está inválida.";
    }
}
