using Chronicles.Domain;

namespace Chronicles.Application.CharacterSheets;

public sealed class CreateCharacter(ICharacterWriteStore store, RpgPluginRegistry plugins)
{
    public async Task<CharacterWriteResponse> Execute(Guid? campaignId, Guid actorId, CharacterSheetState input, CancellationToken ct = default, Guid? personalSystemId = null)
    {
        var context = await store.LoadCreationContext(campaignId, actorId, ct, personalSystemId);
        if (context is null) return new(Failure: CharacterWriteFailure.NotFound);
        if (context.Role == "spectator") return new(Failure: CharacterWriteFailure.Forbidden,
            Message: "Espectadores não podem criar personagens.");
        var errors = CharacterSheetValidation.Validate(input);
        if (errors is not null) return new(Failure: CharacterWriteFailure.Invalid, Errors: errors);
        var values = CharacterWriteValues.Copy(input.Fields);
        if (context.CampaignRules is { } rules && context.System is { } definition && definition.Fields.Any(field => field.Key == "nex"))
        {
            if (!values.TryGetValue("nex", out var value) || value.ValueKind == System.Text.Json.JsonValueKind.Null)
                values["nex"] = System.Text.Json.JsonSerializer.SerializeToElement(rules.InitialNex);
            else if (value.ValueKind == System.Text.Json.JsonValueKind.Number && value.TryGetInt32(out var nex) &&
                ParanormalProgression.ValidateNex(nex, rules, creating: true) is { } nexError)
                return new(Failure: CharacterWriteFailure.Invalid, Errors: new() { ["nex"] = [nexError] });
            if (definition.Fields.Any(field => field.Key == "patente") && !values.ContainsKey("patente"))
                values["patente"] = System.Text.Json.JsonSerializer.SerializeToElement(ParanormalCampaignRules.RankName(rules.InitialRank));
        }
        if (context.CampaignRules?.AllowFreeCreation == false)
            return new(Failure: CharacterWriteFailure.Invalid, Message: "Esta campanha exige a criação guiada.");
        ParanormalCreation.InitializeMovement(context.System, values);
        if (ParanormalIdentity.Synchronize(context.System, values, null, context.CampaignRules) is { } error)
            return new(Failure: CharacterWriteFailure.Invalid, Message: error);
        var fieldErrors = CharacterSheetValidation.ValidateFields(context.System, values,
            allowGm: CharacterAccessPolicy.IsMaster(context.Role), newCharacter: true,
            ruleValidator: context.System is null ? null : plugins.RulesFor(context.System));
        if (fieldErrors is not null) return new(Failure: CharacterWriteFailure.Invalid, Errors: fieldErrors);
        return await store.Create(context, CharacterWriteValues.Normalize(input, values) with { Version = 1 }, actorId, ct);
    }
}
