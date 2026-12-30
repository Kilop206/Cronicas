namespace Chronicles.Domain;

// Authored reference content only. A published snapshot cannot inject a rule or modify a sheet.
public sealed record HomebrewEntry(string Kind, string Name, string Effect, string? Requirements, string? Cost, string? Action);
public sealed record ParanormalHomebrew(string Credits, HomebrewEntry[] Entries, Guid? ImportedFrom = null)
{
    public const string Edition = "ordem_paranormal@1.3";
    public static bool Individual(string? kind) => kind is "origem" or "trilha" or "poder" or "ritual" or
        "equipamento" or "maldicao" or "ameaca" or "regra";
    public static bool Kind(string? kind) => Individual(kind) || kind is "pacote" or "suplemento";
    public bool Valid(string kind) => Kind(kind) && ImportedFrom is null && Credits?.Trim().Length >= 2 && Credits.Length <= 500 &&
        Entries is { Length: >= 1 and <= 50 } && (!Individual(kind) || Entries.Length == 1 && Entries[0]?.Kind == kind) &&
        Entries.All(e => e is not null && Individual(e.Kind) && e.Name?.Trim().Length >= 2 && e.Name.Length <= 120 &&
            e.Effect?.Trim().Length >= 2 && e.Effect.Length <= 4000 && (e.Requirements?.Length ?? 0) <= 500 &&
            (e.Cost?.Length ?? 0) <= 100 && (e.Action?.Length ?? 0) <= 100);
}
