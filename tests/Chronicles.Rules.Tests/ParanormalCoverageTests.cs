using System.Text.Json;

public static class ParanormalCoverageTests
{
    private static readonly string[] Skills =
    [
        "luta", "pontaria", "fortitude", "reflexos", "ocultismo", "vontade", "investigacao",
        "ciencias", "tecnologia", "diplomacia", "adestramento", "pilotagem", "iniciativa", "crime", "medicina",
        "acrobacia", "atletismo", "profissao_1"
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
        VerifyEstudosOrigins();
        VerifyMastery();
        VerifyNarrativeCombat();
        VerifyControlBudget();
        VerifyInventory();
        VerifyBossEconomy();
        VerifyRituals();
        VerifyTemporaryPoints();
        VerifyHorde();
        VerifyWeaponCatalogue();
        VerifyWeaponModifications();
        VerifyPursuits();
        VerifyEngineering();
        VerifyDamageStepsAndSessionRolls();
        VerifyStrengthAndDurability();
        VerifyToxicology();
        VerifyThreatDevelopment();
        Console.WriteLine("Ordem: treinamento, atributos de Estudos, Combate Narrativo, inventário, rituais, chefes e hordas validados.");
    }

    private static void VerifyToxicology()
    {
        var rules = new ParanormalCampaignRules { Options = ["estudos-toxicologia","estudos-implantes"] };
        var state = new RuleState(Input("especialista"),campaignRules:rules);
        ParanormalAttributes.Assign(state,new(2,1,2,2,2));
        state.Field("vigor",5);
        var sheet = state.Export();
        ToxicologyView Read() => SheetRuleActions.Describe(System,sheet,rules).Progression!.Toxicology!;
        void Apply(string action,int amount=0) => sheet = SheetRuleActions.Apply(System,sheet,new(action,amount),_=>5,rules).Character;
        var add = new RuleCommand("tox-add", Substance:new("Substância A",2,true,"sensory",3));
        Reject(()=>SheetRuleActions.Apply(System,sheet,add,_=>5));
        sheet = SheetRuleActions.Apply(System,sheet,add,_=>5,rules).Character;
        Reject(()=>SheetRuleActions.Apply(System,sheet,add,_=>5,rules));
        Check(Read() is { Limit:5, Clearance:2 } && Read().Entries[0] is { Difficulty:25, Required:6, Skill:"per_fortitude" },
            "Vigor temporário não altera toxicidade e grau elevado requer seis sucessos.");
        Apply("tox-processor");
        Check(Read() is { Limit:7, Clearance:3 }, "Processador de toxinas altera limite e eliminação.");
        for(var grade=1;grade<=3;grade++)
        {
            Apply("tox-dose"); Apply("tox-dose");
            Check(Read().Entries[0].Record.Scenes==1,"Doses na mesma cena contam uma única cena.");
            Apply("scene"); Apply("tox-dose"); Apply("scene"); Apply("tox-dose");
            Check(Read().Entries[0].Record.Grade==grade,"Tolerância exige três cenas.");
            Apply("tox-interlude");
        }
        Check(Read().Entries[0] is { Dose:3, Benefit:"Sem benefícios" } && Read().Critical,"Tolerância cumulativa e faixa crítica.");
        Apply("tox-interlude"); Apply("tox-interlude");
        Check(Read().Entries[0].Record.Grade==2,"Dois interlúdios sem uso reduzem um grau.");
        Apply("tox-dependent"); Apply("tox-success"); Apply("tox-sleep");
        Check(Read().Total==0 && Read().Entries[0].Record is { Grade:2, Dependent:true, Successes:1 },
            "Dormir não apaga dependência, tolerância ou progresso.");
        Check(new[]{10,11,15,16,20,21,25,26}.Select(EstudosToxicology.Category).SequenceEqual(["0","I","I","II","II","III","III","IV"]),
            "Categorias dos venenos sem categoria declarada.");
    }

    private static void VerifyStrengthAndDurability()
    {
        var rules = new ParanormalCampaignRules { Options = ["estudos-atributos", "combate-narrativo", EstudosDamageSteps.Option] };
        var sheet = Input("combatente");
        sheet.Fields!["forca"] = JsonSerializer.SerializeToElement(3);
        void Weapon(string skill, string formula) => sheet.Fields![WeaponActions.FieldKey] = JsonSerializer.SerializeToElement(new[]
            { new { nome = "Teste", dano = formula, dano_extra = "1d4", multiplicador = 2, @base = skill } });
        Weapon("per_luta","1d8+{forca}+2");
        var cmd = new RuleCommand("attack-critical", Option:"0");
        var basic = SheetRuleActions.Apply(System,sheet,cmd,_=>2);
        var modified = SheetRuleActions.Apply(System,sheet,cmd with { DamageSteps = 1 },_=>2,rules);
        Check(basic.Rolls[0].Total == 11 && modified.Rolls[0].Total == 10 &&
            modified.Rolls[0].Expression == "2d10+1d4+1d8+2" && modified.Character == sheet,
            "Força substitui apenas o bônus de Luta e fica fora do crítico e dos passos da arma.");
        var narrative = SheetRuleActions.Apply(System,sheet,cmd with { Narrative = true },_=>2,rules);
        Check(narrative.Rolls.Length == 0 && narrative.Message.Contains("narrativo 16."), "Força também usa a média baixa no Combate Narrativo.");
        Weapon("per_pontaria","1d8+{forca}+2");
        Check(SheetRuleActions.Apply(System,sheet,cmd,_=>2,rules).Rolls[0].Total == 11, "Arremesso preserva o bônus fixo.");
        Weapon("per_luta","1d8+{forca}+{forca}");
        Reject(()=>SheetRuleActions.Apply(System,sheet,cmd,_=>2,rules));
        var machine = new ParanormalThreatSheet { Kind = "machine", Attributes = new(3,2),
            Attacks = [new("garra","Garra", Damage:"1d8+{forca}"),new("disparo","Disparo", Style:"ranged", Attribute:"agilidade")],
            Abilities = [new("campo","Campo", Countermeasure:"Desconectar o emissor")] };
        var claw = ParanormalThreatRules.Apply(machine,18,20,new("attack-critical","garra"),_=>2,extraAttributes:true);
        var shot = ParanormalThreatRules.Apply(machine,18,20,new("attack","disparo"),_=>2,extraAttributes:true);
        Check(claw.Rolls[0].Expression == "2d8+1d6" && shot.Rolls[0].Modifier == 3 && claw.Health == 18 && claw.Sheet == machine,
            "Ataques de máquina aceitam atributos de Estudos sem modificar estado.");
        Check(ParanormalThreatSchema.Validate(machine with { Abilities = [new("campo","Campo", Countermeasure:new string('a',1001))] }) is not null,
            "Limite de contramedida validado no domínio.");
        var simulation = ParanormalThreatGuide.Durability(400,0,70,100,"boss");
        Check(Math.Round(simulation.EffectiveHealth)==571 && simulation.Comparison=="dentro" && simulation.Expected==new ThreatGuideRange(5,7),
            "Exemplo de PV efetivos do Guia p. 5 e duração da p. 9.");
        Reject(()=>ParanormalThreatGuide.Durability(400,0,0,100,"common"));
        Reject(()=>ParanormalThreatGuide.Durability(400,0,80,0,"common"));
    }

    private static void VerifyDamageStepsAndSessionRolls()
    {
        var sheet = Input("combatente");
        sheet.Fields![WeaponActions.FieldKey] = JsonSerializer.SerializeToElement(new[]
        {
            new { nome = "Arma", dano = "1d8+3", dano_extra = "2d4", multiplicador = 3 }
        });
        var rules = new ParanormalCampaignRules { Options = [EstudosDamageSteps.Option] };
        var critical = new RuleCommand("attack-critical", Option: "0", DamageSteps: 1);
        Reject(() => SheetRuleActions.Apply(System, sheet, critical, _ => 2));
        var applied = SheetRuleActions.Apply(System, sheet, critical, _ => 2, rules);
        Check(applied.Character == sheet && applied.Rolls.Single().Expression == "3d10+2d4+3" &&
            applied.Rolls.Single().Total == 13, "Passos afetam o dado base antes do crítico e preservam bônus fixos e dados extras.");
        var state = new RuleState(sheet);
        Check(EstudosDamageSteps.Shift("2d6", state, 0) == "2d6" &&
            EstudosDamageSteps.Shift("2d6", state, -1) == "1d10" &&
            EstudosDamageSteps.Shift("2d3", state, 1) == "1d8" &&
            EstudosDamageSteps.Shift("1d8", state, -80) == "1" &&
            EstudosDamageSteps.Shift("1", state, 1) == "1d2" &&
            EstudosDamageSteps.Shift("4d12", state, 2) == "5d12", "A escala usa a média mais próxima, piso 1 e alternância acima de 4d12.");
        var custom = new RuleCommand("custom-roll", Expression: "2d20kl1+1d6-2", Visibility: "private");
        var readOnly = SheetRuleActions.Apply(System, sheet, custom, _ => 4);
        Check(readOnly.Character == sheet && readOnly.Rolls.Single().KeptIndexes.SequenceEqual([0, 2]) &&
            readOnly.Rolls.Single().Total == 6, "Rolagem personalizada usa vários grupos, conserva descartes e preserva a ficha.");
        Reject(() => SheetRuleActions.Apply(System, sheet, custom with { Expression = "40d20+1d6" }, _ => 4));
        var adjusted = SheetRuleActions.Apply(System, sheet, new("test", Option: "per_atletismo", Circumstance: -3), _ => 6);
        Check(adjusted.Character == sheet && adjusted.Rolls.Single().Total == 3, "Ajuste circunstancial afeta apenas o teste solicitado.");
        sheet.Fields["per_fortitude"] = JsonSerializer.SerializeToElement(2);
        sheet.Fields["pericias_detalhes"] = JsonSerializer.SerializeToElement(new[]
        {
            new { chave = "per_fortitude", treino = 5 }, new { chave = "per_luta", treino = 5 }
        });
        var defenses = SheetRuleActions.Describe(System, sheet).Progression?.DefensiveReactions;
        Check(defenses is { BlockReduction: 7, DodgeBonus: null, Counterattack: true },
            "As referências de reações usam treinamento e bônus de perícia sem alterar a Defesa base.");
    }

    private static void VerifyPursuits()
    {
        var campaign = new ParanormalCampaignRules { Options = [ParanormalPursuits.Option] };
        var schema = System with { Fields = [.. System.Fields, Field("per_furtividade", "number", "{agilidade}d20kh1+{per_furtividade}")] };
        var original = Input("especialista");
        original.Fields!["agilidade"] = JsonSerializer.SerializeToElement(3);
        var start = new RuleCommand("pursuit-start", Pursuit: new("prey", "foot", "long", 20));
        Reject(() => SheetRuleActions.Apply(schema, original, start, _ => 4));
        var opened = SheetRuleActions.Apply(schema, original, start, _ => 4, campaign).Character;
        var view = SheetRuleActions.Describe(schema, opened, campaign).Progression!.Pursuit!;
        Check(view is { SuccessGoal: 5, FailureLimit: 3, Skill: "per_atletismo", Closed: false } &&
            view.Moves.All(move => move.Value != "hide"), "Perseguição longa usa Atletismo e exige um sucesso antes de Despistar.");
        var shortcut = SheetRuleActions.Apply(schema, opened, new("pursuit-roll", Option: "shortcut"), _ => 4, campaign);
        Check(shortcut.Character == opened && shortcut.Rolls.Single().Expression == "1d20+0", "Cortar caminho retira dois dados sem registrar resultado.");
        var advanced = SheetRuleActions.Apply(schema, opened, new("pursuit-confirm", 1, "shortcut"), _ => 4, campaign).Character;
        var hidden = SheetRuleActions.Apply(schema, advanced, new("pursuit-confirm", 0, "hide"), _ => 4, campaign).Character;
        var confirm = new RuleCommand("pursuit-confirm", 1, "alternate", Expression: "per_acrobacia");
        var used = SheetRuleActions.Apply(schema, hidden, confirm, _ => 4, campaign).Character;
        Reject(() => SheetRuleActions.Apply(schema, used, confirm, _ => 4, campaign));
        var efforts = SheetRuleActions.Apply(schema, used, new("pursuit-confirm", 1, "effort"), _ => 4, campaign).Character;
        var extra = SheetRuleActions.Apply(schema, efforts, new("pursuit-roll", Option: "effort"), _ => 4, campaign);
        Check(extra.Character == efforts && extra.Character.Health == original.Health && extra.Rolls.Single().Rolls.Length == 4 &&
            extra.Message.Contains("2d4"), "Esforço extra rola somente o teste e informa a referência de custo.");
        var completed = SheetRuleActions.Apply(schema, efforts, new("pursuit-confirm", 0, "regular"), _ => 4, campaign).Character;
        Check(SheetRuleActions.Describe(schema, completed, campaign).Progression!.Pursuit is
            { Closed: true, Successes: 4, Failures: 3, ExtraEfforts: 1 }, "Desfecho depende dos resultados registrados pela mesa.");
        Reject(() => SheetRuleActions.Apply(schema, completed, new("pursuit-roll", Option: "regular"), _ => 4, campaign));
        Check(SheetRuleActions.ValidateStateAccess(schema, original.Fields, used.Fields!, true) is not null, "Edição direta não altera o registro de perseguição.");
        var vehicle = SheetRuleActions.Apply(schema, original, start with { Pursuit = new("hunter", "vehicle", "short", 0) }, _ => 4, campaign).Character;
        Check(SheetRuleActions.Describe(schema, vehicle, campaign).Progression!.Pursuit is { Skill: "per_pilotagem", SuccessGoal: 2, FailureLimit: 2 },
            "Veículo usa Pilotagem e a duração curta usa dois resultados de cada tipo.");
    }

    private static void VerifyEngineering()
    {
        var rules = new ParanormalCampaignRules { Options = ["estudos-todas"] };
        var trained = Input("especialista");
        trained.Fields!["pericias_detalhes"] = JsonSerializer.SerializeToElement(new[] { new { chave = "per_tecnologia", treino = 5 } });
        Check(EstudosEngineering.Tiers.Select(tier => (tier.Difficulty, tier.Successes, tier.Components, tier.ComponentSpaces))
            .SequenceEqual([(15, 2, 2, 1), (20, 4, 4, 1), (25, 6, 8, 2), (30, 10, 12, 3), (35, 15, 20, 4), (40, 20, 30, 6)]),
            "A tabela de Engenharia preserva DT, sucessos, componentes e espaços.");
        var plan = new RuleCommand("engineering-roll", Engineering: new(4, 3, "plan", Viable: true));
        var project = SheetRuleActions.Apply(System, trained, plan, _ => 12, rules);
        Check(project.Character == trained && project.Rolls.Single().Total == 12 && project.Message.Contains("DT 30"),
            "Infraestrutura um nível abaixo impõe −5 e o teste conserva todos os dados da ficha.");
        Reject(() => SheetRuleActions.Apply(System, trained, plan, _ => 12));
        Reject(() => SheetRuleActions.Apply(System, Input("especialista"), plan, _ => 12, rules));
        Reject(() => SheetRuleActions.Apply(System, trained, plan with { Engineering = new(4, 2, "plan", Viable: true) }, _ => 12, rules));
        Reject(() => SheetRuleActions.Apply(System, trained, plan with { Engineering = new(4, 4, "validate", Successes: 9, PlanConfirmed: true) }, _ => 12, rules));
        Reject(() => SheetRuleActions.Apply(System, trained, plan with { Engineering = new(4, 4, "build", Failures: 3, PlanConfirmed: true) }, _ => 12, rules));
        var defect = SheetRuleActions.Apply(System, trained, new("engineering-defect", Engineering: new(4, 4, "build", Failures: 3, PlanConfirmed: true)), _ => 6, rules);
        Check(defect.Character == trained && defect.Rolls.Single().Expression == "1d8" && defect.Message.Contains("Superaquecimento"),
            "Defeito de fabricação é uma rolagem separada.");
    }

    private static void VerifyWeaponModifications()
    {
        var columns = new SystemColumn[] { new("nome", "Nome", "text"), new("base", "Base", "text"), new("dano", "Dano", "text"),
            new("dano_extra", "Extra", "text"), new("margem", "Margem", "number"), new("multiplicador", "Crítico", "number") };
        var schema = System with { Fields = System.Fields.Select(field => field.Key == WeaponActions.FieldKey ? field with { Columns = columns } : field).ToArray() };
        var initial = Input("combatente");
        var configure = new RuleCommand("weapon-catalogue-add", Option: "revolver", WeaponModifications: new(["calibre-grosso", "mira-laser"],
            ["dum-dum", "explosiva"]));
        var loaded = SheetRuleActions.Apply(schema, initial, configure, _ => 2);
        var row = loaded.Character.Fields![WeaponActions.FieldKey][0];
        Check(row.GetProperty("dano").GetString() == "3d6" && row.GetProperty("dano_extra").GetString() == "2d6" &&
            row.GetProperty("margem").GetInt32() == 17 && row.GetProperty("multiplicador").GetInt32() == 4,
            "Calibre grosso amplia os dados-base, a mira reduz a margem e balas modificadas separam dados extras do crítico.");
        var critical = SheetRuleActions.Apply(schema, loaded.Character, new("attack-critical", Option: "0"), _ => 2);
        Check(critical.Character == loaded.Character && critical.Rolls[0].Rolls.Length == 14 && critical.Rolls[0].Total == 28,
            "Os dados adicionais de munição são rolados uma única vez no crítico.");
        Reject(() => SheetRuleActions.Apply(schema, initial, configure with { WeaponModifications = new(["cruel"]) }, _ => 2));
        Reject(() => SheetRuleActions.Apply(schema, initial, configure with { WeaponModifications = new(["mira-laser", "mira-laser"]) }, _ => 2));
        Reject(() => SheetRuleActions.Apply(schema, initial, configure with { Option = "fuzil-de-precisao" }, _ => 2));
        Reject(() => SheetRuleActions.Apply(schema, initial, configure with { Option = "balestra" }, _ => 2));
        Check(ParanormalWeaponCatalogue.RequiresMaster(new() { ApprovalRequired = ["explosiva"] }, "revolver", configure.WeaponModifications),
            "Modificações podem depender de aprovação.");
        var discreet = new ParanormalItemProfile(1, 3, Reference: "katana", Modifications: ["perigosa", "discreta"]);
        Check(discreet.Validate() is null && (discreet with { Spaces = 2 }).Validate() is not null &&
            (discreet with { Tier = 1 }).Validate() is not null, "Inventário valida a categoria e o espaço da arma modificada.");
        Check(new ParanormalItemProfile(1, 2, Reference: "balas-longas", Modifications: ["explosiva"]).Validate() is null &&
            new ParanormalItemProfile(1, 2, Reference: "flechas", Modifications: ["explosiva"]).Validate() is not null,
            "As modificações de munição são compatíveis apenas com balas curtas ou longas.");
    }

    private static void VerifyWeaponCatalogue()
    {
        var basic = ParanormalEquipmentCatalogue.Available(new());
        Check(basic.Count(item => item.Weapon is not null) == 34 && basic.Count(item => item.AmmoUse is not null) == 6,
            "A tabela do Livro fornece 34 armas de inventário e seis munições.");
        var campaign = new ParanormalCampaignRules { AllowedMaterials = ["ordem-1.3", "sobrevivendo-1.3"] };
        var catalogue = ParanormalEquipmentCatalogue.Available(campaign);
        Check(catalogue.Count(item => item.Weapon is not null) == 45 && catalogue.Select(item => item.Id).Distinct().Count() == catalogue.Length &&
            catalogue.Single(item => item.Id == "sh-shuriken").Spaces == 0.5m && catalogue.Single(item => item.Id == "sh-estilingue").Weapon!.AddsStrength,
            "O suplemento acrescenta 11 armas, com espaços fracionários e as exceções da descrição.");
        var columns = new SystemColumn[] { new("nome", "Nome", "text"), new("base", "Base", "text"), new("dano", "Dano", "text"),
            new("margem", "Margem", "number"), new("multiplicador", "Multiplicador", "number") };
        var schema = System with { Fields = System.Fields.Select(field => field.Key == WeaponActions.FieldKey ? field with { Columns = columns } : field).ToArray() };
        var initial = Input("combatente");
        var setup = SheetRuleActions.Apply(schema, initial, new("weapon-catalogue-add", Option: "espada", Expression: "two-handed"), _ => 4, campaign);
        var row = setup.Character.Fields![WeaponActions.FieldKey][0];
        Check(row.GetProperty("dano").GetString() == "1d10+{forca}" && row.GetProperty("margem").GetInt32() == 19 &&
            setup.Rolls.Length == 0, "A ficha copia a empunhadura selecionada e o crítico da arma.");
        var thrown = SheetRuleActions.Apply(schema, setup.Character, new("weapon-catalogue-add", Option: "faca", Expression: "thrown"), _ => 4, campaign);
        Check(thrown.Character.Fields![WeaponActions.FieldKey][1].GetProperty("base").GetString() == "per_pontaria",
            "Arremesso troca a perícia e preserva a Força no dano.");
        Reject(() => SheetRuleActions.Apply(schema, initial, new("weapon-catalogue-add", Option: "sh-estilingue"), _ => 4, new()));
        Reject(() => SheetRuleActions.Apply(schema, initial, new("weapon-catalogue-add", Option: "gadanho", Expression: "thrown"), _ => 4, campaign));
        var damage = SheetRuleActions.Apply(schema, setup.Character, new("attack-critical", Option: "0"), _ => 4, campaign);
        Check(damage.Character == setup.Character && damage.Rolls[0].Total == 9 && damage.Rolls[0].Rolls.Length == 2,
            "O dano crítico multiplica os dados base e preserva recursos e o bônus fixo.");
    }

    private static void VerifyThreatDevelopment()
    {
        var sheet = new ParanormalThreatSheet { Challenge = 250, AdaptiveCapacity = 2, Speed = 9,
            Defenses = [new("placas", "corte", "reduction", 3)] };
        var view = ParanormalThreatDevelopment.Read(sheet, 76, 100);
        Check(view.SuggestedPhase == 1 && view.ConfirmedPhase is null &&
            ParanormalThreatDevelopment.SuggestedPhase(75, 100) == 2 &&
            ParanormalThreatDevelopment.SuggestedPhase(51, 100) == 2 &&
            ParanormalThreatDevelopment.SuggestedPhase(50, 100) == 3 &&
            ParanormalThreatDevelopment.SuggestedPhase(26, 100) == 3 &&
            ParanormalThreatDevelopment.SuggestedPhase(25, 100) == 4, "Os limites de PV seguem as faixas do Guia.");
        var transition = new ThreatCommand("phase-set", Amount: 2, PhaseNote: "Proteção lateral");
        Reject(() => ParanormalThreatRules.Apply(sheet, 75, 100, transition, _ => 1));
        var phased = ParanormalThreatRules.Apply(sheet, 75, 100, transition, _ => 1, phaseEnabled: true);
        Check(phased.Health == 75 && phased.Rolls.Length == 0 &&
            ParanormalThreatDevelopment.Read(phased.Sheet, 25, 100) is { SuggestedPhase: 4, ConfirmedPhase: 2, PhaseNote: "Proteção lateral" },
            "A fase recomendada acompanha PV e a fase confirmada depende do mestre.");
        var resistance = new ThreatCommand("adaptation-add", Adaptation: new("resistance", "corte", true, true));
        Reject(() => ParanormalThreatRules.Apply(phased.Sheet, 75, 100, resistance, _ => 1));
        Reject(() => ParanormalThreatRules.Apply(phased.Sheet, 75, 100, resistance with { Adaptation = new("resistance", "corte", true) }, _ => 1, adaptationEnabled: true));
        var adapted = ParanormalThreatRules.Apply(phased.Sheet, 75, 100, resistance, _ => 1, adaptationEnabled: true).Sheet;
        Reject(() => ParanormalThreatRules.Apply(adapted, 75, 100, resistance, _ => 1, adaptationEnabled: true));
        var mobile = ParanormalThreatRules.Apply(adapted, 75, 100, new("adaptation-add", Adaptation: new("mobility", Survived: true, BetweenScenes: true)), _ => 1, adaptationEnabled: true).Sheet;
        Check(ParanormalThreatDevelopment.Read(mobile, 75, 100).MovementBonus == 3 &&
            ParanormalThreatSchema.ToState(mobile, 75, 100).N("deslocamento") == 12, "A adaptação projeta o deslocamento efetivo.");
        Reject(() => ParanormalThreatRules.Apply(mobile, 75, 100, resistance with { Adaptation = new("resistance", "fogo", true, true) }, _ => 1, adaptationEnabled: true));
        var preview = ParanormalThreatRules.Apply(mobile, 75, 100, new("damage-preview", "corte", 10), _ => 1);
        Check(preview.Damage?.Reduction == 5 && preview.Health == 75 && preview.Sheet == mobile,
            "A resistência adquirida participa do cálculo sem acumular com a RD base e sem aplicar dano.");
        var removed = ParanormalThreatRules.Apply(mobile, 75, 100, resistance with { Action = "adaptation-remove" }, _ => 1, adaptationEnabled: true);
        Check(removed.Sheet.Development?.Adaptations?.Length == 1 && removed.Health == 75, "A remoção libera espaço para uma nova adaptação.");
    }

    private static void VerifyTemporaryPoints()
    {
        var state = new RuleState(Input("combatente"));
        ParanormalRules.Apply(state, new("temporary-scene", 4, "health"));
        ParanormalRules.Apply(state, new("temporary-manual", 3, "sanity"));
        ParanormalRules.Apply(state, new("temporary-scene", 2, "mana"));
        var initial = state.Export();
        var roll = SheetRuleActions.Apply(System, initial, new("ritual-roll", Expression: "2d6"), _ => 3);
        Check(roll.Character == initial && roll.Rolls.Single().Total == 6, "Rolagens preservam o saldo temporário.");
        ParanormalRules.Apply(state, new("temporary-adjust", 3, "health"));
        Check(state.Health == 8 && state.MaxHealth == 9 && state.Get("op_temp_health") == 1, "Usa os PV temporários antes dos comuns.");
        ParanormalRules.Apply(state, new("spend", 3, "minimum"));
        Check(state.Mana == 2 && state.Get("op_temp_mana") == 0 && state.Get("pe_turno") == 3, "O gasto de PE respeita saldo e limite.");
        ParanormalRules.Apply(state, new("scene"));
        Check(state.Get("op_temp_health") == 0 && state.Get("op_temp_sanity") == 3, "Só expira o saldo com duração de cena.");
        ParanormalRules.Apply(state, new("temporary-adjust", 5, "sanity"));
        Check(state.Sanity == 5 && state.Get("op_temp_sanity_manual") == 0, "O ajuste excedente atinge o saldo comum.");
        Reject(() => ParanormalRules.Apply(state, new("temporary-scene", 4, "campo")));
        Reject(() => ParanormalRules.Apply(state, new("temporary-adjust", 1, "health")));
    }

    private static void VerifyRituals()
    {
        var catalogue = ParanormalRitualCatalogue.Available(null);
        Check(catalogue.GroupBy(item => item.Material).Select(group => group.Count()).SequenceEqual([85, 16, 62]) &&
            catalogue.All(item => item.Page > 0 && item.Circle is >= 1 and <= 4), "Catálogo e referências das três edições.");
        var rules = new ParanormalCampaignRules { Options = ["nex-experiencia", ParanormalRituals.UnknownRitual, ParanormalRituals.FieldLearning],
            AllowedMaterials = ["ordem-1.3", "sobrevivendo-1.3", "estudos-outro-lado"] };
        Check(ParanormalRitualCatalogue.Available(rules).Length == 101 &&
            ParanormalRitualCatalogue.Available(rules with { Options = [..rules.Options, "estudos-rituais"] }).Length == 163,
            "Estudos depende da opção da campanha.");
        var character = Input("ocultista");
        character.Fields!["pericias_detalhes"] = JsonSerializer.SerializeToElement(new[] { new { chave = "per_ocultismo", treino = 5, outros = 0 } });
        var state = new RuleState(character, draw: _ => 2, campaignRules: rules);
        state.Set(ParanormalProgression.LevelKey, 5);
        var progress = ParanormalProgression.Read(state, rules);
        var view = ParanormalRituals.Read(state, progress);
        Check(view.FieldStudy && view.ClassSlots is [{ Level: 1, Remaining: 3, MaximumCircle: 1 }] && view.MaximumCircle == 2,
            "Estudo em campo mantém as vagas iniciais e a abertura de círculos.");
        var slow = new RuleState(character, campaignRules: rules with { Options = [ParanormalRituals.SlowLearning] });
        Check(ParanormalRituals.Read(slow, progress).ClassSlots.Select(slot => slot.Level).SequenceEqual([1, 3, 5]),
            "Aprendizado lento concede rituais nos marcos ímpares.");
        var learn = new RuleCommand("ritual-register", Option: "cicatrizacao");
        ParanormalRituals.Apply(state, learn, progress);
        Check(state.N("nex") == 6 && ParanormalRituals.Read(state, progress).ClassSlots[0].Remaining == 2,
            "Aprender o ritual consome uma vaga e concede exposição do círculo.");
        Reject(() => ParanormalRituals.Apply(state, learn, progress));
        Reject(() => ParanormalRituals.Apply(state, learn with { Option = "esfolar", Ritual = new(Stage: 5) }, progress));
        Reject(() => ParanormalRituals.Apply(state, learn with { Option = "canalizar-o-medo", Ritual = new(Source: "granted", Confirmed: true) }, progress));
        Reject(() => ParanormalRituals.Apply(state, learn with { Option = "descarga-de-contato" }, progress));
        var prepared = state.Export();
        var cure = SheetRuleActions.Apply(System, prepared, new("ritual-known-effect", Option: "cicatrizacao",
            Ritual: new("discente")), _ => 2, rules);
        Check(cure.Character == prepared && cure.Rolls.Single().Total == 15, "A cura discente registra os dados sem atualizar a ficha.");
        var cost = SheetRuleActions.Apply(System, prepared, new("ritual-known-cost", Option: "cicatrizacao"), _ => 2, rules);
        Check(cost.Character == prepared && cost.Message.Contains("1 SAN e 1 SAN máxima"), "Custo do Paranormal sinaliza a perda com margem de cinco.");
        var attempt = SheetRuleActions.Apply(System, prepared, new("ritual-unknown-check", Option: "esfolar", Ritual: new(Confirmed: true)), _ => 2, rules);
        Check(attempt.Character == prepared && attempt.Message.Contains("DT 26") && attempt.Message.Contains("Conjuração falhou"),
            "Conjuração desconhecida tem DT adicional e mantém os recursos.");
        var disaster = SheetRuleActions.Apply(System, prepared, new("ritual-disaster", Option: "esfolar", Ritual: new(Confirmed: true)), _ => 2, rules);
        Check(disaster.Character == prepared && disaster.Rolls.Length == 2 && disaster.Rolls[1].Total == 6,
            "Surto elemental usa 3d12 por círculo sem alterar fichas.");
        var study = SheetRuleActions.Apply(System, prepared, new("ritual-study-check", Option: "esfolar", Ritual: new(Confirmed: true)), _ => 2, rules);
        Check(study.Character == prepared && study.Message.Contains("DT 20"), "O teste de estudo fica separado do aprendizado.");
        var expanded = rules with { Options = ["nex-experiencia", "estudos-rituais"] };
        (string Id, string? Basic, string? Student, string True)[] examples =
        [
            ("aurora-de-vidro", "12d6", "15d6", "18d6"),
            ("banquete-de-espinhos", "8d8", "10d8", "10d8"),
            ("bilhar-de-luz", "5d8", "7d8", "7d8"),
            ("carrossel-de-lodo", null, null, "4d8"),
            ("catedral-de-nervos", "6d8", "8d8", "8d8"),
            ("colheita-de-horas", "8d6", "10d6", "10d6"),
            ("curto-no-horizonte", "8d8", "10d8", "12d8"),
            ("desvio-de-queda", "4d6", "8d6", "8d6"),
            ("espiral-de-queda", "4d8", "6d8", "6d8"),
            ("expurgo-de-nomes", "10d8", "12d8", "14d8"),
            ("fios-de-tendao", null, null, "3d6"),
            ("jardim-de-ossos", "4d6", "4d6", "6d6"),
            ("lingua-de-gancho", "2d8", "4d8", "5d8"),
            ("lodo-nos-calcanhares", "2d6", "4d6", "4d6"),
            ("mandibula-do-tempo", "14d8", "17d8", "20d8"),
            ("maos-sob-a-pele", "6d8", "8d8", "8d8"),
            ("mare-de-mandibulas", "12d8", "15d8", "18d8"),
            ("palpebras-de-carne", null, null, "2d6"),
            ("roleta-de-cores", "2d6", "3d6", "3d6"),
            ("sentenca-em-aberto", "6d8", "8d8", "8d8"),
            ("sepultura-circular", null, "4d8", "4d8"),
            ("tempestade-engarrafada", "12d8", "15d8", "10d8"),
            ("tribunal-de-vidro", null, "4d8", "4d8")
        ];
        foreach (var (id, basic, student, full) in examples)
        {
            var caster = new RuleState(Input("ocultista"), campaignRules: expanded);
            caster.Set(ParanormalProgression.LevelKey, 17);
            ParanormalRituals.Apply(caster, new("ritual-register", Option: id, Ritual: new(Stage: 17)),
                ParanormalProgression.Read(caster, expanded));
            var actor = caster.Export();
            foreach (var (form, expression) in new[] { ("base", basic), ("discente", student), ("verdadeiro", full) })
            {
                var effect = new RuleCommand("ritual-known-effect", Option: id, Ritual: new(form));
                if (expression is null)
                {
                    Reject(() => SheetRuleActions.Apply(System, actor, effect, _ => 1, expanded));
                    continue;
                }
                var result = SheetRuleActions.Apply(System, actor, effect, _ => 1, expanded);
                Check(result.Character == actor && result.Rolls.Single().Total == int.Parse(expression.Split('d')[0]),
                    $"Rolagem independente de {id} na forma {form}.");
            }
            var additional = new RuleCommand("ritual-known-effect", Option: id, Ritual: new("verdadeiro", Secondary: true));
            var expected = id switch { "banquete-de-espinhos" => 5, "bilhar-de-luz" or "catedral-de-nervos" => 3,
                "maos-sob-a-pele" => 2, "roleta-de-cores" => 1, _ => 0 };
            if (expected == 0) Reject(() => SheetRuleActions.Apply(System, actor, additional, _ => 1, expanded));
            else
            {
                var second = SheetRuleActions.Apply(System, actor, additional, _ => 1, expanded);
                Check(second.Character == actor && second.Rolls.Single().Total == expected, $"Efeito adicional de {id}.");
            }
        }
    }

    private static void VerifyHorde()
    {
        var profile = new ThreatHorde(25, 10, 16);
        Check(ParanormalHorde.Read(profile, 101) is { Active: 5, DamageMultiplier: 3, AdditionalPresenceDice: 3 } &&
            ParanormalHorde.Read(profile, 100) is { Active: 4, DamageMultiplier: 3, AdditionalPresenceDice: 2 } &&
            ParanormalHorde.Read(profile, 0) is { Active: 0, DamageMultiplier: 0, AdditionalPresenceDice: 0 },
            "Horda conserva o arredondamento de PV e os patamares de dano e Presença.");
        var sheet = new ParanormalThreatSheet { Kind = "paranormal", Element = "sangue", Challenge = 160, Horde = profile,
            Attacks = [new("garras", "Garras", Damage: "1d6+2")], Presence = new(true, 13, "1d6") };
        var damage = ParanormalThreatRules.Apply(sheet, 100, 400, new("attack-damage", "garras"), _ => 3);
        Check(damage.Sheet == sheet && damage.Health == 100 && damage.Rolls.Single().Total == 15 &&
            damage.Rolls.Single().Rolls.SequenceEqual([3]), "O multiplicador afeta o total registrado e preserva a ficha.");
        var modified = ParanormalThreatRules.Apply(sheet, 100, 400, new("horde-capable", Amount: 1), _ => 3);
        Check(modified.Sheet.Horde?.CapableAttackers == 1 && modified.Rolls.Length == 0, "O mestre controla a participação da horda.");
        var fear = ParanormalThreatRules.Apply(modified.Sheet, 100, 400, new("presence"), _ => 3);
        Check(fear.Rolls.Single().Total == 9 && fear.Health == 100, "Presença usa o número de integrantes ativos.");
        Reject(() => ParanormalThreatRules.Apply(sheet, 0, 400, new("attack", "garras"), _ => 3));
        Reject(() => ParanormalThreatRules.Apply(sheet, 100, 400, new("boss-start", Boss: new(2, 2)), _ => 3, bossEnabled: true));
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

    private static void VerifyEstudosOrigins()
    {
        var rules = new ParanormalCampaignRules { Options = ["estudos-origens"], AllowedMaterials = ["estudos-outro-lado"] };
        var origins = ParanormalOriginCatalogue.Available(rules);
        Check(origins.Length == 61 && EstudosOrigins.Entries.Select(item => item.Code).Distinct().Count() == 61 &&
            ParanormalOriginCatalogue.Available(rules with { AllowedMaterials = [], Options = ["estudos-todas"] })
                .Select(item => item.Id).Distinct().Count() == 106, "Origens homônimas mantêm seus identificadores por fonte.");
        Check(ParanormalOriginCatalogue.RequiresMaster(rules, "amalgamado") &&
            ParanormalOriginCatalogue.Available(rules with { Options = [] }).Length == 0, "A campanha habilita Estudos e o mestre confirma a origem dupla.");
        var skills = origins.SelectMany(entry => new[] { entry.First!, entry.Second! }).Concat(Skills).Distinct().ToArray();
        var schema = System with { Fields = [.. System.Fields, .. skills.Except(Skills)
            .Select(skill => Field("per_" + skill, "number", $"{{agilidade}}d20kh1+{{per_{skill}}}"))] };
        VerifyConsciousness(schema, rules);
        foreach (var item in origins)
        {
            var state = new RuleState(Input("combatente"), campaignRules: rules);
            ParanormalAttributes.Assign(state, new(2, 1, 3, 1, 2));
            var origin = ParanormalTraining.Read(schema, state, 1)!.Origins.Single(entry => entry.Value == item.Id);
            var granted = origin.Slots.Select(slot => slot.First().Value).ToArray();
            string[] classSkills = ["per_luta", "per_reflexos"];
            var assigned = granted.Union(classSkills).ToArray();
            var free = skills.Select(skill => "per_" + skill).Except(assigned).Take(8 - assigned.Length).ToArray();
            ParanormalTraining.Apply(schema, state, 1, new("training-initial", Training: new(granted, classSkills, free, item.Id)));
            var view = ParanormalTraining.Read(schema, state, 1)!;
            if (item.Id == "paramedico")
            {
                state.Fields.Remove("per_medicina");
                Check(D20Checks.Expression(schema, state, "per_medicina", additionalModifier: 5) == "2d20kh1+10" &&
                    !state.Fields.ContainsKey("per_medicina"), "Treino e Triagem Rápida sem bônus manual preenchido.");
                Reject(() => WeaponActions.Resolve("{agilidade}d20kh1+{per_inexistente}", state, true, "per_medicina"));
            }
            Check(view.Origin?.Id == item.Id && view.Ranks.Length == 8 && granted.All(key => state.ParanormalSkill(key) == 5) &&
                ParanormalTraining.Validate(schema, state) is null, $"Treinamento de {item.Label}.");
            var used = new RuleCommand("origin-use", Amount: 1);
            if (view.Origin!.Limit is null) Reject(() => EstudosOrigins.RegisterUse(state, used));
            else
            {
                var mana = state.Mana;
                EstudosOrigins.RegisterUse(state, used);
                Check(ParanormalTraining.Read(schema, state, 1)!.OriginUsed && state.Mana == mana, "Registro manual sem gasto de PE.");
                Reject(() => EstudosOrigins.RegisterUse(state, used));
                EstudosOrigins.RegisterUse(state, used with { Amount = 0 });
            }
        }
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

    private static void VerifyInventory()
    {
        var rules = new ParanormalCampaignRules
        {
            Options = ["estudos-origens"], InitialRank = "operador",
            AllowedMaterials = ["ordem-1.3", "sobrevivendo-1.3", "estudos-outro-lado"]
        };
        var state = new RuleState(Input("combatente"), campaignRules: rules);
        ParanormalAttributes.Assign(state, new(2, 0, 3, 2, 2));
        ParanormalTraining.Apply(System, state, 1, new("training-initial", Training: new(
            ["per_atletismo", "per_profissao_1"], ["per_luta", "per_fortitude"],
            ["per_acrobacia", "per_investigacao", "per_reflexos", "per_vontade"], "estivador")));
        var inventory = new ParanormalInventoryTotals()
            .Add(1, null).Add(3, new(0.5m, 1, Requisitioned: true))
            .Add(4, new(1, 2)).Add(1, new(5m, 2, Carried: false, Requisitioned: true))
            .Add(2, new(0, 1, Reference: ParanormalEquipmentCatalogue.MilitaryBackpack));
        var view = ParanormalInventory.Read(state, inventory);
        Check(view is { Spaces: 5.5m, Unclassified: 1, Capacity: 6, Maximum: 12, Overloaded: false } &&
            view.Requisitioned.SequenceEqual(new[] { 3, 1, 0, 0 }) &&
            view.Rank.Limits.SequenceEqual(new[] { 3, 1, 0, 0 }),
            "Espaços fracionários, armazenamento, requisições e os bônus independentes de mochila e Estivador.");
        Check(view.Catalogue.Single(entry => entry.Id == "sh-antibiotico").Spaces == 0.5m &&
            !ParanormalEquipmentCatalogue.Available(new()).Any(entry => entry.Material == "sobrevivendo-1.3"),
            "A referência de Sobrevivendo ao Horror respeita o material permitido.");
        var overload = SheetRuleActions.Describe(System, state.Export(), rules, inventory.Add(2, new(1, null)));
        Check(overload.Progression!.Inventory!.Overloaded && overload.Checks!["per_acrobacia"].Expression == "2d20kh1+0",
            "Sobrecarga aplica -5 às perícias correspondentes sem salvar uma condição manual.");
        Check(!state.State.ContainsKey("cond_sobrecarregado") &&
            ParanormalInventory.Read(state, inventory.Add(10, new(1, null))).OverMaximum,
            "Excesso do teto pode ser diagnosticado sem alterar a ficha.");
        Check(new ParanormalItemProfile(0.001m, 1).Validate() is not null &&
            new ParanormalItemProfile(1, null, Requisitioned: true).Validate() is not null,
            "Espaços e categoria de requisições são validados.");
    }

    private static void VerifyBossEconomy()
    {
        var baseSheet = new ParanormalThreatSheet { Challenge = 650, Effort = 4, MaxEffort = 5 };
        static int NoRoll(int _) => throw new InvalidOperationException("Economia de ações não deve gerar rolagens.");
        ThreatResult Confirm(ParanormalThreatSheet sheet, ThreatCommand command) =>
            ParanormalThreatRules.Apply(sheet, 30, 35, command, NoRoll, bossEnabled: true);
        Reject(() => ParanormalThreatRules.Apply(baseSheet, 30, 35, new("boss-start"), NoRoll));
        Reject(() => Confirm(baseSheet, new("boss-start", Boss: new(4, 3))));
        var boss = Confirm(baseSheet, new("boss-start", Boss: new(3, 3))).Sheet;
        Check(boss.SoloBoss == new ThreatBossRound(1, 3, 5, 3), "Guia p. 7: VD 650 permite três turnos e cinco pontos.");
        boss = Confirm(boss, new("boss-turn")).Sheet;
        boss = Confirm(boss, new("boss-spend", "special")).Sheet;
        boss = Confirm(boss, new("boss-spend", "attack")).Sheet;
        Reject(() => Confirm(boss, new("boss-spend", "move")));
        boss = Confirm(boss, new("boss-reaction")).Sheet;
        Check(boss.SoloBoss is { CompletedTurns: 1, SpentPoints: 5, UsedReactions: 1 },
            "Turnos, pontos e reações especiais têm contadores independentes.");
        var next = Confirm(boss, new("boss-next-round"));
        Check(next.Sheet.SoloBoss == new ThreatBossRound(2, 3, 5, 3) &&
            next is { Health: 30, Rolls.Length: 0 } && next.Sheet.Effort == 4 && baseSheet.SoloBoss is null,
            "A rodada seguinte renova os contadores sem efeitos sobre recursos nem ficha original.");
    }

    private static void VerifyConsciousness(SystemDefinition schema, ParanormalCampaignRules rules)
    {
        var s = new RuleState(Input("combatente"), campaignRules: rules);
        ParanormalAttributes.Assign(s, new(2, 1, 3, 1, 2));
        ParanormalTraining.Apply(schema, s, 1, new("training-initial", Training: new(
            ["per_intuicao","per_vontade"], ["per_luta","per_reflexos"],
            ["per_iniciativa","per_acrobacia","per_crime","per_pilotagem"], "amalgamado")));
        s.Set("cond_abalado", -1);
        var first = s.Export();
        var create = new RuleCommand("consciousness-create", 1, "ocultista", CompanionName: "Íris",
            Training: new([], ["per_ocultismo","per_vontade"],
                ["per_ciencias","per_medicina","per_tecnologia","per_atletismo","per_diplomacia"]));
        CharacterSheetState Apply(CharacterSheetState input, RuleCommand command) =>
            SheetRuleActions.Apply(schema, input, command, _ => 3, rules).Character;
        Reject(() => Apply(first, create with { Amount = 0 }));
        Reject(() => Apply(first, create with { Training = null }));
        Reject(() => Apply(first with { Health = 18, MaxHealth = 20 }, create));
        var paired = Apply(first, create);
        Check(paired is { MaxHealth: 14, MaxMana: 3, MaxSanity: 12, Mana: 3, Health: 8, Sanity: 7 },
            "Os menores máximos são independentes, e o vínculo não cura.");
        Reject(() => Apply(paired, create));
        Reject(() => Apply(paired, new("origin-use", 1)));
        Check(SheetRuleActions.ValidateStateAccess(schema, paired.Fields!, first.Fields!, false) is not null,
            "Autossalvamento não remove o vínculo.");
        var swap = new RuleCommand("consciousness-switch", Option: "combat");
        Reject(() => Apply(paired with { Mana = 1 }, swap));
        var active = Apply(paired, swap);
        var second = new RuleState(active, campaignRules: rules);
        Check(active is { Name: "Íris", Health: 8, Sanity: 7, Mana: 1 } && second.Get("pe_turno") == 2 &&
            second.Get("cond_abalado") == -1 && second.N("intelecto") == 1 && second.N("presenca") == 3 &&
            second.N("agilidade") == 2 && second.Text("classe_regra") == "ocultista" &&
            ParanormalTraining.Bonus(second, "per_luta") == 0 && ParanormalTraining.Bonus(second, "per_ocultismo") == 5,
            "A troca mantém o corpo e separa perícias e atributos mentais.");
        Reject(() => Apply(active with { Mana = 3 }, swap));
        var roll = SheetRuleActions.Apply(schema, active, new("test", Option: "per_ocultismo"), _ => 7, rules);
        Check(roll.Character == active && roll.Rolls.Length == 1, "O teste da consciência ativa preserva as duas fichas.");
        var nextScene = Apply(active with { Mana = 3 }, new("scene"));
        var original = Apply(nextScene, swap with { Option = "outside" });
        var back = new RuleState(original);
        Check(original.Name == first.Name && original.Mana == 1 && back.N("intelecto") == 3 &&
            ParanormalTraining.Bonus(back, "per_luta") == 5 && back.Text("classe_regra") == "combatente",
            "Ao voltar, a primeira consciência mantém as próprias escolhas.");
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
