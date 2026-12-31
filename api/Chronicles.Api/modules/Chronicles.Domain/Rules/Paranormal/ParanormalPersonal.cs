namespace Chronicles.Domain;

public sealed record PersonalSetup(string[] Options, int Level = 1, string Rank = "recruta");

public static class ParanormalPersonal
{
    public const string Key = "op_perfil_pessoal";
    // Persisted bits are append-only. A sheet can carry this profile into a campaign,
    // but the campaign policy always replaces the personal one while attached.
    public static readonly RuleChoice[] Choices =
    [
        new(ParanormalOriginCatalogue.Horror, "Sobrevivendo ao Horror"),
        new("estudos-todas", "Estudos do Outro Lado · todos os módulos"),
        new("nex-experiencia", "NEX e Experiência"),
        new("determinacao", "Jogando sem Sanidade · PD"),
        new("atributos-negativos", "Atributos negativos"),
        new("municao", "Contagem de Munição"),
        new("inspiracao-resoluta", "Inspiração Resoluta"),
        new("lesoes", "Lesões"),
        new("rituais-desconhecidos", "Conjurando Rituais Desconhecidos"),
        new("combate-narrativo", "Combate Narrativo"),
        new("perseguicoes", "Perseguições")
    ];

    public static int Encode(string[]? options)
    {
        if (options is null || options.Length > Choices.Length) throw new ArgumentException("Perfil pessoal inválido.");
        var flags = 1;
        foreach (var key in options)
        {
            var index = Array.FindIndex(Choices, item => item.Value == key);
            if (index < 0 || (flags & (2 << index)) != 0) throw new ArgumentException("Opção pessoal inválida ou repetida.");
            flags |= 2 << index;
        }
        return flags;
    }

    public static ParanormalCampaignRules Rules(PersonalSetup input)
    {
        _ = Encode(input.Options);
        var horror = input.Options.Contains(ParanormalOriginCatalogue.Horror);
        if (!horror && input.Options.Any(k => k is "nex-experiencia" or "determinacao" or "atributos-negativos" or "rituais-desconhecidos" or "combate-narrativo" or "perseguicoes"))
            throw new ArgumentException("Habilite Sobrevivendo ao Horror para usar as opções do suplemento.");
        var materials = new List<string> { ParanormalOriginCatalogue.Core };
        if (horror) materials.Add(ParanormalOriginCatalogue.Horror);
        if (input.Options.Contains("estudos-todas")) materials.Add(ParanormalOriginCatalogue.Estudos);
        var settings = new ParanormalCampaignRules
        {
            AllowedMaterials = materials.ToArray(), Options = input.Options.Where(k => k != ParanormalOriginCatalogue.Horror).ToArray(),
            InitialLevel = input.Level, InitialRank = input.Rank
        };
        if (settings.Validate() is { } error) throw new ArgumentException(error);
        return settings;
    }

    public static ParanormalCampaignRules? Read(CharacterSheetState sheet)
    {
        var state = new RuleState(sheet);
        var flags = state.Get(Key);
        if (flags == 0) return null;
        var options = Choices.Where((_, i) => (flags & (2 << i)) != 0).Select(choice => choice.Value).ToArray();
        return Rules(new(options));
    }
}
