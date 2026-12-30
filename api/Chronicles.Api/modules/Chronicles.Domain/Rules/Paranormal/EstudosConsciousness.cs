using System.Text.Json;

namespace Chronicles.Domain;

public sealed record ConsciousnessPlan(string ClassId, int Intellect, int Presence, RuleChoice[][] Groups,
    int Choices, ParanormalResources? Shared);
public sealed record ConsciousnessView(string? OtherName, string? OtherClass, int Intellect, int Presence,
    string? Track, int Cost, ConsciousnessPlan[] Plans, ParanormalResources? ActiveBase = null,
    ParanormalResources? OtherBase = null, ParanormalResources? Shared = null, string[]? Skills = null);

// EO, Origens, Amalgamado (27/12/2026). One encounter participant and inventory.
// Only the personal part of the other sheet is dormant. Never accept a profile supplied by a client.
public static class EstudosConsciousness
{
    public const string Field = "__ordem_dupla_v1";
    private sealed record Profile(string Name, Dictionary<string, JsonElement> Fields, Dictionary<string, int> Indicators);
    private static bool Personal(string key) => key.StartsWith("per_", StringComparison.Ordinal) ||
        key is "classe" or "classe_regra" or "trilha" or "intelecto" or "presenca" or "afinidade" or "vinculos"
            or "proficiencias" or "pericias_detalhes" or "rituais" or "bloqueio" or "esquiva" or EstudosLanguages.Field;
    private static bool Mental(string key, int value) =>
        key is "op_atributo_base_intelecto" or "op_atributo_base_presenca" ||
        key.StartsWith("op_atributo_aumento_", StringComparison.Ordinal) && value is 3 or 4;
    private static bool Individual(string key, int value) => Mental(key, value) || ParanormalChoices.Reserved(key) || ParanormalTraining.Reserved(key) ||
        EstudosMastery.Reserved(key) || EstudosLanguages.Reserved(key) || ParanormalRituals.Reserved(key) ||
        key is "limite_pe_bonus" or "dt_bonus";

    private static Profile Capture(RuleState s) => new(s.Name,
        s.Fields.Where(x => Personal(x.Key)).ToDictionary(),
        s.State.Where(x => Individual(x.Key, x.Value)).ToDictionary());

    private static Profile? Other(RuleState s)
    {
        if (!s.Fields.TryGetValue(Field, out var stored)) return null;
        try
        {
            if (stored.Deserialize<Profile>() is { Name.Length: >= 2, Fields: not null, Indicators: not null } profile &&
                profile.Fields.Keys.All(Personal) && profile.Indicators.All(x => Individual(x.Key, x.Value))) return profile;
        }
        catch (JsonException) { }
        throw new ArgumentException("Perfil de consciência inválido. Restaure uma revisão íntegra da ficha.");
    }

    private static RuleState Project(RuleState s, Profile profile)
    {
        var other = new RuleState(new CharacterSheetState(profile.Name, null, null, s.Health, s.MaxHealth,
            s.Sanity, s.MaxSanity, s.Mana, s.MaxMana), campaignRules: s.CampaignRules);
        foreach (var (key, value) in s.Fields)
            if (key != Field && key != SheetRuleActions.StateKey && !Personal(key)) other.Fields[key] = value;
        foreach (var (key, value) in s.State)
            if (!Individual(key, value)) other.State[key] = value;
        foreach (var (key, value) in profile.Fields) other.Fields[key] = value;
        foreach (var (key, value) in profile.Indicators)
            RuleState.Require(other.State.TryAdd(key, value), "A outra consciência já usou esse marco para um atributo físico ou mental.");
        return other;
    }

    private static ParanormalResources? Base(RuleState state) =>
        ParanormalProgression.Read(state, state.CampaignRules).BaseResources;
    private static ParanormalResources? Minimum(ParanormalResources? a, ParanormalResources? b) =>
        a is null || b is null ? null : new(Math.Min(a.Pv, b.Pv), Math.Min(a.Pe, b.Pe), Math.Min(a.San, b.San));

    private static RuleState Prepare(RuleState s, string name, string classId, int intellect, int presence)
    {
        var next = Project(s, new(name, [], []));
        next.Fields["classe_regra"] = JsonSerializer.SerializeToElement(classId);
        next.Set("op_atributo_base_intelecto", intellect + 1);
        next.Set("op_atributo_base_presenca", presence + 1);
        next.Field("intelecto", intellect);
        next.Field("presenca", presence);
        return next;
    }

    public static ConsciousnessView Read(RuleState s, SystemDefinition system, int level, EstudosOrigin origin)
    {
        var active = Base(s);
        var cost = origin.Effort + D20Conditions.CostIncrease(s);
        if (Other(s) is { } profile)
        {
            var other = Project(s, profile);
            var otherBase = Base(other);
            var skills = ParanormalTraining.Read(system, other, level)?.Skills
                .Where(skill => ParanormalTraining.Bonus(other, skill.Value) > 0).Select(skill => skill.Label).ToArray();
            return new(profile.Name, other.Text("classe_regra"), other.N("intelecto"), other.N("presenca"),
                other.Text("trilha"), cost, [], active, otherBase, Minimum(active, otherBase), skills);
        }
        var plans = new List<ConsciousnessPlan>();
        if (ParanormalAttributes.Read(s, level).Initial is { } initial)
        {
            foreach (var id in new[] { "combatente", "especialista", "ocultista" })
            foreach (var intellect in Enumerable.Range(0, 4))
            {
                var presence = initial.Intelecto + initial.Presenca - intellect;
                if (presence is < 0 or > 3) continue;
                var draft = Prepare(s, s.Name, id, intellect, presence);
                if (ParanormalAttributes.Validate(draft) is not null ||
                    ParanormalTraining.Read(system, draft, level) is not { } training ||
                    !training.Origins.Any(x => x.Value == origin.Id)) continue;
                var extra = training.ClassSkills.Count(group => group.Length == 1 &&
                    (group[0].Value == "per_" + origin.First || group[0].Value == "per_" + origin.Second));
                plans.Add(new(id, intellect, presence, training.ClassSkills, training.InitialChoices + extra,
                    Minimum(active, Base(draft))));
            }
        }
        return new(null, null, 0, 0, null, cost, plans.ToArray(), active);
    }

    public static string Apply(RuleState s, RuleCommand command, SystemDefinition system)
    {
        var origin = EstudosOrigins.Current(s);
        RuleState.Require(origin?.Id == "amalgamado", "A origem Amalgamado precisa estar habilitada.");
        var level = ParanormalProgression.Read(s, s.CampaignRules).Level;
        if (command.Action == "consciousness-create")
        {
            RuleState.Require(Other(s) is null, "Já existe uma segunda consciência.");
            var name = command.CompanionName?.Trim() ?? "";
            RuleState.Require(name.Length is >= 2 and <= 120 && !name.Equals(s.Name, StringComparison.OrdinalIgnoreCase),
                "Informe outro nome de 2 a 120 caracteres.");
            var plan = Read(s, system, level, origin!).Plans.SingleOrDefault(x => x.ClassId == command.Option && x.Intellect == command.Amount)
                ?? throw new ArgumentException("Escolha uma distribuição mental compatível com o corpo.");
            var next = Prepare(s, name, plan.ClassId, plan.Intellect, plan.Presence);
            var choices = command.Training ?? throw new ArgumentException("Escolha as perícias da segunda consciência.");
            ParanormalTraining.Apply(system, next, level, new("training-initial", Training: choices with
                { OriginId = origin!.Id, Origin = ["per_" + origin.First, "per_" + origin.Second] }));
            s.Fields[Field] = JsonSerializer.SerializeToElement(Capture(next));
            if (plan.Shared is { } limits) s.ConfirmLimits(limits);
            return $"Consciência vinculada a {name}. Os valores atuais foram preservados.";
        }
        var other = Other(s) ?? throw new ArgumentException("Crie a segunda consciência com o mestre.");
        var destination = Project(s, other);
        if (command.Action == "consciousness-switch")
        {
            RuleState.Require(s.Get(EstudosOrigins.Used) == 0 && s.Get("morto") == 0, "Troca indisponível nesta cena.");
            RuleState.Require(command.Option is "combat" or "outside", "Confirme a ação padrão ou o minuto fora de combate.");
            ParanormalRules.Apply(s, new("spend", origin!.Effort, "minimum"), s.CampaignRules, system);
            s.Set(EstudosOrigins.Used, 1);
        }
        else
        {
            RuleState.Require(command.Action == "consciousness-mission", "Comando de consciência inválido.");
            s.Set(EstudosOrigins.Used, 0);
        }
        var previous = Capture(s);
        foreach (var key in previous.Fields.Keys) s.Fields.Remove(key);
        foreach (var key in previous.Indicators.Keys) s.State.Remove(key);
        foreach (var key in other.Fields.Keys) s.Fields[key] = destination.Fields[key];
        foreach (var key in other.Indicators.Keys) s.State[key] = destination.State[key];
        s.Fields[Field] = JsonSerializer.SerializeToElement(previous);
        s.Name = other.Name;
        return $"{other.Name} assumiu o corpo. Encerre os efeitos sustentados da consciência anterior.";
    }

    public static string? Validate(RuleState before, RuleState after, bool allowChange)
    {
        var had = before.Fields.TryGetValue(Field, out var previous);
        var has = after.Fields.TryGetValue(Field, out var current);
        if (!allowChange && (had != has || had && !JsonElement.DeepEquals(previous, current)))
            return "As consciências só podem ser alteradas pelos controles de Amalgamado.";
        if (!has) return null;
        if (!EstudosOrigins.Entries.Any(x => x.Code == after.Get(EstudosOrigins.Key) && x.Id == "amalgamado"))
            return "O vínculo exige a origem Amalgamado.";
        var other = Project(after, Other(after)!);
        return ParanormalAttributes.Validate(other);
    }
}
