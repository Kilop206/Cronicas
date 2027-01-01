using System.Security.Claims;
using System.Text.Json;
using Chronicles.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Api;

public static class ProfileExportEndpoints
{
    public static void MapProfileExportEndpoints(this RouteGroupBuilder api)
    {
        api.MapGet("/profile/export", async Task<IResult> (HttpContext http, AppDbContext db) =>
        {
            if (!Guid.TryParse(http.User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return Results.Unauthorized();
            var profile = await db.Users.AsNoTracking().Where(x => x.Id == userId)
                .Select(x => new { x.Id, x.Email, x.DisplayName, x.Bio, x.AvatarUrl, x.Accent, x.CreatedAt }).SingleOrDefaultAsync();
            if (profile is null) return Results.Unauthorized();

            var memberships = await db.CampaignMemberships.AsNoTracking().Where(x => x.UserId == userId)
                .Select(x => new { x.CampaignId, campaignName = x.Campaign.Name, x.Role, x.JoinedAt }).ToListAsync();
            var invites = await db.CampaignInvites.AsNoTracking().Where(x => x.CreatedById == userId)
                .Select(x => new { x.Id, x.CampaignId, x.Role, x.CreatedAt, x.ExpiresAt, x.UsedAt }).ToListAsync();
            var campaigns = await db.Campaigns.AsNoTracking().Where(x => x.OwnerId == userId)
                .Select(x => new { x.Id, x.Name, x.Description, x.Status, x.AccentColor, x.CoverUrl, x.WorldId, x.WorldEra, x.SystemId, x.CreatedAt, x.UpdatedAt }).ToListAsync();
            var characters = await db.Characters.AsNoTracking().Where(x => x.OwnerId == userId)
                .Select(x => new { x.Id, x.CampaignId, x.Name, x.PortraitUrl, x.BackgroundUrl, x.Health, x.MaxHealth,
                    x.Sanity, x.MaxSanity, x.Mana, x.MaxMana, x.FieldsJson, x.Version, x.UpdatedAt, x.SystemVersionId,
                    x.ArchivedAt, x.Published, x.PrivateInCampaign, x.PublicBiography }).ToListAsync();
            var npcs = await db.Npcs.AsNoTracking().Where(x => x.Campaign.OwnerId == userId)
                .Select(x => new { x.Id, x.CampaignId, x.Name, x.PortraitUrl, x.Appearance, x.Personality, x.Motivation,
                    x.Relationships, x.Location, x.Secrets, x.Status, x.Visibility, x.Health, x.MaxHealth,
                      x.Version, x.SheetJson, x.HistoryJson, x.TemplateId, x.TemplateSystemId, x.CreatedAt, x.UpdatedAt }).ToListAsync();
            var characterIds = characters.Select(x => x.Id).ToArray();
            var versionIds = characters.Where(x => x.SystemVersionId != null).Select(x => x.SystemVersionId!.Value).Distinct().ToArray();
            var systemVersions = await db.RpgSystemVersions.AsNoTracking().Where(v => versionIds.Contains(v.Id))
                .Select(v => new { v.Id, v.RpgSystemId, v.Name, v.Description, v.DefinitionJson, v.ContentHash, v.SourceRevision, v.CreatedAt }).ToListAsync();
            var inventory = await db.CharacterInventoryItems.AsNoTracking().Where(x => characterIds.Contains(x.CharacterId))
                .Select(x => new { x.Id, x.CharacterId, x.Name, x.Category, x.Quantity, x.Weight, x.Notes, x.Version, x.CreatedAt, x.UpdatedAt, x.ParanormalJson }).ToListAsync();
            var abilities = await db.CharacterAbilities.AsNoTracking().Where(x => characterIds.Contains(x.CharacterId))
                .Select(x => new { x.Id, x.CharacterId, x.Name, x.Description, x.Cost, x.Effect, x.Duration,
                    x.Limitations, x.Recharge, x.RollExpression, x.Version, x.CreatedAt, x.UpdatedAt }).ToListAsync();
            var favorites = await db.CharacterFavorites.AsNoTracking().Where(x => x.UserId == userId)
                .Select(x => new { x.CharacterId, x.CreatedAt }).ToListAsync();
            var revisions = await db.CharacterRevisions.AsNoTracking().Where(x => characterIds.Contains(x.CharacterId))
                .Select(x => new { x.Id, x.CharacterId, x.Version, x.SnapshotJson, x.CreatedAt }).ToListAsync();
            var privateNotes = await db.CharacterSecrets.AsNoTracking()
                .Where(x => x.Character.CampaignId == null && x.Character.OwnerId == userId)
                .Select(x => new { x.CharacterId, x.Notes, x.Revision, x.UpdatedAt }).ToListAsync();
            var detachedNotes = await db.DetachedCharacterNotes.AsNoTracking().Where(x => x.UserId == userId)
                .Select(x => new { x.CharacterId, x.CharacterName, x.Notes, x.DetachedAt }).ToListAsync();
            var images = await db.CharacterImages.AsNoTracking().Where(x => x.Character.OwnerId == userId)
                .Select(x => new { x.CharacterId, x.Kind, x.Png }).ToListAsync();
            var sharing = await db.CharacterGrants.AsNoTracking().Where(x => x.Character.OwnerId == userId)
                .Select(x => new { x.CharacterId, x.UserId, x.Role }).ToListAsync();
            var worlds = await db.Worlds.AsNoTracking().Where(x => x.OwnerId == userId)
                .Select(x => new { x.Id, x.Name, x.Description, x.CreatedAt, x.UpdatedAt }).ToListAsync();
            var articles = await db.WorldArticles.AsNoTracking().Where(x => x.AuthorId == userId)
                .Select(x => new { x.Id, x.WorldId, x.Title, x.Body, x.Category, x.Visibility, x.Revision, x.CreatedAt, x.UpdatedAt }).ToListAsync();
            var visible = NarrativeEndpoints.Visible(db.NarrativeEntries.AsNoTracking(), userId);
            var comments = await db.NarrativeComments.AsNoTracking()
                .Where(c => c.AuthorId == userId && visible.Any(x => x.Id == c.EntryId))
                .Select(c => new { c.EntryId, c.Body, c.CreatedAt }).ToArrayAsync(http.RequestAborted);
            var attachments = await db.NarrativeAttachments.AsNoTracking()
                .Where(c => c.AuthorId == userId && visible.Any(x => x.Id == c.EntryId))
                .Select(c => new { c.Id, c.EntryId, c.Name, c.MediaType }).ToArrayAsync(http.RequestAborted);
            var entries = await visible.Where(x => x.AuthorId == userId)
                .Select(x => new { x.Id, x.CampaignId, x.Kind, x.Title, x.Body, x.Category, x.Visibility,
                    x.DetailsJson, x.EventAt, x.RevealedAt, x.Revision, x.CreatedAt, x.UpdatedAt }).ToListAsync();
            var systems = await db.RpgSystems.AsNoTracking().Where(x => x.OwnerId == userId)
                .Select(x => new { x.Id, x.Name, x.Description, x.SchemaJson, x.CreatedAt, x.UpdatedAt }).ToListAsync();
            var rolls = await db.DiceRolls.AsNoTracking().Where(x => x.UserId == userId)
                .Select(x => new { x.Id, x.CampaignId, x.Expression, x.RollsJson, x.KeptIndexesJson,
                    x.Modifier, x.Total, x.Visibility, x.CreatedAt }).ToListAsync();
            var messages = await db.ChatMessages.AsNoTracking().Where(x => x.UserId == userId)
                .Select(x => new { x.Id, x.CampaignId, x.Body, x.Kind, x.CreatedAt }).ToListAsync();
            var communityReleases = await db.HomebrewReleases.AsNoTracking().Where(x => x.AuthorId == userId)
                .Select(x => new { x.Id, x.ProjectId, x.Name, x.Description, x.Version, changelog = x.Notes, x.Visibility, x.PublishedAt }).ToListAsync();
            var accountClosure = await db.AccountClosures.AsNoTracking().Where(x => x.UserId == userId)
                .Select(x => new { x.Id, x.PolicyVersion, x.RequestedAt, x.CancelledAt }).ToListAsync();

            var export = new { exportedAt = DateTime.UtcNow, profile, memberships, invites, campaigns, characters, npcs, inventory, abilities, favorites, revisions, privateNotes, detachedNotes,
                worlds, articles, entries, comments, attachments, systems, systemVersions, rolls, messages, images, sharing, communityReleases, accountClosure };
            http.Response.Headers.CacheControl = "no-store";
            return Results.File(JsonSerializer.SerializeToUtf8Bytes(export, new JsonSerializerOptions(JsonSerializerDefaults.Web)),
                "application/json", $"cronicas-dados-{DateTime.UtcNow:yyyyMMdd}.json");
        });
    }
}
