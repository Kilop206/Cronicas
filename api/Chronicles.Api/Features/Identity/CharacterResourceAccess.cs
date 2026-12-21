using System.Security.Claims;
using Chronicles.Api.Data;
using Chronicles.Infrastructure.Characters;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Api;

internal static class CharacterResourceAccess
{
    internal static Guid? UserId(HttpContext http) => Guid.TryParse(http.User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;

    internal static Task<bool> CanRead(AppDbContext db, Guid characterId, Guid userId) =>
        CharacterSheetPersistence.Readable(db, userId).AnyAsync(x => x.Id == characterId);

    // Null means the campaign or character is inaccessible; false means a member may read but not edit.
    internal static async Task<bool?> CanEdit(AppDbContext db, Guid characterId, Guid userId)
    {
        var member = await CharacterSheetPersistence.Readable(db, userId).AsNoTracking()
            .Where(x => x.Id == characterId)
            .Select(x => new { x.OwnerId, Role = x.CampaignId == null ? "owner" : x.Campaign!.Memberships.Where(m => m.UserId == userId).Select(m => m.Role).First() })
            .SingleOrDefaultAsync();
        return member is null ? null : CharacterAccessPolicy.CanEdit(member.OwnerId, userId, member.Role);
    }
}
