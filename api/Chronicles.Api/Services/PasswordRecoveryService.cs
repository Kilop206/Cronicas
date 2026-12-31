using System.Net;
using System.Net.Mail;
using System.Net.Mime;
using System.Security.Cryptography;
using System.Text;
using Chronicles.Api.Data;
using Chronicles.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Chronicles.Api.Services;

public static class RecoveryEmail
{
    public const string Subject = "Seu código de recuperação — Crônicas";

    public static (string Text, string Html) Body(string code)
    {
        var text = $"Crônicas\n\nSeu código de recuperação é {code}. Ele expira em 15 minutos e pode ser usado uma vez.\n\nVolte à tela de recuperação do Crônicas e informe o código. Nunca compartilhe este código. Se você não solicitou a troca de senha, ignore esta mensagem.";
        var html = $"""
            <!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head>
            <body style="margin:0;background:#101419;color:#eeeae0;font-family:Arial,sans-serif">
            <table role="presentation" style="width:100%;border-collapse:collapse"><tr><td style="padding:32px 20px">
            <h1 style="color:#d5bd91;font-family:Georgia,serif">Crônicas</h1><h2>Recuperação de acesso</h2>
            <p>Seu código de recuperação é:</p><p style="font-size:24px;letter-spacing:2px;color:#d5bd91;overflow-wrap:anywhere">{WebUtility.HtmlEncode(code)}</p>
            <p>Ele expira em 15 minutos e pode ser usado uma vez.</p><p>Volte à tela de recuperação do Crônicas e informe o código. Nunca compartilhe este código.</p>
            <p>Se você não solicitou a troca de senha, ignore esta mensagem.</p></td></tr></table></body></html>
            """;
        return (text, html);
    }

    public static MailMessage Create(string sender, string destination, string code)
    {
        var message = new MailMessage(new MailAddress(sender), new MailAddress(destination)) { Subject = Subject, SubjectEncoding = Encoding.UTF8 };
        var (text, html) = Body(code);
        message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(text, Encoding.UTF8, MediaTypeNames.Text.Plain));
        message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(html, Encoding.UTF8, MediaTypeNames.Text.Html));
        return message;
    }
}

public sealed class PasswordRecoveryService(
    AppDbContext db, IPasswordHasher<User> hasher, RecoverySender emailSender, ILogger<PasswordRecoveryService> logger, RoomAccessService rooms)
{
    // The user row is also locked by SessionService when issuing a session.
    private Task<User?> LockUser(string email) => db.Users
        .FromSqlInterpolated($"SELECT * FROM users WHERE \"Email\" = {email} AND \"ClosedAt\" IS NULL FOR UPDATE")
        .SingleOrDefaultAsync();

    public async Task RequestAsync(string email)
    {
        await using var transaction = await db.Database.BeginTransactionAsync();
        var user = await LockUser(email);
        if (user is null) return;
        var since = DateTime.UtcNow.AddMinutes(-2);
        if (await db.PasswordResetCodes.AnyAsync(x => x.UserId == user.Id && x.CreatedAt > since &&
            x.UsedAt == null && x.ExpiresAt != DateTime.MaxValue)) return;
        var code = Convert.ToHexString(RandomNumberGenerator.GetBytes(10));
        var reset = new PasswordResetCode
        {
            UserId = user.Id,
            CodeHash = Hash(code),
            ExpiresAt = DateTime.UtcNow.AddMinutes(15)
        };
        db.PasswordResetCodes.Add(reset);
        await db.SaveChangesAsync();
        await transaction.CommitAsync();
        try
        {
            await emailSender.SendResetCodeAsync(user.Email, code);
        }
        catch (Exception exception)
        {
            logger.LogError("Falha no envio de recuperação de senha ({ErrorType}, {Status}).",
                exception.GetType().Name, (exception as HttpRequestException)?.StatusCode);
            db.PasswordResetCodes.Remove(reset);
            await db.SaveChangesAsync();
        }
    }

    // PostgreSQL infinity distinguishes a revocable backup code from a short-lived email code.
    public async Task<string?> IssueBackupAsync(Guid id, string password)
    {
        await using var transaction = await db.Database.BeginTransactionAsync();
        var user = await db.Users.FromSqlInterpolated($"SELECT * FROM users WHERE \"Id\" = {id} AND \"ClosedAt\" IS NULL FOR UPDATE")
            .SingleOrDefaultAsync();
        if (user is null || hasher.VerifyHashedPassword(user, user.PasswordHash, password) == PasswordVerificationResult.Failed)
            return null;
        await db.PasswordResetCodes.Where(x => x.UserId == id && x.ExpiresAt == DateTime.MaxValue && x.UsedAt == null)
            .ExecuteUpdateAsync(setters => setters.SetProperty(x => x.UsedAt, DateTime.UtcNow));
        var code = Convert.ToHexString(RandomNumberGenerator.GetBytes(16));
        db.PasswordResetCodes.Add(new() { UserId = id, CodeHash = Hash(code), ExpiresAt = DateTime.MaxValue });
        await db.SaveChangesAsync();
        await transaction.CommitAsync();
        return code;
    }

    public async Task<bool> CompleteAsync(string email, string code, string password)
    {
        var hash = Hash(code.ToUpperInvariant());
        await using var transaction = await db.Database.BeginTransactionAsync();
        var user = await LockUser(email);
        if (user is null) return false;
        var changed = await db.PasswordResetCodes
            .Where(x => x.UserId == user.Id && x.CodeHash == hash && x.UsedAt == null && x.ExpiresAt > DateTime.UtcNow)
            .ExecuteUpdateAsync(setters => setters.SetProperty(x => x.UsedAt, DateTime.UtcNow));
        if (changed != 1) return false;
        // A successful reset also invalidates any other outstanding code for this account.
        await db.PasswordResetCodes.Where(x => x.UserId == user.Id && x.UsedAt == null)
            .ExecuteUpdateAsync(setters => setters.SetProperty(x => x.UsedAt, DateTime.UtcNow));
        user.PasswordHash = hasher.HashPassword(user, password);
        await db.UserSessions.Where(x => x.UserId == user.Id && x.RevokedAt == null)
            .ExecuteUpdateAsync(setters => setters.SetProperty(x => x.RevokedAt, DateTime.UtcNow));
        await db.SaveChangesAsync();
        await transaction.CommitAsync();
        await rooms.RevokeUser(user.Id);
        return true;
    }

    private static string Hash(string code) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(code)));
}
