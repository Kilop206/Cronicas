using System.Text.Json;

namespace Chronicles.Domain;

public sealed record AgentPath(string Id, string Name, string ClassId, int? Page, string[] Skills)
{
    public string Material => ParanormalChoices.Source(Id);
    public int[] Milestones => ClassId == ParanormalSurvivor.Id ? [2,4] : [2,8,13,20];
}
public sealed record AgentPower(string Id, string Name, string Group, int? Page, string Requirement = "")
{
    public string Material => ParanormalChoices.Source(Id);
    public bool Paranormal => Group is "Sangue" or "Conhecimento" or "Energia" or "Morte";
}
public sealed record LearnedPower(AgentPower Power, int Level, bool Free, bool Transcended);
public sealed record AgentBenefit(string Name, int Level, string Source);
public sealed record ParanormalBenefits(AgentPath? Path, LearnedPower[] Powers, AgentBenefit[] Skills,
    int[] Slots, int FreeRemaining, int? DeterminationCurrent, bool CanTranscend);
public sealed record AgentOptions(AgentPath[] Paths, AgentPower[] Powers, StudyReference[] Studies, ParanormalOriginChoice[]? Origins = null);

public static partial class ParanormalChoices
{
    private const string PathPrefix = "op_trilha_", PowerPrefix = "op_poder_", Pd = "op_pd_atual";

    public static bool Reserved(string key) => key.StartsWith(PathPrefix, StringComparison.Ordinal) ||
        key.StartsWith(PowerPrefix, StringComparison.Ordinal) || key == Pd;

    internal static bool ThickSkin(RuleState state) => state.Get(PathPrefix + "op-tropa-de-choque") != 0;

    // OP 1.3, pp. 27, 115–116. These passive benefits scale with class progression.
    internal static ParanormalResources WithPassives(RuleState state, int level, ParanormalResources resources) => resources with
    {
        Pv = resources.Pv + level * ((ThickSkin(state) ? 1 : 0) + (state.Get(PowerPrefix + "op-sangue-de-ferro") > 0 ? 2 : 0)),
        Pe = resources.Pe + (state.Get(PowerPrefix + "op-potencial-aprimorado") > 0 ? level : 0)
    };

    public static string Source(string id) => id[..2] switch
    {
        "eo" => ParanormalOriginCatalogue.Estudos, "sh" => ParanormalOriginCatalogue.Horror,
        _ => ParanormalOriginCatalogue.Core
    };

    public static AgentOptions Available(ParanormalCampaignRules? rules)
    {
        bool Enabled(string source, string option) =>
            (rules?.AllowedMaterials is not { Length: > 0 } materials || materials.Contains(source)) &&
            (source != ParanormalOriginCatalogue.Estudos || rules?.Has(option) == true);
        return new(Paths.Where(p => Enabled(p.Material, "estudos-trilhas") &&
            (rules?.AllowedPaths is not { Length: > 0 } allowed || allowed.Contains(p.Id))).ToArray(),
            Powers.Where(p => Enabled(p.Material, "estudos-poderes") &&
            (p.Id != "op-transcender" || rules?.Has("transcender-separado") != true)).ToArray(), EstudosCatalogue.Available(rules));
    }

    public static int Transcendences(RuleState state, int level) =>
        Powers.Count(p => p.Paranormal && state.Get(PowerPrefix + p.Id) is > 0 and var stage && stage <= level && stage < 100);

    public static bool RequiresTranscendenceApproval(ParanormalCampaignRules? rules, string? id) =>
        Powers.Any(power => power.Id == id && power.Paranormal) && RequiresMaster(rules, "op-transcender");

    public static bool RequiresMaster(ParanormalCampaignRules? rules, string? id) =>
        id is { Length: >= 3 } && rules?.ApprovalRequired.Any(key => key == id || key == Source(id)) == true;

    public static ParanormalBenefits Read(RuleState state, ParanormalProgressionView progression)
    {
        var level = progression.Level;
        var path = Paths.FirstOrDefault(p => state.Get(PathPrefix + p.Id) != 0);
        var known = Powers.Where(p => state.Get(PowerPrefix + p.Id) > 0).Select(p =>
        {
            var value = state.Get(PowerPrefix + p.Id);
            return new LearnedPower(p, value % 100, value >= 100, value < 100 && p.Paranormal);
        }).OrderBy(power => power.Level).ToArray();
        // OP tables 1.3–1.5. Versatility is a separate decision at level 10.
        var slots = Enumerable.Range(1, 6).Select(n => n * 3)
            .Where(stage => stage <= level && known.All(p => p.Free || p.Level != stage)).ToArray();
        var free = Math.Max(0, (state.CampaignRules?.ExtraParanormalPowers ?? 0) - known.Count(p => p.Free));
        var skills = new List<AgentBenefit>();
        var id = ParanormalIdentity.Class(state);
        if (ParanormalOriginBenefits.Read(state) is { } origin) skills.Add(new(origin.Name, 1, origin.Id));
        if (progression.SurvivorStage > 0)
        {
            skills.Add(new("Empenho", 1, id));
            if (progression.SurvivorStage == 5) skills.Add(new("Cicatrizado", 5, id));
        }
        if (ParanormalSurvivor.FormerStage(state) is > 0 and var former)
        {
            skills.Add(new("Empenho", 1, ParanormalSurvivor.Id));
            if (former == 5) skills.Add(new("Cicatrizado", 5, ParanormalSurvivor.Id));
            var original = Paths.FirstOrDefault(p => p.Id == ParanormalSurvivor.FormerPath(state));
            if (original is not null)
            {
                skills.Add(new(original.Skills[0], 2, original.Id));
                if (former >= 4)
                {
                    var replacement = (original.Id, id) switch
                    {
                        ("sh-durao","combatente") => "Ataque Especial · custo reduzido em 1 PE",
                        ("sh-esperto","especialista") => "Perito · custo reduzido em 1 PE",
                        _ => original.Skills[1]
                    };
                    skills.Add(new(replacement, 4, original.Id));
                }
            }
        }
        if (level > 0)
        {
            if (id == "combatente") skills.Add(new("Ataque especial", 1, id));
            if (id == "especialista")
            {
                skills.Add(new("Eclético", 1, id));
                skills.Add(new("Perito", 1, id));
            }
            if (id == "ocultista") skills.Add(new("Escolhido pelo Outro Lado", 1, id));
        }
        if (path is not null)
        {
            var milestones = path.Milestones;
            for (int i = 0; i < milestones.Length; i++)
                if (Math.Max(level, progression.SurvivorStage) >= milestones[i] && path.Skills[i].Length > 0)
                    skills.Add(new(path.Skills[i], milestones[i], path.Id));
        }
        return new(path, known, skills.ToArray(), slots, free, state.Get(Pd) > 0 ? state.Get(Pd) - 1 : null,
            slots.Length > 0 && state.CampaignRules?.Has("transcender-separado") != true &&
            (state.CampaignRules?.AllowedMaterials is not { Length: > 0 } materials || materials.Contains(ParanormalOriginCatalogue.Core)));
    }

    public static string Apply(RuleState state, ParanormalProgressionView progression, RuleCommand command)
    {
        var rules = state.CampaignRules;
        var choices = Available(rules);
        var id = ParanormalIdentity.Class(state);
        var benefits = Read(state, progression);
        if (command.Action == "determination-set")
        {
            RuleState.Require(progression.Determination is { } maximum && command.Amount >= 0 && command.Amount <= maximum,
                "Informe o saldo de PD dentro do limite calculado.");
            state.Set(Pd, command.Amount + 1);
            return "PD registrados.";
        }
        RuleState.Require(progression.SurvivorStage > 0 || progression.Level > 0 && ParanormalIdentity.Classes.Any(c => c.Value == id), "Escolha uma classe e um nível válido.");
        if (command.Action == "path-select")
        {
            var path = choices.Paths.FirstOrDefault(p => p.Id == command.Option && p.ClassId == id)
                ?? throw new ArgumentException("Trilha indisponível para esta classe ou campanha.");
            RuleState.Require(Math.Max(progression.Level, progression.SurvivorStage) >= 2 && benefits.Path is null, "A trilha exige nível ou estágio 2 e uma escolha disponível.");
            if (path.Id == "sh-parapsicologo")
                RuleState.Require(new[] { "per_profissao", "per_profissao_1", "per_profissao_2" }.Any(k => ParanormalTraining.Bonus(state, k) >= 5), "Confirme treinamento em Profissão (psicólogo).");
            state.Set(PathPrefix + path.Id, 1);
            state.Fields["trilha"] = JsonSerializer.SerializeToElement(path.Name);
            return $"Trilha registrada: {path.Name}.";
        }
        var power = choices.Powers.FirstOrDefault(p => p.Id == command.Option)
            ?? throw new ArgumentException("Poder indisponível nesta campanha.");
        var free = command.Action == "power-free";
        RuleState.Require(power.Id != "op-transcender", "Para Transcender, selecione um poder paranormal na vaga de classe.");
        RuleState.Require(free ? power.Paranormal && benefits.FreeRemaining > 0 :
            benefits.Slots.Contains(command.Amount) &&
            (power.Paranormal ? benefits.CanTranscend : power.Group.Length == 0 || power.Group.Split('|').Contains(id)), "Confira classe, tipo de poder e vaga disponível.");
        RuleState.Require(state.Get(PowerPrefix + power.Id) == 0, "Esse poder já foi registrado.");
        var stage = free ? Math.Max(progression.Level, progression.SurvivorStage) : command.Amount;
        foreach (var requirement in power.Requirement.Split(',', StringSplitOptions.RemoveEmptyEntries))
            RuleState.Require(Meets(state, progression, benefits, requirement, stage), $"{power.Name} exige {requirement.Replace("per_", "")}.");
        state.Set(PowerPrefix + power.Id, stage + (free ? 100 : 0));
        return $"Poder registrado: {power.Name}.";
    }

    private static bool Meets(RuleState state, ParanormalProgressionView progression, ParanormalBenefits benefits, string requirement, int stage)
    {
        bool Trained(string key) => ParanormalTraining.Bonus(state, key) >= 5;
        if (requirement.StartsWith("per_", StringComparison.Ordinal)) return Trained(requirement);
        if (requirement == "luta-ou-pontaria") return Trained("per_luta") || Trained("per_pontaria");
        if (requirement.StartsWith("op-", StringComparison.Ordinal))
            return benefits.Powers.Any(p => p.Power.Id == requirement && p.Level < stage);
        var parts = requirement.Split(' ');
        if (parts.Length != 2 || !int.TryParse(parts[1], out var value)) return false;
        return parts[0] switch
        {
            "nivel" => stage >= value,
            "circulo" => ParanormalRituals.Read(state, progression).MaximumCircle >= value,
            "sangue" or "morte" or "conhecimento" or "energia" => benefits.Powers.Count(p =>
                string.Equals(p.Power.Group, parts[0], StringComparison.OrdinalIgnoreCase) && p.Level <= stage) >= value,
            _ => state.N(parts[0]) >= value
        };
    }
}
