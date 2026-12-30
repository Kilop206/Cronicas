namespace Chronicles.Domain;

public sealed record OriginAbility(string Id, string Name, int Page);

public static class ParanormalOriginBenefits
{
    // OP 1.3, table 1.1 and pp. 16–21. A registered key is authoritative even after the campaign changes.
    private const string Prefix = "op_base_origem_";
    private static readonly OriginAbility[] Abilities =
    [
        new("academico", "Saber é Poder", 19), new("agente-de-saude", "Técnica Medicinal", 19),
        new("amnesico", "Vislumbres do Passado", 19), new("artista", "Magnum Opus", 19),
        new("atleta", "110%", 19), new("chef", "Ingrediente Secreto", 19),
        new("criminoso", "O Crime Compensa", 19), new("cultista-arrependido", "Traços do Outro Lado", 19),
        new("desgarrado", "Calejado", 19), new("engenheiro", "Ferramenta Favorita", 19),
        new("executivo", "Processo Otimizado", 19), new("investigador", "Faro para Pistas", 19),
        new("lutador", "Mão Pesada", 19), new("magnata", "Patrocinador da Ordem", 19),
        new("mercenario", "Posição de Combate", 19), new("militar", "Para Bellum", 19),
        new("operario", "Ferramenta de Trabalho", 19), new("policial", "Patrulha", 19),
        new("religioso", "Acalentar", 19), new("servidor-publico", "Espírito Cívico", 19),
        new("teorico-da-conspiracao", "Eu Já Sabia", 19), new("ti", "Motor de Busca", 19),
        new("trabalhador-rural", "Desbravador", 19), new("trambiqueiro", "Impostor", 19),
        new("universitario", "Dedicação", 19), new("vitima", "Cicatrizes Psicológicas", 19)
    ];

    public static bool Reserved(string key) => key.StartsWith(Prefix, StringComparison.Ordinal);
    public static OriginAbility? Get(string id) => Abilities.FirstOrDefault(a => a.Id == id);
    public static void Register(RuleState state, string id)
    {
        if (Get(id) is not null) state.Set(Prefix + id, 1);
    }

    public static OriginAbility? Read(RuleState state) =>
        Abilities.FirstOrDefault(a => state.Get(Prefix + a.Id) == 1);

    public static int Defense(RuleState state) => state.Get(Prefix + "policial") == 1 ? 2 : 0;
    public static int EffortLimit(RuleState state, int level) => ParanormalSurvivor.Stage(state) > 0 ? 1 :
        level + state.Get(Prefix + "universitario") + state.Get("limite_pe_bonus");

    public static ParanormalResources Apply(RuleState state, int level, ParanormalResources basis) => Read(state)?.Id switch
    {
        "desgarrado" => basis with { Pv = basis.Pv + level },
        "universitario" => basis with { Pe = basis.Pe + (level + 1) / 2 },
        "vitima" => basis with { San = basis.San + level },
        _ => basis
    };
}
