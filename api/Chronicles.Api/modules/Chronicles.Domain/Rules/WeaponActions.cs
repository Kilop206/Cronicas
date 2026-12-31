using System.Text.Json;
using System.Text.RegularExpressions;

namespace Chronicles.Domain;

public static partial class WeaponActions
{
    public const string FieldKey = "ataques_regras";
    [GeneratedRegex(@"\{([a-z][a-z0-9_]{0,39})\}", RegexOptions.CultureInvariant)] private static partial Regex Reference();
    private static JsonElement[] Rows(RuleState s) => s.Fields.TryGetValue(FieldKey, out var rows) && rows.ValueKind == JsonValueKind.Array ? rows.EnumerateArray().ToArray() : [];
    private static string Text(JsonElement row, string key, string fallback = "") => row.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(value.GetString()) ? value.GetString()! : fallback;
    private static int Number(JsonElement row, string key, int fallback = 0) => row.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var number) ? number : fallback;
    private static bool Flag(JsonElement row, string key) => row.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.True;
    public static RuleAction? Describe(SystemDefinition system, RuleState s, RuleChoice[]? equipped = null)
    {
        if (!system.Fields.Any(field => field.Key == FieldKey)) return null;
        var choices = Rows(s).Select((row, i) => new RuleChoice(i.ToString(), Text(row, "nome"))).Where(choice => choice.Label.Length > 0).ToArray();
        if (system.TemplateId == "ordem_paranormal" && equipped is not null) choices = [.. choices, .. equipped];
        if (choices.Length == 0) return null;
        return system.TemplateId == "ordem_paranormal"
            ? new("attack", "Rolar ataque", Options: choices, Hidden: true)
            : new("attack", "Atacar e rolar dano", system.TemplateId == "call_of_cthulhu_7e" ? "Dificuldade: 1 regular, 2 difícil, 5 extrema" : "Defesa do alvo (0: só rolar)", choices);
    }
    public static string Apply(SystemDefinition system, RuleState s, RuleCommand command, ParanormalCampaignRules? campaignRules = null)
    {
        if (system.TemplateId == "ordem_paranormal" && command.Option?.StartsWith("item:", StringComparison.Ordinal) == true)
        {
            var item = s.Inventory?.Equipped?.SingleOrDefault(w => w.Option == command.Option)
                ?? throw new ArgumentException("Arma alterada. Atualize a ficha.");
            var attack = ParanormalWeaponCatalogue.CreateRow(system, s, item.Reference, null, new(item.Modifications), out _);
            return RollParanormal(system, s, command, attack, item.Name, campaignRules);
        }
        var rows = Rows(s);
        RuleState.Require(int.TryParse(command.Option, out var index) && index >= 0 && index < rows.Length, "Ataque não encontrado.");
        var row = rows[index]; var name = Text(row, "nome");
        if (system.TemplateId == "ordem_paranormal") return RollParanormal(system, s, command, row, name, campaignRules);
        RuleState.Require(s.Get("morto") == 0, "Personagens mortos não podem atacar.");
        var ammo = Number(row, "municao", -1);
        RuleState.Require(ammo is >= -1 and <= 9999 && ammo != 0, "Munição esgotada; use −1 para ataques sem limite de munição.");
        var damageFormula = Text(row, "dano", "1"); var extra = Text(row, "dano_extra", "0");
        if (system.TemplateId == "call_of_cthulhu_7e" && Text(row, "tipo", "corpo") == "corpo" && string.IsNullOrWhiteSpace(Text(row, "dano_extra"))) extra = CthulhuRules.DamageBonus(s.N("forca"), s.N("tamanho"));
        DamageFormula.Parse(damageFormula, s); DamageFormula.Parse(extra, s);
        string message;
        if (system.TemplateId == "call_of_cthulhu_7e") message = Cthulhu(s, row, command, name, damageFormula, extra);
        else
        {
            var dnd = system.TemplateId == "dnd_5e";
            if (dnd) Dnd2014Conditions.CanAttack(s);
            var baseKey = Text(row, "base", dnd ? "mod_forca" : "per_luta");
            RuleState.Require(system.Fields.Any(f => f.Key == baseKey && f.Type == "number"), "Escolha a chave de um atributo, modificador ou perícia numérica do sistema.");
            var barbarian = dnd && Dnd2014Damage.Supports(system);
            var brutalDie = barbarian ? Dnd2014BarbarianAttacks.WeaponDie(s, Text(row,"tipo"), damageFormula, command.Weapon) : 0;
            if (barbarian) Dnd2014BarbarianAttacks.Prepare(s,command.Weapon);
            string expression;
            if (!dnd)
            {
                RuleState.Require(!D20Conditions.CannotAct(s), "As condições atuais impedem atacar.");
                RuleState.Require(!D20Conditions.Has(s, "agarrado") || s.Get("arma_leve") == 1, "Agarrado só permite atacar com arma leve. Confirme a arma em Configuração.");
                expression = D20Checks.Expression(system, s, baseKey, attack: true, ranged: baseKey == "per_pontaria");
            }
            else
            {
                var bonus = s.N(baseKey) + Number(row, "bonus");
                if (dnd && Flag(row, "treinado")) bonus += s.N("proficiencia");
                var mode = Dnd2014Conditions.Mode(s, "attack", s.Get("modo_ataque"), advantageSource: barbarian && Dnd2014BarbarianAttacks.Advantage(s,Text(row,"tipo"),baseKey,command.Weapon));
                RuleState.Require(mode is >= -1 and <= 1, "Modo de ataque inválido.");
                expression = (mode == 0 ? "1d20" : mode > 0 ? "2d20kh1" : "2d20kl1") + (bonus < 0 ? bonus.ToString() : "+" + bonus);
            }
            var total = s.Roll(expression); var test = s.Rolls[^1]; var natural = test.Rolls[test.KeptIndexes[0]];
            if(dnd && Dnd2014Damage.Supports(system) && command.Expression=="hostile") Dnd2014Rage.MarkHostile(s);
            var hit = natural == 20 || natural != 1 && (command.Amount == 0 || total >= command.Amount);
            var margin = dnd ? 20 : Number(row, "margem", 20); var multiplier = dnd ? 2 : Number(row, "multiplicador", 2);
            RuleState.Require(margin is >= 2 and <= 20 && multiplier is >= 2 and <= 5, "Margem ou multiplicador de crítico inválidos.");
            var critical = hit && natural >= margin;
            var camouflage = !dnd && s.Get("ignora_camuflagem") == 0 ? D20Conditions.Has(s, "cego") || s.Get("camuflagem_alvo") == 2 ? 5 : s.Get("camuflagem_alvo") == 1 ? 2 : 0 : 0;
            var camouflageMiss = camouflage > 0 && s.Die(10) <= camouflage;
            if (!hit || camouflageMiss) message = $"{name}: {expression} = {total}; {(camouflageMiss ? "falha pela camuflagem" : "errou")}. Munição consumida quando aplicável.";
            else
            {
                var rageBonus=dnd && Dnd2014Damage.Supports(system) && baseKey=="mod_forca" && Text(row,"tipo")=="corpo" ? Dnd2014Rage.Bonus(s) : 0;
                var damage = DamageFormula.Evaluate(damageFormula, s, critical ? multiplier : 1) + DamageFormula.Evaluate(extra, s, critical && dnd ? 2 : 1) + rageBonus;
                var brutalCount = critical && brutalDie > 0 ? Dnd2014BarbarianAttacks.BrutalDice(s) : 0;
                if (brutalCount > 0) damage += s.Pool(brutalCount,brutalDie);
                damage = Math.Max(0,damage);
                message = $"{name}: {expression} = {total}{(critical ? " · crítico" : "")}; dano {damage}{(rageBonus>0?$" (inclui +{rageBonus} de Fúria)":"")}{(brutalCount>0?$" · Crítico Brutal +{brutalCount}d{brutalDie}":"")}. " + (command.Amount == 0 ? "Defesa não informada; confirme o acerto antes de aplicar." : "Aplique ao alvo após resistências e imunidades.");
            }
            if (barbarian && s.Get("descuidado_exposto")>0) message += " Ataques contra você têm vantagem até o início do seu próximo turno.";
        }
        if (ammo > 0)
        {
            var values = rows.Select(r => r.EnumerateObject().ToDictionary(p => p.Name, p => p.Value.Clone())).ToArray();
            values[index]["municao"] = JsonSerializer.SerializeToElement(ammo - 1);
            s.Fields[FieldKey] = JsonSerializer.SerializeToElement(values);
        }
        return message;
    }

    internal static string SetAmmunition(RuleState state, RuleCommand command)
    {
        var rows = Rows(state);
        RuleState.Require(int.TryParse(command.Option, out var index) && index >= 0 && index < rows.Length &&
            Text(rows[index], "base") == "per_pontaria" && Text(rows[index], "nome").Length > 0,
            "Selecione um ataque de Pontaria.");
        RuleState.Require(command.Amount is >= 0 and <= 9999, "Informe o saldo de munição.");
        var previous = Number(rows[index], "municao", -1);
        var values = rows.Select(r => r.EnumerateObject().ToDictionary(p => p.Name, p => p.Value.Clone())).ToArray();
        values[index]["municao"] = JsonSerializer.SerializeToElement(command.Amount);
        state.Fields[FieldKey] = JsonSerializer.SerializeToElement(values);
        return $"{Text(rows[index], "nome")} · munição de {(previous < 0 ? "sem contagem" : previous.ToString())} para {command.Amount}.";
    }

    private static string RollParanormal(SystemDefinition system, RuleState state, RuleCommand command, JsonElement row, string name, ParanormalCampaignRules? campaignRules)
    {
        RuleState.Require(command.DamageSteps == 0 || command.Action != "attack" && campaignRules?.Has(EstudosDamageSteps.Option) == true,
            "Habilite Passos de Dano na campanha e use uma rolagem de dano ou crítico.");
        if (command.Action == "attack")
        {
            var key = Text(row, "base", "per_luta");
            var ranged = key == "per_pontaria";
            var agilityBonus = ranged && campaignRules?.Has("estudos-atributos") == true ? state.N("agilidade") : 0;
            var expression = D20Checks.Expression(system, state, key, attack: true, ranged: ranged,
                additionalModifier: Number(row, "bonus") + command.Circumstance + agilityBonus);
            return $"{name}: ataque {state.Roll(expression)}. Margem de crítico {Number(row, "margem", 20)}.";
        }

        var multiplier = command.Action == "attack-critical" ? Number(row, "multiplicador", 2) : 1;
        RuleState.Require(multiplier is >= 1 and <= 5, "Multiplicador de crítico inválido.");
        var original = Text(row, "dano", "1");
        var extra = Text(row, "dano_extra", "0");
        var strength = campaignRules?.Has("estudos-atributos") == true && Text(row, "base", "per_luta") == "per_luta"
            ? EstudosDamageSteps.ReplaceStrength(state, ref original, ref extra) : "";
        var adjusted = EstudosDamageSteps.Shift(original, state, command.DamageSteps);
        var steps = strength + (command.DamageSteps == 0 ? "" : $" Base {original} → {adjusted}.");
        if (command.Narrative)
        {
            RuleState.Require(campaignRules?.Has(ParanormalNarrativeCombat.Option) == true, "Habilite Combate Narrativo na campanha.");
            var fixedDamage = ParanormalNarrativeCombat.Damage(adjusted, state, multiplier,
                extra, command.Circumstance);
            return $"{name}: {(command.Action == "attack-critical" ? "dano crítico narrativo" : "dano narrativo")} {fixedDamage}.{steps}";
        }
        var damage = DamageFormula.Roll(adjusted, state, multiplier, extra, command.Circumstance);
        return $"{name}: {(command.Action == "attack-critical" ? "dano crítico" : "dano")} {damage}.{steps}";
    }
    private static string Cthulhu(RuleState s, JsonElement row, RuleCommand command, string name, string damage, string extra)
    {
        RuleState.Require(command.Amount is 1 or 2 or 5, "Informe dificuldade 1, 2 ou 5.");
        var key = Text(row, "base", "per_lutar");
        RuleState.Require(s.Fields.TryGetValue(key, out var skill) && skill.ValueKind == JsonValueKind.Number, "Perícia percentual não encontrada.");
        var baseValue = s.N(key); var threshold = baseValue / command.Amount;
        var roll = s.Percentile(s.Get("dados_ataque"));
        var malfunction = Number(row, "falha", 100);
        RuleState.Require(Text(row, "tipo") != "distancia" || malfunction is >= 1 and <= 100, "Informe mau funcionamento entre 1 e 100.");
        if (Text(row, "tipo") == "distancia" && roll >= malfunction) return $"{name}: {roll}; mau funcionamento da arma. Munição consumida.";
        var fumble = roll == 100 || threshold < 50 && roll >= 96;
        if (fumble || roll > threshold && roll != 1) return $"{name}: {roll} / {threshold}; {(fumble ? "falha crítica" : "falha")}.";
        var extreme = (roll == 1 || roll <= baseValue / 5) && (Text(row, "tipo") != "distancia" || command.Amount < 5);
        var total = extreme ? DamageFormula.Evaluate(damage, s, maximum: true) + DamageFormula.Evaluate(extra, s, maximum: true)
            + (Flag(row, "empala") ? DamageFormula.Evaluate(damage, s) : 0)
            : DamageFormula.Evaluate(damage, s) + DamageFormula.Evaluate(extra, s);
        return $"{name}: {roll} / {threshold}{(extreme ? Flag(row, "empala") ? " · empalamento" : " · dano máximo" : "")}; dano {Math.Max(0, total)}. Confirme a oposição em combate corpo a corpo antes de aplicar ao alvo.";
    }
    public static string Resolve(string source, RuleState state, bool paranormal, string? checkKey = null)
    {
        if (paranormal)
        {
            var count = Regex.Match(source, @"^\{([a-z][a-z0-9_]*)\}d20kh1");
            if (count.Success && state.N(count.Groups[1].Value) is <= 0 and var value)
                source = source.Replace(count.Value, $"{D20Checks.PoolSize(state, value)}d20kl1", StringComparison.Ordinal);
        }
        var result = Reference().Replace(source, match =>
        {
            var key = match.Groups[1].Value;
            var skill = paranormal && key.StartsWith("per_", StringComparison.Ordinal);
            // A schema-validated skill can have training without an explicit manual modifier.
            var present = state.Fields.TryGetValue(key, out var value);
            RuleState.Require(present ? value.ValueKind == JsonValueKind.Number : skill && key == checkKey,
                "Referência numérica de teste desconhecida.");
            return (skill ? state.ParanormalSkill(key) : state.N(key)).ToString();
        }).Replace("+-", "-");
        result = Regex.Replace(result, @"^1d20(?:kh1|kl1)", "1d20");
        RuleState.Require(DiceExpression.TryParse(result, out _), "Expressão de ataque inválida.");
        return result;
    }
}
