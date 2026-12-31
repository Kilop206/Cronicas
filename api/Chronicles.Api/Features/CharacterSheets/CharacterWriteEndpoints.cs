using Chronicles.Application.CharacterSheets;

namespace Chronicles.Api;

public static partial class CharacterEndpoints
{
    public sealed record PersonalCharacterInput(CharacterInput Character, Guid? SystemId);

    private static void MapCharacterWrites(RouteGroupBuilder api)
    {
        api.MapGet("/campaigns/{campaignId:guid}/character-creation", async Task<IResult> (Guid campaignId, HttpContext http, GuideAgent guide) =>
        {
            if (UserId(http) is not { } actor) return Results.Unauthorized();
            var mode = await guide.Mode(campaignId, actor, http.RequestAborted);
            return mode is null ? Results.NotFound() : Results.Ok(mode);
        });
        api.MapGet("/characters/ordem/options", async Task<IResult> (Guid? campaignId, Guid systemId, string? personal, HttpContext http, GuideAgent guide) =>
        {
            if (UserId(http) is not { } actor) return Results.Unauthorized();
            try
            {
                var options = await guide.Options(actor, campaignId, systemId, http.RequestAborted,
                    personal?.Split(',', StringSplitOptions.RemoveEmptyEntries));
                return options is null ? Results.NotFound() : Results.Ok(options);
            }
            catch (ArgumentException error) { return Results.ValidationProblem(new Dictionary<string,string[]> { ["personal"] = [error.Message] }); }
        });
        api.MapPost("/characters/ordem/preview", async Task<IResult> (GuideRequest input, HttpContext http, GuideAgent guide) =>
        {
            if (UserId(http) is not { } actor) return Results.Unauthorized();
            var result = await guide.Execute(actor, input, false, http.RequestAborted);
            return result.Preview is null ? CharacterWriteHttpResult.Error(result.Result!)! : Results.Ok(result.Preview);
        });
        api.MapPost("/characters/ordem", async Task<IResult> (GuideRequest input, HttpContext http, GuideAgent guide) =>
        {
            if (UserId(http) is not { } actor) return Results.Unauthorized();
            var result = await guide.Execute(actor, input, true, http.RequestAborted);
            return CharacterWriteHttpResult.Legacy(result.Result!, actor, created: true);
        }).RequireRateLimiting("account");

        api.MapPost("/characters", async Task<IResult> (PersonalCharacterInput input, HttpContext http, CreateCharacter command) =>
        {
            if (UserId(http) is not { } actor) return Results.Unauthorized();
            return CharacterWriteHttpResult.Legacy(await command.Execute(null, actor, input.Character, http.RequestAborted, input.SystemId), actor, created: true);
        }).RequireRateLimiting("account").Produces<CharacterDocument>(201).Produces(401).ProducesValidationProblem();

        api.MapPost("/campaigns/{campaignId:guid}/characters", async Task<IResult> (Guid campaignId,
            CharacterInput input, HttpContext http, CreateCharacter command) =>
        {
            if (UserId(http) is not { } actor) return Results.Unauthorized();
            var response = await command.Execute(campaignId, actor, input, http.RequestAborted);
            return CharacterWriteHttpResult.Legacy(response, actor, created: true);
        }).Produces<CharacterDocument>(201).Produces(401).Produces(403).Produces(404).ProducesValidationProblem();

        api.MapPut("/characters/{id:guid}", async Task<IResult> (Guid id, CharacterInput input, HttpContext http, SaveCharacter command) =>
        {
            if (UserId(http) is not { } actor) return Results.Unauthorized();
            var response = await command.Execute(id, actor, input, ct: http.RequestAborted);
            return CharacterWriteHttpResult.Legacy(response, actor);
        }).Produces<CharacterDocument>().Produces(401).Produces(403).Produces(404).Produces(409).ProducesValidationProblem();
    }
}

internal static class CharacterWriteHttpResult
{
    internal static IResult? Error(CharacterWriteResponse response) => response.Failure switch
    {
        CharacterWriteFailure.NotFound => Results.NotFound(),
        CharacterWriteFailure.Forbidden => Results.Problem(response.Message, statusCode: 403),
        CharacterWriteFailure.Conflict => Results.Conflict(new { message = response.Message }),
        CharacterWriteFailure.Invalid => Results.ValidationProblem(response.Errors ?? new() { ["character"] = [response.Message ?? "Ficha inválida."] }),
        _ => null
    };

    internal static IResult Legacy(CharacterWriteResponse response, Guid actor, bool created = false)
    {
        if (Error(response) is { } error) return error;
        var document = CharacterSheetProjection.Document(response.Character!, actor);
        return created ? Results.Created($"/api/characters/{document.Id}", document) : Results.Ok(document);
    }
}
