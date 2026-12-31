namespace Chronicles.Domain;

public sealed record ParanormalTrainingSelection(string[]? Origin, string[]? Class, string[]? Choices, string? OriginId = null);
public sealed record ParanormalTrainingStage(int Level, int Budget, int Used, RuleChoice[] Eligible);
public sealed record ParanormalTrainingRank(string Key, string Label, int Bonus);
public sealed record ParanormalOriginChoice(string Value, string Label, string Material, RuleChoice[][] Slots, bool MasterOnly,
    EstudosOrigin? Details = null)
{
    public OriginAbility? BaseAbility => ParanormalOriginBenefits.Get(Value);
}
public sealed record ParanormalTrainingView(bool Registered, int InitialChoices, RuleChoice[][] ClassSkills,
    RuleChoice[] Skills, ParanormalTrainingStage[] Stages, ParanormalTrainingRank[] Ranks,
    ParanormalOriginChoice[] Origins, bool ManualOrigin, EstudosOrigin? Origin = null, bool OriginUsed = false);

public static class ParanormalTraining
{
    private const string Prefix = "op_pericia_";
    private const string Initial = Prefix + "classe";
    private static readonly int[] Levels = [0, 7, 14];
    private static readonly string[] TrainingRequired = ["per_ciencias", "per_crime", "per_ocultismo", "per_pilotagem",
        "per_profissao", "per_profissao_1", "per_profissao_2", "per_religiao", "per_tatica", "per_tecnologia"];
    private sealed record ClassTraining(int Initial, int Advancement, string[][] Skills);
    private static readonly ClassTraining[] Classes =
    [
        new(1, 2, [["per_luta", "per_pontaria"], ["per_fortitude", "per_reflexos"]]),
        new(7, 5, []),
        new(3, 3, [["per_ocultismo"], ["per_vontade"]]),
        new(1, 0, [])
    ];

    private static int ClassId(string name) => name switch
    {
        "combatente" => 1, "especialista" => 2, "ocultista" => 3, ParanormalSurvivor.Id => 4, _ => 0
    };

    private static RuleChoice[] Skills(SystemDefinition system) => system.Fields
        .Where(field => field.Key.StartsWith("per_", StringComparison.Ordinal) && field.Type == "number" &&
            field.RollExpression is not null && field.Key.Length <= 48)
        .Select(field => new RuleChoice(field.Key, field.Label)).ToArray();

    public static bool Registered(RuleState state) => state.Get(Initial) != 0;
    public static bool Reserved(string key) => key.StartsWith(Prefix, StringComparison.Ordinal);
    public static bool CanTest(RuleState state, string skill) => state.Get(Initial) == 0 || !TrainingRequired.Contains(skill) ||
        Bonus(state, skill) >= 5 || skill == "per_ocultismo" &&
        state.CampaignRules?.Has("nex-experiencia") == true && state.N("nex") >= 25;
    private static string Key(int level, string skill) => $"{Prefix}{level}_{skill}";
    public static int Bonus(RuleState state, string skill)
    {
        var manual = state.ParanormalSkillDetail(skill, "treino");
        var managed = Levels.Select(level => state.Get(Key(level, skill))).Max() * 5;
        return managed == 0 ? manual : Math.Max(manual, managed);
    }

    public static ParanormalTrainingView? Read(SystemDefinition system, RuleState state, int level)
    {
        var id = state.Get(Initial);
        var registered = id != 0;
        if (!registered) id = ClassId(ParanormalIdentity.Class(state));
        var initial = ParanormalAttributes.Read(state, level).Initial;
        if (id < 1 || id > Classes.Length || initial is null) return null;
        var training = Classes[id - 1];
        var skills = Skills(system);
        var groups = training.Skills.Select(group => skills.Where(skill => group.Contains(skill.Value)).ToArray()).ToArray();
        if (groups.Any(group => group.Length == 0) ||
            !registered && skills.Length < training.Initial + initial.Intelecto + groups.Length + 2) return null;
        var ranks = skills.Select(skill => new ParanormalTrainingRank(skill.Value, skill.Label, Bonus(state, skill.Value)))
            .Where(rank => rank.Bonus > 0).ToArray();
        var intellect = ParanormalAttributes.Permanent(state, "intelecto");
        var stages = registered ? Levels.Where(stage => stage <= level).Select(stage =>
        {
            var budget = stage == 0 ? intellect - initial.Intelecto + state.Get(ParanormalSurvivor.ExtraSkills) + (ParanormalSurvivor.Path(state, "esperto") ? 1 : 0) : training.Advancement + intellect;
            var used = skills.Count(skill => state.Get(Key(stage, skill.Value)) > 0);
            if (stage == 0) used -= state.Get(Prefix + "saldo_inicial");
            return new ParanormalTrainingStage(stage, budget, used,
                skills.Where(skill => Eligible(state, stage, skill.Value)).ToArray());
        }).ToArray() : [];
        var origins = Origins(system, state.CampaignRules, skills);
        return new(registered, training.Initial + initial.Intelecto, groups, skills, stages, ranks, origins,
            state.CampaignRules?.AllowedOrigins is not { Length: > 0 }, EstudosOrigins.Current(state), state.Get(EstudosOrigins.Used) == 1);
    }

    public static ParanormalOriginChoice[] Origins(SystemDefinition system, ParanormalCampaignRules? rules) =>
        Origins(system, rules, Skills(system));

    private static ParanormalOriginChoice[] Origins(SystemDefinition system, ParanormalCampaignRules? rules, RuleChoice[] skills) =>
        system.Fields.Any(field => field.Key == "origem" && field.Type == "text")
            ? ParanormalOriginCatalogue.Available(rules).Select(origin =>
                new ParanormalOriginChoice(origin.Id, origin.Label, origin.Material,
                    [ParanormalOriginCatalogue.Slot(skills, origin.First), ParanormalOriginCatalogue.Slot(skills, origin.Second)],
                    ParanormalOriginCatalogue.RequiresMaster(rules, origin.Id),
                    EstudosOrigins.Entries.FirstOrDefault(entry => entry.Id == origin.Id)))
                .Where(origin => origin.Slots.All(slot => slot.Length > 0)).ToArray()
            : [];

    private static bool Eligible(RuleState state, int level, string skill)
    {
        if (state.Get(Key(level, skill)) != 0) return false;
        var bonus = Bonus(state, skill);
        return level == 0 ? bonus <= 0 : bonus == 5 || level == 14 && bonus == 10;
    }

    public static string Apply(SystemDefinition system, RuleState state, int level, RuleCommand command)
    {
        var view = Read(system, state, level) ?? throw new ArgumentException("Registre a distribuição inicial de atributos e escolha uma das classes básicas.");
        if (command.Action == "training-initial")
        {
            RuleState.Require(!view.Registered, "A distribuição de perícias iniciais já foi registrada.");
            var selection = command.Training;
            var origin = ReadChoices(view, selection?.Origin, 2);
            var originId = selection?.OriginId;
            if (!string.IsNullOrEmpty(originId))
            {
                var catalogue = view.Origins.SingleOrDefault(option => option.Value == originId);
                RuleState.Require(catalogue is not null &&
                    catalogue.Slots.Select((slot, index) => slot.Any(skill => skill.Value == origin[index])).All(allowed => allowed),
                    "Escolha uma origem permitida e confirme as perícias que ela concede.");
                state.Fields["origem"] = System.Text.Json.JsonSerializer.SerializeToElement(catalogue!.Label);
                ParanormalOriginBenefits.Register(state, catalogue.Value);
                if (catalogue.Details is { } details) state.Set(EstudosOrigins.Key, details.Code);
                if (catalogue.Value == "estivador") state.Set(ParanormalOriginCatalogue.EstivadorKey, 1);
            }
            else RuleState.Require(view.ManualOrigin, "Selecione uma das origens permitidas pela campanha.");
            var fromClass = ReadChoices(view, selection?.Class, view.ClassSkills.Length);
            for (var index = 0; index < fromClass.Length; index++)
                RuleState.Require(view.ClassSkills[index].Any(skill => skill.Value == fromClass[index]), "Escolha uma perícia de cada grupo da classe.");
            var fixedSkills = origin.Union(fromClass, StringComparer.Ordinal).ToArray();
            var extra = ReadChoices(view, selection?.Choices, view.InitialChoices + origin.Length + fromClass.Length - fixedSkills.Length);
            RuleState.Require(!extra.Intersect(fixedSkills).Any(), "As escolhas livres devem ser diferentes das perícias já concedidas.");
            foreach (var skill in fixedSkills.Concat(extra)) state.Set(Key(0, skill), 1);
            state.Set(Initial, ClassId(ParanormalIdentity.Class(state)));
            state.Set(Prefix + "saldo_inicial", fixedSkills.Length + extra.Length);
            return "Treinamento inicial registrado.";
        }
        RuleState.Require(view.Registered, "Registre as perícias iniciais antes de avançar.");
        var stage = view.Stages.SingleOrDefault(item => item.Level == command.Amount);
        RuleState.Require(stage is not null && stage.Used < stage.Budget && stage.Eligible.Any(skill => skill.Value == command.Option),
            "A perícia ou o saldo de treinamento não está disponível neste marco.");
        state.Set(Key(stage!.Level, command.Option!), stage.Level == 0 ? 1 : Bonus(state, command.Option!) / 5 + 1);
        return "Treinamento de perícia registrado.";
    }

    internal static void Special(SystemDefinition system, RuleState state, string id, string[] fixedSkills, int free)
    {
        var granted = 0;
        foreach (var skill in fixedSkills)
        {
            RuleState.Require(Skills(system).Any(s=>s.Value == skill), "Perícia ausente na definição desta ficha.");
            if (Bonus(state, skill) > 0) { free++; continue; }
            state.Set(Key(0, skill), 1);
            granted++;
        }
        state.Set(Prefix + "saldo_inicial", state.Get(Prefix + "saldo_inicial") + granted);
        state.Set(Initial, ClassId(id));
        state.Set(ParanormalSurvivor.ExtraSkills, free);
    }

    private static string[] ReadChoices(ParanormalTrainingView view, string[]? choices, int count)
    {
        choices ??= [];
        RuleState.Require(choices.Length == count && choices.Distinct(StringComparer.Ordinal).Count() == count &&
            choices.All(key => view.Skills.Any(skill => skill.Value == key)), $"Escolha exatamente {count} perícias distintas neste grupo.");
        return choices;
    }

    public static string? Validate(SystemDefinition system, RuleState state)
    {
        var estivador = state.Get(ParanormalOriginCatalogue.EstivadorKey);
        var code = state.Get(EstudosOrigins.Key);
        var origin = EstudosOrigins.Entries.FirstOrDefault(entry => entry.Code == code);
        if (code != 0 && (origin is null || state.Get(Initial) == 0 || (origin.Id == "estivador") != (estivador == 1)) ||
            state.Get(EstudosOrigins.Used) is < 0 or > 1 || state.Get(EstudosOrigins.Used) == 1 && origin?.Limit is null)
            return "Origem de Estudos ou registro de uso inválido.";
        if (estivador is < 0 or > 1 || estivador == 1 && state.Get(Initial) == 0)
            return "A origem Estivador registrada está inválida.";
        if (!state.State.Keys.Any(Reserved)) return null;
        var id = state.Get(Initial);
        var skills = Skills(system);
        var keyLevels = skills.SelectMany(skill => Levels.Select(level => (Key: Key(level, skill.Value), Level: level)))
            .ToDictionary(item => item.Key, item => item.Level, StringComparer.Ordinal);
        if (id < 1 || id > Classes.Length || state.Get(Prefix + "saldo_inicial") < 1 ||
            state.State.Any(pair => Reserved(pair.Key) && pair.Key != Initial && pair.Key != Prefix + "saldo_inicial" &&
                (!keyLevels.TryGetValue(pair.Key, out var level) || !ValidRank(level, pair.Value))) ||
            state.Get(Prefix + "saldo_inicial") > skills.Count(skill => state.Get(Key(0, skill.Value)) == 1))
            return "A distribuição registrada de perícias está inválida.";
        return null;
    }

    private static bool ValidRank(int level, int rank) => level switch
    {
        0 => rank == 1, 7 => rank == 2, 14 => rank is 2 or 3, _ => false
    };
}
