namespace Chronicles.Domain;

public sealed record ThreatBossRound(int Round, int Turns, int Points, int Reactions,
    int CompletedTurns = 0, int SpentPoints = 0, int UsedReactions = 0);
public sealed record ThreatBossSetup(int? Turns = null, int? Reactions = null);

public static class ParanormalBossEconomy
{
    public static bool Handles(string action) => action is "boss-start" or "boss-turn" or "boss-spend" or
        "boss-reaction" or "boss-next-round" or "boss-stop";

    public static string? Validate(int vd, ThreatBossRound? round)
    {
        if (round is null) return null;
        if (vd is < 0 or > 1000) return "O Guia cobre chefes com VD de 0 a 1000.";
        var guide = ParanormalThreatGuide.Recommend(vd).SoloBoss;
        return round.Round is < 1 or > 10000 || !Within(round.Turns, guide.Turns) || !Within(round.Reactions, guide.Reactions) ||
            round.Points != guide.ThreatPoints || round.CompletedTurns < 0 || round.CompletedTurns > round.Turns ||
            round.SpentPoints < 0 || round.SpentPoints > round.Points || round.UsedReactions < 0 || round.UsedReactions > round.Reactions
            ? "Os contadores de chefe solitário estão fora dos limites do Guia." : null;
    }

    // Guia v0.2, p. 7. These commands record a GM decision and do not perform the selected action.
    public static (ThreatBossRound? Round, string Message) Apply(ParanormalThreatSheet sheet, ThreatCommand command)
    {
        if (command.Action == "boss-stop")
            return (null, "Contagem de chefe solitário encerrada.");
        if (command.Action == "boss-start")
        {
            RuleState.Require(sheet.SoloBoss is null, "Encerre a contagem anterior antes de iniciar outra.");
            var guide = ParanormalThreatGuide.Recommend(sheet.Challenge).SoloBoss;
            var setup = command.Boss;
            var first = new ThreatBossRound(1, setup?.Turns ?? guide.Turns.Minimum, guide.ThreatPoints, setup?.Reactions ?? guide.Reactions.Minimum);
            if (Validate(sheet.Challenge, first) is { } error) throw new ArgumentException(error);
            return (first, "Contadores de chefe solitário iniciados.");
        }
        var round = sheet.SoloBoss ?? throw new ArgumentException("Inicie a contagem de chefe solitário.");
        switch (command.Action)
        {
            case "boss-turn":
                RuleState.Require(round.CompletedTurns < round.Turns, "Os turnos desta rodada foram registrados.");
                return (round with { CompletedTurns = round.CompletedTurns + 1 }, "Turno registrado pelo mestre.");
            case "boss-spend":
                var cost = command.Option switch
                {
                    "move" or "interact" or "prepare" => 1,
                    "attack" or "moderate-condition" => 2,
                    "special" => 3,
                    _ => throw new ArgumentException("Selecione uma ação da tabela do Guia.")
                };
                RuleState.Require(round.SpentPoints + cost <= round.Points, "Pontos de ameaça insuficientes nesta rodada.");
                return (round with { SpentPoints = round.SpentPoints + cost }, $"Gasto de {cost} pontos confirmado.");
            case "boss-reaction":
                RuleState.Require(round.UsedReactions < round.Reactions, "As reações especiais desta rodada foram registradas.");
                return (round with { UsedReactions = round.UsedReactions + 1 }, "Reação especial registrada pelo mestre.");
            case "boss-next-round":
                RuleState.Require(round.Round < 10000, "Encerre a contagem antes de iniciar outra rodada.");
                return (round with { Round = round.Round + 1, CompletedTurns = 0, SpentPoints = 0, UsedReactions = 0 },
                    "Nova rodada confirmada. Contadores renovados.");
            default: throw new ArgumentException("Ação de chefe desconhecida.");
        }
    }

    private static bool Within(int value, ThreatGuideRange range) => value >= range.Minimum && value <= range.Maximum;
}
