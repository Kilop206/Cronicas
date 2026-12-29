namespace Chronicles.Domain;

public sealed record ParanormalEquipmentEntry(string Id, string Label, string Material, int Page, int Tier,
    decimal Spaces, bool Carried = true, ParanormalWeaponProfile? Weapon = null, string? AmmoUse = null)
{
    public WeaponModification[] ModificationOptions => ParanormalWeaponModifications.Options(this);
}

public static class ParanormalEquipmentCatalogue
{
    public const string MilitaryBackpack = "mochila-militar";

    // Mechanical identifiers, category and spaces from OP tables 3.6, 3.8, 3.10 and SH table 1.5.
    private static readonly ParanormalEquipmentEntry[] Core =
    [
        Basic("protecao-leve", "Proteção leve", 1, 2, 62), Basic("protecao-pesada", "Proteção pesada", 2, 5, 62),
        Basic("escudo", "Escudo", 1, 2, 62),
        Basic("kit-pericia", "Kit de perícia", 0), Basic("utensilio", "Utensílio", 1), Basic("vestimenta", "Vestimenta", 1),
        Basic("granada-atordoamento", "Granada de atordoamento", 0), Basic("granada-fragmentacao", "Granada de fragmentação", 1),
        Basic("granada-fumaca", "Granada de fumaça", 0), Basic("granada-incendiaria", "Granada incendiária", 1),
        Basic("mina-antipessoal", "Mina antipessoal", 1), Basic("algemas", "Algemas", 0), Basic("arpeu", "Arpéu", 0),
        Basic("bandoleira", "Bandoleira", 1), Basic("binoculos", "Binóculos", 0), Basic("bloqueador-sinal", "Bloqueador de sinal", 1),
        Basic("cicatrizante", "Cicatrizante", 1), Basic("corda", "Corda", 0), Basic("equipamento-sobrevivencia", "Equipamento de sobrevivência", 0, 2),
        Basic("lanterna-tatica", "Lanterna tática", 1), Basic("mascara-gas", "Máscara de gás", 0),
        Basic(MilitaryBackpack, "Mochila militar", 1, 0), Basic("oculos-visao-termica", "Óculos de visão térmica", 1),
        Basic("pe-de-cabra", "Pé de cabra", 0), Basic("pistola-dardos", "Pistola de dardos", 1),
        Basic("pistola-sinalizadora", "Pistola sinalizadora", 0), Basic("soqueira", "Soqueira", 0),
        Basic("spray-pimenta", "Spray de pimenta", 1), Basic("taser", "Taser", 1), Basic("traje-hazmat", "Traje hazmat", 1, 2),
        Basic("amarras-elemento", "Amarras de elemento", 2, 1, 67), Basic("camera-aura", "Câmera de aura paranormal", 2, 1, 67),
        Basic("componentes-ritualisticos", "Componentes ritualísticos de elemento", 0, 1, 67),
        Basic("emissor-pulsos", "Emissor de pulsos paranormais", 2, 1, 67), Basic("escuta-paranormal", "Escuta de ruídos paranormais", 2, 1, 67),
        Basic("medidor-membrana", "Medidor de estabilidade da Membrana", 2, 1, 67),
        Basic("scanner-manifestacao", "Scanner de manifestação paranormal de elemento", 2, 1, 67)
    ];

    private static readonly ParanormalEquipmentEntry[] Horror =
    [
        Supplement("amuleto", "Amuleto sagrado", 0), Supplement("celular", "Celular", 0),
        Supplement("chave-fenda", "Chave de fenda universal", 0), Supplement("chaves", "Chaves", 0),
        Supplement("documentos", "Documentos falsos", 1), Supplement("manual", "Manual operacional", 1),
        Supplement("notebook", "Notebook", 0, 2), Supplement("dinamite", "Dinamite", 1),
        Supplement("explosivo", "Explosivo plástico", 1), Supplement("galao", "Galão vermelho", 0, 2),
        Supplement("granada-sonifera", "Granada de gás sonífero", 1), Supplement("granada-pem", "Granada de PEM", 1),
        Supplement("alarme", "Alarme de movimento", 0), Supplement("alimento", "Alimento energético", 2),
        Supplement("aplicador", "Aplicador de medicamentos", 1), Supplement("bracadeira", "Braçadeira reforçada", 1),
        Supplement("cao", "Cão adestrado", 1, 0, false), Supplement("coldre", "Coldre saque rápido", 1),
        Supplement("escuta", "Equipamento de escuta", 1), Supplement("estrepes", "Estrepes", 0),
        Supplement("pregos", "Faixa de pregos", 1, 2), Supplement("isqueiro", "Isqueiro", 0, 0.5m),
        Supplement("antibiotico", "Antibiótico", 1, 0.5m), Supplement("antidoto", "Antídoto", 1, 0.5m),
        Supplement("antiemetico", "Antiemético", 1, 0.5m), Supplement("antihistaminico", "Antihistamínico", 1, 0.5m),
        Supplement("anti-inflamatorio", "Anti-inflamatório", 1, 0.5m), Supplement("antitermico", "Antitérmico", 1, 0.5m),
        Supplement("broncodilatador", "Broncodilatador", 1, 0.5m), Supplement("coagulante", "Coagulante", 1, 0.5m),
        Supplement("oculos-noturnos", "Óculos de visão noturna", 1), Supplement("oculos-escuros", "Óculos escuros", 0),
        Supplement("pa", "Pá", 0, 2), Supplement("paraquedas", "Paraquedas", 1, 2),
        Supplement("traje-mergulho", "Traje de mergulho", 1, 2), Supplement("traje-espacial", "Traje espacial", 2, 5),
        Supplement("ampliador", "Ampliador ritualístico", 1, 0.5m), Supplement("perturbador", "Perturbador ritualístico", 1, 0.5m),
        Supplement("potencializador", "Potencializador ritualístico", 1, 0.5m), Supplement("prolongador", "Prolongador ritualístico", 1, 0.5m),
        Supplement("ligacao-direta", "Ligação Direta Infernal", 2), Supplement("medidor-vertebral", "Medidor de Condição Vertebral", 2),
        Supplement("pe-morto", "Pé de Morto", 2), Supplement("pendrive", "Pendrive selado", 2, 0.5m),
        Supplement("valete", "Valete da Salvação", 1, 0.5m)
    ];

    private static readonly ParanormalEquipmentEntry[] Entries = [.. Core, .. Horror, .. ParanormalWeaponCatalogue.Equipment];

    public static ParanormalEquipmentEntry[] Available(ParanormalCampaignRules? rules) => Entries
        .Where(entry => rules?.AllowedMaterials is not { Length: > 0 } materials || materials.Contains(entry.Material)).ToArray();

    public static bool Exists(string id) => Entries.Any(entry => entry.Id == id);
    internal static ParanormalEquipmentEntry? Find(string? id) => Entries.FirstOrDefault(entry => entry.Id == id);

    private static ParanormalEquipmentEntry Basic(string id, string label, int tier, decimal spaces = 1, int page = 63) =>
        new(id, label, ParanormalOriginCatalogue.Core, page, tier, spaces);
    private static ParanormalEquipmentEntry Supplement(string id, string label, int tier, decimal spaces = 1, bool carried = true) =>
        new($"sh-{id}", label, ParanormalOriginCatalogue.Horror, 40, tier, spaces, carried);
}
