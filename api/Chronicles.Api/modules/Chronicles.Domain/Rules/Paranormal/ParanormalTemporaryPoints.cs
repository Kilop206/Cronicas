namespace Chronicles.Domain;

// Livro de Regras 1.3, p. 36. The table selects the duration when recording the current total.
public static class ParanormalTemporaryPoints
{
    private const string Prefix = "op_temp_";
    private static readonly string[] Resources = ["health", "mana", "sanity"];
    public static bool Reserved(string key) => key.StartsWith(Prefix, StringComparison.Ordinal);

    public static void EndScene(RuleState state)
    {
        foreach (var resource in Resources)
            if (state.Get(Prefix + resource + "_manual") == 0) state.Set(Prefix + resource, 0);
    }

    public static string Record(RuleState state, RuleCommand command)
    {
        RuleState.Require(Resources.Contains(command.Option) && command.Amount is >= 0 and <= 9999,
            "Confira o recurso e os pontos temporários.");
        var key = Prefix + command.Option;
        var amount = command.Amount;
        if (command.Action == "temporary-adjust")
        {
            var balance = state.Get(key);
            RuleState.Require(balance > 0 && amount > 0, "Confira o saldo temporário antes do ajuste.");
            var remainder = Math.Max(0, amount - balance);
            switch (command.Option)
            {
                case "health": state.Health = Math.Max(0, state.Health - remainder); break;
                case "mana": state.Mana = Math.Max(0, state.Mana - remainder); break;
                case "sanity": state.Sanity = Math.Max(0, state.Sanity - remainder); break;
            }
            amount = Math.Max(0, balance - amount);
        }
        else state.Set(key + "_manual", command.Action == "temporary-manual" ? 1 : 0);
        state.Set(key, amount);
        if (amount == 0) state.Set(key + "_manual", 0);
        return $"Saldo temporário atualizado para {amount}.";
    }

    public static void SpendEffort(RuleState state, int cost)
    {
        var available = state.Get(Prefix + "mana");
        RuleState.Require(cost > 0 && state.Mana + available >= cost, "PE insuficientes ou custo inválido.");
        if (available > 0) Record(state, new("temporary-adjust", cost, "mana"));
        else state.SpendMana(cost);
    }
}
