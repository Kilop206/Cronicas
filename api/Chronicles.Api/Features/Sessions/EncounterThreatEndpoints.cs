using System.Security.Cryptography;
using System.Text.Json;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Api;

public static partial class EncounterEndpoints
{
    private sealed record ThreatInstanceCommand(int ExpectedVersion, ThreatCommand? Command);

    private static void MapThreatInstances(RouteGroupBuilder api)
    {
        api.MapGet("/encounter-participants/{id:guid}/threat", async Task<IResult> (Guid id, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } actor) return Results.Unauthorized();
            var row = await ThreatInstance(db, id, actor, http.RequestAborted);
            if (row is null) return Results.NotFound();
            return Master(row.Role) ? Results.Ok(InstanceView(row.Participant)) : Results.Problem("Ficha reservada aos mestres.", statusCode: 403);
        });

        api.MapPost("/encounter-participants/{id:guid}/threat/rolls", async Task<IResult> (Guid id, ThreatInstanceCommand input, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } actor) return Results.Unauthorized();
            var ct = http.RequestAborted;
            var row = await ThreatInstance(db, id, actor, ct);
            if (row is null) return Results.NotFound();
            if (!Master(row.Role)) return Results.Problem("Ficha reservada aos mestres.", statusCode: 403);
            var participant = row.Participant;
            if (input.ExpectedVersion != participant.Revision) return Results.Conflict(new { message = "A instância mudou. Reabra sua ficha." });
            if (input.Command is not { } command || ParanormalThreatSchema.Read(participant.ThreatInstanceJson) is not { } sheet)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["command"] = ["Informe um comando válido da ameaça."] });
            var rollOnly = ParanormalThreatRules.IsRoll(command.Action);
            if (!rollOnly && participant.Encounter.Status == "completed")
                return Results.Conflict(new { message = "Encontro concluído." });
            try
            {
                var narrative = await ParanormalCampaignRuleEndpoints.NarrativeEnabled(db, participant.Encounter.CampaignId, command, ct);
                var guideEnabled = (ParanormalBossEconomy.Handles(command.Action) || ParanormalThreatDevelopment.IsPhaseCommand(command.Action)) &&
                    await ParanormalCampaignRuleEndpoints.OptionEnabled(db, participant.Encounter.CampaignId, "guia-ameacas", ct);
                var adaptationEnabled = ParanormalThreatDevelopment.IsAdaptationCommand(command.Action) &&
                    (command.Action == "adaptation-remove" || await ParanormalCampaignRuleEndpoints.OptionEnabled(db,
                        participant.Encounter.CampaignId, ParanormalThreatDevelopment.AdaptationOption, ct));
                var result = ParanormalThreatRules.Apply(sheet, participant.Health, participant.MaxHealth, command,
                    sides => RandomNumberGenerator.GetInt32(1, sides + 1), narrative, bossEnabled: guideEnabled,
                    phaseEnabled: guideEnabled, adaptationEnabled: adaptationEnabled,
                    extraAttributes: await ParanormalCampaignRuleEndpoints.AttackAttributes(db, participant.Encounter.CampaignId, command, ct));
                if (!rollOnly)
                {
                    if (ParanormalThreatSchema.Validate(result.Sheet) is { } invalid) throw new ArgumentException(invalid);
                    participant.Health = result.Health;
                    participant.Conditions = NpcEndpoints.ConditionText(result.Sheet, result.Health, participant.MaxHealth);
                    participant.ThreatInstanceJson = JsonSerializer.Serialize(result.Sheet);
                    participant.Revision++;
                    participant.Encounter.UpdatedAt = DateTime.UtcNow;
                }
                NpcEndpoints.SaveRolls(db, participant.Encounter.CampaignId, actor, command, result.Rolls, participant.Id, participant.Npc!.Name);
                await db.SaveChangesAsync(ct);
                return Results.Ok(new { npc = InstanceView(participant), result.Message, result.Rolls, result.Damage, result.Perception });
            }
            catch (ArgumentException error)
            {
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["command"] = [error.Message] });
            }
            catch (DbUpdateConcurrencyException)
            {
                return Results.Conflict(new { message = "A instância mudou. Reabra sua ficha." });
            }
        }).RequireRateLimiting("rolls");
    }

    private sealed record InstanceContext(EncounterParticipant Participant, string Role);
    private static Task<InstanceContext?> ThreatInstance(AppDbContext db, Guid id, Guid actor, CancellationToken ct) =>
        db.EncounterParticipants.Include(p => p.Encounter).Include(p => p.Npc)
            .Where(p => p.Id == id && p.ThreatInstanceJson != null)
            .Join(db.CampaignMemberships.Where(m => m.UserId == actor), p => p.Encounter.CampaignId, m => m.CampaignId,
                (p, m) => new InstanceContext(p, m.Role)).SingleOrDefaultAsync(ct);

    private static object InstanceView(EncounterParticipant row) => NpcEndpoints.View(new Npc
    {
        Id = row.Id, CampaignId = row.Encounter.CampaignId, Name = row.Npc!.Name, PortraitUrl = row.Npc.PortraitUrl,
        Appearance = row.Npc.Appearance, Personality = row.Npc.Personality, Motivation = row.Npc.Motivation,
        Relationships = row.Npc.Relationships, Location = row.Npc.Location, Status = row.Npc.Status,
        Visibility = row.Npc.Visibility, Health = row.Health, MaxHealth = row.MaxHealth, Version = row.Revision,
        SheetJson = row.ThreatInstanceJson, UpdatedAt = row.Encounter.UpdatedAt, CreatedAt = row.Encounter.CreatedAt
    }, true, encounterInstance: true);
}
