namespace Chronicles.Domain;

// Sobrevivendo ao Horror 1.3, pp. 30–32, table 1.2 and p. 104.
public static class ParanormalSurvivor
{
    private const string Former = "op_sobrevivente_anterior";
    private const string OriginalPath = "op_sobrevivente_trilha";
    internal const string ExtraSkills = "op_sobrevivente_treino";
    private static readonly string[] Paths = ["sh-durao", "sh-esperto", "sh-esoterico"];
    public static int FormerStage(RuleState s) => s.Get(Former);
    public static bool Reserved(string key) => key is Former or OriginalPath or ExtraSkills;
    public static string? FormerPath(RuleState state) => Paths.ElementAtOrDefault(state.Get(OriginalPath) - 1);

    public const string Id = "sobrevivente";
    public const string StageKey = "op_sobrevivente_estagio";
    public static int Stage(RuleState state) => state.Get(StageKey);
    public static bool Available(ParanormalCampaignRules? rules) =>
        rules is not null && (rules.AllowedMaterials.Length == 0 || rules.AllowedMaterials.Contains(ParanormalOriginCatalogue.Horror));
    public static int InitialPoints(RuleState state) => Stage(state) > 0 || FormerStage(state) > 0 ? 8 : 9;
    public static bool Path(RuleState state, string id) => Stage(state) >= 2 && state.Get("op_trilha_sh-" + id) > 0 || FormerPath(state) == "sh-" + id;

    public static ParanormalResources Resources(RuleState state, int stage)
    {
        var gained = stage - 1;
        var bonus = Path(state, "durao") ? (stage >= 3 ? 6 : 4) : 0;
        return new(8 + state.N("vigor") + 2 * gained + bonus, 2 + state.N("presenca") + gained, 8 + 2 * gained);
    }

    // SH p. 32. Preserve what was earned as a survivor, then add only the listed benefits
    // and the normal class increments for levels after the first.
    public static ParanormalResources AgentResources(RuleState state, ParanormalResources classTotal)
    {
        var id = ParanormalIdentity.Class(state);
        var first = ParanormalProgression.BaseResources(id, 1, state.N("vigor"), state.N("presenca"))!;
        var survivor = Resources(state, FormerStage(state));
        var gain = id switch
        {
            "combatente" => new ParanormalResources(8, 0, 0),
            "especialista" => new ParanormalResources(4, 1, 4),
            "ocultista" => new ParanormalResources(0, 2, 8),
            _ => throw new ArgumentException("Classe de destino inválida.")
        };
        return new(survivor.Pv + gain.Pv + classTotal.Pv - first.Pv,
            survivor.Pe + gain.Pe + classTotal.Pe - first.Pe, survivor.San + gain.San + classTotal.San - first.San);
    }

    public static RuleChoice[] TrainingOptions(RuleState state)
    {
        var rules = state.CampaignRules;
        if (Stage(state) == 0 || !Available(rules) || rules!.Has("nex-experiencia") || rules.Has("determinacao") ||
            rules.MaximumNex < 5 || !ParanormalTraining.Registered(state)) return [];
        var permitted = ParanormalIdentity.Available(rules).Select(item => item.Value).ToHashSet();
        RuleChoice[] choices = [
            new("combatente:per_luta:per_fortitude","Combatente · Luta e Fortitude"),
            new("combatente:per_luta:per_reflexos","Combatente · Luta e Reflexos"),
            new("combatente:per_pontaria:per_fortitude","Combatente · Pontaria e Fortitude"),
            new("combatente:per_pontaria:per_reflexos","Combatente · Pontaria e Reflexos"),
            new("especialista","Especialista · seis perícias à escolha"),
            new("ocultista","Ocultista · Ocultismo, Vontade e duas à escolha")];
        return choices.Where(item => permitted.Contains(item.Value.Split(':')[0])).ToArray();
    }

    public static string Train(SystemDefinition system, RuleState state, string? option)
    {
        var choice = TrainingOptions(state).SingleOrDefault(c => c.Value == option)
            ?? throw new ArgumentException("Treinamento especial indisponível.");
        var parts = choice.Value.Split(':');
        var id = parts[0];
        var stage = Stage(state);
        var previous = Paths.FirstOrDefault(p=>state.Get("op_trilha_" + p) > 0);
        RuleState.Require(stage < 2 || previous is not null, "Registre a trilha de Sobrevivente antes do treinamento.");
        RuleState.Require(ParanormalAttributes.Read(state, 0).AvailableLevels.Length == 0, "Registre o aumento do terceiro estágio antes de avançar.");
        if (stage >= 4 && previous == "sh-esoterico")
            ParanormalRituals.RetainInitiated(state);
        if (previous is not null)
        {
            state.Set(OriginalPath, Array.IndexOf(Paths, previous) + 1);
            state.Set("op_trilha_" + previous, 0);
            state.Fields.Remove("trilha");
        }
        state.Set(Former, stage);
        state.Set(StageKey, 0);
        state.Field("nex", 5);
        var label = ParanormalIdentity.Classes.Single(c => c.Value == id).Label;
        state.Fields["classe"] = System.Text.Json.JsonSerializer.SerializeToElement(label);
        state.Fields["classe_regra"] = System.Text.Json.JsonSerializer.SerializeToElement(id);
        string[] fixedSkills = id switch { "combatente" => parts[1..], "ocultista" => ["per_ocultismo","per_vontade"], _ => [] };
        ParanormalTraining.Special(system, state, id, fixedSkills, id == "especialista" ? 6 : id == "ocultista" ? 2 : 0);
        if (system.Fields.Any(field=>field.Key == "proficiencias" && field.Type == "list"))
        {
            var known = state.Fields.TryGetValue("proficiencias", out var old) && old.ValueKind == System.Text.Json.JsonValueKind.Array
                ? old.EnumerateArray().Select(v=>v.GetString()).ToArray() : [];
            string[] added = id switch { "combatente" => ["Armas táticas", "Proteções leves"], "especialista" => ["Proteções leves"], _ => [] };
            state.Fields["proficiencias"] = System.Text.Json.JsonSerializer.SerializeToElement(known.Union(added));
        }
        ParanormalInventory.ChooseRank(state, state.CampaignRules!.InitialRank);
        return $"Treinamento especial · {choice.Label} · NEX 5%.";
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
