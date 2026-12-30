namespace Chronicles.Domain;

public sealed record PursuitSetup(string Role, string Transport, string Length, int Difficulty);
public sealed record PursuitView(PursuitSetup? Setup, int Successes, int Failures, int SuccessGoal, int FailureLimit, int ExtraEfforts,
    string? Skill, bool Enabled, bool Closed, RuleChoice[] Moves, RuleChoice[] Alternatives);

public static class ParanormalPursuits
{
    public const string Option = "perseguicoes";
    private const string Prefix = "op_perseguicao_";
    private const string Role = Prefix + "papel", Transport = Prefix + "transporte", Length = Prefix + "duracao",
        Difficulty = Prefix + "dt", Successes = Prefix + "sucessos", Failures = Prefix + "falhas", Efforts = Prefix + "esforcos",
        UsedSkill = Prefix + "uso_";
    private static readonly string[] Roles = ["hunter", "prey"];
    private static readonly (string Id, string Skill)[] Transports = [("foot", "per_atletismo"), ("vehicle", "per_pilotagem"), ("mount", "per_adestramento")];
    // Sobrevivendo ao Horror v1.3, pp. 90–91.
    private static readonly (string Id, int Goal, int Limit)[] Lengths =
        [("standard", 3, 3), ("short", 2, 2), ("long", 5, 3), ("extended", 7, 3)];

    public static bool Reserved(string key) => key.StartsWith(Prefix, StringComparison.Ordinal);
    public static bool Handles(string action) => action is "pursuit-start" or "pursuit-roll" or "pursuit-support" or "pursuit-confirm" or "pursuit-close";

    public static PursuitView Read(SystemDefinition system, RuleState state)
    {
        var enabled = state.CampaignRules?.Has(Option) == true;
        if (state.Get(Role) == 0) return new(null, 0, 0, 0, 0, 0, null, enabled, false, [], []);
        var transport = Transports[state.Get(Transport) - 1];
        var length = Lengths[state.Get(Length) - 1];
        var role = Roles[state.Get(Role) - 1];
        var successes = state.Get(Successes);
        var failures = state.Get(Failures);
        var closed = successes == length.Goal || failures == length.Limit;
        var alternatives = system.Fields.Where(field => field.Key.StartsWith("per_", StringComparison.Ordinal) &&
                field.Key.Length <= 40 && field.Key != transport.Skill && field.Type == "number" && field.RollExpression is not null &&
                state.Get(UsedSkill + field.Key) == 0 && ParanormalTraining.CanTest(state, field.Key))
            .Select(field => new RuleChoice(field.Key, field.Label)).ToArray();
        RuleChoice[] moves = !enabled || closed ? [] :
        [
            new("regular", "Prosseguir"),
            .. (transport.Id == "foot" ? new RuleChoice[] { new("shortcut", "Cortar caminho"), new("effort", "Esforço extra"),
                new("sacrifice", "Sacrifício") } : []),
            .. (transport.Id == "foot" && role == "prey" ? new RuleChoice[] { new("obstacle", "Criar obstáculo") } : []),
            .. (transport.Id == "foot" && role == "prey" && HasRoll(system, "per_luta")
                ? new RuleChoice[] { new("hinder", "Atrapalhar") } : []),
            .. (transport.Id == "foot" && role == "prey" && successes > 0 && HasRoll(system, "per_furtividade")
                ? new RuleChoice[] { new("hide", "Despistar") } : []),
            .. (alternatives.Length > 0 ? new RuleChoice[] { new("alternate", "Usar outra perícia") } : [])
        ];
        return new(new(role, transport.Id, length.Id, state.Get(Difficulty)), successes, failures, length.Goal, length.Limit,
            state.Get(Efforts), transport.Skill, enabled, closed, moves, alternatives);
    }

    public static string? Validate(RuleState state)
    {
        if (state.Get(Role) == 0)
            return state.State.Keys.Any(Reserved) ? "Registro de perseguição incompleto." : null;
        if (state.Get(Role) is < 1 or > 2 || state.Get(Transport) is < 1 or > 3 || state.Get(Length) is < 1 or > 4 ||
            state.Get(Difficulty) is < 0 or > 9999 || state.Get(Efforts) is < 0 or > 9)
            return "Configuração de perseguição inválida.";
        var length = Lengths[state.Get(Length) - 1];
        var successes = state.Get(Successes);
        var failures = state.Get(Failures);
        if (successes < 0 || successes > length.Goal || failures < 0 || failures > length.Limit ||
            successes == length.Goal && failures == length.Limit)
            return "Contadores de perseguição inválidos.";
        return state.State.Any(pair => Reserved(pair.Key) && pair.Key is not (Role or Transport or Length or Difficulty or Successes or Failures or Efforts) &&
            !(pair.Key.StartsWith(UsedSkill + "per_", StringComparison.Ordinal) && pair.Value == 1))
            ? "Histórico de perícias da perseguição inválido." : null;
    }

    public static string Apply(SystemDefinition system, RuleState state, RuleCommand command)
    {
        if (command.Action == "pursuit-close")
        {
            RuleState.Require(state.Get(Role) != 0, "Abra uma perseguição antes de encerrá-la.");
            foreach (var stateKey in state.State.Keys.Where(Reserved).ToArray()) state.Set(stateKey, 0);
            return "Registro de perseguição encerrado.";
        }
        RuleState.Require(state.CampaignRules?.Has(Option) == true, "Habilite Perseguições na campanha.");
        if (command.Action == "pursuit-start") return Start(system, state, command.Pursuit);
        var view = Read(system, state);
        var move = command.Option;
        RuleState.Require(view.Setup is not null && !view.Closed && view.Moves.Any(choice => choice.Value == move),
            "Selecione uma ação disponível de uma perseguição em andamento.");
        var key = move switch { "hide" => "per_furtividade", "alternate" => command.Expression ?? "", _ => view.Skill! };
        if (move == "alternate")
            RuleState.Require(view.Alternatives.Any(choice => choice.Value == key), "Selecione uma perícia alternativa ainda disponível.");
        if (command.Action == "pursuit-support")
        {
            if (move == "obstacle")
            {
                var attribute = command.Expression ?? "forca";
                RuleState.Require(ParanormalAttributes.Choices.Any(x => x.Value == attribute) &&
                    system.Fields.Any(field => field.Key == attribute && field.Type == "number"),
                    "Escolha um atributo aprovado pela mesa.");
                var check = D20Checks.ParanormalExpression(state, attribute, command.Circumstance);
                return $"Criar obstáculo · {state.Roll(check)} contra DT 15. Se confirmado, reduza a DT de Atletismo da rodada em 5.";
            }
            RuleState.Require(move == "hinder", "Esta ação não oferece teste auxiliar.");
            var fight = D20Checks.Expression(system, state, "per_luta", additionalModifier: command.Circumstance);
            return $"Atrapalhar · Luta {state.Roll(fight)} contra Luta ou Reflexos. Se confirmado, a outra presa usa −2 dados em Atletismo.";
        }
        if (command.Action == "pursuit-roll")
        {
            RuleState.Require(move != "sacrifice", "Sacrifício exige a confirmação da falha, sem teste.");
            var diceAdjustment = move switch { "shortcut" => -2, "effort" => 1, "obstacle" or "hinder" => -1, _ => 0 };
            if (command.PursuitContext is { } context)
            {
                RuleState.Require(view.Setup!.Transport == "foot" && (!context.Hindered || view.Setup.Role == "prey"),
                    "Os ajustes da rodada exigem uma perseguição a pé. Só presas podem ser atrapalhadas.");
                if (context.Sacrifice) diceAdjustment++;
                if (context.Hindered && key == "per_atletismo") diceAdjustment -= 2;
            }
            var expression = D20Checks.Expression(system, state, key, additionalModifier: command.Circumstance, additionalDice: diceAdjustment);
            var total = state.Roll(expression);
            var reduction = key == "per_atletismo" && command.PursuitContext?.Obstacle == true ? 5 : 0;
            var difficulty = view.Setup!.Difficulty == 0 ? "teste oposto" : $"DT {view.Setup.Difficulty - reduction}";
            var effort = move == "effort" ? $" Esforço extra: referência de {view.ExtraEfforts + 1}d4 PV para a mesa." : "";
            return $"{system.Fields.Single(field => field.Key == key).Label}: {total} · {difficulty}.{effort}";
        }
        RuleState.Require(command.Amount is 0 or 1, "Confirme sucesso ou falha conforme a decisão da mesa.");
        var succeeded = command.Amount == 1;
        RuleState.Require(move != "sacrifice" || !succeeded, "Em Sacrifício, confirme uma falha.");
        if (succeeded) state.Set(Successes, Math.Min(view.SuccessGoal, view.Successes + (move is "shortcut" or "hide" ? 2 : 1)));
        else state.Set(Failures, Math.Min(view.FailureLimit, view.Failures + (move == "hide" ? 2 : 1)));
        if (move == "effort") state.Set(Efforts, view.ExtraEfforts + 1);
        if (move == "alternate") state.Set(UsedSkill + key, 1);
        return succeeded ? "Sucesso confirmado pela mesa." : "Falha confirmada pela mesa.";
    }

    private static string Start(SystemDefinition system, RuleState state, PursuitSetup? setup)
    {
        RuleState.Require(state.Get(Role) == 0 && setup is not null, "Encerre a perseguição atual antes de abrir outra.");
        var role = Array.IndexOf(Roles, setup!.Role);
        var transport = Array.FindIndex(Transports, item => item.Id == setup.Transport);
        var length = Array.FindIndex(Lengths, item => item.Id == setup.Length);
        RuleState.Require(role >= 0 && transport >= 0 && length >= 0 && setup.Difficulty is >= 0 and <= 9999,
            "Selecione papel, transporte, duração e DT válidos.");
        RuleState.Require(HasRoll(system, Transports[transport].Skill), "O modelo precisa da perícia de perseguição selecionada.");
        state.Set(Role, role + 1); state.Set(Transport, transport + 1); state.Set(Length, length + 1);
        state.Set(Difficulty, setup.Difficulty);
        return "Perseguição registrada.";
    }

    private static bool HasRoll(SystemDefinition system, string key) =>
        system.Fields.Any(field => field.Key == key && field.Type == "number" && field.RollExpression is not null);
}

public sealed record PursuitRound(bool Obstacle = false, bool Sacrifice = false, bool Hindered = false);
