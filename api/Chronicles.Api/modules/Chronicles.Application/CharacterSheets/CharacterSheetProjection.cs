using System.Text.Json;
using Chronicles.Domain;

namespace Chronicles.Application.CharacterSheets;

public sealed record CharacterDocument(Guid Id, Guid? CampaignId, Guid OwnerId, string Name, string? PortraitUrl,
    string? BackgroundUrl, int Health, int MaxHealth, int Sanity, int MaxSanity, int Mana, int MaxMana,
    Dictionary<string, JsonElement>? Fields, int Version, DateTime UpdatedAt, bool CanEdit, Guid? SystemVersionId = null,
    DateTime? ArchivedAt = null, bool CanManage = false, string Visibility = "private", int? SystemRevision = null);

public static class CharacterSheetProjection
{
    public static CharacterDocument Document(CharacterSheetSnapshot c, Guid actor)
        => Document(c.Id, c.CampaignId, c.OwnerId, VisibleState(c), c.UpdatedAt, c.Role, actor, c.SystemVersionId, c.ArchivedAt, c.Visibility)
            with { SystemRevision = c.System?.Revision };

    public static CharacterDocument Document(CharacterListEntry c, string role, Guid actor)
        => Document(c.Id, c.CampaignId, c.OwnerId, CharacterAccessPolicy.IsIndividualGrant(c.AccessRole ?? role) ? c.State with { Fields = null } : c.State,
            c.UpdatedAt, c.AccessRole ?? role, actor, c.SystemVersionId, c.ArchivedAt, c.Visibility);

    private static CharacterDocument Document(Guid id, Guid? campaign, Guid owner, CharacterSheetState s, DateTime updatedAt, string role, Guid actor, Guid? systemVersionId, DateTime? archivedAt, string? visibility)
        => new(id, campaign, owner, s.Name, s.PortraitUrl, s.BackgroundUrl, s.Health, s.MaxHealth,
            s.Sanity, s.MaxSanity, s.Mana, s.MaxMana, s.Fields, s.Version ?? 1, updatedAt, CharacterAccessPolicy.CanEdit(owner, actor, role), systemVersionId, archivedAt,
            CharacterAccessPolicy.CanManage(owner, actor, role), visibility ?? CharacterAccessPolicy.Visibility(false, campaign is not null, false));

    public static CharacterSheetEnvelope Envelope(CharacterSheetSnapshot c, Guid actor, RpgPluginRegistry registry) =>
        new(1, c.Id, c.OwnerId, c.CampaignId, c.SystemId, c.System?.TemplateId, c.System?.RulesetVersion,
            c.System?.TemplateVersion ?? 1, c.System?.Revision ?? 1, c.State.Version ?? 1, c.UpdatedAt, VisibleState(c),
            c.System?.RendererMode == "layout" ? "custom" : c.System is null ? "custom" : registry.Resolve(c.System)?.RendererId ?? "custom",
            CharacterAccessPolicy.CanEdit(c.OwnerId, actor, c.Role), !CharacterAccessPolicy.IsIndividualGrant(c.Role) && c.System is not null && registry.RulesFor(c.System) is not null, c.SystemVersionId);

    private static CharacterSheetState VisibleState(CharacterSheetSnapshot c)
    {
        if (!CharacterAccessPolicy.IsIndividualGrant(c.Role) || c.System is null || c.State.Fields is null) return c.State;
        var keys = c.System.Fields.Where(field => field.EditRole != "gm" && string.IsNullOrEmpty(field.Formula))
            .Select(field => field.Key).ToHashSet(StringComparer.Ordinal);
        return c.State with { Fields = c.State.Fields.Where(field => keys.Contains(field.Key)).ToDictionary() };
    }
}
