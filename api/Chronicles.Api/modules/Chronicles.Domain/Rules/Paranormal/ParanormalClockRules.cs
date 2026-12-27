namespace Chronicles.Domain;

public static class ParanormalClockRules
{
    public static bool ValidCapacity(int segments) => segments is 3 or 4 or 6 or 8 or 12;
    public static int Adjust(int filled, int segments, string operation, int amount, bool reversible)
    {
        RuleState.Require(ValidCapacity(segments) && filled >= 0 && filled <= segments, "Relógio fora dos limites.");
        return operation switch
        {
            "advance" when amount is >= 1 and <= 3 => Math.Min(filled + amount, segments),
            "complete" => segments,
            "regress" when reversible && amount >= 1 && amount <= segments => Math.Max(filled - amount, 0),
            _ => throw new ArgumentException("Avance de 1 a 3 segmentos, conclua ou reverta um relógio reversível.")
        };
    }
}
