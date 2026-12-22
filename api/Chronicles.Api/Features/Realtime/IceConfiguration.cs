using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Chronicles.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Api;

public sealed partial class IceConfiguration
{
    private readonly string[] stun;
    private readonly string[] turn;
    private readonly byte[] secret;

    public IceConfiguration(IConfiguration configuration)
    {
        stun = Parse(configuration["WEBRTC_STUN_URLS"] ?? "stun:stun.cloudflare.com:3478", false);
        turn = Parse(configuration["WEBRTC_TURN_URLS"] ?? "", true);
        secret = Encoding.UTF8.GetBytes(configuration["WEBRTC_TURN_SECRET"] ?? "");
        if (turn.Length > 0 && secret.Length < 32 || turn.Length == 0 && secret.Length > 0)
            throw new InvalidOperationException("Configure WEBRTC_TURN_URLS and a matching WEBRTC_TURN_SECRET of at least 32 bytes together.");
    }

    [GeneratedRegex(@"\A(?:stuns?|turns?):(?:\[[0-9a-fA-F:.]+\]|[a-zA-Z0-9.-]+)(?::[0-9]{1,5})?(?:\?transport=(?:udp|tcp))?\z", RegexOptions.CultureInvariant)]
    private static partial Regex IceUrl();

    private static string[] Parse(string configured, bool relay)
    {
        var urls = configured.Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries).Distinct().ToArray();
        if (urls.Length > 8 || urls.Any(url => url.Length > 260 || !IceUrl().IsMatch(url) || url.StartsWith("turn", StringComparison.Ordinal) != relay))
            throw new InvalidOperationException(relay ? "Invalid WEBRTC_TURN_URLS." : "Invalid WEBRTC_STUN_URLS.");
        return urls;
    }

    public IceResponse For(Guid actor, DateTimeOffset now)
    {
        var servers = new List<IceServer>();
        if (stun.Length > 0) servers.Add(new(stun));
        if (turn.Length == 0) return new(servers, null);
        var expiry = now.AddHours(4);
        var username = $"{expiry.ToUnixTimeSeconds()}:{actor:N}";
        var credential = Convert.ToBase64String(HMACSHA1.HashData(secret, Encoding.UTF8.GetBytes(username)));
        servers.Add(new(turn, username, credential));
        return new(servers, expiry);
    }

    public sealed record IceServer(string[] Urls, string? Username = null, string? Credential = null);
    public sealed record IceResponse(IReadOnlyList<IceServer> IceServers, DateTimeOffset? ExpiresAt);
}

public static class IceEndpoints
{
    public static void MapIceEndpoints(this RouteGroupBuilder api) => api.MapGet("/campaigns/{id:guid}/ice", async Task<IResult>
        (Guid id, HttpContext http, AppDbContext db, IceConfiguration ice) =>
    {
        if (CharacterResourceAccess.UserId(http) is not { } actor) return Results.Unauthorized();
        if (!await db.CampaignMemberships.AnyAsync(membership => membership.CampaignId == id && membership.UserId == actor, http.RequestAborted))
            return Results.NotFound();
        http.Response.Headers.CacheControl = "private, no-store";
        return Results.Ok(ice.For(actor, DateTimeOffset.UtcNow));
    }).RequireRateLimiting("account");
}
