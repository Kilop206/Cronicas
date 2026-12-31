using Chronicles.Domain;

namespace Chronicles.Application.CharacterSheets;

public sealed record GuideRequest(Guid? CampaignId, Guid SystemId, int Revision, int RulesRevision, AgentDraft Draft);
public sealed record CreationMode(Guid? SystemId, bool Guided, bool Free);
public sealed record GuideResponse(AgentProposal? Preview = null, CharacterWriteResponse? Result = null);

public sealed class GuideAgent(ICharacterWriteStore store, RpgPluginRegistry plugins)
{
    public async Task<GuideResponse> Execute(Guid actor, GuideRequest input, bool commit, CancellationToken ct)
    {
        static GuideResponse Fail(CharacterWriteFailure failure, string message) => new(Result: new(Failure: failure, Message: message));
        var context = await store.LoadCreationContext(input.CampaignId, actor, ct, input.SystemId);
        if (context?.System is not { } system || !ParanormalThreatSchema.CampaignSupports(system) ||
            plugins.RulesFor(system) is not CompiledRulesPlugin)
            return Fail(CharacterWriteFailure.NotFound, "Sistema indisponível.");
        if (context.Role == "spectator") return Fail(CharacterWriteFailure.Forbidden, "Espectadores não podem criar personagens.");
        if (context.SystemId != input.SystemId || system.Revision != input.Revision || context.CampaignRulesRevision != input.RulesRevision)
            return Fail(CharacterWriteFailure.Conflict, "As regras ou o modelo mudaram. Reabra o assistente para revisar o rascunho.");
        if (input.Draft is null) return Fail(CharacterWriteFailure.Invalid, "Informe o rascunho.");
        try
        {
            var master = CharacterAccessPolicy.IsMaster(context.Role);
            if (input.CampaignId is not null && input.Draft.Personal is not null)
                return Fail(CharacterWriteFailure.Invalid, "Use as opções definidas pelo mestre da campanha.");
            var settings = input.Draft.Personal is { } personal ? ParanormalPersonal.Rules(personal) : context.CampaignRules;
            var proposal = ParanormalCreation.Build(system, settings, input.Draft, master);
            var sheet = proposal.Sheet;
            var errors = CharacterSheetValidation.Validate(sheet) ??
                CharacterSheetValidation.ValidateFields(system, sheet.Fields, allowGm: master, ruleExecution: true, newCharacter: true,
                    ruleValidator: plugins.RulesFor(system));
            if (errors is not null) proposal = proposal with { Conflicts = [.. proposal.Conflicts, .. errors.Values.SelectMany(v => v)] };
            if (!commit) return new(Preview: proposal);
            if (proposal.Conflicts.Length != 0) return Fail(CharacterWriteFailure.Invalid, string.Join(" ", proposal.Conflicts));
            return new(Result: await store.Create(context with { Equipment = proposal.Equipment, Requisitioned = input.Draft.Requisitioned, EquipWeapons = input.Draft.EquipWeapons }, sheet with { Version = 1 }, actor, ct));
        }
        catch (ArgumentException error) { return Fail(CharacterWriteFailure.Invalid, error.Message); }
    }

    public async Task<CreationMode?> Mode(Guid campaignId, Guid actor, CancellationToken ct)
    {
        var context = await store.LoadCreationContext(campaignId, actor, ct);
        if (context is null || context.Role == "spectator") return null;
        return new(context.SystemId, context.System is { } system && ParanormalThreatSchema.CampaignSupports(system) &&
            plugins.RulesFor(system) is CompiledRulesPlugin && ParanormalAttributes.Supports(system) &&
            new[] { "classe", "classe_regra", "nex", "deslocamento", "origem", SheetRuleActions.StateKey }
                .All(key => system.Fields.Any(f => f.Key == key)), context.CampaignRules?.AllowFreeCreation ?? true);
    }

    public async Task<object?> Options(Guid actor, Guid? campaignId, Guid systemId, CancellationToken ct, string[]? personal = null)
    {
        var context = await store.LoadCreationContext(campaignId, actor, ct, systemId);
        if (context?.System is not { } system || context.Role == "spectator" || context.SystemId != systemId ||
            !ParanormalThreatSchema.CampaignSupports(system) || plugins.RulesFor(system) is not CompiledRulesPlugin) return null;
        if (campaignId.HasValue && personal is not null) throw new ArgumentException("Perfil pessoal indisponível na campanha.");
        var rules = personal is null ? context.CampaignRules : ParanormalPersonal.Rules(new(personal));
        return new
        {
            personalChoices = campaignId is null ? ParanormalPersonal.Choices : [],
            ranks = ParanormalInventory.RankOptions,
            system.Revision, rulesRevision = context.CampaignRulesRevision, initialNex = rules?.InitialNex ?? 5,
            rank = ParanormalInventory.RankName(rules?.InitialRank ?? "recruta"), limit = rules?.CreationNexLimit ?? 99,
            free = rules?.AllowFreeCreation ?? true, master = CharacterAccessPolicy.IsMaster(context.Role),
            options = rules?.Options ?? [], materials = rules?.AllowedMaterials ?? [],
            classes = ParanormalIdentity.Available(rules),
            choices = ParanormalChoices.Available(rules), equipment = ParanormalEquipmentCatalogue.Available(rules),
            rituals = ParanormalRitualCatalogue.Available(rules).Where(r => r.RequiredPath is null)
                .Select(r => new { r.Id, r.Name, r.Circle, r.Element, r.Material })
        };
    }
}
