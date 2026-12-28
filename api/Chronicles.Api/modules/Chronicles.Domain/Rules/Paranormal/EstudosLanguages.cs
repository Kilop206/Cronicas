using System.Text.Json;
using System.Text.Json.Serialization;

namespace Chronicles.Domain;

public sealed record LanguageCommand(string? Name = null, string? Family = null, bool Reference = false,
    bool Related = false, bool Tutor = false, bool Paranormal = false);
public sealed record LanguageEntry(
    [property: JsonPropertyName("nome")] string Name,
    [property: JsonPropertyName("familia")] string Family,
    [property: JsonPropertyName("pagos")] int Purchased = 0,
    [property: JsonPropertyName("estudados")] int Learned = 0,
    [property: JsonPropertyName("nativo")] bool Native = false,
    [property: JsonPropertyName("sucessos")] int Successes = 0)
{
    [JsonIgnore] public int Rank => Native ? 4 : Purchased + Learned;
}
public sealed record EstudosLanguagesView(int Budget, int Spent, LanguageEntry[] Entries);

public static class EstudosLanguages
{
    public const string Field = "idiomas_regras";
    private const string ManualBudget = "op_idiomas_base";
    private const string Additional = "op_idiomas_int_permanente";
    private static readonly string[] Grades = ["Inexperiente", "Novato", "Intermediário", "Fluente", "Nativo"];
    public static readonly RuleAction[] Actions = [
        new("language-budget", "Registrar Intelecto inicial", Hidden: true),
        new("language-permanent-intellect", "Registrar aumento permanente de Intelecto", Hidden: true),
        new("language-native", "Registrar idioma nativo gratuito", Hidden: true),
        new("language-buy", "Distribuir pontos de idioma", Hidden: true),
        new("language-test", "Rolar teste de idioma", Hidden: true),
        new("language-study", "Rolar estudo no interlúdio", Hidden: true),
        new("language-study-success", "Confirmar sucesso de estudo", Hidden: true)
    ];
    public static bool Handles(string action) => Actions.Any(item => item.Id == action);
    public static bool Reserved(string key) => key is ManualBudget or Additional;
    public static bool HasNative(CharacterSheetState state) => ReadEntries(state.Fields).Any(entry => entry.Native);

    public static EstudosLanguagesView Read(RuleState state)
    {
        var permanent = ParanormalAttributes.Permanent(state, "intelecto");
        var basis = state.Get(ManualBudget);
        var budget = basis > 0 ? basis + 3 * Math.Max(0, permanent - (ParanormalAttributes.Read(state, 0).Initial?.Intelecto ?? permanent))
            : permanent >= 0 ? EstudosAttributeRules.LanguagePoints(permanent) : 0;
        var entries = ReadEntries(state.Fields);
        return new(budget == 0 ? 0 : budget + 3 * state.Get(Additional), entries.Sum(entry => entry.Purchased), entries);
    }

    public static string? Validate(RuleState before, RuleState after, bool ruleExecution)
    {
        var changed = before.Fields.TryGetValue(Field, out var original) != after.Fields.TryGetValue(Field, out var current) ||
            original.ValueKind != JsonValueKind.Undefined && !JsonElement.DeepEquals(original, current);
        if (changed && !ruleExecution && (current.ValueKind != JsonValueKind.Array || current.GetArrayLength() != 0 ||
            original.ValueKind == JsonValueKind.Array && original.GetArrayLength() != 0))
            return "Altere idiomas, gastos e estudo pelos controles de idiomas.";
        if (Read(after) is { } view && (view.Spent > view.Budget || view.Entries.Any(entry => entry.Rank is < 0 or > 4 ||
            entry.Purchased < 0 || entry.Learned < 0 || entry.Successes < 0 ||
            entry.Successes >= SuccessesRequired(entry.Rank + 1) || entry.Native && (entry.Purchased > 0 || entry.Learned > 0))))
            return "Os pontos ou o progresso de idiomas excedem a proficiência disponível.";
        return null;
    }

    // EO, Idiomas (pp. 60–64) e Estudar Idioma (p. 109 da edição local).
    public static string Apply(RuleState state, RuleCommand command)
    {
        var view = Read(state);
        if (command.Action == "language-budget")
        {
            RuleState.Require(command.Amount is >= 0 and <= 20 && view.Budget == 0, "Informe o Intelecto inicial permanente para abrir o saldo.");
            state.Set(ManualBudget, EstudosAttributeRules.LanguagePoints(command.Amount));
            return "Saldo inicial de idiomas registrado.";
        }
        if (command.Action == "language-permanent-intellect")
        {
            RuleState.Require(view.Budget > 0 && state.Get(Additional) < 20, "Registre primeiro o saldo inicial de idiomas.");
            state.Set(Additional, state.Get(Additional) + 1);
            return "Três pontos registrados pelo aumento permanente confirmado.";
        }

        var input = command.Language ?? throw new ArgumentException("Informe o idioma.");
        RuleState.Require(!input.Paranormal, "Idiomas paranormais exigem uma autorização de regra específica.");
        var name = Text(input.Name);
        RuleState.Require(name.Length is >= 2 and <= 80, "Informe um idioma de 2 a 80 caracteres.");
        var entries = view.Entries.ToList();
        var index = entries.FindIndex(item => Same(item.Name, name));
        var entry = index < 0 ? new LanguageEntry(name, Text(input.Family)) : entries[index];
        RuleState.Require(entry.Family.Length <= 80, "Informe uma família linguística de até 80 caracteres.");
        var rank = entry.Rank;
        switch (command.Action)
        {
            case "language-native":
                RuleState.Require(rank == 0 && entry.Successes == 0, "Registre como gratuito somente um idioma nativo de origem.");
                entry = entry with { Native = true };
                break;
            case "language-buy":
                var cost = command.Amount - rank;
                RuleState.Require(command.Amount <= 4 && cost > 0 && view.Spent + cost <= view.Budget, "Escolha um grau acima do atual que caiba no saldo.");
                entry = entry with { Purchased = entry.Purchased + cost, Successes = 0 };
                break;
            case "language-test":
                var related = input.Related && entry.Family.Length > 0 && !Same(entry.Family, "isolado") &&
                    !Same(entry.Family, "isolada") &&
                    entries.Any(item => item.Rank >= 2 && !Same(item.Name, name) && Same(item.Family, entry.Family));
                RuleState.Require(!input.Related || related, "O dado de parentesco exige outro idioma da mesma família com grau Intermediário ou maior.");
                RuleState.Require(rank > 0 || input.Reference || related, "Um idioma desconhecido exige uma referência ou idioma aparentado.");
                RuleState.Require(command.Amount is >= 10 and <= 40 && command.Amount % 5 == 0, "Escolha uma DT de idioma entre 10 e 40, em passos de cinco.");
                var total = state.Roll(D20Checks.ParanormalExpression(state, "intelecto", rank * 5, extraDice: related ? 1 : 0));
                return $"{entry.Name}: {total}, DT {command.Amount}.";
            case "language-study":
            case "language-study-success":
                RuleState.Require(rank < 4 && input.Reference, "Confirme o material ou a instrução disponível e um idioma abaixo de Nativo.");
                var next = rank + 1;
                var required = SuccessesRequired(next);
                if (command.Action == "language-study")
                {
                    var bonus = input.Tutor ? 5 : 0;
                    var study = state.Roll(D20Checks.ParanormalExpression(state, "intelecto", bonus));
                    return $"{entry.Name}: {study}, DT {10 + next * 5}. Progresso confirmado: {entry.Successes}/{required}.";
                }
                entry = entry.Successes + 1 >= required ? entry with { Learned = entry.Learned + 1, Successes = 0 }
                    : entry with { Successes = entry.Successes + 1 };
                break;
            default:
                throw new ArgumentException("Ação de idioma indisponível.");
        }
        if (index < 0) entries.Add(entry); else entries[index] = entry;
        RuleState.Require(entries.Count <= 30, "A ficha comporta até 30 registros de idiomas.");
        state.Fields[Field] = JsonSerializer.SerializeToElement(entries);
        return $"{entry.Name}: {Grades[entry.Rank]}" + (entry.Successes > 0 ? $" · {entry.Successes}/{SuccessesRequired(entry.Rank + 1)} sucessos." : ".");
    }

    private static LanguageEntry[] ReadEntries(Dictionary<string, JsonElement>? fields)
    {
        if (fields is null || !fields.TryGetValue(Field, out var data)) return [];
        try
        {
            var entries = data.Deserialize<LanguageEntry[]>() ?? [];
            RuleState.Require(entries.All(entry => entry is not null && entry.Name is { Length: >= 2 and <= 80 } &&
                entry.Family is { Length: <= 80 }) && entries.Select(entry => Text(entry.Name)).Distinct(StringComparer.OrdinalIgnoreCase).Count() == entries.Length,
                "Os registros de idiomas precisam de nomes válidos e únicos.");
            return entries;
        }
        catch (JsonException) { throw new ArgumentException("Os registros de idiomas são inválidos."); }
    }

    private static int SuccessesRequired(int nextRank) => nextRank <= 4 ? 2 * nextRank : 1;
    private static string Text(string? value) => (value ?? "").Trim().Normalize();
    private static bool Same(string left, string right) => StringComparer.OrdinalIgnoreCase.Equals(left, right);
}
