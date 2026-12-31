using Chronicles.Domain;

namespace Chronicles.Application.CharacterSheets;

public sealed record CharacterRulesQueryResult(CharacterSheetSnapshot Character, RPGSystemPlugin? Plugin, RuleView? Rules);

public sealed class ReadCharacterRules(ICharacterRuleStore store, RpgPluginRegistry registry)
{
    public async Task<object?> PreviewAdvancement(Guid id, Guid actor, int target, CancellationToken ct, string? special = null)
    {
        var current = await store.Load(id, actor, ct);
        if (current?.System is not { } system || !CharacterAccessPolicy.CanManage(current.OwnerId, actor, current.Role) ||
            !ParanormalThreatSchema.CampaignSupports(system) || registry.RulesFor(system) is not CompiledRulesPlugin) return null;
        var campaign = current.CampaignRules;
        var independent = campaign?.Has("nex-experiencia") == true;
        var survivor = ParanormalSurvivor.Stage(new RuleState(current.State)) > 0;
        if ((survivor || independent) && !CharacterAccessPolicy.IsMaster(current.Role)) return null;
        if (special is not null && (!survivor || target != 5)) throw new ArgumentException("Treinamento especial exige Sobrevivente e destino NEX 5%.");
        var command = special is not null ? new RuleCommand("survivor-training", target, special) : new RuleCommand(survivor ? "survivor-stage" : independent ? "experience-level" : "nex-advance", target);
        var next = SheetRuleActions.Apply(system, current.State, command, _ => throw new InvalidOperationException(), campaign, current.Inventory);
        var after = SheetRuleActions.Describe(system, next.Character, campaign, current.Inventory).Progression!;
        return new { current.State.Version, current.CampaignRulesRevision, command.Action, target, after.Level, after.Nex, after.SurvivorStage,
            command.Option, next.Message, next.Character.MaxHealth, next.Character.MaxMana, next.Character.MaxSanity,
            after.BaseResources, after.Benefits, after.Determination, after.AttributeProgression, after.Rituals,
            training = after.Training?.Stages.Select(s => new { s.Level, s.Budget, s.Used }) };
    }

    public async Task<AgentOptions?> AgentCatalogue(Guid id, Guid actor, CancellationToken ct)
    {
        var character = await store.Load(id, actor, ct);
        if (character?.System is not { } system || CharacterAccessPolicy.IsIndividualGrant(character.Role) ||
            !ParanormalThreatSchema.CampaignSupports(system) || registry.RulesFor(system) is not CompiledRulesPlugin)
            return null;
        return ParanormalChoices.Available(character.CampaignRules) with { Origins = ParanormalTraining.Origins(system, character.CampaignRules) };
    }

    public async Task<RitualDefinition[]?> RitualCatalogue(Guid id, Guid actor, CancellationToken ct = default)
    {
        var character = await store.Load(id, actor, ct);
        if (character?.System is not { } system || CharacterAccessPolicy.IsIndividualGrant(character.Role) ||
            !ParanormalThreatSchema.CampaignSupports(system) || registry.RulesFor(system) is not CompiledRulesPlugin)
            return null;
        var state = new RuleState(character.State, campaignRules: character.CampaignRules);
        var progression = ParanormalProgression.Read(state, character.CampaignRules);
        return ParanormalRitualCatalogue.Available(character.CampaignRules)
            .Concat(ParanormalRituals.Read(state, progression).Known.Select(item => ParanormalRitualCatalogue.Get(item.Id)!).OfType<RitualDefinition>())
            .DistinctBy(item => item.Id).ToArray();
    }

    public async Task<CharacterRulesQueryResult?> Read(Guid id, Guid actor, CancellationToken ct = default)
    {
        var character = await store.Load(id, actor, ct);
        if (character is null) return null;
        var system = character.System;
        var plugin = system is null ? null : registry.Resolve(system);
        var engine = system is null || CharacterAccessPolicy.IsIndividualGrant(character.Role) ? null : registry.RulesFor(system);
        var view = engine is CompiledRulesPlugin && ParanormalThreatSchema.CampaignSupports(system)
            ? SheetRuleActions.Describe(system!, character.State, character.CampaignRules, character.Inventory)
            : engine?.Describe(system!, character.State);
        if (system?.CustomEffects is { Length: > 0 } effects && !CharacterAccessPolicy.IsIndividualGrant(character.Role))
        {
            var allowed = effects.Where(effect => !effect.MasterOnly || CharacterAccessPolicy.IsMaster(character.Role))
                .Select(effect => new RuleChoice(effect.Id, effect.Label)).ToArray();
            if (allowed.Length > 0)
            {
                var action = new RuleAction("declarative-effect", "Aplicar efeito definido no sistema", Options: allowed);
                view = view is null ? new RuleView(system.RulesetVersion ?? "personalizado", [action], [], [], [])
                    : view with { Actions = [.. view.Actions, action] };
            }
        }
        if (view is not null) view = view with { Actions = view.Actions.Where(a => !a.Hidden && (a.Options is null || a.Options.Length > 0) &&
            (a.Id is not ("experience-level" or "nex-exposure" or "inventory-rank") || CharacterAccessPolicy.IsMaster(character.Role))).ToArray() };
        return new(character, plugin, view);
    }
}
