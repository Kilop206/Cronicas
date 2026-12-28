namespace Chronicles.Domain;

public static class ParanormalNarrativeCombat
{
    public const string Option = "combate-narrativo";

    // Sobrevivendo ao Horror pp. 119–120. The threat guide uses the same low mean.
    public static int Initiative(int dice, int bonus)
    {
        RuleState.Require(dice is >= 1 and <= 40, "Informe uma reserva de 1 a 40 d20 para a iniciativa.");
        return bonus + 3 * dice;
    }

    public static int Initiative(string expression)
    {
        RuleState.Require(DiceExpression.TryParse(expression, out var dice) && dice is { Sides: 20 },
            "O valor de Iniciativa exige um teste configurado com d20.");
        return Initiative(dice!.Count, dice.Modifier);
    }

    public static int Damage(string formula, RuleState state, int multiplier, string extra, int circumstance)
    {
        RuleState.Require(multiplier is >= 1 and <= 3, "A regra narrativa fornece valores de crítico ×2 e ×3. Confirme outros multiplicadores com a mesa.");
        var baseDamage = DamageFormula.Parse(formula, state).Sum(term => term.Sign * (term.Constant +
            term.Count * (multiplier == 1 ? (term.Sides + 1) / 2 : term.Sides * multiplier / 2m)));
        var extraDamage = DamageFormula.Parse(extra, state).Sum(term => term.Sign * (term.Constant + term.Count * ((term.Sides + 1) / 2)));
        return Math.Max(0, (int)Math.Floor(baseDamage + extraDamage + circumstance));
    }
}
