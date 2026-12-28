using Chronicles.Domain;

namespace Chronicles.Application.CharacterSheets;

public sealed record CharacterRulesQueryResult(CharacterSheetSnapshot Character, RPGSystemPlugin? Plugin, RuleView? Rules);

public sealed class ReadCharacterRules(ICharacterRuleStore store, RpgPluginRegistry registry)
{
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
