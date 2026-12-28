using Chronicles.Domain;

namespace Chronicles.Application.CharacterSheets;

public sealed record CharacterSheetSnapshot(Guid Id, Guid? CampaignId, Guid OwnerId, string Role,
    CharacterSheetState State, SystemDefinition? System, DateTime UpdatedAt, Guid? SystemId, Guid? SystemVersionId = null, DateTime? ArchivedAt = null,
    ParanormalCampaignRules? CampaignRules = null, int CampaignRulesRevision = 0, string? Visibility = null,
    ParanormalInventoryTotals? Inventory = null);
public sealed record CharacterRuleChange(CharacterSheetSnapshot Before, RuleResult Result, Guid ActorId, string Visibility, string? Source = null);
public enum RuleFailure { NotFound, Forbidden, Conflict, Invalid }
public sealed record RuleCommandResponse(CharacterSheetSnapshot? Character = null, RuleResult? Result = null,
    RuleFailure? Failure = null, string? Message = null, Dictionary<string, string[]>? Errors = null);

// A port for this use case, not a generic repository or a cross-module EF abstraction.
public interface ICharacterRuleStore : ICharacterSheetReader
{
    Task<CharacterSheetSnapshot?> Commit(CharacterRuleChange change, CancellationToken cancellationToken);
}

public interface IGameRandom
{
    int Draw(int sides);
}
