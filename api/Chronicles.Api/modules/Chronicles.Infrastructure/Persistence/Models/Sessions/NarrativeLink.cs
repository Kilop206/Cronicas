namespace Chronicles.Api.Models;

public sealed class NarrativeLink
{
    public Guid FirstId { get; set; }
    public NarrativeEntry First { get; set; } = null!;
    public Guid SecondId { get; set; }
    public NarrativeEntry Second { get; set; } = null!;
}
