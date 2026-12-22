using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Api.Services;

public sealed class SessionService(AppDbContext db, IHostEnvironment environment, RoomAccessService rooms)
{
    private const string CookieName = "chronicles_session";

    public async Task AuthenticateAsync(HttpContext context)
    {
        if (!context.Request.Cookies.TryGetValue(CookieName, out var token) || token.Length != 64) return;
        var hash = TokenHash(token);
        var session = await db.UserSessions.AsNoTracking().Include(x => x.User)
            .FirstOrDefaultAsync(x => x.TokenHash == hash && x.RevokedAt == null && x.ExpiresAt > DateTime.UtcNow && x.User.ClosedAt == null);
        if (session is null) return;
        context.User = new ClaimsPrincipal(new ClaimsIdentity(
            [new Claim(ClaimTypes.NameIdentifier, session.UserId.ToString()), new Claim(ClaimTypes.Name, session.User.DisplayName)], "session"));
        context.Items["sessionId"] = session.Id;
    }

    public async Task<bool> StartAsync(HttpContext context, User user, string? updatedPasswordHash = null)
    {
        var cancellationToken = context.RequestAborted;
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var current = await db.Users.FromSqlInterpolated($"SELECT * FROM users WHERE \"Id\" = {user.Id} FOR UPDATE")
            .AsNoTracking().SingleOrDefaultAsync(cancellationToken);
        if (current is null || current.ClosedAt is not null || current.PasswordHash != user.PasswordHash) return false;
        if (updatedPasswordHash is not null) user.PasswordHash = updatedPasswordHash;

        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        var expires = DateTime.UtcNow.AddDays(14);
        db.UserSessions.Add(new UserSession { UserId = user.Id, TokenHash = TokenHash(token), ExpiresAt = expires });
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        var options = CookieOptions();
        options.Expires = new DateTimeOffset(expires);
        context.Response.Cookies.Append(CookieName, token, options);
        return true;
    }

    public async Task RevokeAsync(HttpContext context)
    {
        if (context.Items["sessionId"] is Guid id)
        {
            var session = await db.UserSessions.FindAsync(id);
            if (session is not null)
            {
                session.RevokedAt = DateTime.UtcNow;
                await db.SaveChangesAsync();
                await rooms.RevokeSession(id);
            }
        }
        Clear(context);
    }

    public void Clear(HttpContext context) => context.Response.Cookies.Delete(CookieName, CookieOptions());

    private CookieOptions CookieOptions() => new()
    {
        HttpOnly = true, Secure = !environment.IsDevelopment(), SameSite = SameSiteMode.Lax, Path = "/", IsEssential = true
    };

    private static string TokenHash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
}
