using System.Text.Json;

namespace Chronicles.Domain;

public sealed record AgentPick(string Id, int Stage = 0);
public sealed record AgentDraft(string Name, string ClassId, int Nex, ParanormalAttributeAllocation? Attributes,
    ParanormalTrainingSelection? Training = null, string? Path = null, AgentPick[]? Powers = null,
    AgentPick[]? Rituals = null, string[]? Equipment = null, string? Affinity = null, string? Appearance = null,
    string? PortraitUrl = null, string[]? Increases = null, string[]? Studies = null, PersonalSetup? Personal = null, bool Requisitioned = false, bool EquipWeapons = false);
public sealed record AgentProposal(CharacterSheetState Sheet, ParanormalEquipmentEntry[] Equipment, ParanormalProgressionView Progression,
    ParanormalTrainingView Training, decimal Load, decimal Capacity, int[] Milestones, string[] Conflicts);

public static class ParanormalCreation
{
    // Livro de Regras 1.3, p. 89. Only initialize a missing value on creation.
    public const int BaseMovement = 9;

    public static void InitializeMovement(SystemDefinition? system, Dictionary<string, JsonElement> fields)
    {
        if (system is not { TemplateId: "ordem_paranormal", RulesetVersion: "1.3" } ||
            fields.ContainsKey("deslocamento")) return;
        var field = system.Fields.FirstOrDefault(f => f.Key == "deslocamento");
        if (field is not { Type: "number", Formula: null } || field.EditRole == "gm" ||
            field.Min > BaseMovement || field.Max < BaseMovement ||
            field.DefaultValue is { } initial && (initial.ValueKind != JsonValueKind.Number || !initial.TryGetDecimal(out var value) || value != 0)) return;
        fields["deslocamento"] = JsonSerializer.SerializeToElement(BaseMovement);
    }

    public static AgentProposal Build(SystemDefinition system, ParanormalCampaignRules? rules, AgentDraft draft, bool master)
    {
        var selected = ParanormalIdentity.Available(rules).FirstOrDefault(c => c.Value == draft.ClassId)
            ?? throw new ArgumentException("Escolha uma classe permitida pela campanha.");
        var survivor = selected.Value == ParanormalSurvivor.Id;
        RuleState.Require(!survivor || draft.Nex == 0, "Sobreviventes começam com NEX 0%.");
        if (ParanormalProgression.ValidateNex(draft.Nex, rules ?? new(), true) is { } invalid) throw new ArgumentException(invalid);
        RuleState.Require(draft.Powers is not { Length: > 26 } && draft.Rituals is not { Length: > 22 } &&
            draft.Equipment is not { Length: > 30 } && draft.Increases is not { Length: > 4 } && draft.Studies is not { Length: > 30 }, "Confira as quantidades selecionadas.");
        var state = new RuleState(new CharacterSheetState(draft.Name?.Trim() ?? "", draft.PortraitUrl, null, 0, 0, 0, 0, 0, 0),
            campaignRules: rules);
        void Set(string key, string value) => state.Fields[key] = JsonSerializer.SerializeToElement(value);
        if (draft.Personal is { } personal) state.Set(ParanormalPersonal.Key, ParanormalPersonal.Encode(personal.Options));
        state.Set(ParanormalProgression.GuidedKey, 1);
        Set("classe", selected.Label);
        if (survivor) state.Set(ParanormalSurvivor.StageKey, 1);
        else Set("classe_regra", selected.Value);
        if (!string.IsNullOrWhiteSpace(draft.Appearance)) Set("aparencia", draft.Appearance);
        state.Field("nex", draft.Nex);
        state.Field("deslocamento", BaseMovement);
        if (system.Fields.Any(field => field.Key == "proficiencias" && field.Type == "list"))
        {
            string[] proficiencies = selected.Value switch
            {
                "combatente" => ["Armas simples", "Armas táticas", "Proteções leves"],
                "especialista" => ["Armas simples", "Proteções leves"],
                _ => ["Armas simples"]
            };
            state.Fields["proficiencias"] = JsonSerializer.SerializeToElement(proficiencies);
        }
        if (!survivor) ParanormalInventory.ChooseRank(state, rules?.InitialRank ?? "recruta");
        if (!survivor && rules?.Has("nex-experiencia") == true) state.Set(ParanormalProgression.ExposureLevelKey, rules.InitialLevel);
        ParanormalAttributes.Assign(state, draft.Attributes);
        var level = ParanormalProgression.Read(state, rules).Level;
        RuleState.Require(survivor || level > 0, "As três classes básicas requerem ao menos o primeiro nível.");
        var conflicts = new List<string>();
        void Check(Action action)
        {
            try { action(); }
            catch (ArgumentException e) { conflicts.Add(e.Message); }
        }
        var milestones = ParanormalAttributes.Read(state, level).AvailableLevels;
        var increases = draft.Increases ?? [];
        for (var i = 0; i < increases.Length; i++)
            if (!string.IsNullOrEmpty(increases[i]))
                Check(() => ParanormalAttributes.Increase(state, level, milestones.ElementAtOrDefault(i), increases[i]));
        var training = ParanormalTraining.Read(system, state, level)
            ?? throw new ArgumentException("O modelo precisa das perícias e dos atributos de Ordem 1.3.");
        Check(() =>
        {
            RuleState.Require(!string.IsNullOrWhiteSpace(draft.Training?.OriginId), "Selecione uma origem e suas perícias.");
            RuleState.Require(master || !ParanormalOriginCatalogue.RequiresMaster(rules, draft.Training?.OriginId),
                "A origem exige confirmação do mestre.");
            ParanormalTraining.Apply(system, state, level, new("training-initial", Training: draft.Training));
        });
        void Choose(string action, string? id, int stage = 0)
        {
            RuleState.Require(master || !ParanormalChoices.RequiresMaster(rules, id) &&
                (action != "power-class" || !ParanormalChoices.RequiresTranscendenceApproval(rules, id)), "A escolha exige aprovação do mestre.");
            ParanormalChoices.Apply(state, ParanormalProgression.Read(state, rules), new(action, stage, id));
        }
        if (!string.IsNullOrEmpty(draft.Path)) Check(() => Choose("path-select", draft.Path));
        if (!string.IsNullOrEmpty(draft.Affinity)) Check(() =>
        {
            RuleState.Require(draft.Nex >= 50 && draft.Affinity is "Sangue" or "Morte" or "Energia" or "Conhecimento",
                "Confira o elemento e a exposição mínima para afinidade.");
            Set("afinidade", draft.Affinity);
        });
        foreach (var pick in draft.Powers ?? []) Check(() =>
        {
            if (pick is null) throw new ArgumentException("Escolha de poder inválida.");
            Choose(pick.Stage == 0 ? "power-free" : "power-class", pick.Id, pick.Stage);
        });
        foreach (var pick in draft.Rituals ?? []) Check(() =>
        {
            if (pick is null) throw new ArgumentException("Escolha de ritual inválida.");
            var learn = new RuleCommand("ritual-register", Option: pick.Id, Ritual: new(Stage: pick.Stage));
            RuleState.Require(master || !ParanormalRituals.NeedsMaster(rules, learn), "Este ritual exige aprovação do mestre.");
            ParanormalRituals.Apply(state, learn, ParanormalProgression.Read(state, rules));
        });
        foreach (var id in draft.Studies ?? []) Check(() =>
        {
            RuleState.Require(master || !EstudosCatalogue.RequiresMaster(rules, id), "O registro de Estudos exige aprovação do mestre.");
            EstudosCatalogue.Add(state, id);
        });
        var equipment = new List<ParanormalEquipmentEntry>();
        var totals = new ParanormalInventoryTotals();
        var available = ParanormalEquipmentCatalogue.Available(rules);
        foreach (var id in draft.Equipment ?? []) Check(() =>
        {
            var item = available.FirstOrDefault(e => e.Id == id) ?? throw new ArgumentException("Equipamento indisponível.");
            RuleState.Require(master || rules?.ApprovalRequired.Any(key => key == id || key == item.Material) != true,
                "O equipamento exige aprovação do mestre.");
            if (!draft.EquipWeapons && item.Weapon is not null && !equipment.Contains(item) && ParanormalWeaponCatalogue.CanAdd(system))
                ParanormalWeaponCatalogue.Add(system, state, item.Id, null, null);
            equipment.Add(item);
            totals = totals.Add(1, new(item.Spaces, item.Tier, item.Carried, draft.Requisitioned, Reference: id));
        });
        if (survivor && (equipment.Count(e => e.Tier == 1) > 1 || equipment.Any(e => e.Tier > 1)))
            conflicts.Add("Sobrevivente pode começar com um item de categoria I e itens de categoria 0 compatíveis com a origem.");
        var capacity = ParanormalInventory.Capacity(state, totals);
        if (ParanormalInventory.ValidateChange(state, master, new(), totals) is { } loadError) conflicts.Add(loadError);
        var progress = ParanormalProgression.Read(state, rules);
        if (rules is not null && ParanormalProgression.ValidateNex(progress.Nex, rules, true) is { } error) conflicts.Add(error);
        var limits = progress.BaseResources ?? throw new ArgumentException("Confira os atributos e o nível.");
        if (progress.Determination is { } pd) Choose("determination-set", null, pd);
        var sheet = state.Export() with { MaxHealth = limits.Pv, Health = limits.Pv, MaxMana = limits.Pe,
            Mana = limits.Pe, MaxSanity = limits.San, Sanity = limits.San };
        progress = progress with { StudyLimits = EstudosCatalogue.Limits(state), Benefits = ParanormalChoices.Read(state, progress), Rituals = ParanormalRituals.Read(state, progress),
            AttributeProgression = ParanormalAttributes.Read(state, level) };
        return new(sheet, equipment.ToArray(), progress, training, totals.Spaces, capacity, milestones, conflicts.ToArray());
    }
}
