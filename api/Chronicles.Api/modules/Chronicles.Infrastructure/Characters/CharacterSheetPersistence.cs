using System.Text.Json;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Chronicles.Application.CharacterSheets;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Infrastructure.Characters;

public static class CharacterSheetPersistence
{
    internal static async Task<CharacterSheetSnapshot?> Load(AppDbContext db, Guid id, Guid actor, CancellationToken ct)
    {
        var row = await Access(db, actor).AsNoTracking().Where(x => x.Character.Id == id)
            .Select(x => new { x.Character,
                SystemId = x.Character.SystemVersion == null ? x.Character.Campaign!.SystemId : x.Character.SystemVersion.RpgSystemId,
                Schema = x.Character.SystemVersion == null ? x.Character.Campaign!.System == null ? null : x.Character.Campaign!.System.SchemaJson : x.Character.SystemVersion.DefinitionJson,
                x.Role,
                CampaignRules = x.Character.Campaign == null ? null : x.Character.Campaign.ParanormalRulesJson,
                RulesRevision = x.Character.Campaign == null ? 0 : x.Character.Campaign.ParanormalRulesRevision }).SingleOrDefaultAsync(ct);
        if (row is null) return null;
        var system = row.Schema is null ? null : SystemDefinition.Read(row.Schema);
        var snapshot = Snapshot(row.Character, row.Role, system, row.SystemId);
        return snapshot with
        {
            CampaignRules = row.Character.CampaignId is null && ParanormalThreatSchema.CampaignSupports(system)
                ? ParanormalPersonal.Read(snapshot.State)
                : row.CampaignRules is not null && ParanormalThreatSchema.CampaignSupports(system)
                ? JsonSerializer.Deserialize<ParanormalCampaignRules>(row.CampaignRules) : null,
            CampaignRulesRevision = row.RulesRevision
        };
    }

    public static IQueryable<Character> Readable(AppDbContext db, Guid actor) => db.Characters.Where(c =>
        c.CampaignId == null
            ? c.OwnerId == actor || c.Grants.Any(grant => grant.UserId == actor)
            : (!c.PrivateInCampaign || c.OwnerId == actor) && c.Campaign!.Memberships.Any(m => m.UserId == actor));

    public static IQueryable<Character> PublicSheets(AppDbContext db) =>
        db.Characters.Where(c => c.Published && !c.PrivateInCampaign && c.ArchivedAt == null && c.Owner.ClosedAt == null);

    public static string Visibility(Character character) =>
        CharacterAccessPolicy.Visibility(character.Published, character.CampaignId is not null, character.PrivateInCampaign);

    public sealed class AccessRow
    {
        public required Character Character { get; init; }
        public required string Role { get; init; }
    }

    public static IQueryable<AccessRow> Access(AppDbContext db, Guid actor) => Readable(db, actor).Select(c => new AccessRow
    {
        Character = c,
        Role = c.CampaignId != null ? c.Campaign!.Memberships.Where(m => m.UserId == actor).Select(m => m.Role).First() :
            c.OwnerId == actor ? "owner" : c.Grants.Where(g => g.UserId == actor).Select(g => g.Role).First()
    });

    internal static async Task LockContext(AppDbContext db, Guid? campaignId, Guid actor, Guid? systemId, CancellationToken ct, bool exclusiveSystem = false)
    {
        if (campaignId is { } campaign)
        {
            await db.CampaignMemberships.FromSqlInterpolated($"SELECT * FROM campaign_memberships WHERE \"CampaignId\" = {campaign} AND \"UserId\" = {actor} FOR SHARE").ToListAsync(ct);
            await db.Campaigns.FromSqlInterpolated($"SELECT * FROM campaigns WHERE \"Id\" = {campaign} FOR SHARE").ToListAsync(ct);
        }
        if (systemId is { } system)
        {
            if (exclusiveSystem) await db.RpgSystems.FromSqlInterpolated($"SELECT * FROM rpg_systems WHERE \"Id\" = {system} FOR UPDATE").AsNoTracking().ToListAsync(ct);
            else await db.RpgSystems.FromSqlInterpolated($"SELECT * FROM rpg_systems WHERE \"Id\" = {system} FOR SHARE").ToListAsync(ct);
        }
    }

    internal static bool SameSystem(Guid? firstId, SystemDefinition? first, Guid? secondId, SystemDefinition? second) =>
        firstId == secondId && JsonSerializer.Serialize(first) == JsonSerializer.Serialize(second);

    internal static CharacterSheetSnapshot Snapshot(Character c, string role, SystemDefinition? system, Guid? systemId) =>
        new(c.Id, c.CampaignId, c.OwnerId, role, State(c), system, c.UpdatedAt, systemId, c.SystemVersionId, c.ArchivedAt, Visibility: Visibility(c));

    internal static CharacterSheetState State(Character c) => new(c.Name, c.PortraitUrl, c.BackgroundUrl, c.Health, c.MaxHealth,
        c.Sanity, c.MaxSanity, c.Mana, c.MaxMana, JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(c.FieldsJson), c.Version);

    internal static void Apply(Character c, CharacterSheetState s)
    {
        c.Name = s.Name; c.PortraitUrl = s.PortraitUrl; c.BackgroundUrl = s.BackgroundUrl;
        c.Health = s.Health; c.MaxHealth = s.MaxHealth; c.Sanity = s.Sanity; c.MaxSanity = s.MaxSanity;
        c.Mana = s.Mana; c.MaxMana = s.MaxMana; c.FieldsJson = JsonSerializer.Serialize(s.Fields ?? []); c.UpdatedAt = DateTime.UtcNow;
    }

    internal static bool IsConflict(Exception error)
    {
        // Npgsql's non-retrying execution strategy can wrap a serialization failure in
        // InvalidOperationException, including failures while acquiring a row lock.
        for(Exception? current=error;current is not null;current=current.InnerException)
        {
            if(current is DbUpdateConcurrencyException)return true;
            // EF may insert history before updating the concurrency token. Only this known
            // revision collision qualifies; unrelated unique/foreign-key errors remain errors.
            if(current is Npgsql.PostgresException postgres&&(postgres.SqlState is "40001" or "40P01"||
                postgres is { SqlState:"23505",ConstraintName:"IX_character_revisions_CharacterId_Version" }))return true;
        }
        return false;
    }
}
