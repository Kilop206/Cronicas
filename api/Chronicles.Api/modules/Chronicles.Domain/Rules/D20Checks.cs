using System.Text.RegularExpressions;

namespace Chronicles.Domain;

// The schema supplies stable roll keys and attribute dependencies, never editable labels.
public static partial class D20Checks
{
    private static readonly string[] OpAttributes = ["agilidade", "forca", "intelecto", "presenca", "vigor"];
    private static readonly string[] T20Attributes = ["forca", "destreza", "constituicao", "inteligencia", "sabedoria", "carisma"];
    [GeneratedRegex(@"^\{([a-z][a-z0-9_]*)\}d20(?:kh1)?")] private static partial Regex OpAttribute();
    [GeneratedRegex(@"\b[a-z][a-z0-9_]*\b")] private static partial Regex Identifiers();
    public static RuleAction Action(SystemDefinition system) => new("test", "Realizar teste", "DT/CD (0: só rolar)", system.Fields.Where(f => f.Type == "number" && f.RollExpression is not null).Select(f => new RuleChoice(f.Key, f.Label)).ToArray());
    public static RuleCheckPreview Preview(SystemDefinition system, RuleState s, string key)
    {
        if (key == "per_reflexos" && D20Conditions.Has(s, "indefeso")) return new(null, "Falha automática por indefeso.");
        try { return new(Expression(system, s, key), null); }
        catch (ArgumentException error) { return new(null, error.Message); }
    }
    public static string Attribute(SystemDefinition system, string key, bool paranormal)
    {
        var field = system.Fields.SingleOrDefault(f => f.Key == key);
        if (field is null) return "";
        if ((paranormal ? OpAttributes : T20Attributes).Contains(key)) return key;
        if (paranormal) return OpAttribute().Match(field.RollExpression ?? "").Groups[1].Value;
        // A custom formula may name a different attribute; use that declared dependency.
        var attributes = Identifiers().Matches(field.Formula ?? "").Select(m => m.Value).Where(T20Attributes.Contains).Distinct().ToArray();
        return attributes.Length == 1 ? attributes[0] : "";
    }
    public static string Expression(SystemDefinition system, RuleState s, string key, bool attack = false, bool ranged = false, int additionalModifier = 0, int additionalDice = 0, string? testAttribute = null)
    {
        var paranormal = system.TemplateId == "ordem_paranormal";
        var field = system.Fields.SingleOrDefault(f => f.Key == key && f.Type == "number");
        RuleState.Require(field is not null && (field.RollExpression is not null || attack && !paranormal), "O campo precisa de uma rolagem configurada.");
        RuleState.Require(!paranormal || ParanormalTraining.CanTest(s, key),
            "Esta perícia exige treinamento. Confirme usos excepcionais com a mesa.");
        var attribute = Attribute(system, key, paranormal);
        var source = field!.RollExpression;
        if (!string.IsNullOrEmpty(testAttribute))
        {
            RuleState.Require(paranormal && !attack && key.StartsWith("per_", StringComparison.Ordinal) &&
                OpAttributes.Contains(attribute) && OpAttributes.Contains(testAttribute) &&
                system.Fields.Any(f => f.Key == testAttribute && f.Type == "number") && s.Fields.ContainsKey(testAttribute),
                "Escolha um atributo válido para esta perícia.");
            source = "{" + testAttribute + "}" + source![(attribute.Length + 2)..];
            attribute = testAttribute;
        }
        var severity = D20Conditions.Severity(s, attribute, key, attack, ranged, paranormal);
        if (!paranormal)
        {
            // Fear and blindness affect skills; weakness also affects raw attribute checks.
            if (!attack && T20Attributes.Contains(key))
            {
                var physical = key is "forca" or "destreza" or "constituicao";
                severity = physical ? D20Conditions.Has(s, "debilitado") ? 2 : D20Conditions.Has(s, "fraco") ? 1 : 0
                    : D20Conditions.Has(s, "esmorecido") ? 2 : D20Conditions.Has(s, "frustrado") ? 1 : 0;
            }
            var penalty = severity == 2 ? 5 : severity == 1 ? 2 : 0;
            var resolved = WeaponActions.Resolve(field!.RollExpression ?? $"1d20+{{{key}}}", s, false);
            RuleState.Require(DiceExpression.TryParse(resolved, out var dice) && dice is not null && dice.Count == 1 && dice.Sides == 20, "O teste desta edição exige 1d20.");
            // Carrying penalties are armor penalties and apply to the listed physical skills.
            if (D20Conditions.Has(s, "sobrecarregado") && (key is "per_acrobacia" or "per_furtividade" or "per_ladinagem" || key == "per_atletismo" && s.Get("atletismo_natacao") == 1)) penalty += 5;
            var modifier = dice!.Modifier - penalty;
            return "1d20" + (modifier >= 0 ? "+" : "") + modifier;
        }
        var burden = D20Conditions.Has(s, "sobrecarregado") && (key is "per_acrobacia" or "per_furtividade" or "per_crime");
        burden |= D20Conditions.Has(s, "sobrecarregado") && key == "per_atletismo" && s.Get("atletismo_natacao") == 1;
        var resolvedCheck = WeaponActions.Resolve(source!, s, true, key);
        if (severity == 0 && !burden && additionalModifier == 0 && additionalDice == 0) return resolvedCheck;
        RuleState.Require(OpAttribute().IsMatch(field!.RollExpression!), "A penalidade em dados exige um atributo explícito na rolagem do schema.");
        RuleState.Require(DiceExpression.TryParse(resolvedCheck, out var opDice) && opDice is not null, "Expressão inválida.");
        var penaltyInDice = severity - additionalDice;
        RuleState.Require(penaltyInDice >= 0 || s.N(attribute) > 0,
            "Para atributo zero com dado adicional, confirme a quantidade e role pela mesa.");
        return ParanormalExpression(s, attribute, opDice!.Modifier + additionalModifier - (burden ? 5 : 0),
            Math.Max(0, penaltyInDice), extraDice: Math.Max(0, -penaltyInDice));
    }
    // SH p. 81. Each point below zero adds one die to the keep-lowest pool.
    internal static bool SupportsNegative(ParanormalCampaignRules? rules) =>
        rules?.AllowedMaterials.Contains(ParanormalOriginCatalogue.Horror) == true || rules?.Has("atributos-negativos") == true;
    internal static int PoolSize(RuleState state, int value)
    {
        RuleState.Require(value is >= -20 and <= 20 && (value >= 0 || SupportsNegative(state.CampaignRules)), "Atributo fora do intervalo suportado nesta edição.");
        return value <= 0 ? 2 - value : value;
    }
    public static string ParanormalExpression(RuleState s, string attribute, int bonus, int? severity = null, string key = "", int extraDice = 0)
    {
        var penalty = severity ?? D20Conditions.Severity(s, attribute, key, false, false, true);
        var value = s.N(attribute);
        var count = PoolSize(s, value);
        var worst = value <= 0;
        if (penalty > 0)
        {
            if (value == 0)
            {
                // The core text does not disambiguate combining zero's special pool and penalties.
                // Do not silently import the negative-attribute rule from a different supplement.
                count = s.Get("dados_zero_penalidade");
                RuleState.Require(count is >= 1 and <= 40, "Atributo zero com penalidade: configure a quantidade de dados decidida pela mesa; o menor será conservado.");
                worst = true;
            }
            else if (value < 0) throw new ArgumentException("Confirme com a mesa a combinação de atributo negativo e penalidade em dados.");
            else if (value - penalty >= 1) count = value - penalty;
            else { count = value + penalty; worst = true; }
        }
        count += extraDice;
        return $"{count}d20{(count == 1 ? "" : worst ? "kl1" : "kh1")}{(bonus >= 0 ? "+" : "")}{bonus}";
    }
    public static bool Passed(RuleState s, int total, int target, bool paranormal)
    {
        var roll = s.Rolls[^1]; var natural = roll.Rolls[roll.KeptIndexes[0]];
        return natural == 20 || (paranormal || natural != 1) && total >= target;
    }
    public static string Test(SystemDefinition system, RuleState s, RuleCommand command)
    {
        var key = command.Option!;
        if (key == "per_reflexos" && D20Conditions.Has(s, "indefeso")) return "Reflexos: falha automática por indefeso; nenhum dado foi rolado.";
        if (key == "per_percepcao" && (s.Get("sentido_percepcao") == 1 && D20Conditions.Has(s, "cego") || s.Get("sentido_percepcao") == 2 && D20Conditions.Has(s, "surdo"))) return "Percepção: sentido indisponível; nenhum dado foi rolado.";
        var expression = Expression(system, s, key, additionalModifier: system.TemplateId == "ordem_paranormal" ? command.Circumstance : 0, testAttribute: command.TestAttribute);
        var total = s.Roll(expression);
        return $"{system.Fields.Single(f => f.Key == key).Label}: {expression} [{string.Join(", ", s.Rolls[^1].Rolls)}] = {total}" + (command.Amount == 0 ? "." : $" / {command.Amount}: {(Passed(s, total, command.Amount, system.TemplateId == "ordem_paranormal") ? "sucesso" : "falha")}.");
    }
}
