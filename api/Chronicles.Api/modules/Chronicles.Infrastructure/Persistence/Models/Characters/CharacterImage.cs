namespace Chronicles.Api.Models;

public sealed class CharacterImage
{
    public Guid CharacterId { get; set; }
    public Character Character { get; set; } = null!;
    public required string Kind { get; set; }
    public required byte[] Png { get; set; }
}
