namespace Chronicles.Domain;

public static class EstudosDamageSteps
{
    public const string Option = "estudos-passos-dano";
    private static readonly (int Count, int Sides)[] Ladder =
    [
        (0, 0), (1, 2), (1, 3), (1, 4), (1, 6), (1, 8), (1, 10), (1, 12),
        (2, 8), (2, 10), (2, 12), (3, 10), (3, 12), (4, 10), (4, 12),
        .. Enumerable.Range(5, 36).SelectMany(count => new[] { (count, 10), (count, 12) })
    ];

    // Estudos do Outro Lado, Combate, Passos de Dano, revisão de 27/12/2026.
    public static string Shift(string source, RuleState state, int steps)
    {
        if (steps == 0) return source;
        RuleState.Require(steps is >= -80 and <= 80, "Informe o saldo entre −80 e 80 passos de dano.");
        var terms = DamageFormula.Parse(source, state);
        var dice = terms.Where(term => term.Count > 0).ToArray();
        var fixedBase = dice.Length == 0;
        RuleState.Require(!fixedBase || terms.Length == 1 && terms[0].Sign > 0 && terms[0].Constant > 0,
            "Separe o dano base numérico dos bônus fixos antes de aplicar os passos.");
        var twiceMean = fixedBase ? 2 * terms[0].Constant : dice.Sum(term => term.Sign * term.Count * (term.Sides + 1));
        var index = dice is [{ Sign: 1 } pool] ? Array.IndexOf(Ladder, (pool.Count, pool.Sides)) : -1;
        if (index < 0)
            index = Enumerable.Range(0, Ladder.Length)
                .OrderBy(position => Math.Abs(TwiceMean(Ladder[position]) - twiceMean))
                .ThenBy(position => TwiceMean(Ladder[position])).First();
        var next = Math.Max(0, index + steps);
        RuleState.Require(next < Ladder.Length, "O dano ajustado excede o limite técnico de 40 dados de base.");
        var (count, sides) = Ladder[next];
        var adjusted = count == 0 ? "1" : $"{count}d{sides}";
        foreach (var term in terms.Where(term => !fixedBase && term.Count == 0 && term.Constant != 0))
            adjusted += (term.Sign > 0 ? "+" : "-") + term.Constant;
        return adjusted;
    }

    private static int TwiceMean((int Count, int Sides) pool) => pool.Count == 0 ? 2 : pool.Count * (pool.Sides + 1);

    // Usos Extras de Atributos, Força. This is an extra die, independent of the
    // weapon's steps and critical multiplier. Keep the original saved expression.
    public static string? StrengthDie(int strength)
    {
        if (strength < 1) return null;
        var index = Array.IndexOf(Ladder, (1, 4)) + strength - 1;
        RuleState.Require(index < Ladder.Length, "Força acima da escala de dano suportada.");
        var pool = Ladder[index];
        return $"{pool.Count}d{pool.Sides}";
    }

    internal static string ReplaceStrength(RuleState state, ref string basis, ref string extra)
    {
        if (StrengthDie(state.N("forca")) is not { } die) return "";
        var replaced = false;
        string Remove(string formula)
        {
            if (!formula.Contains("{forca}", StringComparison.OrdinalIgnoreCase)) return formula;
            // Validate before editing so an invalid operator sequence cannot become valid.
            DamageFormula.Parse(formula, state);
            return System.Text.RegularExpressions.Regex.Replace(formula.Replace(" ", ""),
                @"(^|\+)\{forca\}(?=$|[+-])", match =>
                {
                    RuleState.Require(!replaced, "Use um único bônus de Força no dano corpo a corpo.");
                    replaced = true;
                    return match.Groups[1].Value + "0";
                }, System.Text.RegularExpressions.RegexOptions.IgnoreCase | System.Text.RegularExpressions.RegexOptions.CultureInvariant);
        }
        basis = Remove(basis);
        extra = Remove(extra);
        if (!replaced) return "";
        extra = extra == "0" ? die : extra + "+" + die;
        return $" Força substituída por {die} adicional.";
    }
}
