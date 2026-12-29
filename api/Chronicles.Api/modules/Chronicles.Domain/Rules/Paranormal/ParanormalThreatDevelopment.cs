namespace Chronicles.Domain;

public sealed record ThreatAdaptation(string Kind, string? DamageType = null);
public sealed record ThreatDevelopment(int? Phase = null, string PhaseNote = "", ThreatAdaptation[]? Adaptations = null);
public sealed record ThreatDevelopmentView(int SuggestedPhase, int? ConfirmedPhase, string PhaseNote, int MovementBonus,
    ThreatAdaptation[] Adaptations);
public sealed record ThreatAdaptationCommand(string Kind, string? DamageType = null, bool Survived = false, bool BetweenScenes = false);

public static class ParanormalThreatDevelopment
{
    public const string AdaptationOption = "estudos-criaturas-adaptativas";

    public static bool IsPhaseCommand(string action) => action == "phase-set";
    public static bool IsAdaptationCommand(string action) => action is "adaptation-add" or "adaptation-remove";

    // Guia v0.2, p. 10. Compare the fraction directly to preserve exact thresholds at any maximum HP.
    public static int SuggestedPhase(int health, int maximum) =>
        health * 100 <= maximum * 25 ? 4 : health * 100 <= maximum * 50 ? 3 : health * 100 <= maximum * 75 ? 2 : 1;

    public static ThreatDevelopmentView Read(ParanormalThreatSheet sheet, int health, int maximum) =>
        new(SuggestedPhase(health, maximum), sheet.Development?.Phase, sheet.Development?.PhaseNote ?? "", MovementBonus(sheet),
            sheet.Development?.Adaptations ?? []);

    internal static int MovementBonus(ParanormalThreatSheet sheet) =>
        sheet.Development?.Adaptations?.Any(adaptation => adaptation.Kind == "mobility") == true ? 3 : 0;

    internal static IEnumerable<ThreatDefense> Resistances(ParanormalThreatSheet sheet) =>
        (sheet.Development?.Adaptations ?? []).Where(adaptation => adaptation.Kind == "resistance")
        .Select(adaptation => new ThreatDefense("adaptation_" + adaptation.DamageType, adaptation.DamageType!, "reduction", 5,
            "base", "adaptacao", "Resistência adquirida"));

    internal static bool Valid(ParanormalThreatSheet sheet)
    {
        if (sheet.AdaptiveCapacity is < 0 or > 4 || sheet.AdaptiveCapacity != 0 && sheet.Kind != "paranormal") return false;
        if (sheet.Development is not { } development) return true;
        if (development.Phase is < 1 or > 4 || development.PhaseNote is not { Length: <= 1000 }) return false;
        var adaptations = development.Adaptations ?? [];
        return adaptations.Length <= sheet.AdaptiveCapacity &&
            adaptations.All(item => item is not null && ValidAdaptation(item)) &&
            adaptations.Distinct().Count() == adaptations.Length;
    }

    internal static ThreatDevelopment SetPhase(ThreatDevelopment? development, int phase, string? note)
    {
        RuleState.Require(phase is >= 1 and <= 4 && note is null or { Length: <= 1000 }, "Escolha uma fase de 1 a 4 e uma nota de até 1.000 caracteres.");
        return (development ?? new()) with { Phase = phase, PhaseNote = note?.Trim() ?? "" };
    }

    internal static ThreatDevelopment Adapt(ParanormalThreatSheet sheet, ThreatCommand command, int health)
    {
        var input = command.Adaptation;
        RuleState.Require(input is not null, "Selecione uma adaptação.");
        var item = new ThreatAdaptation(input!.Kind, input.DamageType);
        RuleState.Require(ValidAdaptation(item), "Selecione uma adaptação e um tipo de dano válido quando necessário.");
        var development = sheet.Development ?? new();
        var adaptations = development.Adaptations ?? [];
        if (command.Action == "adaptation-remove")
        {
            RuleState.Require(adaptations.Contains(item), "A adaptação selecionada não está ativa.");
            return development with { Adaptations = adaptations.Where(current => current != item).ToArray() };
        }

        // Estudos, PDF pp. 176–177. The GM confirms the exposure and timing before acquiring an adaptation.
        RuleState.Require(input.Survived && input.BetweenScenes && health > 0,
            "Confirme a sobrevivência à exposição e a aquisição entre cenas.");
        RuleState.Require(!adaptations.Contains(item), "Adaptações idênticas não se acumulam.");
        RuleState.Require(adaptations.Length < sheet.AdaptiveCapacity, "A criatura atingiu sua capacidade adaptativa.");
        return development with { Adaptations = [.. adaptations, item] };
    }

    private static bool ValidAdaptation(ThreatAdaptation item) => item.Kind switch
    {
        "mobility" => item.DamageType is null,
        "resistance" => item.DamageType is not null && ParanormalThreatSchema.DamageTypes.Contains(item.DamageType),
        _ => false
    };
}
