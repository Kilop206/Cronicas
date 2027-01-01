using System.Security.Claims;
using System.Text.Json;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Chronicles.Api;

public static partial class EncounterEndpoints
{
    public static void MapEncounterEndpoints(this RouteGroupBuilder api)
    {
        MapThreatInstances(api);
        api.MapGet("/campaigns/{campaignId:guid}/encounters", async Task<IResult> (Guid campaignId, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var role = await Role(db, campaignId, userId); if (role is null) return Results.NotFound();
            var query = db.Encounters.AsNoTracking().Where(x => x.CampaignId == campaignId);
            if (!Master(role)) query = query.Where(x => x.Status != "planning");
            var encounters = await query.OrderByDescending(x => x.UpdatedAt).Take(50).ToListAsync();
            return Results.Ok(encounters.Select(x => new { x.Id, x.CampaignId, x.Title, x.Status, x.Round, x.TurnIndex, x.UpdatedAt }));
        });

        api.MapPost("/campaigns/{campaignId:guid}/encounters", async Task<IResult> (Guid campaignId, CreateEncounterInput input, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var role = await Role(db, campaignId, userId); if (role is null) return Results.NotFound();
            if (!Master(role)) return Results.Problem("Apenas mestres podem criar encontros.", statusCode: 403);
            if (input.Title?.Trim().Length is not (>= 2 and <= 160)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["title"] = ["Título deve ter entre 2 e 160 caracteres."] });
            var encounter = new Encounter { CampaignId = campaignId, Title = input.Title.Trim() };
            db.Encounters.Add(encounter); await db.SaveChangesAsync();
            return Results.Created($"/api/encounters/{encounter.Id}", View(encounter));
        });

        api.MapPost("/encounters/{id:guid}/copies", async Task<IResult> (Guid id, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not {} actor) return Results.Unauthorized();
            var ct = http.RequestAborted;
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            var original = await Load(db, id, true);
            if (original == null) return Results.NotFound();
            var membership = await db.CampaignMemberships.FromSqlInterpolated(
                $"SELECT * FROM campaign_memberships WHERE \"CampaignId\" = {original.CampaignId} AND \"UserId\" = {actor} FOR SHARE")
                .SingleOrDefaultAsync(ct);
            if (membership == null || !Master(membership.Role)) return Results.NotFound();

            // A planning copy owns independent threat state. Shared sheets remain references.
            var title = original.Title;
            if (title.Length > 150) title = title[..(char.IsHighSurrogate(title[149]) ? 149 : 150)];
            var copy = new Encounter { CampaignId = original.CampaignId, Title = title + " (cópia)" };
            foreach (var row in SharedParticipants(original))
            {
                if (row.Character?.CampaignId != copy.CampaignId && row.Npc?.CampaignId != copy.CampaignId) continue;
                copy.Participants.Add(new()
                {
                    Character = row.Character, Npc = row.Npc, CharacterId = row.CharacterId, NpcId = row.NpcId,
                    Initiative = row.Initiative, Health = row.Health, MaxHealth = row.MaxHealth, Conditions = row.Conditions,
                    ThreatInstanceJson = row.ThreatInstanceJson, Revision = row.ThreatInstanceJson == null ? 0 : 1
                });
            }
            db.Encounters.Add(copy);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return Results.Created($"/api/encounters/{copy.Id}", View(copy));
        }).RequireRateLimiting("account");

        api.MapGet("/encounters/{id:guid}", async Task<IResult> (Guid id, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var encounter = await Load(db, id, true); if (encounter is null) return Results.NotFound();
            var role = await Role(db, encounter.CampaignId, userId);
            if (role is null || encounter.Status == "planning" && !Master(role)) return Results.NotFound();
            return Results.Ok(View(encounter));
        });

        api.MapPatch("/encounters/{id:guid}/status", async Task<IResult> (Guid id, StatusInput input, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            if (input.Status is not ("planning" or "active" or "completed")) return Results.ValidationProblem(new Dictionary<string, string[]> { ["status"] = ["Status inválido."] });
            var ct = http.RequestAborted;
            var campaignId = await db.Encounters.Where(x => x.Id == id).Select(x => (Guid?)x.CampaignId).SingleOrDefaultAsync(ct);
            if (campaignId is null) return Results.NotFound();
            var role = await Role(db, campaignId.Value, userId); if (role is null) return Results.NotFound();
            if (!Master(role)) return Results.Problem("Apenas mestres controlam encontros.", statusCode: 403);
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            await db.Campaigns.FromSqlInterpolated($"SELECT * FROM campaigns WHERE \"Id\" = {campaignId.Value} FOR UPDATE").AsNoTracking().ToListAsync(ct);
            var encounter = await Load(db, id); if (encounter is null) return Results.NotFound();
            if (input.Status == "active" && await db.Encounters.AnyAsync(x => x.CampaignId == encounter.CampaignId && x.Id != id && x.Status == "active"))
                return Results.Conflict(new { message = "Já existe um encontro ativo nesta campanha." });
            encounter.Status = input.Status; encounter.UpdatedAt = DateTime.UtcNow;
            if (input.Status == "active" && encounter.Round < 1) encounter.Round = 1;
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return Results.NoContent();
        });

        api.MapPost("/encounters/{id:guid}/participants", async Task<IResult> (Guid id, AddParticipantInput input, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var encounter = await Load(db, id); if (encounter is null) return Results.NotFound();
            var role = await Role(db, encounter.CampaignId, userId); if (role is null) return Results.NotFound();
            if (!Master(role)) return Results.Problem("Apenas mestres alteram participantes.", statusCode: 403);
            if (encounter.Status == "completed") return Results.Conflict(new { message = "Encontro concluído." });
            if (input.Initiative is < -999 or > 999) return Results.ValidationProblem(new Dictionary<string, string[]> { ["initiative"] = ["Iniciativa fora do limite."] });
            if ((input.CharacterId is null) == (input.NpcId is null))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["actor"] = ["Selecione um personagem ou NPC."] });
            await using var characterLease = input.CharacterId is null ? null : await db.Database.BeginTransactionAsync(http.RequestAborted);
            Character? character = input.CharacterId is { } characterId
                ? (await db.Characters.FromSqlInterpolated($"""
                    SELECT * FROM characters WHERE "Id" = {characterId} AND "CampaignId" = {encounter.CampaignId}
                    AND "ArchivedAt" IS NULL AND NOT "PrivateInCampaign" FOR SHARE
                    """).AsNoTracking().ToListAsync(http.RequestAborted)).SingleOrDefault() : null;
            Npc? npc = input.NpcId is { } npcId
                ? await db.Npcs.AsNoTracking().SingleOrDefaultAsync(x => x.Id == npcId && x.CampaignId == encounter.CampaignId) : null;
            if (character is null && npc is null) return Results.ValidationProblem(new Dictionary<string, string[]> { ["actor"] = ["Participante indisponível."] });
            var threat = ParanormalThreatSchema.Read(npc?.SheetJson);
            ThreatHorde? horde = null;
            if (input.HordeCount is { } count)
            {
                if (threat is null || !await ParanormalCampaignRuleEndpoints.OptionEnabled(db, encounter.CampaignId, "guia-ameacas", http.RequestAborted))
                    return Results.ValidationProblem(new Dictionary<string, string[]> { ["hordeCount"] = ["Selecione uma ameaça de Ordem com o Guia habilitado na campanha."] });
                horde = new(npc!.MaxHealth, threat.Challenge, count);
                if (!ParanormalHorde.Valid(horde))
                    return Results.ValidationProblem(new Dictionary<string, string[]> { ["hordeCount"] = ["Informe ao menos dois integrantes, VD individual positivo e totais de até 9.999 PV e VD."] });
            }
            if (threat is null && await db.EncounterParticipants.AnyAsync(x => x.EncounterId == id &&
                (input.CharacterId != null && x.CharacterId == input.CharacterId || input.NpcId != null && x.NpcId == input.NpcId)))
                return Results.Conflict(new { message = "Participante já está neste encontro." });
            var participant = new EncounterParticipant { EncounterId = id, CharacterId = character?.Id, NpcId = npc?.Id,
                Initiative = input.Initiative, Health = character?.Health ?? npc!.Health, MaxHealth = character?.MaxHealth ?? npc!.MaxHealth };
            if (threat is not null)
            {
                var instance = threat with { State = [], SensoryContext = new(), PresenceTargets = [], ManeuverLog = [], EnigmaSolved = false, SoloBoss = null,
                    Horde = horde, Development = null, Challenge = horde is null ? threat.Challenge : horde.IndividualVd * horde.InitialCount,
                    Effort = threat.MaxEffort, Abilities = threat.Abilities.Select(ability => ability with { RemainingUses = ability.MaximumUses }).ToArray() };
                participant.MaxHealth = horde is null ? npc!.MaxHealth : horde.IndividualHealth * horde.InitialCount;
                participant.Health = participant.MaxHealth;
                participant.ThreatInstanceJson = JsonSerializer.Serialize(instance);
                participant.Revision = 1;
                participant.Conditions = NpcEndpoints.ConditionText(instance, participant.Health, participant.MaxHealth);
            }
            if(character is not null && await CharacterEncounterConditions.Definition(db,encounter.CampaignId,character.Id) is {} definition)
            {try{participant.Conditions=CharacterEncounterConditions.Project(character,definition,participant.Conditions);}catch(ArgumentException error){return Results.ValidationProblem(new Dictionary<string,string[]>{["conditions"]=[error.Message]});}}
            db.EncounterParticipants.Add(participant); encounter.UpdatedAt = DateTime.UtcNow;
            try { await db.SaveChangesAsync(); }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
            { return Results.Conflict(new { message = "Participante já está neste encontro." }); }
            if (characterLease is not null) await characterLease.CommitAsync(http.RequestAborted);
            return Results.Created($"/api/encounters/{id}", ParticipantView(participant, character, npc));
        });

        api.MapPatch("/encounter-participants/{id:guid}", async Task<IResult> (Guid id, ParticipantInput input, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var participant = await db.EncounterParticipants.Include(x => x.Encounter).Include(x => x.Character).Include(x => x.Npc)
                .SingleOrDefaultAsync(x => x.Id == id && (x.Character == null || !x.Character.PrivateInCampaign));
            if (participant is null) return Results.NotFound();
            var role = await Role(db, participant.Encounter.CampaignId, userId); if (role is null) return Results.NotFound();
            if (!Master(role)) return Results.Problem("Apenas mestres alteram participantes.", statusCode: 403);
            if (participant.Encounter.Status == "completed") return Results.Conflict(new { message = "Encontro concluído." });
            if (participant.ThreatInstanceJson is not null && input.ExpectedRevision != participant.Revision)
                return Results.Conflict(new { message = "A instância mudou. Atualize o encontro." });
            if (input.MaxHealth is < 1 or > 9999 || input.Health < 0 || input.Health > input.MaxHealth || input.Initiative is < -999 or > 999 || input.Conditions is null || input.Conditions.Length > 1000)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["participant"] = ["Verifique vida, iniciativa e condições."] });
            var instance = ParanormalThreatSchema.Read(participant.ThreatInstanceJson);
            if (instance?.Horde is { } horde && input.MaxHealth != horde.IndividualHealth * horde.InitialCount)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["maxHealth"] = ["O máximo da horda é definido pelos PV individuais e pela quantidade inicial."] });
            if(participant.Npc?.SheetJson is not null && input.Conditions.Trim()!=participant.Conditions.Trim())return Results.ValidationProblem(new Dictionary<string,string[]>{["conditions"]=["Altere as condições na ficha da ameaça para aplicar suas regras e imunidades."]});
            participant.Health = input.Health; participant.MaxHealth = input.MaxHealth; participant.Initiative = input.Initiative; participant.Conditions = input.Conditions.Trim();
            if (participant.Character is { } character)
            {
                if (character.Health != input.Health || character.MaxHealth != input.MaxHealth) CharacterHistory.Capture(db, character, userId);
                character.Health = input.Health; character.MaxHealth = input.MaxHealth; character.UpdatedAt = DateTime.UtcNow;
                if(await CharacterEncounterConditions.Definition(db,participant.Encounter.CampaignId,character.Id) is {} definition)
                {try{participant.Conditions=CharacterEncounterConditions.Project(character,definition,participant.Conditions);}catch(ArgumentException error){return Results.ValidationProblem(new Dictionary<string,string[]>{["conditions"]=[error.Message]});}}
            }
            else if (instance is not null)
            {
                var state = new Dictionary<string, int>(instance.State);
                if (state.TryGetValue("cura_impedida", out var blocked))
                {
                    var nextBlocked = Math.Min(blocked, participant.MaxHealth - participant.Health);
                    if (nextBlocked == 0) state.Remove("cura_impedida"); else state["cura_impedida"] = nextBlocked;
                }
                participant.ThreatInstanceJson = JsonSerializer.Serialize(instance with { State = state });
                participant.Conditions = NpcEndpoints.ConditionText(instance, participant.Health, participant.MaxHealth);
                participant.Revision++;
            }
            else if (participant.Npc is { } npc && (npc.Health != input.Health || npc.MaxHealth != input.MaxHealth))
            {
                NpcEndpoints.Capture(npc,userId);
                var previousHealth=npc.Health;
                npc.Health = input.Health; npc.MaxHealth = input.MaxHealth; npc.Version++; npc.UpdatedAt = DateTime.UtcNow;
                NpcEndpoints.AdjustHealingLedger(npc,previousHealth);
                await NpcEndpoints.SyncNpcParticipants(db,npc);
            }
            participant.Encounter.UpdatedAt = DateTime.UtcNow;
            try { await db.SaveChangesAsync(); }
            catch (DbUpdateConcurrencyException) { return Results.Conflict(new { message = "Os recursos mudaram. Atualize o encontro." }); }
            return Results.Ok(ParticipantView(participant, participant.Character, participant.Npc));
        });

        api.MapDelete("/encounter-participants/{id:guid}", async Task<IResult> (Guid id, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var participant = await db.EncounterParticipants.Include(x => x.Encounter)
                .SingleOrDefaultAsync(x => x.Id == id && (x.Character == null || !x.Character.PrivateInCampaign));
            if (participant is null) return Results.NotFound();
            var role = await Role(db, participant.Encounter.CampaignId, userId); if (role is null) return Results.NotFound();
            if (!Master(role)) return Results.Problem("Apenas mestres alteram participantes.", statusCode: 403);
            db.EncounterParticipants.Remove(participant); participant.Encounter.TurnIndex = 0; participant.Encounter.UpdatedAt = DateTime.UtcNow;
            await db.SaveChangesAsync(); return Results.NoContent();
        });

        api.MapPost("/encounters/{id:guid}/advance", async Task<IResult> (Guid id, int? round, int? turn, bool? previous, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            await using var transaction = await db.Database.BeginTransactionAsync(http.RequestAborted);
            await db.Database.ExecuteSqlInterpolatedAsync($"SELECT pg_advisory_xact_lock(hashtext({id.ToString()}))", http.RequestAborted);
            var encounter = await Load(db, id, true); if (encounter is null) return Results.NotFound();
            var role = await Role(db, encounter.CampaignId, userId); if (role is null) return Results.NotFound();
            if (!Master(role)) return Results.Problem("Apenas mestres controlam turnos.", statusCode: 403);
            var participants = SharedParticipants(encounter).Count();
            if (encounter.Status != "active" || participants == 0) return Results.Conflict(new { message = "Ative o encontro e adicione participantes." });
            var turnIndex = VisibleTurn(encounter, participants);
            if (round.HasValue && round != encounter.Round || turn.HasValue && turn != turnIndex)
                return Results.Conflict(new { message = "O turno já mudou. Atualize o encontro antes de mudar de turno." });
            if (previous == true && (!round.HasValue || !turn.HasValue))
                return Results.BadRequest(new { message = "Informe a rodada e o turno atuais." });
            if (previous == true && encounter.Round <= 1 && turnIndex == 0)
                return Results.Conflict(new { message = "O encontro já está no primeiro turno." });
            encounter.TurnIndex = turnIndex + (previous == true ? -1 : 1);
            if (encounter.TurnIndex < 0) { encounter.TurnIndex = participants - 1; encounter.Round--; }
            if (encounter.TurnIndex >= participants) { encounter.TurnIndex = 0; encounter.Round++; }
            encounter.UpdatedAt = DateTime.UtcNow;
            await db.SaveChangesAsync(http.RequestAborted); await transaction.CommitAsync(http.RequestAborted);
            return Results.Ok(View(encounter));
        });

        api.MapDelete("/encounters/{id:guid}", async Task<IResult> (Guid id, HttpContext http, AppDbContext db) =>
        {
            if (UserId(http) is not { } userId) return Results.Unauthorized();
            var encounter = await Load(db, id); if (encounter is null) return Results.NotFound();
            var role = await Role(db, encounter.CampaignId, userId); if (role is null) return Results.NotFound();
            if (!Master(role)) return Results.Problem("Apenas mestres excluem encontros.", statusCode: 403);
            db.Encounters.Remove(encounter); await db.SaveChangesAsync(); return Results.NoContent();
        });
    }

    private static Guid? UserId(HttpContext http) => Guid.TryParse(http.User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;
    private static Task<string?> Role(AppDbContext db, Guid campaignId, Guid userId) => db.CampaignMemberships.AsNoTracking().Where(x => x.CampaignId == campaignId && x.UserId == userId).Select(x => x.Role).SingleOrDefaultAsync();
    private static bool Master(string role) => role is "owner" or "gm" or "co-gm";
    private static Task<Encounter?> Load(AppDbContext db, Guid id, bool participants = false) => participants
        ? db.Encounters.Include(x => x.Participants).ThenInclude(x => x.Character)
            .Include(x => x.Participants).ThenInclude(x => x.Npc).SingleOrDefaultAsync(x => x.Id == id)
        : db.Encounters.SingleOrDefaultAsync(x => x.Id == id);
    private static object View(Encounter x)
    {
        var participants = SharedParticipants(x).OrderByDescending(p => p.Initiative).ThenBy(p => p.Id)
            .Select(p => ParticipantView(p, p.Character, p.Npc)).ToList();
        return new { x.Id, x.CampaignId, x.Title, x.Status, x.Round, TurnIndex = VisibleTurn(x, participants.Count), x.CreatedAt, x.UpdatedAt, participants };
    }
    private static IEnumerable<EncounterParticipant> SharedParticipants(Encounter encounter) =>
        encounter.Participants.Where(participant => participant.Character?.PrivateInCampaign != true);
    private static int VisibleTurn(Encounter encounter, int count) => count == 0 ? 0 : Math.Min(encounter.TurnIndex, count - 1);
    private static object ParticipantView(EncounterParticipant row, Character? character, Npc? npc) => new
    {
        row.Id, row.CharacterId, row.NpcId, name = character?.Name ?? npc!.Name,
        row.Initiative, row.Health, row.MaxHealth, row.Conditions, row.Revision,
        npcSheet = row.ThreatInstanceJson is not null || npc?.SheetJson is not null,
        threatInstance = row.ThreatInstanceJson is not null
    };
    public sealed record CreateEncounterInput(string Title);
    public sealed record StatusInput(string Status);
    public sealed record AddParticipantInput(Guid? CharacterId, Guid? NpcId, int Initiative, int? HordeCount = null);
    public sealed record ParticipantInput(int Initiative, int Health, int MaxHealth, string Conditions, int? ExpectedRevision = null);
}
