namespace Chronicles.Api.Models;

public sealed class NarrativeComment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid EntryId { get; set; }
    public Guid AuthorId { get; set; }
    public User Author { get; set; } = null!;
    public required string Body { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public sealed class NarrativeAttachment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid EntryId { get; set; }
    public Guid AuthorId { get; set; }
    public required string Name { get; set; }
    public required string MediaType { get; set; }
    public required byte[] Bytes { get; set; }
}

public sealed class CampaignGroupCharacter
{
    public Guid GroupId { get; set; }
    public Guid CharacterId { get; set; }
    public Character Character { get; set; } = null!;
}
