using System.Collections.Concurrent;
using System.Security.Claims;
using Chronicles.Api.Data;
using Chronicles.Application.Events;
using Chronicles.Domain.Events;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Api;

public sealed record SheetWatcher(string ConnectionId, Guid UserId, Guid SessionId, Guid CharacterId);
public sealed class SheetWatchers
{
    private readonly ConcurrentDictionary<string, SheetWatcher> watchers = new(StringComparer.Ordinal);
    public void Watch(SheetWatcher watcher) => watchers[watcher.ConnectionId] = watcher; // One active sheet per connection.
    public void Remove(string connectionId) => watchers.TryRemove(connectionId, out _);
    public SheetWatcher[] For(Guid characterId) => watchers.Values.Where(w => w.CharacterId == characterId).ToArray();
    public SheetWatcher[] All() => watchers.Values.ToArray();
}

public sealed record ScreenWatcher(string ConnectionId, Guid UserId, Guid SessionId, Guid CampaignId);

public sealed class ScreenWatchers
{
    private readonly ConcurrentDictionary<string, ScreenWatcher> watchers = new(StringComparer.Ordinal);
    public void Set(ScreenWatcher watcher) => watchers[watcher.ConnectionId] = watcher;
    public void Remove(string connectionId) => watchers.TryRemove(connectionId, out _);
    public ScreenWatcher[] For(Guid campaignId) => watchers.Values.Where(watcher => watcher.CampaignId == campaignId).ToArray();
    public static IQueryable<Chronicles.Api.Models.CampaignMembership> LiveMasters(AppDbContext db, Guid campaign, Guid actor, Guid session) =>
        db.CampaignMemberships.AsNoTracking().Where(m => m.CampaignId == campaign && m.UserId == actor &&
            (m.Role == "owner" || m.Role == "gm" || m.Role == "co-gm") && db.UserSessions.Any(s =>
                s.Id == session && s.UserId == actor && s.RevokedAt == null && s.ExpiresAt > DateTime.UtcNow));
}

public sealed class SheetUpdatesHub(AppDbContext db, SheetWatchers watchers, ScreenWatchers screens) : Hub
{
    public async Task Subscribe(Guid characterId)
    {
        if (!Guid.TryParse(Context.User?.FindFirstValue(ClaimTypes.NameIdentifier), out var actor) ||
            Context.GetHttpContext()?.Items["sessionId"] is not Guid session ||
            !await db.UserSessions.AnyAsync(s => s.Id == session && s.UserId == actor && s.RevokedAt == null && s.ExpiresAt > DateTime.UtcNow) ||
            !await CharacterResourceAccess.CanRead(db, characterId, actor))
            throw new HubException("Acesso à ficha negado.");
        watchers.Watch(new(Context.ConnectionId, actor, session, characterId));
    }

    public async Task SubscribeScreen(Guid campaignId)
    {
        if (!Guid.TryParse(Context.User?.FindFirstValue(ClaimTypes.NameIdentifier), out var actor) ||
            Context.GetHttpContext()?.Items["sessionId"] is not Guid session ||
            !await ScreenWatchers.LiveMasters(db, campaignId, actor, session).AnyAsync(Context.ConnectionAborted))
            throw new HubException("Acesso ao escudo negado.");
        screens.Set(new(Context.ConnectionId, actor, session, campaignId));
    }

    public override Task OnDisconnectedAsync(Exception? exception)
    {
        watchers.Remove(Context.ConnectionId);
        screens.Remove(Context.ConnectionId);
        return base.OnDisconnectedAsync(exception);
    }
}

public sealed class SheetInvalidationHandler(AppDbContext db, SheetWatchers watchers, IHubContext<SheetUpdatesHub> hub) : IGameEventHandler
{
    public async Task Handle(GameEvent message, CancellationToken ct)
    {
        var campaignChange = message.Type == GameEventTypes.CampaignSystemChanged;
        if (!campaignChange && message.Type is not (GameEventTypes.CharacterSheetUpdated or GameEventTypes.CharacterDeleted)) return;
        var recipients = campaignChange ? watchers.All() : watchers.For(message.AggregateId);
        if (campaignChange)
        {
            var ids = recipients.Select(w => w.CharacterId).Distinct().ToArray();
            if (ids.Length == 0) return;
            var affected = await db.Characters.AsNoTracking().Where(c => c.CampaignId == message.CampaignId && c.SystemVersionId == null && ids.Contains(c.Id))
                .Select(c => c.Id).ToArrayAsync(ct);
            recipients = recipients.Where(w => affected.Contains(w.CharacterId)).ToArray();
        }
        foreach (var watcher in recipients)
        {
            // Revalidate every delivery, including sessions revoked after the WebSocket handshake.
            var active = await db.UserSessions.AnyAsync(s => s.Id == watcher.SessionId && s.UserId == watcher.UserId &&
                s.RevokedAt == null && s.ExpiresAt > DateTime.UtcNow, ct);
            var allowed = active &&
                (message.CampaignId is not null
                    ? await db.CampaignMemberships.AnyAsync(m => m.CampaignId == message.CampaignId && m.UserId == watcher.UserId, ct)
                    : message.Type == GameEventTypes.CharacterDeleted || await CharacterResourceAccess.CanRead(db, watcher.CharacterId, watcher.UserId));
            if (allowed) await hub.Clients.Client(watcher.ConnectionId).SendAsync("SheetInvalidated", new
                { message.EventId, message.Type, characterId = watcher.CharacterId, revision = campaignChange ? null : message.Revision }, ct);
            else
            {
                watchers.Remove(watcher.ConnectionId);
                if (active) await hub.Clients.Client(watcher.ConnectionId).SendAsync("SheetAccessRevoked", ct);
            }
        }
    }
}

public sealed class ScreenInvalidationHandler(AppDbContext db, ScreenWatchers watchers, IHubContext<SheetUpdatesHub> hub) : IGameEventHandler
{
    public async Task Handle(GameEvent message, CancellationToken ct)
    {
        if (message.CampaignId is not { } campaign || message.Type is not (GameEventTypes.CharacterCreated or GameEventTypes.CharacterDeleted or
            GameEventTypes.CharacterSheetUpdated or GameEventTypes.EncounterChanged or GameEventTypes.NarrativeChanged or GameEventTypes.NpcChanged or
            GameEventTypes.CampaignMemberRoleChanged or GameEventTypes.CampaignMemberLeft)) return;
        foreach (var watcher in watchers.For(campaign))
        {
            if (await ScreenWatchers.LiveMasters(db, campaign, watcher.UserId, watcher.SessionId).AnyAsync(ct))
                await hub.Clients.Client(watcher.ConnectionId).SendAsync("ScreenInvalidated", new { message.EventId, message.Type }, ct);
            else
            {
                watchers.Remove(watcher.ConnectionId);
                await hub.Clients.Client(watcher.ConnectionId).SendAsync("ScreenAccessRevoked", ct);
            }
        }
    }
}
