using System.Text.Json;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Chronicles.Application.Characters;
using Chronicles.Domain;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Infrastructure.Characters;

public sealed class EfCharacterInventoryStore(AppDbContext db) : ICharacterInventoryStore
{
    private const string Denied = "Você não pode editar este inventário.";
    public Task<CharacterAssetAccess?> LoadAccess(Guid character, Guid actor, CancellationToken ct) => CharacterAssetPersistence.LoadAccess(db, character, actor, ct);
    private IQueryable<CharacterInventoryItem> Visible(Guid character, Guid actor) => db.CharacterInventoryItems.AsNoTracking()
        .Where(i => i.CharacterId == character && CharacterSheetPersistence.Readable(db, actor).Any(c => c.Id == i.CharacterId));

    public async Task<InventoryItemDocument[]?> List(Guid character, Guid actor, CancellationToken ct)
    {
        if (await LoadAccess(character, actor, ct) is null) return null;
        return (await Visible(character, actor).OrderBy(i => i.Category).ThenBy(i => i.Name).ToArrayAsync(ct)).Select(Document).ToArray();
    }

    public async Task<InventoryItemDocument?> Find(Guid character, Guid item, Guid actor, CancellationToken ct) =>
        await Visible(character, actor).SingleOrDefaultAsync(i => i.Id == item, ct) is { } found ? Document(found) : null;

    public Task<CharacterAssetResult<InventoryItemDocument>> Create(CharacterAssetAccess access, InventoryItemValues values, Guid actor, CancellationToken ct) =>
        CharacterAssetPersistence.Write(db, access, actor, Denied, "O inventário mudou. Atualize antes de salvar.", async () =>
        {
            if (await db.CharacterInventoryItems.CountAsync(i => i.CharacterId == access.CharacterId, ct) >= InventoryItemValues.Capacity)
                return new(Failure: CharacterAssetFailure.Conflict, Message: "O inventário atingiu o limite de 200 itens.");
            if (await ValidateLoad(access.CharacterId, actor, values, null, ct) is { } invalid) return invalid;
            var item = new CharacterInventoryItem { CharacterId = access.CharacterId, Name = values.Name };
            Apply(item, values); db.CharacterInventoryItems.Add(item);
            return new CharacterAssetResult<InventoryItemDocument>(Document(item));
        }, ct);

    public Task<CharacterAssetResult<InventoryItemDocument>> Update(CharacterAssetAccess access, InventoryItemDocument before, InventoryItemValues values, Guid actor, CancellationToken ct) =>
        Change(access, before, values, actor, ct);
    public Task<CharacterAssetResult<InventoryItemDocument>> Delete(CharacterAssetAccess access, InventoryItemDocument before, Guid actor, CancellationToken ct) =>
        Change(access, before, null, actor, ct);

    private Task<CharacterAssetResult<InventoryItemDocument>> Change(CharacterAssetAccess access, InventoryItemDocument before, InventoryItemValues? values, Guid actor, CancellationToken ct) =>
        CharacterAssetPersistence.Write(db, access, actor, Denied, values is null ? "O item mudou. Atualize antes de excluir." : "O item mudou. Atualize antes de salvar.", async () =>
        {
            var item = await db.CharacterInventoryItems.SingleOrDefaultAsync(i => i.Id == before.Id && i.CharacterId == access.CharacterId, ct);
            if (item is null) return new(Failure: CharacterAssetFailure.NotFound);
            if (item.Version != before.Version) return new(Failure: CharacterAssetFailure.Conflict, Message: "O item mudou. Atualize antes de salvar.");
            if (values is null) db.CharacterInventoryItems.Remove(item);
            else
            {
                var prior = ReadProfile(item.ParanormalJson);
                var profile = values.Paranormal ?? prior;
                if (profile is { Modifications: null } && prior?.Modifications is { Length: > 0 } oldModifications &&
                    profile.Reference == prior.Reference)
                    profile = profile with { Modifications = oldModifications };
                if (profile is not null && profile.Reference == prior?.Reference)
                    profile = profile with { Curses = profile.Curses ?? prior?.Curses, Equipped = profile.Equipped ?? (profile.Carried && prior?.Equipped == true) };
                var updated = values with { Paranormal = profile };
                if (profile?.Validate() is { } invalidProfile) return LoadError(invalidProfile);
                if (await ValidateLoad(access.CharacterId, actor, updated, before, ct) is { } invalid) return invalid;
                Apply(item, updated); item.Version++; item.UpdatedAt = DateTime.UtcNow;
            }
            return new CharacterAssetResult<InventoryItemDocument>(Document(item));
        }, ct);

    private async Task<CharacterAssetResult<InventoryItemDocument>?> ValidateLoad(Guid id, Guid actor,
        InventoryItemValues values, InventoryItemDocument? before, CancellationToken ct)
    {
        if (values.Paranormal is not { } profile) return null;
        var sheet = await CharacterSheetPersistence.Load(db, id, actor, ct);
        if (sheet is null) return new(Failure: CharacterAssetFailure.NotFound);
        if (!ParanormalThreatSchema.CampaignSupports(sheet.System))
            return profile == before?.Paranormal ? null : LoadError("A ficha precisa estar vinculada a Ordem Paranormal.");
        if (profile.ValidateSelection(before?.Paranormal, sheet.CampaignRules, CharacterAccessPolicy.IsMaster(sheet.Role)) is { } issue)
            return LoadError(issue);
        var totals = await ReadTotals(db, id, ct);
        var projected = before?.Paranormal is { } old ? totals.Add(-before.Quantity, old) : totals;
        var state = new RuleState(sheet.State, campaignRules: sheet.CampaignRules);
        var error = ParanormalInventory.ValidateChange(state, CharacterAccessPolicy.IsMaster(sheet.Role),
            totals, projected.Add(values.Quantity, profile));
        return error is null ? null : LoadError(error);
    }

    internal static async Task<ParanormalInventoryTotals> ReadTotals(AppDbContext db, Guid id, CancellationToken ct)
    {
        var rows = await db.CharacterInventoryItems.AsNoTracking().Where(item => item.CharacterId == id)
            .OrderBy(item => item.Id)
            .Select(item => new { item.Id, item.Name, item.Version, item.Quantity, item.ParanormalJson }).ToArrayAsync(ct);
        var totals = new ParanormalInventoryTotals();
        var equipped = new List<EquippedWeapon>();
        foreach (var item in rows)
        {
            var profile = ReadProfile(item.ParanormalJson);
            totals = totals.Add(item.Quantity, profile);
            if (item.Quantity > 0 && profile is { Equipped: true, Carried: true, Reference: { } reference })
                equipped.Add(new(item.Id, item.Version, item.Name, reference, profile.Modifications));
        }
        return totals with { Equipped = equipped.ToArray() };
    }

    private static CharacterAssetResult<InventoryItemDocument> LoadError(string message) => new(
        Failure: CharacterAssetFailure.Invalid, Errors: new() { ["paranormal"] = [message] });

    private static ParanormalItemProfile? ReadProfile(string? json) =>
        json is null ? null : JsonSerializer.Deserialize<ParanormalItemProfile>(json);

    private static void Apply(CharacterInventoryItem item, InventoryItemValues v)
    {
        item.Name = v.Name; item.Category = v.Category; item.Quantity = v.Quantity; item.Weight = v.Weight; item.Notes = v.Notes;
        item.ParanormalJson = v.Paranormal is null ? null : JsonSerializer.Serialize(v.Paranormal);
    }

    private static InventoryItemDocument Document(CharacterInventoryItem i) => new(i.Id, i.CharacterId, i.Name, i.Category,
        i.Quantity, i.Weight, i.Notes, i.Version, i.CreatedAt, i.UpdatedAt, ReadProfile(i.ParanormalJson));
}
