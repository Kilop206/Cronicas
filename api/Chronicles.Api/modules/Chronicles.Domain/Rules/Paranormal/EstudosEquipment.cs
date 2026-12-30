namespace Chronicles.Domain;

public sealed record EquipmentCurse(string Id, string Name, string Element, string Required);

// EO (2026-12-27), Itens amaldiçoados. Category and incompatible elements use OP p. 144.
public static class EstudosEquipment
{
    public const string CursesOption = "estudos-maldicoes";
    public static readonly ParanormalEquipmentEntry[] Items =
    [
        new("eo-agenda-das-faltas", "Agenda das Faltas", ParanormalOriginCatalogue.Estudos, null, 2, 1, Module: "estudos-maldicoes", Element: "Conhecimento"),
        new("eo-alianca-de-leite", "Aliança de Leite", ParanormalOriginCatalogue.Estudos, null, 2, 0, Module: "estudos-maldicoes", Element: "Sangue"),
        new("eo-ampulheta-de-sal-grosso", "Ampulheta de Sal Grosso", ParanormalOriginCatalogue.Estudos, null, 3, 1, Module: "estudos-maldicoes", Element: "Morte"),
        new("eo-antena-de-guarda-chuva", "Antena de Guarda-chuva", ParanormalOriginCatalogue.Estudos, null, 3, 1, Module: "estudos-maldicoes", Element: "Energia"),
        new("eo-avental-do-plantonista", "Avental do Plantonista", ParanormalOriginCatalogue.Estudos, null, 3, 1, Module: "estudos-maldicoes", Element: "Sangue"),
        new("eo-balanca-de-acougue", "Balança de Açougue", ParanormalOriginCatalogue.Estudos, null, 4, 2, Module: "estudos-maldicoes", Element: "Sangue"),
        new("eo-bilhete-de-volta", "Bilhete de Volta", ParanormalOriginCatalogue.Estudos, null, 2, 0, Module: "estudos-maldicoes", Element: "Morte"),
        new("eo-cadeira-do-minuto-seguinte", "Cadeira do Minuto Seguinte", ParanormalOriginCatalogue.Estudos, null, 4, 3, Module: "estudos-maldicoes", Element: "Morte"),
        new("eo-camera-de-estouro", "Câmera de Estouro", ParanormalOriginCatalogue.Estudos, null, 2, 1, Module: "estudos-maldicoes", Element: "Energia"),
        new("eo-chave-de-duas-barbas", "Chave de Duas Barbas", ParanormalOriginCatalogue.Estudos, null, 3, 0, Module: "estudos-maldicoes", Element: "Conhecimento"),
        new("eo-cronometro-afogado", "Cronômetro Afogado", ParanormalOriginCatalogue.Estudos, null, 2, 0, Module: "estudos-maldicoes", Element: "Morte"),
        new("eo-dado-de-sete-faces", "Dado de Sete Faces", ParanormalOriginCatalogue.Estudos, null, 4, 0, Module: "estudos-maldicoes", Element: "Energia"),
        new("eo-dedal-de-gengiva", "Dedal de Gengiva", ParanormalOriginCatalogue.Estudos, null, 2, 0, Module: "estudos-maldicoes", Element: "Sangue"),
        new("eo-fita-de-depoimento", "Fita de Depoimento", ParanormalOriginCatalogue.Estudos, null, 3, 1, Module: "estudos-maldicoes", Element: "Conhecimento"),
        new("eo-focinheira-de-santo", "Focinheira de Santo", ParanormalOriginCatalogue.Estudos, null, 3, 1, Module: "estudos-maldicoes", Element: "Sangue"),
        new("eo-grampeador-de-faiscas", "Grampeador de Faíscas", ParanormalOriginCatalogue.Estudos, null, 3, 1, Module: "estudos-maldicoes", Element: "Energia"),
        new("eo-lanterna-de-palco", "Lanterna de Palco", ParanormalOriginCatalogue.Estudos, null, 2, 1, Module: "estudos-maldicoes", Element: "Energia"),
        new("eo-luvas-de-irmaos", "Luvas de Irmãos", ParanormalOriginCatalogue.Estudos, null, 3, 1, Module: "estudos-maldicoes", Element: "Sangue"),
        new("eo-moldura-de-luto", "Moldura de Luto", ParanormalOriginCatalogue.Estudos, null, 3, 1, Module: "estudos-maldicoes", Element: "Morte"),
        new("eo-oculos-de-revisao", "Óculos de Revisão", ParanormalOriginCatalogue.Estudos, null, 2, 0, Module: "estudos-maldicoes", Element: "Conhecimento"),
        new("eo-placa-de-desaparecido", "Placa de Desaparecido", ParanormalOriginCatalogue.Estudos, null, 4, 1, Module: "estudos-maldicoes", Element: "Medo"),
        new("eo-pregos-de-domingo", "Pregos de Domingo", ParanormalOriginCatalogue.Estudos, null, 3, 1, Module: "estudos-maldicoes", Element: "Morte"),
        new("eo-procuracao-em-branco", "Procuração em Branco", ParanormalOriginCatalogue.Estudos, null, 4, 0, Module: "estudos-maldicoes", Element: "Conhecimento"),
        new("eo-radio-de-contramao", "Rádio de Contramão", ParanormalOriginCatalogue.Estudos, null, 3, 1, Module: "estudos-maldicoes", Element: "Energia"),
        new("eo-veu-de-testemunha", "Véu de Testemunha", ParanormalOriginCatalogue.Estudos, null, 3, 1, Module: "estudos-maldicoes", Element: "Conhecimento"),
        new("eo-camera-convencional", "Câmera convencional", ParanormalOriginCatalogue.Estudos, null, 0, 1, Module: "estudos-vigilancia"),
        new("eo-gravador-de-audio", "Gravador de áudio", ParanormalOriginCatalogue.Estudos, null, 0, 1, Module: "estudos-vigilancia"),
        new("eo-sensor-de-abertura", "Sensor de abertura", ParanormalOriginCatalogue.Estudos, null, 0, 1, Module: "estudos-vigilancia"),
        new("eo-detector-de-movimento", "Detector de movimento", ParanormalOriginCatalogue.Estudos, null, 1, 1, Module: "estudos-vigilancia"),
        new("eo-camera-noturna", "Câmera noturna", ParanormalOriginCatalogue.Estudos, null, 1, 1, Module: "estudos-vigilancia"),
        new("eo-rastreador", "Rastreador", ParanormalOriginCatalogue.Estudos, null, 1, 1, Module: "estudos-vigilancia"),
        new("eo-camera-termica", "Câmera térmica", ParanormalOriginCatalogue.Estudos, null, 2, 1, Module: "estudos-vigilancia"),
        new("eo-estacao-de-monitoramento", "Estação de monitoramento", ParanormalOriginCatalogue.Estudos, null, 2, 2, Module: "estudos-vigilancia"),
        new("eo-sensor-multiespectral", "Sensor multiespectral", ParanormalOriginCatalogue.Estudos, null, 3, 1, Module: "estudos-vigilancia"),
        new("eo-detector-paranormal", "Detector paranormal", ParanormalOriginCatalogue.Estudos, null, 3, 2, Module: "estudos-vigilancia"),
        new("eo-mascara-de-mergulho", "Máscara de mergulho", ParanormalOriginCatalogue.Estudos, null, 0, 1, Module: "estudos-submerso"),
        new("eo-nadadeiras", "Nadadeiras", ParanormalOriginCatalogue.Estudos, null, 0, 1, Module: "estudos-submerso"),
        new("eo-cilindro-compacto", "Cilindro compacto", ParanormalOriginCatalogue.Estudos, null, 1, 2, Module: "estudos-submerso"),
        new("eo-equipamento-de-mergulho", "Equipamento de mergulho", ParanormalOriginCatalogue.Estudos, null, 2, 3, Module: "estudos-submerso"),
        new("eo-respirador-especializado", "Respirador especializado", ParanormalOriginCatalogue.Estudos, null, 3, 3, Module: "estudos-submerso"),
        new("eo-sistema-de-suporte-prolongado", "Sistema de suporte prolongado", ParanormalOriginCatalogue.Estudos, null, 4, 4, Module: "estudos-submerso"),
        new("eo-traje-de-protecao-subaquatica", "Traje de proteção subaquática", ParanormalOriginCatalogue.Estudos, null, 3, 3, Module: "estudos-submerso"),
        new("eo-traje-de-exploracao-profunda", "Traje de exploração profunda", ParanormalOriginCatalogue.Estudos, null, 4, 5, Module: "estudos-submerso"),
        new("eo-comunicador-subaquatico", "Comunicador subaquático", ParanormalOriginCatalogue.Estudos, null, 2, 1, Module: "estudos-submerso"),
        new("eo-propulsor-subaquatico", "Propulsor subaquático", ParanormalOriginCatalogue.Estudos, null, 3, 3, Module: "estudos-submerso"),
        new("eo-iluminacao-subaquatica", "Iluminação subaquática", ParanormalOriginCatalogue.Estudos, null, 1, 1, Module: "estudos-submerso"),
    ];

    public static readonly EquipmentCurse[] Curses =
    [
        new("eo-agulheira", "Agulheira", "Sangue", "arma de perfuração"),
        new("eo-bumerangue-de-vidro", "Bumerangue de Vidro", "Energia", "arma de arremesso"),
        new("eo-cao-de-guarda", "Cão de Guarda", "Sangue", "arma corpo a corpo"),
        new("eo-compasso", "Compasso", "Conhecimento", "arma de disparo ou de fogo"),
        new("eo-dente-de-serra", "Dente de Serra", "Morte", "arma de corte"),
        new("eo-ferro-de-marcar", "Ferro de Marcar", "Sangue", "arma corpo a corpo"),
        new("eo-intervalada", "Intervalada", "Morte", "qualquer arma"),
        new("eo-letra-morta", "Letra Morta", "Conhecimento", "qualquer arma"),
        new("eo-para-raios", "Para-raios", "Energia", "arma corpo a corpo metálica"),
        new("eo-ponto-de-fuga", "Ponto de Fuga", "Energia", "arma de fogo"),
        new("eo-abraco-de-cal", "Abraço de Cal", "Morte", "proteção pesada"),
        new("eo-avesso", "Avesso", "Conhecimento", "proteção leve"),
        new("eo-caixa-de-ressonancia", "Caixa de Ressonância", "Energia", "proteção pesada"),
        new("eo-casulo", "Casulo", "Sangue", "qualquer proteção"),
        new("eo-costas-marcadas", "Costas Marcadas", "Conhecimento", "qualquer proteção"),
        new("eo-fole", "Fole", "Sangue", "proteção leve"),
        new("eo-lastro", "Lastro", "Morte", "escudo"),
        new("eo-muda-de-pele", "Muda de Pele", "Sangue", "qualquer proteção"),
        new("eo-prisma", "Prisma", "Energia", "escudo"),
        new("eo-veludo-funebre", "Veludo Fúnebre", "Morte", "proteção leve"),
        new("eo-alfabeto-de-cicatrizes", "Alfabeto de Cicatrizes", "Conhecimento", "vestimenta"),
        new("eo-bolso-faminto", "Bolso Faminto", "Sangue", "vestimenta com bolso"),
        new("eo-carretel", "Carretel", "Morte", "utensílio"),
        new("eo-chamariz", "Chamariz", "Energia", "utensílio"),
        new("eo-estalo", "Estalo", "Energia", "vestimenta"),
        new("eo-farol-de-veias", "Farol de Veias", "Sangue", "vestimenta"),
        new("eo-hora-vaga", "Hora Vaga", "Morte", "utensílio"),
        new("eo-ponto-cego", "Ponto Cego", "Conhecimento", "vestimenta"),
    ];

    public static bool Compatible(EquipmentCurse curse, ParanormalEquipmentEntry entry) => curse.Required switch
    {
        "arma de perfuração" => entry.Weapon?.DamageType == "perfuracao",
        "arma de corte" => entry.Weapon?.DamageType == "corte",
        "arma de arremesso" => entry.Weapon?.Style == "thrown" || entry.Weapon is { Style: "melee", Range: not null },
        "arma corpo a corpo" or "arma corpo a corpo metálica" => entry.Weapon?.Style == "melee",
        "arma de disparo ou de fogo" => entry.Weapon?.Style is "projectile" or "firearm",
        "arma de fogo" => entry.Weapon?.Style == "firearm",
        "qualquer arma" => entry.Weapon is not null,
        "proteção pesada" => entry.Id == "protecao-pesada",
        "proteção leve" => entry.Id == "protecao-leve",
        "qualquer proteção" => entry.Id is "protecao-leve" or "protecao-pesada",
        "escudo" => entry.Id == "escudo",
        "vestimenta" or "vestimenta com bolso" => entry.Id == "vestimenta",
        "utensílio" => entry.Id == "utensilio",
        _ => false
    };

    public static int CategoryIncrease(ParanormalEquipmentEntry? entry, string[]? ids)
    {
        if (ids is not { Length: > 0 }) return 0;
        var selected = Curses.Where(c => ids.Contains(c.Id)).ToArray();
        RuleState.Require(entry is not null && selected.Length == ids.Length && selected.All(c => Compatible(c,entry)),
            "Maldição repetida ou incompatível com o equipamento.");
        var elements = selected.Select(c => c.Element).ToHashSet();
        RuleState.Require(elements.IsSubsetOf(["Sangue", "Energia"]) || elements.IsSubsetOf(["Morte", "Conhecimento"]),
            "Os elementos das maldições são incompatíveis.");
        return 1 + ids.Length;
    }
}
