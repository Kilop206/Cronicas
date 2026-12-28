namespace Chronicles.Domain;

public sealed record ThreatHorde(int IndividualHealth, int IndividualVd, int InitialCount, int? CapableAttackers = null);
public sealed record ThreatHordeView(int InitialCount, int Active, int CapableAttackers, int DamageMultiplier, int AdditionalPresenceDice);

public static class ParanormalHorde
{
    // Guia v0.2, p. 10. The additional attack cap records which survivors can attack in the current context.
    public static bool Valid(ThreatHorde horde) => horde.IndividualHealth is >= 1 and <= 9999 &&
        horde.IndividualVd is >= 1 and <= 1000 && horde.InitialCount is >= 2 and <= 9999 &&
        horde.IndividualHealth * horde.InitialCount <= 9999 && horde.IndividualVd * horde.InitialCount <= 9999 &&
        (horde.CapableAttackers is null || horde.CapableAttackers >= 0 && horde.CapableAttackers <= horde.InitialCount);

    public static ThreatHordeView Read(ThreatHorde horde, int health)
    {
        RuleState.Require(Valid(horde), "Dados da horda fora dos limites da ficha.");
        var group = ParanormalThreatGuide.Horde(horde.IndividualHealth, horde.IndividualVd, horde.InitialCount, health);
        var capable = Math.Min(group.Active, horde.CapableAttackers ?? group.Active);
        return new(horde.InitialCount, group.Active, capable, ParanormalThreatGuide.HordeDamageMultiplier(capable),
            ParanormalThreatGuide.AdditionalPresenceDice(Math.Max(0, group.Active - 1)));
    }

    internal static int MultiplyRoll(RuleState state, int total, int multiplier)
    {
        if (multiplier <= 1) return total;
        var roll = state.Rolls[^1];
        state.Rolls[^1] = roll with { Expression = $"({roll.Expression}) ×{multiplier}", Total = total * multiplier };
        return total * multiplier;
    }
}
