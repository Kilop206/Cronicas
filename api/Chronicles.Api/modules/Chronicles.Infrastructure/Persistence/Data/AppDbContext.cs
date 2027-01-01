using Chronicles.Api.Models;
using Microsoft.EntityFrameworkCore;
using Chronicles.Infrastructure.Messaging;

namespace Chronicles.Api.Data;

public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        EnsureImmutableSystemVersions();
        LegacyDomainEvents.Stage(this);
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    public override Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        EnsureImmutableSystemVersions();
        LegacyDomainEvents.Stage(this);
        return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }
    public DbSet<User> Users => Set<User>();
    public DbSet<AccountClosure> AccountClosures => Set<AccountClosure>();
    public DbSet<UserSession> UserSessions => Set<UserSession>();
    public DbSet<PasswordResetCode> PasswordResetCodes => Set<PasswordResetCode>();
    public DbSet<Campaign> Campaigns => Set<Campaign>();
    public DbSet<ParanormalClock> ParanormalClocks => Set<ParanormalClock>();
    public DbSet<CampaignMembership> CampaignMemberships => Set<CampaignMembership>();
    public DbSet<Character> Characters => Set<Character>();
    public DbSet<CharacterGrant> CharacterGrants => Set<CharacterGrant>();
    public DbSet<CharacterImage> CharacterImages => Set<CharacterImage>();
    public DbSet<DetachedCharacterNote> DetachedCharacterNotes => Set<DetachedCharacterNote>();
    public DbSet<CharacterSecret> CharacterSecrets => Set<CharacterSecret>();
    public DbSet<Npc> Npcs => Set<Npc>();
    public DbSet<CharacterFavorite> CharacterFavorites => Set<CharacterFavorite>();
    public DbSet<CharacterInventoryItem> CharacterInventoryItems => Set<CharacterInventoryItem>();
    public DbSet<CharacterAbility> CharacterAbilities => Set<CharacterAbility>();
    public DbSet<CampaignInvite> CampaignInvites => Set<CampaignInvite>();
    public DbSet<CampaignGroup> CampaignGroups => Set<CampaignGroup>();
    public DbSet<NarrativeComment> NarrativeComments => Set<NarrativeComment>();
    public DbSet<NarrativeAttachment> NarrativeAttachments => Set<NarrativeAttachment>();
    public DbSet<NarrativeVersion> NarrativeVersions => Set<NarrativeVersion>();
    public DbSet<NarrativeEntry> NarrativeEntries => Set<NarrativeEntry>();
    public DbSet<NarrativeLink> NarrativeLinks => Set<NarrativeLink>();
    public DbSet<DiceRoll> DiceRolls => Set<DiceRoll>();
    public DbSet<RpgSystem> RpgSystems => Set<RpgSystem>();
    public DbSet<HomebrewRelease> HomebrewReleases => Set<HomebrewRelease>();
    public DbSet<HomebrewReport> HomebrewReports => Set<HomebrewReport>();
    public DbSet<RpgSystemVersion> RpgSystemVersions => Set<RpgSystemVersion>();

    private void EnsureImmutableSystemVersions()
    {
        if (ChangeTracker.Entries<RpgSystemVersion>().Any(e => e.State is EntityState.Modified or EntityState.Deleted))
            throw new InvalidOperationException("Captured RPG system versions are immutable.");
    }
    public DbSet<World> Worlds => Set<World>();
    public DbSet<WorldArticle> WorldArticles => Set<WorldArticle>();
    public DbSet<WorldArticleLink> WorldArticleLinks => Set<WorldArticleLink>();
    public DbSet<ChatMessage> ChatMessages => Set<ChatMessage>();
    public DbSet<Encounter> Encounters => Set<Encounter>();
    public DbSet<EncounterParticipant> EncounterParticipants => Set<EncounterParticipant>();
    public DbSet<CharacterRevision> CharacterRevisions => Set<CharacterRevision>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        OutboxModel.Configure(model);
        model.Entity<User>(entity =>
        {
            entity.ToTable("users");
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => x.Email).IsUnique();
            entity.Property(x => x.Email).HasMaxLength(320);
            entity.Property(x => x.DisplayName).HasMaxLength(80);
            entity.Property(x => x.PasswordHash).HasMaxLength(500);
            entity.Property(x => x.Bio).HasMaxLength(1000);
            entity.Property(x => x.AvatarUrl).HasMaxLength(2048);
            entity.Property(x => x.Accent).HasMaxLength(20).HasDefaultValue("gold");
        });
        model.Entity<AccountClosure>(entity =>
        {
            entity.ToTable("account_closures");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.PolicyVersion).HasMaxLength(64);
            entity.HasIndex(x => x.UserId).IsUnique().HasFilter("\"CancelledAt\" IS NULL AND \"CompletedAt\" IS NULL");
            entity.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<UserSession>(entity =>
        {
            entity.ToTable("user_sessions");
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => x.TokenHash).IsUnique();
            entity.HasIndex(x => new { x.UserId, x.ExpiresAt });
            entity.Property(x => x.TokenHash).HasMaxLength(64);
            entity.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<PasswordResetCode>(entity =>
        {
            entity.ToTable("password_reset_codes");
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => x.CodeHash).IsUnique();
            entity.HasIndex(x => new { x.UserId, x.CreatedAt });
            entity.Property(x => x.CodeHash).HasMaxLength(64);
            entity.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<Campaign>(entity =>
        {
            entity.ToTable("campaigns");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.ParanormalRulesJson).HasColumnType("jsonb");
            entity.Property(x => x.ParanormalRulesRevision).IsConcurrencyToken();
            entity.HasIndex(x => x.UpdatedAt);
            entity.Property(x => x.Name).HasMaxLength(120);
            entity.Property(x => x.Description).HasMaxLength(2000);
            entity.Property(x => x.Status).HasMaxLength(20);
            entity.Property(x => x.AccentColor).HasMaxLength(7);
            entity.HasOne(x => x.System).WithMany().HasForeignKey(x => x.SystemId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(x => x.World).WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(x => x.Owner).WithMany().HasForeignKey(x => x.OwnerId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<ParanormalClock>(entity =>
        {
            entity.ToTable("paranormal_clocks");
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => x.CampaignId);
            entity.Property(x => x.Name).HasMaxLength(120);
            entity.Property(x => x.Visibility).HasMaxLength(12);
            entity.Property(x => x.Hint).HasMaxLength(300);
            entity.Property(x => x.Trigger).HasMaxLength(1000);
            entity.Property(x => x.Revision).IsConcurrencyToken();
            entity.HasOne(x => x.Campaign).WithMany().HasForeignKey(x => x.CampaignId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<CampaignMembership>(entity =>
        {
            entity.ToTable("campaign_memberships");
            entity.HasKey(x => new { x.CampaignId, x.UserId });
            entity.HasIndex(x => x.UserId);
            entity.Property(x => x.Role).HasMaxLength(20);
            entity.HasOne(x => x.Campaign).WithMany(x => x.Memberships).HasForeignKey(x => x.CampaignId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.User).WithMany(x => x.Memberships).HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<Character>(entity =>
        {
            entity.ToTable("characters", table => table.HasCheckConstraint("CK_character_private_in_campaign",
                "NOT \"PrivateInCampaign\" OR (\"CampaignId\" IS NOT NULL AND NOT \"Published\")"));
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => new { x.CampaignId, x.Name });
            entity.HasIndex(x => x.OwnerId);
            entity.HasIndex(x => new { x.OwnerId, x.Name }).HasFilter("\"CampaignId\" IS NULL");
            entity.HasIndex(x => x.OverlayKeyHash).IsUnique();
            entity.Property(x => x.Name).HasMaxLength(120);
            entity.Property(x => x.PortraitUrl).HasMaxLength(2048);
            entity.Property(x => x.BackgroundUrl).HasMaxLength(2048);
            entity.Property(x => x.OverlayKeyHash).HasMaxLength(64);
            entity.Property(x => x.FieldsJson).HasColumnType("jsonb");
            entity.Property(x => x.Version).IsConcurrencyToken();
            entity.Property(x => x.PublicBiography).HasMaxLength(3000);
            entity.HasIndex(x => x.TransferRecipientId).HasFilter("\"TransferRecipientId\" IS NOT NULL");
            entity.HasOne<User>().WithMany().HasForeignKey(x => x.TransferRecipientId).OnDelete(DeleteBehavior.SetNull);
            entity.HasOne(x => x.Campaign).WithMany().HasForeignKey(x => x.CampaignId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Owner).WithMany().HasForeignKey(x => x.OwnerId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(x => x.SystemVersion).WithMany().HasForeignKey(x => x.SystemVersionId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<CharacterGrant>(entity =>
        {
            entity.ToTable("character_grants", table => table.HasCheckConstraint("CK_character_grant_role", "\"Role\" IN ('reader', 'editor')"));
            entity.HasKey(x => new { x.CharacterId, x.UserId });
            entity.HasIndex(x => x.UserId);
            entity.Property(x => x.Role).HasMaxLength(12);
            entity.HasOne(x => x.Character).WithMany(x => x.Grants).HasForeignKey(x => x.CharacterId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<CharacterImage>(entity =>
        {
            entity.ToTable("character_images", table => table.HasCheckConstraint("CK_character_image_kind", "\"Kind\" IN ('portrait', 'token')"));
            entity.HasKey(x => new { x.CharacterId, x.Kind });
            entity.Property(x => x.Kind).HasMaxLength(12);
            entity.HasOne(x => x.Character).WithMany(x => x.Images).HasForeignKey(x => x.CharacterId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<DetachedCharacterNote>(entity =>
        {
            entity.ToTable("detached_character_notes");
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => x.UserId);
            entity.Property(x => x.CharacterName).HasMaxLength(120);
            entity.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<RpgSystemVersion>(entity =>
        {
            entity.ToTable("rpg_system_versions");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Name).HasMaxLength(120);
            entity.Property(x => x.Description).HasMaxLength(2000);
            entity.Property(x => x.DefinitionJson).HasColumnType("jsonb");
            entity.Property(x => x.ContentHash).HasMaxLength(64);
            entity.HasIndex(x => new { x.RpgSystemId, x.ContentHash }).IsUnique();
            entity.HasOne(x => x.System).WithMany().HasForeignKey(x => x.RpgSystemId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<CharacterSecret>(entity =>
        {
            entity.ToTable("character_secrets");
            entity.HasKey(x => x.CharacterId);
            entity.Property(x => x.Notes).HasMaxLength(10000);
            entity.Property(x => x.Revision).IsConcurrencyToken();
            entity.HasOne(x => x.Character).WithOne().HasForeignKey<CharacterSecret>(x => x.CharacterId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<Npc>(entity =>
        {
            entity.ToTable("npcs", table =>
            {
                table.HasCheckConstraint("CK_npc_health", "\"Health\" >= 0 AND \"Health\" <= \"MaxHealth\" AND \"MaxHealth\" BETWEEN 1 AND 9999");
                table.HasCheckConstraint("CK_npc_visibility", "\"Visibility\" IN ('gm','campaign')");
                table.HasCheckConstraint("CK_npc_status", "\"Status\" IN ('active','missing','deceased','unknown')");
                table.HasCheckConstraint("CK_npc_template_link", "(\"TemplateSystemId\" IS NULL) = (\"TemplateId\" IS NULL)");
            });
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => new { x.CampaignId, x.Name });
            entity.Property(x => x.Name).HasMaxLength(120);
            entity.Property(x => x.PortraitUrl).HasMaxLength(2048);
            entity.Property(x => x.Appearance).HasMaxLength(2000);
            entity.Property(x => x.Personality).HasMaxLength(2000);
            entity.Property(x => x.Motivation).HasMaxLength(2000);
            entity.Property(x => x.Relationships).HasMaxLength(2000);
            entity.Property(x => x.Location).HasMaxLength(160);
            entity.Property(x => x.Secrets).HasMaxLength(10000);
            entity.Property(x => x.Status).HasMaxLength(20);
            entity.Property(x => x.Visibility).HasMaxLength(20);
            entity.Property(x => x.Version).IsConcurrencyToken();
            entity.Property(x => x.SheetJson).HasColumnType("jsonb");
            entity.Property(x => x.HistoryJson).HasColumnType("jsonb");
            entity.Property(x => x.TemplateId).HasMaxLength(40);
            entity.HasOne(x => x.TemplateSystem).WithMany().HasForeignKey(x => x.TemplateSystemId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(x => x.Campaign).WithMany().HasForeignKey(x => x.CampaignId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<CharacterFavorite>(entity =>
        {
            entity.ToTable("character_favorites");
            entity.HasKey(x => new { x.UserId, x.CharacterId });
            entity.HasIndex(x => x.CharacterId);
            entity.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Character).WithMany().HasForeignKey(x => x.CharacterId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<CharacterInventoryItem>(entity =>
        {
            entity.ToTable("character_inventory_items", table =>
            {
                table.HasCheckConstraint("CK_inventory_quantity", "\"Quantity\" BETWEEN 1 AND 9999");
                table.HasCheckConstraint("CK_inventory_weight", "\"Weight\" BETWEEN 0 AND 9999.99");
                table.HasCheckConstraint("CK_inventory_category", "\"Category\" IN ('item','equipment','weapon','consumable','other')");
            });
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => new { x.CharacterId, x.Name });
            entity.Property(x => x.Name).HasMaxLength(120);
            entity.Property(x => x.Category).HasMaxLength(20);
            entity.Property(x => x.Notes).HasMaxLength(1000);
            entity.Property(x => x.Weight).HasPrecision(10, 2);
            entity.Property(x => x.ParanormalJson).HasColumnType("jsonb");
            entity.Property(x => x.Version).IsConcurrencyToken();
            entity.HasOne(x => x.Character).WithMany().HasForeignKey(x => x.CharacterId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<CharacterAbility>(entity =>
        {
            entity.ToTable("character_abilities");
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => new { x.CharacterId, x.Name });
            entity.Property(x => x.Name).HasMaxLength(120);
            entity.Property(x => x.Description).HasMaxLength(4000);
            entity.Property(x => x.Cost).HasMaxLength(80);
            entity.Property(x => x.Effect).HasMaxLength(4000);
            entity.Property(x => x.Duration).HasMaxLength(80);
            entity.Property(x => x.Limitations).HasMaxLength(1000);
            entity.Property(x => x.Recharge).HasMaxLength(80);
            entity.Property(x => x.RollExpression).HasMaxLength(40);
            entity.Property(x => x.Version).IsConcurrencyToken();
            entity.HasOne(x => x.Character).WithMany().HasForeignKey(x => x.CharacterId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<CampaignInvite>(entity =>
        {
            entity.ToTable("campaign_invites");
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => x.TokenHash).IsUnique();
            entity.HasIndex(x => new { x.CampaignId, x.ExpiresAt });
            entity.Property(x => x.TokenHash).HasMaxLength(64);
            entity.Property(x => x.Role).HasMaxLength(20);
            entity.HasOne(x => x.Campaign).WithMany().HasForeignKey(x => x.CampaignId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.CreatedBy).WithMany().HasForeignKey(x => x.CreatedById).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<User>().WithMany().HasForeignKey(x => x.UsedById).OnDelete(DeleteBehavior.SetNull);
        });
        model.Entity<CampaignGroup>(entity =>
        {
            entity.ToTable("campaign_groups");
            entity.HasKey(x => x.Id);
            entity.HasOne<Campaign>().WithMany().HasForeignKey(x => x.CampaignId);
            entity.Property(x => x.Name).HasMaxLength(100);
            entity.Property(x => x.Revision).IsConcurrencyToken();
            entity.HasMany(x => x.Members).WithOne().HasForeignKey(x => new { x.CampaignId, x.GroupId })
                .HasPrincipalKey(x => new { x.CampaignId, x.Id });
        });
        model.Entity<CampaignGroupMember>(entity =>
        {
            entity.ToTable("campaign_group_members");
            entity.HasKey(x => new { x.CampaignId, x.GroupId, x.UserId });
            entity.HasOne<CampaignMembership>().WithMany().HasForeignKey(x => new { x.CampaignId, x.UserId });
        });
        model.Entity<CampaignGroupCharacter>(entity =>
        {
            entity.ToTable("campaign_group_characters");
            entity.HasKey(x => new { x.GroupId, x.CharacterId });
            entity.HasOne<CampaignGroup>().WithMany(x => x.Characters).HasForeignKey(x => x.GroupId);
            entity.HasOne(x => x.Character).WithMany().HasForeignKey(x => x.CharacterId);
        });
        model.Entity<NarrativeComment>(entity =>
        {
            entity.ToTable("narrative_comments");
            entity.Property(x => x.Body).HasMaxLength(2000);
            entity.HasIndex(x => new { x.EntryId, x.CreatedAt });
            entity.HasOne<NarrativeEntry>().WithMany().HasForeignKey(x => x.EntryId);
            entity.HasOne(x => x.Author).WithMany().HasForeignKey(x => x.AuthorId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<NarrativeAttachment>(entity =>
        {
            entity.ToTable("narrative_attachments");
            entity.Property(x => x.Name).HasMaxLength(120);
            entity.Property(x => x.MediaType).HasMaxLength(32);
            entity.HasIndex(x => x.AuthorId);
            entity.HasOne<NarrativeEntry>().WithMany().HasForeignKey(x => x.EntryId);
            entity.HasOne<User>().WithMany().HasForeignKey(x => x.AuthorId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<NarrativeVersion>(entity =>
        {
            entity.ToTable("narrative_versions");
            entity.HasKey(x => new { x.EntryId, x.Revision });
            entity.HasOne<NarrativeEntry>().WithMany().HasForeignKey(x => x.EntryId);
        });
        model.Entity<NarrativeEntry>(entity =>
        {
            entity.ToTable("narrative_entries");
            entity.HasOne(x => x.Group).WithMany().HasForeignKey(x => new { x.CampaignId, x.GroupId })
                .HasPrincipalKey(x => new { x.CampaignId, x.Id }).OnDelete(DeleteBehavior.NoAction);
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => new { x.CampaignId, x.Kind, x.UpdatedAt });
            entity.HasIndex(x => new { x.CampaignId, x.Kind, x.Title });
            entity.Property(x => x.Kind).HasMaxLength(20);
            entity.Property(x => x.Title).HasMaxLength(160);
            entity.Property(x => x.Body).HasMaxLength(40000);
            entity.Property(x => x.Category).HasMaxLength(40);
            entity.Property(x => x.Visibility).HasMaxLength(20);
            entity.Property(x => x.Revision).IsConcurrencyToken();
            entity.HasOne(x => x.Campaign).WithMany().HasForeignKey(x => x.CampaignId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Author).WithMany().HasForeignKey(x => x.AuthorId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<NarrativeLink>(entity =>
        {
            entity.ToTable("narrative_links", table => table.HasCheckConstraint("CK_narrative_link_order", "\"FirstId\" < \"SecondId\""));
            entity.HasKey(x => new { x.FirstId, x.SecondId });
            entity.HasOne(x => x.First).WithMany().HasForeignKey(x => x.FirstId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Second).WithMany().HasForeignKey(x => x.SecondId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<DiceRoll>(entity =>
        {
            entity.ToTable("dice_rolls");
            entity.Property(x => x.Source).HasMaxLength(160);
            entity.Property(x => x.SubjectName).HasMaxLength(120);
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => new { x.CampaignId, x.CreatedAt });
            entity.HasIndex(x => new { x.CampaignId, x.UserId, x.RequestId }).IsUnique();
            entity.HasIndex(x => x.UserId);
            entity.HasIndex(x => new { x.UserId, x.RequestId }).IsUnique().HasFilter("\"CampaignId\" IS NULL");
            entity.HasIndex(x => new { x.UserId, x.CreatedAt }).HasFilter("\"CampaignId\" IS NULL");
            entity.Property(x => x.Expression).HasMaxLength(240);
            entity.Property(x => x.RollsJson).HasMaxLength(400);
            entity.Property(x => x.KeptIndexesJson).HasMaxLength(300);
            entity.Property(x => x.Visibility).HasMaxLength(20);
            entity.HasOne(x => x.Campaign).WithMany().HasForeignKey(x => x.CampaignId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<HomebrewRelease>(entity =>
        {
            entity.ToTable("homebrew_releases", table => table.HasCheckConstraint("CK_homebrew_visibility", "\"Visibility\" IN ('public', 'link', 'private', 'withdrawn')"));
            entity.HasKey(x => x.Id);
            entity.Property(x => x.ContentKind).HasMaxLength(32);
            entity.HasIndex(x => new { x.ProjectId, x.Version }).IsUnique();
            entity.HasIndex(x => new { x.Visibility, x.PublishedAt });
            entity.Property(x => x.Name).HasMaxLength(120);
            entity.Property(x => x.Description).HasMaxLength(2000);
            entity.Property(x => x.Version).HasMaxLength(32);
            entity.Property(x => x.Compatibility).HasMaxLength(80);
            entity.Property(x => x.Notes).HasMaxLength(3000);
            entity.Property(x => x.Visibility).HasMaxLength(12);
            entity.Property(x => x.SchemaJson).HasColumnType("jsonb");
            entity.HasOne(x => x.Author).WithMany().HasForeignKey(x => x.AuthorId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<HomebrewReport>(entity =>
        {
            entity.ToTable("homebrew_reports");
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => new { x.ReleaseId, x.ReporterId }).IsUnique();
            entity.Property(x => x.Reason).HasMaxLength(1000);
            entity.Property(x => x.Resolution).HasMaxLength(12);
            entity.HasOne(x => x.Release).WithMany().HasForeignKey(x => x.ReleaseId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<User>().WithMany().HasForeignKey(x => x.ReporterId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<User>().WithMany().HasForeignKey(x => x.ResolvedById).OnDelete(DeleteBehavior.SetNull);
        });
        model.Entity<RpgSystem>(entity =>
        {
            entity.ToTable("rpg_systems");
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => new { x.OwnerId, x.Name });
            entity.Property(x => x.Name).HasMaxLength(120);
            entity.Property(x => x.Description).HasMaxLength(2000);
            entity.Property(x => x.SchemaJson).HasColumnType("jsonb").IsConcurrencyToken();
            entity.HasOne(x => x.Owner).WithMany().HasForeignKey(x => x.OwnerId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<World>(entity =>
        {
            entity.ToTable("worlds");
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => new { x.OwnerId, x.UpdatedAt });
            entity.Property(x => x.Name).HasMaxLength(120);
            entity.Property(x => x.Description).HasMaxLength(4000);
            entity.HasOne(x => x.Owner).WithMany().HasForeignKey(x => x.OwnerId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<WorldArticle>(entity =>
        {
            entity.Property(x => x.Revision).IsConcurrencyToken();
            entity.ToTable("world_articles");
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => new { x.WorldId, x.Category, x.Title });
            entity.HasIndex(x => new { x.WorldId, x.UpdatedAt });
            entity.Property(x => x.Title).HasMaxLength(160);
            entity.Property(x => x.Body).HasMaxLength(40000);
            entity.Property(x => x.Category).HasMaxLength(40);
            entity.Property(x => x.Visibility).HasMaxLength(20);
            entity.HasOne(x => x.World).WithMany().HasForeignKey(x => x.WorldId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Author).WithMany().HasForeignKey(x => x.AuthorId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<WorldArticleLink>(entity =>
        {
            entity.Property(x => x.Kind).HasMaxLength(20).HasDefaultValue("related");
            entity.ToTable("world_article_links", table => table.HasCheckConstraint("CK_world_article_links_distinct", "\"SourceId\" <> \"TargetId\""));
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => new { x.SourceId, x.TargetId, x.Label }).IsUnique();
            entity.HasIndex(x => x.TargetId);
            entity.Property(x => x.Label).HasMaxLength(80);
            entity.HasOne(x => x.Source).WithMany().HasForeignKey(x => x.SourceId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Target).WithMany().HasForeignKey(x => x.TargetId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<ChatMessage>(entity =>
        {
            entity.ToTable("chat_messages");
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => new { x.CampaignId, x.CreatedAt });
            entity.HasIndex(x => new { x.CampaignId, x.UserId, x.ClientId }).IsUnique();
            entity.Property(x => x.Body).HasMaxLength(2000);
            entity.Property(x => x.Kind).HasMaxLength(20);
            entity.HasOne(x => x.Campaign).WithMany().HasForeignKey(x => x.CampaignId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<Encounter>(entity =>
        {
            entity.ToTable("encounters");
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => new { x.CampaignId, x.UpdatedAt });
            entity.Property(x => x.Title).HasMaxLength(160);
            entity.Property(x => x.Status).HasMaxLength(20);
            entity.HasOne(x => x.Campaign).WithMany().HasForeignKey(x => x.CampaignId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<EncounterParticipant>(entity =>
        {
            entity.ToTable("encounter_participants", table => table.HasCheckConstraint("CK_encounter_actor", "(\"CharacterId\" IS NOT NULL AND \"NpcId\" IS NULL) OR (\"CharacterId\" IS NULL AND \"NpcId\" IS NOT NULL)"));
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => new { x.EncounterId, x.CharacterId }).IsUnique();
            entity.HasIndex(x => new { x.EncounterId, x.NpcId }).IsUnique().HasFilter("\"ThreatInstanceJson\" IS NULL");
            entity.Property(x => x.Conditions).HasMaxLength(1000);
            entity.Property(x => x.ThreatInstanceJson).HasColumnType("jsonb");
            entity.Property(x => x.Revision).IsConcurrencyToken();
            entity.HasOne(x => x.Encounter).WithMany(x => x.Participants).HasForeignKey(x => x.EncounterId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Character).WithMany().HasForeignKey(x => x.CharacterId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(x => x.Npc).WithMany().HasForeignKey(x => x.NpcId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<CharacterRevision>(entity =>
        {
            entity.ToTable("character_revisions");
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => new { x.CharacterId, x.Version }).IsUnique();
            entity.Property(x => x.SnapshotJson).HasColumnType("jsonb");
            entity.HasOne(x => x.Character).WithMany().HasForeignKey(x => x.CharacterId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.EditedBy).WithMany().HasForeignKey(x => x.EditedById).OnDelete(DeleteBehavior.Restrict);
        });
    }
}
