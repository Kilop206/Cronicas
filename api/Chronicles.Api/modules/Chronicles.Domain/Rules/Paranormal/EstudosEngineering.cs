namespace Chronicles.Domain;

public sealed record EngineeringTier(int Level, string Name, int Difficulty, int Successes, int Components, string Facility)
{
    public int ComponentSpaces => (Components + 4) / 5;
}

public sealed record EngineeringCheck(int Level, int Facility, string Stage, string Skill = "per_tecnologia",
    int Successes = 0, int Failures = 0, bool PlanConfirmed = false, bool Viable = false,
    bool AlternateApproved = false, bool DefectConfirmed = false);

public static class EstudosEngineering
{
    public const string Option = "estudos-engenharia";
    // Estudos do Outro Lado, Engenharia, PDF pp. 90–91.
    public static readonly EngineeringTier[] Tiers =
    [
        new(1, "Elementar", 15, 2, 2, "Bancada improvisada"),
        new(2, "Simples", 20, 4, 4, "Oficina básica"),
        new(3, "Intermediária", 25, 6, 8, "Oficina equipada"),
        new(4, "Avançada", 30, 10, 12, "Laboratório especializado"),
        new(5, "Experimental", 35, 15, 20, "Centro de pesquisa"),
        new(6, "Anômala", 40, 20, 30, "Instalação paranormal")
    ];

    public static bool Handles(string action) => action is "engineering-roll" or "engineering-defect";

    public static string Apply(SystemDefinition system, RuleState state, RuleCommand command)
    {
        RuleState.Require(state.CampaignRules?.Has(Option) == true, "Habilite Engenharia de Estudos do Outro Lado na campanha.");
        var input = command.Engineering ?? throw new ArgumentException("Informe as etapas do projeto.");
        RuleState.Require(input.Level is >= 1 and <= 6 && input.Facility is >= 1 and <= 6, "Selecione a complexidade e a infraestrutura.");
        var tier = Tiers[input.Level - 1];
        RuleState.Require(input.Successes >= 0 && input.Successes <= tier.Successes && input.Failures is >= 0 and <= 3,
            "Os contadores informados ultrapassam os limites do projeto.");
        if (command.Action == "engineering-defect")
        {
            RuleState.Require(input.PlanConfirmed && input.Failures == 3, "A tabela de fabricação é usada após três falhas confirmadas.");
            var defect = state.Die(8) switch
            {
                1 => "Componente inutilizado", 2 => "Falha de alimentação", 3 => "Erro de montagem",
                4 => "Desempenho inferior ao previsto", 5 => "Incompatibilidade de componentes", 6 => "Superaquecimento",
                7 => "Instabilidade de funcionamento", _ => "Defeito definido pela mesa"
            };
            return $"{defect}. A mesa registra o defeito e mantém os sucessos acumulados.";
        }
        RuleState.Require(input.Facility >= input.Level || input.Facility == input.Level - 1 && input.Viable,
            "A infraestrutura é insuficiente. Um nível abaixo exige confirmação da mesa.");
        RuleState.Require(input.Skill == "per_tecnologia" || input.AlternateApproved && input.Skill is "per_ciencias" or "per_medicina" or "per_ocultismo",
            "Confirme com a mesa a perícia especializada para esta etapa.");
        var skill = system.Fields.SingleOrDefault(field => field.Key == input.Skill && field.Type == "number" && field.RollExpression is not null);
        RuleState.Require(skill is not null && ParanormalTraining.Bonus(state, input.Skill) >= 5,
            "O participante precisa ter treinamento registrado na perícia escolhida.");
        var label = input.Stage switch
        {
            "plan" when !input.PlanConfirmed && input.Successes == 0 && input.Failures == 0 && !input.DefectConfirmed => "Planejamento",
            "build" when input.PlanConfirmed && input.Successes < tier.Successes && input.Failures < 3 && !input.DefectConfirmed => "Fabricação",
            "validate" when input.PlanConfirmed && input.Successes == tier.Successes && input.Failures < 3 && !input.DefectConfirmed => "Validação",
            "repair" when input.PlanConfirmed && input.DefectConfirmed => "Correção",
            _ => throw new ArgumentException("Confirme a etapa, os sucessos e se há defeito a corrigir.")
        };
        var penalty = input.Facility < input.Level ? 5 : 0;
        var total = state.Roll(D20Checks.Expression(system, state, input.Skill, additionalModifier: command.Circumstance - penalty));
        return $"{label}: {skill!.Label} {total} · DT {tier.Difficulty}" +
            (penalty > 0 ? " · infraestrutura −5." : ".") + " A mesa confirma o resultado e registra o avanço.";
    }
}
