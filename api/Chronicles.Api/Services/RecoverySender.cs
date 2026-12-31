using System.Net;
using System.Net.Mail;
using System.Threading.Channels;

namespace Chronicles.Api.Services;

public sealed class RecoverySender(IConfiguration configuration, IHttpClientFactory clients)
{
    private string? ApiKey => configuration["BREVO_API_KEY"]?.Trim();
    private string? Sender => configuration["SMTP_FROM"]?.Trim();
    public bool IsConfigured => MailAddress.TryCreate(Sender, out _) &&
        (!string.IsNullOrWhiteSpace(ApiKey) || !string.IsNullOrWhiteSpace(configuration["SMTP_HOST"]));

    public async Task SendResetCodeAsync(string destination, string code)
    {
        if (!IsConfigured) throw new InvalidOperationException("Remetente indisponível.");
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(12));
        if (!string.IsNullOrWhiteSpace(ApiKey))
        {
            var sender = new MailAddress(Sender!);
            var body = RecoveryEmail.Body(code);
            using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.brevo.com/v3/smtp/email");
            request.Headers.Add("api-key", ApiKey);
            request.Content = JsonContent.Create(new
            {
                sender = new { name = sender.DisplayName.Length > 0 ? sender.DisplayName : "Crônicas", email = sender.Address },
                to = new[] { new { email = destination } }, subject = RecoveryEmail.Subject,
                textContent = body.Text, htmlContent = body.Html
            });
            using var client = clients.CreateClient(nameof(RecoverySender));
            using var response = await client.SendAsync(request, timeout.Token);
            response.EnsureSuccessStatusCode();
            return;
        }

        using var message = RecoveryEmail.Create(Sender!, destination, code);
        using var smtp = new SmtpClient(configuration["SMTP_HOST"]!, configuration.GetValue("SMTP_PORT", 587))
        {
            EnableSsl = configuration.GetValue("SMTP_TLS", true),
            DeliveryMethod = SmtpDeliveryMethod.Network
        };
        var username = configuration["SMTP_USERNAME"];
        if (!string.IsNullOrWhiteSpace(username))
            smtp.Credentials = new NetworkCredential(username, configuration["SMTP_PASSWORD"]);
        await smtp.SendMailAsync(message, timeout.Token);
    }
}

// Queue only the submitted address. Account lookup and delivery happen after the generic HTTP response.
public sealed class RecoveryQueue(IServiceScopeFactory scopes, ILogger<RecoveryQueue> logger) : BackgroundService
{
    private readonly Channel<string> requests = Channel.CreateBounded<string>(32);
    public bool TryEnqueue(string email) => requests.Writer.TryWrite(email);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await foreach (var email in requests.Reader.ReadAllAsync(stoppingToken))
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                await scope.ServiceProvider.GetRequiredService<PasswordRecoveryService>().RequestAsync(email);
            }
            catch (Exception error)
            {
                logger.LogError("Erro no processamento da recuperação de senha ({ErrorType}).", error.GetType().Name);
            }
        }
    }
}
