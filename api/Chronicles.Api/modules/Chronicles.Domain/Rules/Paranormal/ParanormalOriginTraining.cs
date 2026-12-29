namespace Chronicles.Domain;

public sealed record ParanormalOriginTraining(string Id, string Label, string Material, string? First, string? Second);

public static class ParanormalOriginCatalogue
{
    public const string Core = "ordem-1.3";
    public const string Horror = "sobrevivendo-1.3";
    public const string Estudos = "estudos-outro-lado";
    public const string EstivadorKey = "op_estudos_estivador";

    // Only the origin's skill grants. Powers are tracked separately in the rules matrix.
    private static readonly ParanormalOriginTraining[] Origins =
    [
        new("academico", "Acadêmico", Core, "ciencias", "investigacao"),
        new("agente-de-saude", "Agente de Saúde", Core, "intuicao", "medicina"),
        new("amnesico", "Amnésico", Core, null, null),
        new("artista", "Artista", Core, "artes", "enganacao"),
        new("atleta", "Atleta", Core, "acrobacia", "atletismo"),
        new("chef", "Chef", Core, "fortitude", "profissao"),
        new("criminoso", "Criminoso", Core, "crime", "furtividade"),
        new("cultista-arrependido", "Cultista Arrependido", Core, "ocultismo", "religiao"),
        new("desgarrado", "Desgarrado", Core, "fortitude", "sobrevivencia"),
        new("engenheiro", "Engenheiro", Core, "profissao", "tecnologia"),
        new("executivo", "Executivo", Core, "diplomacia", "profissao"),
        new("investigador", "Investigador", Core, "investigacao", "percepcao"),
        new("lutador", "Lutador", Core, "luta", "reflexos"),
        new("magnata", "Magnata", Core, "diplomacia", "pilotagem"),
        new("mercenario", "Mercenário", Core, "iniciativa", "intimidacao"),
        new("militar", "Militar", Core, "pontaria", "tatica"),
        new("operario", "Operário", Core, "fortitude", "profissao"),
        new("policial", "Policial", Core, "percepcao", "pontaria"),
        new("religioso", "Religioso", Core, "religiao", "vontade"),
        new("servidor-publico", "Servidor Público", Core, "intuicao", "vontade"),
        new("teorico-da-conspiracao", "Teórico da Conspiração", Core, "investigacao", "ocultismo"),
        new("ti", "T.I.", Core, "investigacao", "tecnologia"),
        new("trabalhador-rural", "Trabalhador Rural", Core, "adestramento", "sobrevivencia"),
        new("trambiqueiro", "Trambiqueiro", Core, "crime", "enganacao"),
        new("universitario", "Universitário", Core, "atualidades", "investigacao"),
        new("vitima", "Vítima", Core, "reflexos", "vontade"),
        new("astronauta", "Astronauta", Horror, "ciencias", "fortitude"),
        new("chef-do-outro-lado", "Chef do Outro Lado", Horror, "ocultismo", "profissao"),
        new("colegial", "Colegial", Horror, "atualidades", "tecnologia"),
        new("cosplayer", "Cosplayer", Horror, "artes", "vontade"),
        new("diplomata", "Diplomata", Horror, "atualidades", "diplomacia"),
        new("explorador", "Explorador", Horror, "fortitude", "sobrevivencia"),
        new("experimento", "Experimento", Horror, "atletismo", "fortitude"),
        new("fanatico-por-criaturas", "Fanático por Criaturas", Horror, "investigacao", "ocultismo"),
        new("fotografo", "Fotógrafo", Horror, "artes", "percepcao"),
        new("inventor-paranormal", "Inventor Paranormal", Horror, "profissao", "vontade"),
        new("jovem-mistico", "Jovem Místico", Horror, "ocultismo", "religiao"),
        new("legista-do-turno-da-noite", "Legista do Turno da Noite", Horror, "ciencias", "medicina"),
        new("mateiro", "Mateiro", Horror, "percepcao", "sobrevivencia"),
        new("mergulhador", "Mergulhador", Horror, "atletismo", "fortitude"),
        new("motorista", "Motorista", Horror, "pilotagem", "reflexos"),
        new("nerd-entusiasta", "Nerd Entusiasta", Horror, "ciencias", "tecnologia"),
        new("psicologo", "Psicólogo", Horror, "intuicao", "profissao"),
        new("profetizado", "Profetizado", Horror, "vontade", null),
        new("reporter-investigativo", "Repórter Investigativo", Horror, "atualidades", "investigacao"),
        .. EstudosOrigins.Entries.Select(item => new ParanormalOriginTraining(item.Id, item.Name, Estudos, item.First, item.Second))
    ];

    public static ParanormalOriginTraining[] Available(ParanormalCampaignRules? rules) => Origins.Where(origin =>
        (origin.Material != Estudos || rules?.Has("estudos-origens") == true) &&
        (rules?.AllowedMaterials is not { Length: > 0 } materials || materials.Contains(origin.Material)) &&
        (rules?.AllowedOrigins is not { Length: > 0 } allowed || allowed.Contains(origin.Id))).ToArray();

    public static RuleChoice[] Slot(RuleChoice[] skills, string? grant) => grant switch
    {
        null => skills,
        "profissao" => skills.Where(skill => skill.Value is "per_profissao" or "per_profissao_1" or "per_profissao_2").ToArray(),
        _ => skills.Where(skill => skill.Value == "per_" + grant).ToArray()
    };

    public static bool RequiresMaster(ParanormalCampaignRules? rules, string? originId) =>
        originId is not null && Origins.FirstOrDefault(origin => origin.Id == originId) is { } origin &&
        (origin.Id is "amnesico" or "amalgamado" || rules?.ApprovalRequired.Any(value => value == origin.Id || value == origin.Material) == true);
}
