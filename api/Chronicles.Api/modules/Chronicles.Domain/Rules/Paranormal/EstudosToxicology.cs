using System.Text.Json;

namespace Chronicles.Domain;

public sealed record SubstanceInput(string Name, int Toxicity, bool Tolerance, string? Dependency, int Potential);
public sealed record SubstanceState(SubstanceInput Substance, int Grade = 0, int Scenes = 0, bool Used = false,
    int Rested = 0, bool Dependent = false, int Successes = 0);
public sealed record ToxicologyLedger(int Total, bool Processor, SubstanceState[] Entries);
public sealed record SubstanceView(SubstanceState Record, int Dose, int? Difficulty, int? Required, string? Skill,
    string? Withdrawal, string Benefit);
public sealed record ToxicologyView(int Total, int Limit, int Clearance, bool Processor, string Status, bool Critical,
    SubstanceView[] Entries, RuleChoice[] Analyses, RuleChoice[] Dependencies, bool ProcessorAllowed);

// Estudos do Outro Lado, Toxicologia, revisão de 27/12/2026. Only explicit ledger
// commands change the body. Checks, poison identification and symptoms are advisory.
public static class EstudosToxicology
{
    public const string Field = "__ordem_toxicologia_v1";
    public const string Option = "estudos-toxicologia";
    private static readonly (string Key, string Label, string Skill, string Effect)[] Types =
    [
        ("physical", "Física", "per_fortitude", "Fraco"), ("psychological", "Psicológica", "per_vontade", "Frustrado"),
        ("sensory", "Sensorial", "per_fortitude", "Enjoado"), ("paranormal", "Paranormal", "per_vontade", "Abalado")
    ];
    private static readonly RuleChoice[] Analyses =
    [
        new("per_medicina","Sintomas · Medicina"), new("per_ciencias","Composição ou origem biológica · Ciências"),
        new("per_investigacao","Vestígios · Investigação"), new("per_ocultismo","Propriedades paranormais · Ocultismo")
    ];
    public static readonly RuleAction[] Actions =
    [
        new("tox-add","Cadastrar substância",Hidden:true), new("tox-remove","Remover registro",Hidden:true),
        new("tox-dose","Registrar dose",Hidden:true), new("tox-set","Corrigir toxicidade",Hidden:true),
        new("tox-hour","Registrar horas",Hidden:true), new("tox-sleep","Confirmar eliminação convencional",Hidden:true),
        new("tox-interlude","Registrar interlúdio",Hidden:true), new("tox-processor","Processador de toxinas",Hidden:true),
        new("tox-dependent","Registrar dependência",Hidden:true), new("tox-success","Confirmar sucesso no tratamento",Hidden:true),
        new("tox-check","Teste de toxicologia",Hidden:true), new("tox-identify","Analisar veneno",Hidden:true)
    ];
    public static bool Query(string action) => action is "tox-check" or "tox-identify";
    private static ToxicologyLedger Ledger(RuleState s)
    {
        if (!s.Fields.TryGetValue(Field, out var data)) return new(0,false,[]);
        try
        {
            if (data.Deserialize<ToxicologyLedger>() is { Entries: not null } ledger) return ledger;
        }
        catch (JsonException) { }
        throw new ArgumentException("O registro de toxicologia está inválido.");
    }
    private static void Save(RuleState s, ToxicologyLedger ledger)
    {
        RuleState.Require(ledger.Total is >= 0 and <= 9999, "Toxicidade fora do intervalo de registro.");
        s.Fields[Field] = JsonSerializer.SerializeToElement(ledger);
    }
    public static void EndScene(RuleState s)
    {
        if (!s.Fields.ContainsKey(Field)) return;
        var ledger = Ledger(s);
        Save(s,ledger with { Entries = ledger.Entries.Select(x => x with { Used = false }).ToArray() });
    }
    private static SubstanceView Project(SubstanceState entry)
    {
        var type = Types.FirstOrDefault(t => t.Key == entry.Substance.Dependency);
        var potential = entry.Substance.Potential;
        return new(entry, entry.Substance.Toxicity + (entry.Grade >= 2 ? 1 : 0),
            potential > 0 ? 10 + 5 * potential : null, potential > 0 ? 2 * potential : null,
            type.Skill, type.Effect, entry.Grade switch
            {
                0 => "Efeito normal", 3 => "Sem benefícios",
                _ => "Metade da duração (mínimo 1 rodada) ou metade do benefício instantâneo, arredondada para baixo"
            });
    }
    public static ToxicologyView Read(RuleState s, SystemDefinition system)
    {
        var ledger = Ledger(s);
        var permanent = ParanormalAttributes.Permanent(s,"vigor");
        var vigor = permanent >= 0 ? permanent : s.N("vigor");
        var limit = Math.Max(1,3 + vigor + (ledger.Processor ? 2 : 0));
        var tier = ledger.Total / limit;
        return new(ledger.Total, limit, Math.Max(1,vigor) + (ledger.Processor ? 1 : 0), ledger.Processor,
            tier switch { 0 => "Abaixo do limite", 1 => "Enjoado", 2 => "Enjoado e debilitado", _ => "Intoxicação crítica" },
            tier >= 3, ledger.Entries.Select(Project).ToArray(),
            Analyses.Where(a => system.Fields.Any(f => f.Key == a.Value && f.RollExpression is not null)).ToArray(),
            Types.Select(t => new RuleChoice(t.Key,t.Label)).ToArray(),
            ledger.Processor || s.CampaignRules?.Has("estudos-implantes") == true);
    }
    public static string Category(int difficulty) => difficulty switch
    {
        <= 10 => "0", <= 15 => "I", <= 20 => "II", <= 25 => "III", _ => "IV"
    };
    private static SubstanceState Rest(SubstanceState entry)
    {
        var rest = entry.Scenes == 0 ? entry.Rested + 1 : 0;
        return entry with { Used = false, Scenes = 0, Rested = rest % 2, Grade = Math.Max(0,entry.Grade - rest / 2) };
    }
    public static string Apply(SystemDefinition system, RuleState s, RuleCommand command)
    {
        RuleState.Require(s.CampaignRules?.Has(Option) == true, "Habilite Toxicologia na campanha.");
        var ledger = Ledger(s);
        var view = Read(s, system);
        var entries = ledger.Entries;
        var index = command.Amount;
        string Test(string skill, int difficulty) =>
            $"{system.Fields.FirstOrDefault(f=>f.Key==skill)?.Label} · {s.Roll(D20Checks.Expression(system,s,skill,additionalModifier:command.Circumstance))} contra DT {difficulty}.";
        switch (command.Action)
        {
            case "tox-identify":
                RuleState.Require(view.Analyses.Any(a => a.Value == command.Option) && index > 0, "Selecione uma análise e a DT do veneno.");
                return Test(command.Option!, index) + $" Categoria de referência se não indicada: {Category(index)}.";
            case "tox-check" when command.Option == "critical":
                RuleState.Require(view.Critical,"O total ainda não atingiu a faixa crítica.");
                return Test("per_fortitude",25) + " A mesa confirma a inconsciência em caso de falha.";
            case "tox-set":
                Save(s, ledger with { Total = index }); break;
            case "tox-hour":
                RuleState.Require(index > 0, "Informe pelo menos uma hora.");
                Save(s, ledger with { Total = Math.Max(0,ledger.Total - index * view.Clearance) }); break;
            case "tox-sleep":
                Save(s, ledger with { Total = 0 }); break;
            case "tox-processor":
                RuleState.Require(s.CampaignRules?.Has("estudos-implantes") == true || ledger.Processor, "Habilite Implantes na campanha.");
                Save(s,ledger with { Processor = !ledger.Processor }); break;
            case "tox-interlude":
                Save(s, ledger with { Entries = entries.Select(Rest).ToArray() }); break;
            case "tox-add":
                var input = command.Substance;
                var name = input?.Name?.Trim();
                RuleState.Require(input is { Toxicity: >= 0 and <= 9998 } && name is { Length: > 0 and <= 80 } &&
                    (input.Dependency is null && input.Potential == 0 ||
                    Types.Any(t=>t.Key==input.Dependency) && input.Potential is >= 1 and <= 4),
                    "Informe nome, toxicidade e potencial compatível com o tipo de dependência.");
                RuleState.Require(!entries.Any(e=>e.Substance.Name.Equals(name,StringComparison.OrdinalIgnoreCase)), "Substância já cadastrada.");
                Save(s,ledger with { Entries = [.. entries, new(input! with { Name = name! })] }); break;
            default:
                RuleState.Require(index >= 0 && index < entries.Length, "Selecione uma substância cadastrada.");
                var item = entries[index];
                var model = view.Entries[index];
                switch (command.Action)
                {
                    case "tox-check":
                        RuleState.Require(model.Difficulty.HasValue && (command.Option == "dependence" ||
                            item.Dependent && command.Option is "withdrawal" or "treatment"), "Confira o tipo de teste e a dependência.");
                        return Test(command.Option == "dependence" ? "per_vontade" : model.Skill!, model.Difficulty!.Value);
                    case "tox-dose":
                        var scenes = item.Scenes + (item.Used ? 0 : 1);
                        var increase = item.Substance.Tolerance && scenes == 3;
                        entries[index] = item with { Used = true, Scenes = Math.Min(scenes,3), Rested = 0,
                            Grade = Math.Min(3,item.Grade + (increase ? 1 : 0)) };
                        ledger = ledger with { Total = ledger.Total + model.Dose };
                        break;
                    case "tox-dependent":
                        RuleState.Require(!item.Dependent && model.Difficulty.HasValue, "Dependência já registrada ou não aplicável.");
                        entries[index] = item with { Dependent = true }; break;
                    case "tox-success":
                        RuleState.Require(item.Dependent,"Registre a dependência antes do tratamento.");
                        var completed = item.Successes + 1 == model.Required;
                        entries[index] = item with { Successes = completed ? 0 : item.Successes + 1, Dependent = !completed }; break;
                    case "tox-remove":
                        RuleState.Require(!item.Dependent && item.Grade == 0 && item.Scenes == 0, "Encerre o acompanhamento antes de remover.");
                        ledger = ledger with { Entries = entries.Where((_,i) => i != index).ToArray() }; break;
                    default: throw new ArgumentException("Comando de toxicologia inválido.");
                }
                Save(s,ledger); break;
        }
        return $"Toxicidade registrada: {Ledger(s).Total}/{Read(s,system).Limit}. A mesa controla os efeitos individuais.";
    }
}
