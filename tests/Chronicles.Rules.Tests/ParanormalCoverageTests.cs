using System.Text.Json;

public static class ParanormalCoverageTests
{
    private static readonly string[] Skills =
    [
        "luta", "pontaria", "fortitude", "reflexos", "ocultismo", "vontade", "investigacao",
        "ciencias", "tecnologia", "diplomacia", "adestramento", "pilotagem", "iniciativa", "crime", "medicina"
    ];
    private static readonly SystemDefinition System = new(
        [.. ParanormalAttributes.Choices.Select(item => Field(item.Value, "number", $"{{{item.Value}}}d20kh1")),
         .. Skills.Select(skill => Field("per_" + skill, "number", $"{{agilidade}}d20kh1+{{per_{skill}}}")),
         Field("nex", "number"), Field("origem", "text"), Field("classe_regra", "text"), Field(WeaponActions.FieldKey, "table"),
         Field(SheetRuleActions.StateKey, "table")],
        null, "ordem_paranormal", 8, "1.3");

    public static void Run()
    {
        VerifyTraining();
        VerifyMastery();
        VerifyNarrativeCombat();
        VerifyControlBudget();
        Console.WriteLine("Ordem: treinamento, origens, atributos de Estudos, Combate Narrativo e custo de controle validados.");
    }

    private static void VerifyTraining()
    {
        var ruleSet = new ParanormalCampaignRules { Options = ["nex-experiencia"], AllowedOrigins = ["lutador"] };
        var sheet = Input("combatente");
        var state = new RuleState(sheet, campaignRules: ruleSet);
        ParanormalAttributes.Assign(state, new(2, 1, 3, 1, 2));
        var before = ParanormalTraining.Read(System, state, 1)!;
        Check(!before.Registered && before.InitialChoices == 4 && before.Origins.Single().Value == "lutador" && !before.ManualOrigin,
            "A classe e os materiais da campanha delimitam as opções iniciais.");
        var advance = new RuleCommand("training-advance", Amount: 7, Option: "per_luta");
        var initial = new RuleCommand("training-initial", Training: new(["per_luta", "per_reflexos"], ["per_luta", "per_reflexos"],
            ["per_investigacao", "per_ocultismo", "per_vontade", "per_fortitude", "per_ciencias", "per_tecnologia"], "lutador"));
        Reject(() => ParanormalTraining.Apply(System, state, 1, initial with { Training = initial.Training! with { OriginId = null } }));
        Reject(() => ParanormalTraining.Apply(System, state, 1, initial with { Training = initial.Training! with { Choices = ["per_ciencias"] } }));
        ParanormalTraining.Apply(System, state, 1, initial);
        Check(state.Text("origem") == "Lutador" && state.N("nex") == 5 && state.ParanormalSkill("per_luta") == 5 &&
            ParanormalTraining.Read(System, state, 1)!.Ranks.Length == 8, "Uma duplicidade da classe abre uma escolha livre em vez de somar treino.");
        Reject(() => ParanormalTraining.Apply(System, state, 1, initial));
        Reject(() => ParanormalTraining.Apply(System, state, 6, advance));
        Reject(() => D20Checks.Expression(System, state, "per_pilotagem"));
        ParanormalAttributes.Increase(state, 14, 4, "intelecto");
        ParanormalAttributes.Increase(state, 14, 10, "intelecto");
        var available = ParanormalTraining.Read(System, state, 14)!.Stages;
        Check(available.Select(stage => stage.Budget).SequenceEqual(new[] { 2, 7, 7 }),
            "Aumentos permanentes retroagem nos marcos de graduação e fornecem novas perícias.");
        ParanormalTraining.Apply(System, state, 14, new("training-advance", Amount: 0, Option: "per_pilotagem"));
        Check(D20Checks.Expression(System, state, "per_pilotagem") == "2d20kh1+5", "Treino adquirido libera a perícia e integra a rolagem.");
        ParanormalTraining.Apply(System, state, 14, advance);
        Reject(() => ParanormalTraining.Apply(System, state, 14, advance));
        ParanormalTraining.Apply(System, state, 14, advance with { Amount = 14 });
        Check(state.ParanormalSkill("per_luta") == 15 && ParanormalTraining.Validate(System, state) is null, "Treinado, veterano e expert usam +5/+10/+15.");
        var noRegistration = new RuleState(sheet);
        Check(D20Checks.Expression(System, noRegistration, "per_pilotagem").EndsWith("+0"),
            "Ficha legada mantém os testes enquanto o treinamento guiado não foi registrado.");
        Check(SheetRuleActions.ValidateStateAccess(System, sheet.Fields!, state.Export().Fields!, false) is not null,
            "Autosave não pode falsificar concessões de perícia.");
        var horror = new ParanormalCampaignRules { AllowedMaterials = ["sobrevivendo-1.3"], ApprovalRequired = ["sobrevivendo-1.3"] };
        Check(ParanormalOriginCatalogue.Available(horror).Length == 19 && ParanormalOriginCatalogue.Available(null).Length == 45 &&
            ParanormalOriginCatalogue.RequiresMaster(horror, "astronauta"),
            "As 26 concessões do Livro e as 19 de Horror respeitam a seleção de materiais.");
    }

    private static void VerifyMastery()
    {
        var rules = new ParanormalCampaignRules { Options = ["estudos-atributos"] };
        var state = new RuleState(Input("ocultista"), campaignRules: rules);
        ParanormalAttributes.Assign(state, new(1, 1, 3, 1, 3));
        state.Field("intelecto", 5);
        Check(EstudosMastery.Read(System, state).IntellectChoices.Length == 0, "Chegar a 5 por outro efeito não libera o benefício.");
        state.Field("intelecto", 3);
        ParanormalAttributes.Increase(state, 19, 4, "intelecto");
        ParanormalAttributes.Increase(state, 19, 10, "intelecto");
        ParanormalAttributes.Increase(state, 19, 16, "vigor");
        ParanormalAttributes.Increase(state, 19, 19, "vigor");
        Reject(() => EstudosMastery.Choose(System, state, "per_luta"));
        EstudosMastery.Choose(System, state, "per_investigacao");
        Reject(() => EstudosMastery.Choose(System, state, "per_ciencias"));
        Check(EstudosMastery.Read(System, state).DefenseBonus == 5 && state.ParanormalSkill("per_investigacao") == 5,
            "Vigor e a perícia de Intelecto sobem após dois aumentos registrados.");
        Check(EstudosMastery.Validate(System, state) is null, "A perícia aprovada é preservada na ficha.");
        state.Field("intelecto", 4);
        state.Field("vigor", 4);
        Check(EstudosMastery.Read(System, state).DefenseBonus == 0 && state.ParanormalSkill("per_investigacao") == 0,
            "Redução do atributo suspende o benefício de Estudos.");

        var physical = new RuleState(Input("combatente"), campaignRules: rules);
        ParanormalAttributes.Assign(physical, new(3, 3, 1, 1, 1));
        foreach (var milestone in new[] { 4, 10 }) ParanormalAttributes.Increase(physical, 19, milestone, "forca");
        foreach (var milestone in new[] { 16, 19 }) ParanormalAttributes.Increase(physical, 19, milestone, "agilidade");
        Check(EstudosMastery.Read(System, physical) is { PushSquares: 2, ExtraMoveMetres: 3m },
            "Empurrão e movimento extra calculam as referências para a mesa sem simular o efeito.");
    }

    private static void VerifyNarrativeCombat()
    {
        var sheet = Input("combatente");
        sheet.Fields!["agilidade"] = JsonSerializer.SerializeToElement(2);
        sheet.Fields![WeaponActions.FieldKey] = JsonSerializer.SerializeToElement(new[]
        {
            new { nome = "Teste sem alvo", @base = "per_luta", dano = "1d6+1", dano_extra = "1d4", multiplicador = 2 }
        });
        int NoRoll(int _) => throw new InvalidOperationException("Um cálculo narrativo não deve ler o gerador de dados.");
        var neutral = new RuleState(sheet);
        Check(ParanormalNarrativeCombat.Damage("1d6+1", neutral, 1, "0", 0) == 4 &&
            ParanormalNarrativeCombat.Damage("1d6+1", neutral, 2, "0", 0) == 7 &&
            ParanormalNarrativeCombat.Damage("2d10+25", neutral, 3, "0", 0) == 55,
            "Exemplos da p. 120 conferem com médias baixas, máximo e máximo ×1,5.");
        var command = new RuleCommand("attack-critical", Option: "0", Narrative: true);
        Reject(() => SheetRuleActions.Apply(System, sheet, command, NoRoll));
        var rules = new ParanormalCampaignRules { Options = ["combate-narrativo"] };
        var damage = SheetRuleActions.Apply(System, sheet, command, NoRoll, rules);
        var initiative = SheetRuleActions.Apply(System, sheet, new("initiative-narrative"), NoRoll, rules);
        Check(damage.Message.Contains("dano crítico narrativo 9") && initiative.Message == "Iniciativa narrativa: 6." &&
            damage.Rolls.Length == 0 && initiative.Rolls.Length == 0 && damage.Character == sheet && initiative.Character == sheet,
            "Dano adicional não multiplica; a consulta não toca na ficha ou no histórico de rolagens.");
        var tactical = SheetRuleActions.Apply(System, sheet, command with { Narrative = false }, _ => 1, rules);
        Check(tactical.Rolls.Single().Rolls.Length == 3 && tactical.Character == sheet, "A campanha pode alternar entre cenas táticas e narrativas.");
    }

    private static void VerifyControlBudget()
    {
        var cases = new[] { ("leve", 5, 10), ("moderada", 10, 20), ("grave", 20, 30), ("severa", 30, 50), ("extrema", 50, 100) };
        foreach (var (severity, minimum, maximum) in cases)
        {
            var result = ParanormalThreatGuide.Control(100, severity, false, false, false);
            Check(result.Percent == new ThreatGuideRange(minimum, maximum) && result.MinimumCost == minimum && result.MaximumCost == maximum &&
                result.RemainingAtMinimum == 100 - minimum && result.RemainingAtMaximum == 100 - maximum && !result.NeedsAdjustment, severity);
        }
        var area = ParanormalThreatGuide.Control(105, "severa", true, false, false);
        Check(area is { MinimumCost: 31.5m, MaximumCost: 52.5m, NeedsAdjustment: true },
            "Áreas sinalizam custo adicional sem impor um percentual não especificado na fonte.");
        Reject(() => ParanormalThreatGuide.Control(-1, "severa", false, false, false));
        Reject(() => ParanormalThreatGuide.Control(100, "automatica", false, false, false));
    }

    private static CharacterSheetState Input(string characterClass)
    {
        var fields = System.Fields.Where(field => field.Type == "number").ToDictionary(field => field.Key,
            field => JsonSerializer.SerializeToElement(field.Key == "nex" ? 5 : field.Key.StartsWith("per_", StringComparison.Ordinal) ? 0 : 1));
        fields["classe_regra"] = JsonSerializer.SerializeToElement(characterClass);
        return new("Agente", null, null, 8, 9, 7, 10, 3, 4, fields);
    }

    private static SystemField Field(string key, string type, string? roll = null) =>
        new(key, key, type, "Ficha", null, null, null, RollExpression: roll);
    private static void Check(bool condition, string message)
    {
        if (!condition) throw new InvalidOperationException(message);
    }
    private static void Reject(Action operation)
    {
        try { operation(); }
        catch (ArgumentException) { return; }
        throw new InvalidOperationException("A operação deveria ser rejeitada.");
    }
}
