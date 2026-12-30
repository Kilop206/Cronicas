namespace Chronicles.Domain;

public sealed record ParanormalAttributeUses(int ThrowSquares, decimal AdditionalMovement, int RangedAttackBonus,
    int SanityBonus, int SimultaneousHelpers, int PeopleCovered, int SprintRounds, int LanguagePoints, string? StrengthDie = null);

public static class EstudosAttributeRules
{
    // Estudos do Outro Lado, Criação de Personagem, Usos Extras de Atributos e Idiomas.
    public static ParanormalAttributeUses Project(int strength, int agility, int intellect, int presence, int vigor) =>
        new(Math.Max(2, strength * 5), Math.Max(0, agility - 1) * 1.5m, agility, intellect,
            Math.Max(0, (presence + 1) / 2), Math.Max(0, (vigor + 1) / 2), Math.Max(0, vigor), LanguagePoints(intellect),
            strength is > 0 and <= 20 ? EstudosDamageSteps.StrengthDie(strength) : null);

    public static int LanguagePoints(int intellect) => Math.Max(0, 2 + 3 * intellect);
}
