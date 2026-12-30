namespace Chronicles.Domain;

// OP 1.3 pp. 174–175. The table confirms timing, recipients and consequences.
internal static class ParanormalOptionalRolls
{
    public static string Roll(RuleState state, string action, ParanormalCampaignRules? rules)
    {
        if (action is "injury-test" or "injury-location")
        {
            RuleState.Require(rules?.Has("lesoes") == true, "Ative Lesões.");
            if (action == "injury-test")
                return $"Lesões · Vigor {state.Roll(D20Checks.ParanormalExpression(state, "vigor", 0))} · DT 10.";
            var location = state.Roll("1d6");
            string[] effects = ["Agilidade", "Força", "Intelecto", "Presença", "Vigor", "sem perda"];
            return $"Lesões · {location} · {effects[location - 1]}. A mesa registra a perda permanente de 1 ponto quando aplicável.";
        }
        RuleState.Require(rules?.Has("inspiracao-resoluta") == true, "Ative Inspiração Resoluta.");
        if (action == "resolute-recovery")
            return $"Resoluto · {state.Roll("4d8+4")} PV e {state.Roll("2d6")} PE para recuperação manual.";
        var result = state.Roll("1d10");
        var effect = result switch
        {
            <= 2 => "Chamas da Vingança · +5 no ataque contra o responsável pela morte até o fim da cena",
            <= 4 => "Força do Ódio · +2 FOR nesta cena e uma ação padrão extra no próximo turno",
            <= 6 => "Mente em Luto · resistência mental 10 nesta cena",
            <= 8 => "Resoluto · role a recuperação de PV e PE separadamente",
            _ => "Loucura Selvagem · fim da paralisia e uma ação padrão extra no próximo turno"
        };
        return $"Inspiração Resoluta · {result} · {effect}. Escolha outro personagem e confirme o efeito na mesa.";
    }
}
