using System.Text.RegularExpressions;

namespace Chronicles.Domain;

public sealed record DeclarativeEffect(string Id, string Label, string Resource, int Delta, bool MasterOnly = false, EffectRequirement? When = null);
public sealed record EffectRequirement(string Field, string Comparison, int Value);

public static partial class DeclarativeEffects
{
    [GeneratedRegex(@"\A[a-z][a-z0-9_]{1,39}\z", RegexOptions.CultureInvariant)]
    private static partial Regex Key();

    public static string? Validate(DeclarativeEffect[]? effects, SystemField[] fields)
    {
        if (effects is null) return null;
        if (effects.Length > 32) return "Defina até 32 efeitos.";
        var ids = new HashSet<string>(StringComparer.Ordinal);
        foreach (var effect in effects)
        {
            if (effect?.Id is null || !Key().IsMatch(effect.Id) || !ids.Add(effect.Id) || effect.Label?.Trim().Length is not (>= 2 and <= 80) ||
                !Resource(effect.Resource) || effect.Delta is < -9999 or 0 or > 9999) return "Efeito inválido ou chave repetida.";
            if (effect.When is { } when && (when.Comparison is not ("atLeast" or "atMost" or "equal") || when.Value is < -999999 or > 999999 ||
                !Resource(when.Field) && !fields.Any(field => field.Key == when.Field && field.Type == "number" && field.EditRole != "gm" && string.IsNullOrEmpty(field.Formula))))
                return "A condição do efeito precisa de um recurso ou campo numérico editável e visível.";
        }
        return null;
    }

    public static RuleResult Apply(DeclarativeEffect effect, CharacterInput state, bool master)
    {
        if (effect.MasterOnly && !master) throw new ArgumentException("Este efeito exige permissão de mestre.");
        if (effect.When is { } when)
        {
            var current = Value(state, when.Field);
            var passes = when.Comparison switch
            {
                "atLeast" => current >= when.Value,
                "atMost" => current <= when.Value,
                "equal" => current == when.Value,
                _ => false
            };
            if (!passes) throw new ArgumentException("A condição deste efeito não foi atendida.");
        }
        var next = effect.Resource switch
        {
            "health" => state with { Health = Math.Clamp(state.Health + effect.Delta, 0, state.MaxHealth) },
            "sanity" => state with { Sanity = Math.Clamp(state.Sanity + effect.Delta, 0, state.MaxSanity) },
            "mana" => state with { Mana = Math.Clamp(state.Mana + effect.Delta, 0, state.MaxMana) },
            _ => throw new ArgumentException("Recurso inválido.")
        };
        return new(next, effect.Label, []);
    }

    private static bool Resource(string? key) => key is "health" or "sanity" or "mana";

    private static int? Value(CharacterInput state, string field) => field switch
    {
        "health" => state.Health, "sanity" => state.Sanity, "mana" => state.Mana,
        _ => state.Fields?.TryGetValue(field, out var value) == true && value.ValueKind == System.Text.Json.JsonValueKind.Number &&
            value.TryGetInt32(out var number) ? number : null
    };
}
