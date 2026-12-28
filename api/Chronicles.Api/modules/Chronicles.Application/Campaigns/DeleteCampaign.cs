using Chronicles.Domain.Campaigns;

namespace Chronicles.Application.Campaigns;

public interface ICampaignDeletionStore : ICampaignReader
{
    Task<CampaignResult<Guid[]>> Delete(CampaignContext before, Guid actor, CancellationToken ct);
}

public sealed class DeleteCampaign(ICampaignDeletionStore store, ICampaignRealtimeAccess realtime)
{
    public async Task<CampaignResult<bool>> Execute(Guid campaign, Guid actor, string? name, DateTime updatedAt, CancellationToken ct)
    {
        var before = await store.Read(campaign, actor, ct);
        if (before is null) return new(Failure: CampaignFailure.NotFound);
        if (!CampaignPolicy.IsOwner(before.OwnerId, actor, before.Document.Role))
            return new(Failure: CampaignFailure.Forbidden, Message: "Apenas o proprietário pode excluir a campanha.");
        if (updatedAt != before.Document.UpdatedAt)
            return new(Failure: CampaignFailure.Conflict, Message: "A campanha mudou. Recarregue antes de excluir.");
        if (!string.Equals(name, before.Document.Name, StringComparison.Ordinal))
            return new(Failure: CampaignFailure.Invalid, Message: "Digite o nome exato da campanha.");

        var deleted = await store.Delete(before, actor, ct);
        if (deleted.Failure is not null) return new(Failure: deleted.Failure, Message: deleted.Message);
        foreach (var member in deleted.Value!) await realtime.Invalidate(campaign, member);
        return new(true);
    }
}
