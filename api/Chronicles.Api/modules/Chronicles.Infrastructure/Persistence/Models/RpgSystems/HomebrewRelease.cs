namespace Chronicles.Api.Models;

public sealed class HomebrewRelease
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProjectId { get; set; }
    public Guid AuthorId { get; set; }
    public User Author { get; set; } = null!;
    public required string Name { get; set; }
    public required string Description { get; set; }
    public required string Version { get; set; }
    public required string Compatibility { get; set; }
    public required string Notes { get; set; }
    public string? ContentKind { get; set; }
    public required string SchemaJson { get; set; }
    public required string Visibility { get; set; }
    public bool AllowCopy { get; set; }
    public DateTime PublishedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ModeratedAt { get; set; }
    public Guid[] Dependencies { get; set; } = [];
}

public sealed class HomebrewReport
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ReleaseId { get; set; }
    public HomebrewRelease Release { get; set; } = null!;
    public Guid ReporterId { get; set; }
    public required string Reason { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ResolvedAt { get; set; }
    public Guid? ResolvedById { get; set; }
    public string? Resolution { get; set; }
}
