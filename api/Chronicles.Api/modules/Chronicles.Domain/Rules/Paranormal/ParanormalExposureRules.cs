namespace Chronicles.Domain;

public static class ParanormalExposureRules
{
    private const string Social = "op_exposicao_social";
    private const string Physical = "op_exposicao_fisica";
    private const string Effort = "op_exposicao_esforco";
    private static readonly RuleChoice[] SocialSkills =
        [new("per_diplomacia", "Diplomacia"), new("per_enganacao", "Enganação"), new("per_intimidacao", "Intimidação")];
    private static readonly RuleChoice[] PhysicalSkills =
        [new("per_atletismo", "Atletismo"), new("per_fortitude", "Fortitude"), new("per_reflexos", "Reflexos")];
    private static readonly RuleChoice[] EffortAttributes = ParanormalAttributes.Choices.Where(choice => choice.Value != "presenca").ToArray();

    public static bool Reserved(string key) => key is Social or Physical or Effort;

    public static RuleAction[] Actions(RuleState state, int nex) =>
    [
        ..(nex >= 25 && state.Get(Social) == 0 ? new RuleAction[] { new("nex-social", "Escolher penalidade social de NEX 25%", Options: SocialSkills) } : []),
        ..(nex >= 35 && state.Get(Physical) == 0 ? new RuleAction[] { new("nex-physical", "Escolher penalidade física de NEX 35%", Options: PhysicalSkills) } : []),
        ..(nex >= 35 && state.Get(Effort) == 0 ? new RuleAction[] { new("nex-effort", "Escolher atributo para PE de NEX 35%", Options: EffortAttributes) } : [])
    ];

    public static string ApplyChoice(RuleState state, RuleCommand command)
    {
        var (key, choices) = command.Action switch
        {
            "nex-social" => (Social, SocialSkills),
            "nex-physical" => (Physical, PhysicalSkills),
            "nex-effort" => (Effort, EffortAttributes),
            _ => throw new ArgumentException("Escolha de exposição inválida.")
        };
        var index = Array.FindIndex(choices, choice => choice.Value == command.Option);
        RuleState.Require(index >= 0 && state.Get(key) == 0, "Escolha inválida ou alteração de exposição já registrada.");
        state.Set(key, index + 1);
        return $"Alteração de NEX registrada: {choices[index].Label}.";
    }

    // SH p. 99. These changes use real NEX even with a different experience level.
    public static int SkillModifier(RuleState state, string skill, bool trained)
    {
        if (state.CampaignRules?.Has("nex-experiencia") != true || state.N("nex") < 25) return 0;
        if (skill == "per_ocultismo") return trained ? 2 : 0;
        if (skill == Selected(SocialSkills, state.Get(Social))) return -5;
        return state.N("nex") >= 35 && skill == Selected(PhysicalSkills, state.Get(Physical)) ? -5 : 0;
    }

    public static int EffortBonus(RuleState state)
    {
        var attribute = Selected(EffortAttributes, state.Get(Effort));
        return state.CampaignRules?.Has("nex-experiencia") == true && state.N("nex") >= 35 && attribute is not null
            ? state.N(attribute) : 0;
    }

    private static string? Selected(RuleChoice[] choices, int index) => index > 0 && index <= choices.Length
        ? choices[index - 1].Value : null;
}
