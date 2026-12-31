using System.Text.Json.Serialization;

namespace Chronicles.Domain;

public sealed record ParanormalAttributeAllocation(
    [property: JsonRequired] int Agilidade,
    [property: JsonRequired] int Forca,
    [property: JsonRequired] int Intelecto,
    [property: JsonRequired] int Presenca,
    [property: JsonRequired] int Vigor);
public sealed record ParanormalAttributeProgression(ParanormalAttributeAllocation? Initial, int[] AvailableLevels);

public static class ParanormalAttributes
{
    private const string InitialPrefix = "op_atributo_base_";
    private const string AdvancementPrefix = "op_atributo_aumento_";
    private static readonly int[] Levels = [4, 10, 16, 19];
    public static readonly RuleChoice[] Choices = [new("agilidade", "Agilidade"), new("forca", "Força"),
        new("intelecto", "Intelecto"), new("presenca", "Presença"), new("vigor", "Vigor")];
    private static int[] Milestones(RuleState state) => ParanormalSurvivor.Stage(state) > 0 ? [3] : Levels;
    public static bool Supports(SystemDefinition system) => Choices.All(choice =>
        system.Fields.Any(field => field.Key == choice.Value && field.Type == "number" && string.IsNullOrWhiteSpace(field.Formula)));
    public static bool Reserved(string key) => key.StartsWith(InitialPrefix, StringComparison.Ordinal) ||
        key.StartsWith(AdvancementPrefix, StringComparison.Ordinal);

    public static ParanormalAttributeProgression Read(RuleState state, int level)
    {
        var initial = Choices.Select(choice => state.Get(InitialPrefix + choice.Value) - 1).ToArray();
        var progress = Math.Max(level, ParanormalSurvivor.Stage(state));
        var available = initial.Any(value => value < 0) ? [] :
            Milestones(state).Where(milestone => progress >= milestone && state.Get(AdvancementPrefix + milestone) == 0).ToArray();
        return new(initial.Any(value => value < 0) ? null : new(initial[0], initial[1], initial[2], initial[3], initial[4]), available);
    }

    // OP pp. 14–15: five base points and four to distribute, including at most one zero.
    public static string Assign(RuleState state, ParanormalAttributeAllocation? input)
    {
        RuleState.Require(input is not null && Read(state, 0).Initial is null, "A distribuição inicial já foi registrada ou está incompleta.");
        int[] allocation = [input!.Agilidade, input.Forca, input.Intelecto, input.Presenca, input.Vigor];
        RuleState.Require(ValidAllocation(state, allocation), $"Distribua exatamente {ParanormalSurvivor.InitialPoints(state)} pontos, de 0 a 3 por atributo, com no máximo um atributo em 0.");
        var current = Choices.Select(choice => state.N(choice.Value, 1)).ToArray();
        RuleState.Require(current.All(value => value == 1) || current.SequenceEqual(allocation),
            "Os atributos existentes precisam corresponder à distribuição inicial escolhida.");
        for (var index = 0; index < Choices.Length; index++)
        {
            var key = Choices[index].Value;
            state.Set(InitialPrefix + key, allocation[index] + 1);
            state.Field(key, allocation[index]);
        }
        return "Distribuição inicial registrada.";
    }

    // OP pp. 26, 30 e 34: one point at NEX 20/50/80/95. SH p. 98 uses equivalent levels.
    public static string Increase(RuleState state, int level, int milestone, string attribute)
    {
        RuleState.Require(Read(state, level).AvailableLevels.Contains(milestone), "Escolha um marco de atributo disponível.");
        var index = Array.FindIndex(Choices, choice => choice.Value == attribute);
        RuleState.Require(index >= 0, "Escolha um atributo válido.");
        var value = Permanent(state, attribute);
        RuleState.Require(value < (ParanormalSurvivor.Stage(state) > 0 ? 3 : 5) && state.N(attribute) == value, "O aumento exige um atributo abaixo do teto e sem ajustes que alterem o valor base.");
        state.Set(AdvancementPrefix + milestone, index + 1);
        state.Field(attribute, value + 1);
        return $"{Choices[index].Label} aumentado para {value + 1}.";
    }

    public static int Permanent(RuleState state, string attribute)
    {
        var index = Array.FindIndex(Choices, choice => choice.Value == attribute);
        return state.Get(InitialPrefix + attribute) - 1 + Milestones(state).Count(level => state.Get(AdvancementPrefix + level) == index + 1)
            + (ParanormalSurvivor.FormerStage(state) >= 3 && state.Get(AdvancementPrefix + 3) == index + 1 ? 1 : 0);
    }

    public static string? Validate(RuleState state)
    {
        if (!state.State.Keys.Any(Reserved)) return null;
        var allocation = Choices.Select(choice => state.Get(InitialPrefix + choice.Value) - 1).ToArray();
        if (!ValidAllocation(state, allocation) || Milestones(state).Any(level => state.Get(AdvancementPrefix + level) is < 0 or > 5) ||
            Choices.Any(choice => Permanent(state, choice.Value) > (ParanormalSurvivor.Stage(state) > 0 ? 3 : 5))) return "A progressão de atributos está inválida.";
        return null;
    }

    private static bool ValidAllocation(RuleState state, int[] values) => values.All(value => value is >= 0 and <= 3) &&
        values.Count(value => value == 0) <= 1 && values.Sum() == ParanormalSurvivor.InitialPoints(state);
}
