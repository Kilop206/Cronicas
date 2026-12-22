namespace Chronicles.Api.Models;

public sealed class CharacterGrant
{
    public Guid CharacterId { get; set; }
    public Character Character { get; set; } = null!;
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public required string Role { get; set; }
}

public sealed class DetachedCharacterNote
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public Guid CharacterId { get; set; }
    public required string CharacterName { get; set; }
    public required string Notes { get; set; }
    public DateTime DetachedAt { get; set; } = DateTime.UtcNow;
}
