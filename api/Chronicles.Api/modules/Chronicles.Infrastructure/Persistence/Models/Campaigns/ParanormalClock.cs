namespace Chronicles.Api.Models;

public sealed class ParanormalClock
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid CampaignId { get; set; }
    public Campaign Campaign { get; set; } = null!;
    public required string Name { get; set; }
    public int Segments { get; set; }
    public int Filled { get; set; }
    public bool Reversible { get; set; }
    public string Visibility { get; set; } = "gm";
    public string Hint { get; set; } = "";
    public string Trigger { get; set; } = "";
    public int Revision { get; set; } = 1;
}
