public static class ParanormalGuideProgressionTests
{
    public static void Run()
    {
        void Check(bool value, string label) { if (!value) throw new InvalidOperationException(label); }
        var anchors = new (int Vd, int Health, int Defense, int Dice, int Bonus, int Difficulty, int Dpr)[]
        {
            (0,5,10,1,0,10,2), (5,12,12,1,5,12,5), (40,90,20,3,10,17,28), (100,220,27,4,15,23,55),
            (200,500,38,4,25,30,105), (300,870,48,5,30,35,155), (400,1320,58,5,40,42,230),
            (500,1900,60,6,40,44,310), (600,2600,62,6,45,46,410), (700,3430,64,7,45,48,525),
            (800,4410,66,7,50,50,650), (900,5570,68,8,50,52,800), (1000,7000,70,8,50,55,1000)
        };
        foreach (var (vd, health, defense, dice, bonus, difficulty, dpr) in anchors)
            Check(ParanormalThreatGuide.Recommend(vd).Reference == new ThreatBaseline(vd, health, defense, dice, bonus, difficulty, dpr),
                $"Guia pp. 2–4, âncora VD {vd}.");
        var previous = ParanormalThreatGuide.Recommend(0).Baseline;
        for (var vd = 1; vd <= 1000; vd++)
        {
            var result = ParanormalThreatGuide.Recommend(vd);
            Check(result.Baseline.Health >= previous.Health && result.Baseline.DamagePerRound >= previous.DamagePerRound &&
                result.Baseline.Defense >= previous.Defense && result.Baseline.Difficulty >= previous.Difficulty &&
                result.Presence is not null && result.Attributes.Total.Maximum >= result.Attributes.Total.Minimum,
                $"Cobertura das tabelas no VD {vd}.");
            previous = result.Baseline;
        }
        var between = ParanormalThreatGuide.Recommend(15);
        Check(between.Baseline == new ThreatBaseline(15,35,16,3,5,14,14), "Interpolação e arredondamento no VD 15.");
        var guardian = ParanormalThreatGuide.Recommend(200, "guardiao");
        Check(guardian.Reference is { Health: 600, Defense: 41, DamagePerRound: 74 } && guardian.Presence is { Difficulty: 30, Damage: "6d6", ImmuneNex: 65 },
            "Função de combate e presença usam tabelas distintas.");
        Check(ParanormalThreatGuide.Recommend(200, kind:"human") is { Reference: { Health: 300, DamagePerRound: 89 }, Presence: null, RealityReductionSource: "Equipamento" },
            "Ajuste humano da Realidade.");
        Check(ParanormalThreatGuide.Horde(25, 10, 16, 100) == new ThreatHordeGuide(400,160,4,3), "Exemplo de horda da p. 10.");
        Check(ParanormalThreatGuide.AdditionalPresenceDice(32) == 6 && ParanormalThreatGuide.AdditionalPresenceDice(15) == 4, "Escala de presença da horda.");
        Check(Math.Abs(ParanormalThreatGuide.HitProbability(4,20,38) - 0.47799375) < 0.000001, "Exemplo de probabilidade da p. 8.");
        Check(ParanormalThreatGuide.NarrativeInitiative(4, 15) == 27, "Exemplo de iniciativa narrativa da p. 8.");
        Check(ParanormalThreatGuide.Encounter([14, 14, 14, 14, 14], "equilibrada", 1m, null)
            == new ThreatEncounterBudget(350, 1m, 1m, 350m), "Orçamento do grupo do exemplo da p. 2.");
        Check(ParanormalThreatGuide.Encounter([14, 14, 14, 14, 14], "extrema", 0.9m, null).RecommendedVd == 551.25m,
            "Multiplicadores independentes de dificuldade e capacidade.");
        Check(ParanormalThreatGuide.Encounter([20, 20, 20, 20, 20], "insuperavel", 1m, 2.5m).RecommendedVd == 1250,
            "O orçamento do encontro pode ultrapassar o VD máximo de uma ficha individual.");
        Check(ParanormalProgression.BaseResources("combatente", 1, 2, 1) == new ParanormalResources(22, 3, 12), "Combatente nível 1.");
        Check(ParanormalProgression.BaseResources("especialista", 14, 2, 1) == new ParanormalResources(83, 56, 68), "Especialista nível 14.");
        Check(ParanormalProgression.BaseResources("ocultista", 20, 1, 2) == new ParanormalResources(70, 120, 115), "Ocultista nível 20.");
        Check(ParanormalProgression.ProgressNex(64, ParanormalProgression.Exposure("ritual", 3), 99) == 67, "Aprender ritual acrescenta o círculo.");
        Check(ParanormalProgression.ProgressNex(97, ParanormalProgression.Exposure("total"), 99) == 99, "Exposição natural respeita NEX 99.");
        Check(EstudosAttributeRules.Project(0, 3, 2, 5, 3) == new ParanormalAttributeUses(2, 3m, 3, 2, 3, 2, 3, 8),
            "Estudos: arremesso mínimo, AGI, SAN, auxílio, cobertura, corrida e pontos de idioma.");
        var settings = new ParanormalCampaignRules
        {
            Options = ["nex-experiencia", "estudos-todas"], InitialLevel = 14, InitialNex = 0, CreationNexLimit = 65,
            InitialRank = "oficial-de-operacoes", ExtraParanormalPowers = 2, ApprovalRequired = ["arquivos-secretos"]
        };
        Check(settings.Validate() is null && settings.Has("estudos-relogios"), "Campanha representa Alpha e Ômega.");
        Check(ParanormalProgression.ValidateNex(66, settings, creating:true) is not null &&
            ParanormalProgression.ValidateNex(66, settings, creating:false) is null, "Teto de criação separado da progressão.");
        Check(ParanormalClockRules.Adjust(5, 6, "advance", 3, false) == 6 &&
            ParanormalClockRules.Adjust(4, 6, "regress", 2, true) == 2 &&
            ParanormalClockRules.Adjust(4, 6, "complete", 1, false) == 6, "Relógios obedecem aos segmentos e à reversibilidade.");
        VerifyCharacterProgression(Check);
        Console.WriteLine("Ordem: guias VD 0–1000, progressão separada e relógios validados.");
    }

    private static void VerifyCharacterProgression(Action<bool, string> check)
    {
        var fields = new Dictionary<string, System.Text.Json.JsonElement>
        {
            ["nex"] = System.Text.Json.JsonSerializer.SerializeToElement(35),
            ["classe_regra"] = System.Text.Json.JsonSerializer.SerializeToElement("especialista"),
            ["pericias_detalhes"] = System.Text.Json.JsonSerializer.SerializeToElement(new[]
            {
                new { chave = "per_ocultismo", treino = 5, outros = 2 }
            })
        };
        var rules = new ParanormalCampaignRules { Options = ["nex-experiencia", "estudos-idiomas"] };
        var state = new RuleState(new CharacterSheetState("Investigadora", null, null, 6, 10, 8, 10, 4, 10, fields), _ => 12, rules);
        ParanormalAttributes.Assign(state, new(2, 0, 3, 2, 2));
        check(EstudosLanguages.Read(state).Budget == 11, "Idiomas usam o Intelecto permanente inicial.");
        check(ParanormalAttributes.Read(state, 10).AvailableLevels.SequenceEqual(new[] { 4, 10 }), "Marcos seguem o nível real.");
        ParanormalAttributes.Increase(state, 10, 4, "intelecto");
        state.Field("intelecto", 2);
        check(EstudosLanguages.Read(state).Budget == 14, "Perda de Intelecto não retira os pontos de idioma adquiridos.");
        try { ParanormalAttributes.Increase(state, 10, 4, "vigor"); throw new InvalidOperationException("Marco usado aceitou novo aumento."); }
        catch (ArgumentException) { }

        ParanormalRules.Apply(state, new("nex-exposure", Option: "profunda", ExposureGain: 1), rules);
        check(state.N("nex") == 36, "O mestre pode reduzir o ganho de uma exposição repetida.");
        ParanormalExposureRules.ApplyChoice(state, new("nex-social", Option: "per_enganacao"));
        ParanormalExposureRules.ApplyChoice(state, new("nex-physical", Option: "per_reflexos"));
        ParanormalExposureRules.ApplyChoice(state, new("nex-effort", Option: "agilidade"));
        check(state.ParanormalSkill("per_ocultismo") == 9 && state.ParanormalSkill("per_enganacao") == -5 &&
            state.ParanormalSkill("per_reflexos") == -5 && ParanormalProgression.Read(state, rules).ExposureEffort == 2,
            "Alterações de NEX 25/35 usam o NEX real e preservam o recurso atual.");

        EstudosLanguages.Apply(state, new("language-native", Language: new("Português", "Românica")));
        EstudosLanguages.Apply(state, new("language-buy", Amount: 2, Language: new("Italiano", "Românica")));
        EstudosLanguages.Apply(state, new("language-test", Amount: 20, Language: new("Italiano", Related: true)));
        check(state.Rolls[^1].Expression == "3d20kh1+10" && state.Rolls[^1].Total == 22, "Parentesco válido dá somente um dado e usa o grau correto.");
        EstudosLanguages.Apply(state, new("language-study", Language: new("Latim", "Românica", Reference: true, Tutor: true)));
        check(state.Rolls[^1].Modifier == 5 && EstudosLanguages.Read(state).Entries.Length == 2, "Rolar estudo não registra sucesso.");
        EstudosLanguages.Apply(state, new("language-study-success", Language: new("Latim", "Românica", Reference: true)));
        EstudosLanguages.Apply(state, new("language-study-success", Language: new("Latim", "Românica", Reference: true)));
        check(EstudosLanguages.Read(state) is { Spent: 2, Budget: 14 } view && view.Entries.Single(item => item.Name == "Latim") is { Rank: 1, Successes: 0 },
            "Dois sucessos confirmados dão grau Novato sem gastar pontos.");
    }
}
