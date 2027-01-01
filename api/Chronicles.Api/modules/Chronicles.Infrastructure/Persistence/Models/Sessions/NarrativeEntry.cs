namespace Chronicles.Api.Models;

public sealed class NarrativeEntry
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid CampaignId { get; set; }
    public Campaign Campaign { get; set; } = null!;
    public Guid AuthorId { get; set; }
    public User Author { get; set; } = null!;
    public required string Kind { get; set; }
    public required string Title { get; set; }
    public Guid? GroupId { get; set; }
    public CampaignGroup? Group { get; set; }
    public string? DetailsJson { get; set; }
    public string Body { get; set; } = "";
    public string Category { get; set; } = "general";
    public string Visibility { get; set; } = "private";
    public DateTime? EventAt { get; set; }
    public DateTime? RevealedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public int Revision { get; set; } = 1;
}

public sealed class CampaignGroup
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid CampaignId { get; set; }
    public required string Name { get; set; }
    public int Revision { get; set; } = 1;
    public List<CampaignGroupCharacter> Characters { get; set; } = [];
    public List<CampaignGroupMember> Members { get; set; } = [];
}

public sealed class CampaignGroupMember
{
    public Guid CampaignId { get; set; }
    public Guid GroupId { get; set; }
    public Guid UserId { get; set; }
}

public sealed class NarrativeVersion
{
    public Guid EntryId { get; set; }
    public int Revision { get; set; }
    public DateTime UpdatedAt { get; set; }
    public required string Snapshot { get; set; }
}
