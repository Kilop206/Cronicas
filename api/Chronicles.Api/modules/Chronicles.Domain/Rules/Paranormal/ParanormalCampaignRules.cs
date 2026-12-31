namespace Chronicles.Domain;

public sealed record ParanormalCampaignRules
{
    public int SchemaVersion { get; init; } = 1;
    public string[] Options { get; init; } = [];
    public int InitialLevel { get; init; } = 1;
    public int MaximumLevel { get; init; } = 20;
    public int InitialNex { get; init; } = 5;
    public int MaximumNex { get; init; } = 99;
    public int CreationNexLimit { get; init; } = 99;
    public string InitialRank { get; init; } = "recruta";
    public int ExtraParanormalPowers { get; init; }
    public bool RequireRequisitionApproval { get; init; }
    public bool AllowMasterOverload { get; init; }
    public bool AllowFreeCreation { get; init; } = true;
    public string[] AllowedClasses { get; init; } = [];
    public string[] AllowedEquipment { get; init; } = [];
    public string[] AllowedOrigins { get; init; } = [];
    public string[] AllowedPaths { get; init; } = [];
    public string[] AllowedMaterials { get; init; } = ["ordem-1.3"];
    public string[] ApprovalRequired { get; init; } = [];
    public Guid[] ApprovedReleases { get; init; } = [];
    public string CustomRules { get; init; } = "";

    public static readonly string[] OptionalRules =
    [
        "nex-experiencia", "transcender-separado", "atributos-negativos", "determinacao", "combate-narrativo", "municao", "lesoes", "inspiracao-resoluta", "rituais-desconhecidos",
        "aprendizado-lento", "aprendizado-em-campo", "estudos-rituais", ParanormalPursuits.Option,
        "guia-ameacas", "estudos-todas", "estudos-atributos", "estudos-origens", "estudos-trilhas", "estudos-poderes", "estudos-idiomas", "estudos-ferimentos",
        "estudos-toxicologia", "estudos-implantes", "estudos-psicologia", "estudos-engenharia",
        "estudos-veiculos", "estudos-submerso", EstudosEquipment.CursesOption, "estudos-robotica", "estudos-drones", "estudos-vigilancia", "estudos-invasao",
        "estudos-investigacao", "estudos-interludio", "estudos-combate", EstudosDamageSteps.Option, "estudos-interacao-social",
        "estudos-anomalias", "estudos-mutacoes", "estudos-enxertos", "estudos-parasitas",
        "estudos-simbiose", "estudos-cerimonias", "estudos-pactos", "estudos-membrana", "estudos-relogios",
        ParanormalThreatDevelopment.AdaptationOption
    ];
    public static string RankName(string rank) => ParanormalInventory.RankName(rank);

    public bool Has(string option) => Options.Contains(option, StringComparer.Ordinal) ||
        option.StartsWith("estudos-", StringComparison.Ordinal) && Options.Contains("estudos-todas", StringComparer.Ordinal);

    public string? Validate()
    {
        if (SchemaVersion != 1) return "Versão de regras da campanha indisponível.";
        if (!Keys(Options) || Options.Any(option => !OptionalRules.Contains(option))) return "Informe regras opcionais reconhecidas e sem repetições.";
        if (Has(ParanormalRituals.SlowLearning) && Has(ParanormalRituals.FieldLearning))
            return "Escolha um único modo opcional de aprendizado de rituais.";
        if (InitialLevel < 1 || MaximumLevel > 20 || InitialLevel > MaximumLevel) return "Use níveis de 1 a 20 e um intervalo válido.";
        if (InitialNex < 0 || MaximumNex > 99 || InitialNex > CreationNexLimit || CreationNexLimit > MaximumNex)
            return "Use NEX de 0 a 99 e mantenha o NEX inicial dentro do limite de criação.";
        if (!Has("nex-experiencia") && new[] { InitialNex, MaximumNex, CreationNexLimit }.Any(nex => nex != 99 && nex % 5 != 0))
            return "Para progressão pelo NEX, informe múltiplos de 5 ou 99%.";
        if (!ParanormalInventory.ValidRank(InitialRank) || ExtraParanormalPowers is < 0 or > 20) return "Verifique patente e quantidade de poderes adicionais.";
        if (!Keys(AllowedClasses) || AllowedClasses.Any(id => id == ParanormalSurvivor.Id ? !ParanormalSurvivor.Available(this) : !ParanormalIdentity.Classes.Any(c => c.Value == id)))
            return "Selecione classes reconhecidas pelo sistema.";
        if (!Keys(AllowedEquipment) || AllowedEquipment.Any(id => !ParanormalEquipmentCatalogue.Exists(id)))
            return "Selecione equipamentos do catálogo.";
        if (!Keys(AllowedMaterials) || !Keys(AllowedOrigins) || !Keys(AllowedPaths) || !Keys(ApprovalRequired))
            return "Use identificadores de conteúdo únicos, com até 80 caracteres.";
        if (ApprovedReleases is not { Length: <= 50 } || ApprovedReleases.Contains(Guid.Empty) ||
            ApprovedReleases.Distinct().Count() != ApprovedReleases.Length) return "Informe até 50 versões distintas.";
        if (CustomRules is null || CustomRules.Length > 4000) return "O texto das regras personalizadas deve ter até 4.000 caracteres.";
        return null;
    }

    private static bool Keys(string[]? values) => values is { Length: <= 100 } &&
        values.All(value => value is { Length: > 0 and <= 80 } &&
            value.All(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '_' or '.')) &&
        values.Distinct(StringComparer.Ordinal).Count() == values.Length;
}
