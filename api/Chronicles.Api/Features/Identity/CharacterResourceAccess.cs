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
        var member = await CharacterSheetPersistence.Access(db, userId).AsNoTracking()
            .Where(x => x.Character.Id == characterId)
            .Select(x => new { x.Character.OwnerId, x.Role })
            .SingleOrDefaultAsync();
        return member is null ? null : CharacterAccessPolicy.CanEdit(member.OwnerId, userId, member.Role);
    }
}
