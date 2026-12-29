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
        if (profile.Reference is { } reference && reference != before?.Paranormal?.Reference &&
            !ParanormalEquipmentCatalogue.Available(sheet.CampaignRules).Any(entry => entry.Id == reference))
            return LoadError("A referência pertence a um material indisponível nesta campanha.");
        if (profile.Modifications is { Length: > 0 } modifications && !ParanormalWeaponModifications.MaterialAllowed(sheet.CampaignRules) &&
            (profile.Reference != before?.Paranormal?.Reference || !modifications.SequenceEqual(before?.Paranormal?.Modifications ?? [])))
            return LoadError("As modificações exigem o Livro de Regras na campanha.");
        var previousSpaces = before?.Paranormal is { Carried: true } previous ? before.Quantity * previous.Spaces : 0;
        var nextSpaces = profile.Carried ? values.Quantity * profile.Spaces : 0;
        if (nextSpaces <= previousSpaces) return null;
        var totals = await ReadTotals(db, id, ct);
        if (before?.Paranormal is { Carried: true, Reference: ParanormalEquipmentCatalogue.MilitaryBackpack })
            totals = totals with { MilitaryBackpacks = totals.MilitaryBackpacks - before.Quantity };
        if (profile is { Carried: true, Reference: ParanormalEquipmentCatalogue.MilitaryBackpack })
            totals = totals with { MilitaryBackpacks = totals.MilitaryBackpacks + values.Quantity };
        var capacity = ParanormalInventory.Capacity(new RuleState(sheet.State, campaignRules: sheet.CampaignRules), totals);
        return totals.Spaces - previousSpaces + nextSpaces > 2 * capacity
            ? LoadError($"O item excederia o máximo de {2 * capacity:0.##} espaços carregados. Guarde algum equipamento antes de continuar.")
            : null;
    }

    internal static async Task<ParanormalInventoryTotals> ReadTotals(AppDbContext db, Guid id, CancellationToken ct)
    {
        var rows = await db.CharacterInventoryItems.AsNoTracking().Where(item => item.CharacterId == id)
            .Select(item => new { item.Quantity, item.ParanormalJson }).ToArrayAsync(ct);
        return rows.Aggregate(new ParanormalInventoryTotals(), (total, item) => total.Add(item.Quantity, ReadProfile(item.ParanormalJson)));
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
