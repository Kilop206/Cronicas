using Chronicles.Domain;

namespace Chronicles.Application.CharacterSheets;

public sealed class ExecuteCharacterRule(ICharacterRuleStore store, RpgPluginRegistry plugins, IGameRandom random)
{
    public async Task<RuleCommandResponse> Execute(Guid id, Guid actorId, int expectedVersion, RuleCommand? command, CancellationToken ct = default)
    {
        var current = await store.Load(id, actorId, ct);
        if (current is null) return new(Failure: RuleFailure.NotFound);
        if (!CharacterAccessPolicy.CanManage(current.OwnerId, actorId, current.Role))
            return new(Failure: RuleFailure.Forbidden, Message: "Você não pode alterar este personagem.");
        if (current.State.Version != expectedVersion)
            return new(Failure: RuleFailure.Conflict, Message: "A ficha mudou. Atualize antes de aplicar uma regra.");
        if (command is null) return Invalid("Informe uma ação válida.");
        var master = CharacterAccessPolicy.IsMaster(current.Role);
        if (!master && (command.Visibility == "gm" || command.Action == "configure" && command.Option == "sorte_opcional"))
            return new(Failure: RuleFailure.Forbidden, Message: "Esta ação exige permissão de mestre.");
        if (current.System is null) return Invalid("A campanha não tem sistema associado.");
        var engine = plugins.RulesFor(current.System);
        var paranormal = engine is CompiledRulesPlugin && ParanormalThreatSchema.CampaignSupports(current.System);
        if (paranormal && !master && (command.Action is "consciousness-create" or "consciousness-mission" or
            "survivor-training" or "survivor-stage" or "experience-level" or "nex-exposure" or "language-budget" or "language-permanent-intellect" or "estudos-intellect-skill" or "inventory-rank" ||
            command.Action == "language-native" && EstudosLanguages.HasNative(current.State) ||
            command.Action == "training-initial" && current.CampaignId is not null &&
                ParanormalOriginCatalogue.RequiresMaster(current.CampaignRules, command.Training?.OriginId) ||
            command.Action is "power-free" or "power-class" or "path-select" && ParanormalChoices.RequiresMaster(current.CampaignRules, command.Option) ||
            command.Action == "power-class" && ParanormalChoices.RequiresTranscendenceApproval(current.CampaignRules, command.Option) ||
            command.Action == "study-mark" && EstudosCatalogue.RequiresMaster(current.CampaignRules, command.Option) ||
            ParanormalRituals.NeedsMaster(current.CampaignRules, command) ||
            command.Action == "weapon-catalogue-add" && ParanormalWeaponCatalogue.RequiresMaster(current.CampaignRules, command.Option, command.WeaponModifications)))
            return new(Failure: RuleFailure.Forbidden, Message: "Esta ação de progressão precisa ser confirmada pelo mestre.");
        if (paranormal && command.Action is "nex-advance" or "experience-level" or "survivor-stage" or "survivor-training" && command.RulesRevision is { } reviewed &&
            reviewed != current.CampaignRulesRevision)
            return new(Failure: RuleFailure.Conflict, Message: "As regras mudaram. Refaça a prévia.");
        if (paranormal && command.Action == "survivor-training" && command.RulesRevision is null)
            return Invalid("Revise o treinamento antes de confirmar.");
        var custom = command.Action == "declarative-effect";
        var effect = custom ? current.System.CustomEffects?.FirstOrDefault(item => item.Id == command.Option) : null;
        if (custom && effect is null) return Invalid("Efeito indisponível nesta versão da ficha.");
        if (effect?.MasterOnly == true && !master) return new(Failure: RuleFailure.Forbidden, Message: "Este efeito exige permissão de mestre.");
        if (!custom && engine is null) return Invalid("Atualize o modelo para usar as ações desta edição.");
        try
        {
            var result = effect is not null ? DeclarativeEffects.Apply(effect, current.State, master)
                : paranormal ? SheetRuleActions.Apply(current.System, current.State, command, random.Draw, current.CampaignRules, current.Inventory)
                : engine!.Execute(current.System, current.State, command, random.Draw);
            var errors = CharacterSheetValidation.Validate(result.Character) ??
                CharacterSheetValidation.ValidateFields(current.System, result.Character.Fields, current.State.Fields,
                    master, ruleExecution: true, ruleValidator: engine);
            if (errors is not null) return new(Failure: RuleFailure.Invalid, Errors: errors);
            var source = (command.Action == "custom-roll" ? "Rolagem personalizada" : command.Action) +
                (command.Option is { Length: > 0 and <= 80 } option ? $" / {option}" : "");
            if (command.Ritual?.Variant is "discente" or "verdadeiro" && ParanormalRituals.Handles(command.Action))
                source += $" / {command.Ritual.Variant}";
            if (paranormal && command.Action == "test" && !string.IsNullOrEmpty(command.TestAttribute))
                source += $" / {command.TestAttribute}";
            var saved = await store.Commit(new(current, result, actorId, command.Visibility, source[..Math.Min(source.Length, 160)]), ct);
            return saved is null
                ? new(Failure: RuleFailure.Conflict, Message: "A ficha mudou. A ação não foi aplicada; atualize a página.")
                : new(saved, result);
        }
        catch (ArgumentException error) { return Invalid(error.Message); }
    }

    private static RuleCommandResponse Invalid(string message) => new(Failure: RuleFailure.Invalid,
        Errors: new() { ["rules"] = [message] });
}
