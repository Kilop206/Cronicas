using Chronicles.Api;
using Chronicles.Api.Data;
using Chronicles.Application.Campaigns;
using Chronicles.Domain;
using Chronicles.Domain.Campaigns;
using Chronicles.Infrastructure.Characters;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Infrastructure.Campaigns;

public sealed class EfCampaignDeletionStore(AppDbContext db) : ICampaignDeletionStore
{
    public Task<CampaignContext?> Read(Guid campaign, Guid actor, CancellationToken ct) => CampaignPersistence.Read(db, campaign, actor, ct);

    public async Task<CampaignResult<Guid[]>> Delete(CampaignContext before, Guid actor, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        try
        {
            var id = before.Document.Id;
            await CampaignPersistence.LockMember(db, id, actor, ct);
            var campaign = await db.Campaigns.FromSqlInterpolated($"SELECT * FROM campaigns WHERE \"Id\" = {id} FOR UPDATE").SingleOrDefaultAsync(ct);
            var fresh = await Read(id, actor, ct);
            if (campaign is null || fresh is null) return new(Failure: CampaignFailure.NotFound);
            if (!CampaignPolicy.IsOwner(fresh.OwnerId, actor, fresh.Document.Role)) return new(Failure: CampaignFailure.Forbidden);
            if (fresh != before) return CampaignPersistence.Changed<Guid[]>();

            var sourceId = campaign.SystemId;
            var source = sourceId is null ? null : await db.RpgSystems.FromSqlInterpolated(
                $"SELECT * FROM rpg_systems WHERE \"Id\" = {sourceId} FOR UPDATE").SingleOrDefaultAsync(ct);
            var characters = await db.Characters.FromSqlInterpolated(
                $"SELECT * FROM characters WHERE \"CampaignId\" = {id} ORDER BY \"Id\" FOR UPDATE").ToArrayAsync(ct);
            var version = source is not null && characters.Any(c => c.SystemVersionId is null)
                ? await EfCharacterSystemStore.GetOrCreateVersion(db, source, SystemDefinition.Read(source.SchemaJson), ct) : null;

            await db.CharacterSecrets.Where(note => note.Character.CampaignId == id).ExecuteDeleteAsync(ct);
            foreach (var character in characters)
            {
                CharacterHistory.Capture(db, character, actor);
                character.CampaignId = null;
                character.PrivateInCampaign = false;
                character.OverlayKeyHash = null;
                if (character.SystemVersionId is null) character.SystemVersion = version;
                character.UpdatedAt = DateTime.UtcNow;
            }
            // A separate SaveChanges inside the same transaction detaches sheets before the campaign's database cascades.
            await db.SaveChangesAsync(ct);
            await db.EncounterParticipants.Where(participant => participant.Encounter.CampaignId == id).ExecuteDeleteAsync(ct);
            var members = await db.CampaignMemberships.Where(m => m.CampaignId == id).ToArrayAsync(ct);
            db.CampaignMemberships.RemoveRange(members);
            db.Campaigns.Remove(campaign);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return new(members.Select(m => m.UserId).ToArray());
        }
        catch (Exception error) when (CampaignPersistence.Conflict(error) || CharacterSheetPersistence.IsConflict(error))
        {
            db.ChangeTracker.Clear();
            return CampaignPersistence.Changed<Guid[]>();
        }
    }
}
