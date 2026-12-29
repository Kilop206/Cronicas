using System.Text.Json;
using Chronicles.Api;

public static class SheetRuleActionTests
{
    public static void Run()
    {
        FeiticeirosRulesTests.Run();
        FeiticeirosAdvancedTests.Run();
        FeiticeirosMartialTests.Run();
        FeiticeirosClassOptionsTests.Run();
        FeiticeirosBarrierTests.Run();
        D20ConditionTestCases.Run();
        CthulhuCreationTests.Run();
        CthulhuOccupationTests.Run();
        DndClassResourceTests.Run();
        DndDamageRageTests.Run();
        DndBarbarianAttackTests.Run();
        ParanormalThreatTests.Run();
        var stateField = new SystemField("estado_regras", "Estado", "table", "Regras", null, null, null, Columns: [new("chave", "Chave", "text"), new("valor", "Valor", "number")]);
        SystemDefinition System(string id, int version, string edition) => new([stateField], null, id, version, edition);
        var op = System("ordem_paranormal", 6, "1.3"); var dnd = System("dnd_5e", 3, "2014");
        var coc = System("call_of_cthulhu_7e", 4, "7e"); var t20 = System("tormenta20", 3, "jogo-do-ano-2024-v1.3");
        CharacterInput Make(params (string, object)[] values) => new("Teste", null, null, 20, 30, 50, 99, 10, 20, values.ToDictionary(v => v.Item1, v => JsonSerializer.SerializeToElement(v.Item2)));
        CharacterInput Configure(CharacterInput c, params (string, int)[] values) { var s = new RuleState(c); foreach (var (key, value) in values) s.Set(key, value); return s.Export(); }
        RuleResult Apply(SystemDefinition sys, CharacterInput c, string action, int amount = 0, string? option = null, int die = 10) => SheetRuleActions.Apply(sys, c, new(action, amount, option), sides => Math.Min(sides, die));
        void Check(bool test, string label) { if (!test) throw new InvalidOperationException("Rule actions: " + label); }
        void Reject(Action action, string label) { try { action(); } catch (ArgumentException) { return; } throw new InvalidOperationException("Expected rejection: " + label); }

        Check(!SheetRuleActions.Supports(dnd with { RulesetVersion = "2024" }), "2014 engine rejects 2024");
        Check(!SheetRuleActions.Supports(op with { TemplateVersion = 5 }), "old template requires explicit upgrade");
        var agent = Make(("nex", 35));
        var spent = Apply(op, agent, "spend", 6, "normal");
        Check(spent.Character.Mana == 4 && new RuleState(spent.Character).Get("pe_turno") == 6, "PE budget persisted");
        Reject(() => Apply(op, spent.Character, "spend", 2, "normal"), "PE turn cap");
        var minimum = Apply(op, Make(("nex", 5)), "spend", 2, "minimum");
        Check(minimum.Character.Mana == 8, "minimum-cost exception at NEX5");
        Reject(() => Apply(op, minimum.Character, "spend", 1, "minimum"), "minimum exception does not stack");
        var wounded = Configure(agent, ("morrendo", 1));
        wounded = Apply(op, wounded, "health-set", 1).Character;
        Check(new RuleState(wounded).Get("morrendo") == 1 && wounded.Health == 1, "manual PV changes preserve the dying condition");
        wounded = Apply(op, wounded, "stabilize", option: "medicine").Character;
        Check(new RuleState(wounded).Get("morrendo") == 0, "explicit stabilization is recorded");
        var sleep = Apply(op, agent, "sleep", option: "comfortable");
        Check(sleep.Character == agent && sleep.Message.Contains("14"), "calculating recovery does not heal the sheet");
        foreach (var obsoleteAction in new[] { "damage", "heal", "mental-damage", "sanity-heal" })
            Reject(() => Apply(op, agent, obsoleteAction, 3), "Ordem resources only accept an explicitly entered value");

        var hero = Make(("pontos_temporarios", 7), ("mod_constituicao", 2));
        var hit = Apply(dnd, hero, "damage", 10, "normal").Character;
        Check(hit.Health == 17 && hit.Fields!["pontos_temporarios"].GetInt32() == 0, "temp HP first");
        Check(Apply(dnd, hero, "temporary", 3).Character.Fields!["pontos_temporarios"].GetInt32() == 7, "temporary HP do not stack");
        var unconscious = hero with { Health = 0 };
        var critical = Apply(dnd, unconscious, "damage", 1, "critical").Character;
        Check(new RuleState(critical).N("salvaguardas_falha") == 2, "damage at zero causes death failures even with temporary HP");
        var bare = Make() with { Health = 0 };
        var death = Apply(dnd, bare, "death-save", die: 1).Character;
        Check(death.Fields!["salvaguardas_falha"].GetInt32() == 2, "natural 1 causes two failures");
        var twenty = Apply(dnd, death, "death-save", die: 20).Character;
        Check(twenty.Health == 1 && twenty.Fields!["salvaguardas_falha"].GetInt32() == 0, "natural 20 restores 1 HP");
        var instant = Apply(dnd, Make(), "damage", 50, "normal").Character;
        Check(new RuleState(instant).Get("morto") == 1, "massive excess damage");
        Reject(() => Apply(dnd, instant, "heal", 5), "ordinary healing does not revive");
        var paladin = Configure(hero, ("nivel_paladino", 5), ("nivel_guerreiro", 2));
        Check(Dnd2014Rules.SpellSlots(new RuleState(paladin)).SequenceEqual(new[] { 4, 2 }), "noncaster multiclass retains paladin table");
        var multiclass = Configure(hero, ("nivel_paladino", 5), ("nivel_mago", 2));
        Check(Dnd2014Rules.SpellSlots(new RuleState(multiclass)).SequenceEqual(new[] { 4, 3 }), "multiclass floors half caster");
        var slot = Apply(dnd, paladin, "cast", 2).Character;
        Check(new RuleState(slot).Get("slot_usado_2") == 1, "spell slot consumed");
        var rest = Apply(dnd, slot, "long-rest", option: "confirmed").Character;
        Check(rest.Health == rest.MaxHealth && new RuleState(rest).Get("slot_usado_2") == 0, "long rest resets slots");

        var investigator = Make(("forca", 75), ("destreza", 60), ("tamanho", 50), ("idade", 50), ("constituicao", 60), ("inteligencia", 70), ("per_biblioteca", 70), ("sorte", 50));
        Check(CthulhuRules.Movement(75, 60, 50, 50) == 7, "CoC age-based movement");
        Check(CthulhuRules.Movement(50, 50, 50, 30) == 8, "equal characteristics do not grant MOV 9");
        Check(CthulhuRules.DamageBonus(75, 60) == "1d4" && CthulhuRules.DamageBonus(30, 30) == "-2", "CoC melee damage bonus includes negative bands");
        var major = Apply(coc, investigator, "damage", 15, die: 90).Character;
        Check(new RuleState(major).Get("ferimento_grave") == 1 && major.Health == 5, "major wound at half max HP");
        Check(new RuleState(Apply(coc, investigator, "damage", 31).Character).Get("morto") == 1, "single hit greater than max HP kills in core rules");
        Check(new RuleState(Apply(coc, investigator, "damage", 30).Character).Get("morto") == 0, "core rules distinguish exactly maximum damage from instant death");
        var mythos = Configure(investigator, ("mitos", 60));
        Check(Apply(coc, mythos, "sanity-heal", 50).Character.Sanity == 39, "SAN capped by Mythos");
        var marked = Apply(coc, investigator, "skill-mark", option: "per_biblioteca").Character;
        var improved = Apply(coc, marked, "skill-develop", option: "per_biblioteca", die: 100).Character;
        Check(improved.Fields!["per_biblioteca"].GetInt32() == 80 && new RuleState(improved).Get("dev_per_biblioteca") == 0, "marked skill development and unmark");
        Reject(() => Apply(coc, improved, "skill-develop", option: "per_biblioteca"), "no double development");
        var loss = Apply(coc, investigator, "sanity-loss", 10, die: 1).Character;
        Check(new RuleState(loss).Get("insanidade_temporaria") == 1 && new RuleState(loss).Get("insanidade_indefinida") == 1, "SAN five points and one-fifth day thresholds");

        var adventurer = Make(("constituicao", 3), ("nivel", 4), ("forca", 2));
        adventurer = Configure(adventurer, ("nivel_guerreiro", 3), ("nivel_paladino", 1));
        var basic = Apply(t20, adventurer, "baseline", option: "guerreiro").Character;
        Check(basic.MaxHealth == 47 && basic.MaxMana == 12, "T20 first-class HP and subsequent multiclass levels");
        var negative = Apply(t20, adventurer, "damage", 25).Character;
        Check(new RuleState(negative).Get("pv_negativos") == 5, "T20 preserves negative HP");
        negative = Apply(t20, negative, "heal", 7).Character;
        Check(negative.Health == 2 && new RuleState(negative).Get("pv_negativos") == 0, "T20 healing pays negative HP first");
        Reject(() => Apply(t20, adventurer, "spend", 2, "paladino"), "T20 PM cap uses class level");
        var bleed = Apply(t20, adventurer, "damage", 25).Character;
        bleed = Apply(t20, bleed, "turn", die: 1).Character;
        Check(new RuleState(bleed).Get("pv_negativos") == 6, "T20 failed CON applies bleeding loss");
        bleed = Apply(t20, bleed, "heal", 1).Character;
        Check(new RuleState(bleed).Get("sangrando") == 0 && new RuleState(bleed).Get("pv_negativos") == 5, "one point healing stabilizes even with negative HP");
        var caster = Make(("nex", 35), ("intelecto", 2), ("per_ocultismo", 5));
        Reject(() => Apply(op, caster, "ritual", 3, "other", die: 1), "legacy ritual command cannot alter PE or SAN");
        var before = Make().Fields!;
        var optionalLuck = Configure(Make(), ("sorte_opcional", 1)).Fields!;
        Check(SheetRuleActions.ValidateStateAccess(coc, before, optionalLuck, false) is not null, "player cannot activate optional rules via normal save/import/restore");
        Check(SheetRuleActions.ValidateStateAccess(coc, before, optionalLuck, true) is null, "GM may activate optional rules");
        var damageState = new RuleState(Make(("mod_forca", 3)), _ => 4);
        Check(DamageFormula.Evaluate("1d8+{mod_forca}+1d6", damageState, 2) == 19, "compound damage doubles dice but not flat modifier");
        Reject(() => DamageFormula.Parse("1d6+System.IO.File.ReadAllText(x)", damageState), "damage never executes code");
        Reject(() => DamageFormula.Parse("1d61d6", damageState), "missing operators are rejected");
        Reject(() => DamageFormula.Parse("40d6+1d4", damageState), "damage dice count bounded");
        SystemField Numeric(string key, string? roll = null) => new(key, key, "number", "Testes", null, null, null, RollExpression: roll);
        var weaponField = new SystemField("ataques_regras", "Ataques", "table", "Regras", null, null, null);
        CharacterInput Weapon(CharacterInput character, object row) { var fields = new Dictionary<string, JsonElement>(character.Fields!); fields["ataques_regras"] = JsonSerializer.SerializeToElement(new[] { row }); return character with { Fields = fields }; }
        var armedDnd = dnd with { Fields = [stateField, weaponField, Numeric("mod_forca"), Numeric("proficiencia")] };
        var sword = Weapon(Make(("mod_forca", 3), ("proficiencia", 2)), new { nome = "Arma de teste", @base = "mod_forca", treinado = true, dano = "1d8+{mod_forca}", dano_extra = "1d6", municao = 5 });
        var swordHit = Apply(armedDnd, sword, "attack", 100, "0", 20);
        Check(swordHit.Message.Contains("dano 31") && swordHit.Character.Fields!["ataques_regras"][0].GetProperty("municao").GetInt32() == 4, "D&D critical doubles all damage dice, hits high AC and consumes ammo");
        Check(sword.Fields!["ataques_regras"][0].GetProperty("municao").GetInt32() == 5, "action does not mutate input snapshot");
        var armedOp = op with { Fields = [stateField, weaponField, Numeric("forca"), Numeric("per_luta", "{forca}d20kh1+{per_luta}")] };
        var opWeapon = Weapon(Make(("forca", 1), ("per_luta", 30)), new { nome = "Teste OP", @base = "per_luta", dano = "2d6+3", dano_extra = "1d4", margem = 20, multiplicador = 2, municao = -1 });
        var independentAttack = Apply(armedOp, opWeapon, "attack", 999, "0", 1);
        Check(independentAttack.Rolls is [{Total:31}] && independentAttack.Character == opWeapon, "legacy target Defense is ignored, with no state change");
        var independentCritical = Apply(armedOp, opWeapon, "attack-critical", 0, "0", 20);
        Check(independentCritical.Rolls is [{Total:31,Modifier:3}] && independentCritical.Character == opWeapon, "OP critical records base, extra dice and flat modifier in one result");
        var trainedOp = Make(("forca", 1), ("per_luta", 1), ("pericias_detalhes", new[] { new { chave = "per_luta", treino = 5, outros = 2 } }));
        Check(WeaponActions.Resolve("{forca}d20kh1+{per_luta}", new RuleState(trainedOp), true) == "1d20+8", "OP server attacks include training and other modifiers");
        var occultist = Make(("nex",35), ("intelecto",1), ("per_ocultismo",0));
        var costOnly = Apply(op, occultist, "ritual-cost", 3, die: 1);
        Check(costOnly.Character == occultist && costOnly.Rolls is [{Total:1}], "ritual cost is an independent roll");
        var effectOnly = SheetRuleActions.Apply(op, occultist, new("ritual-roll", Expression:"2d6+3"), _ => 2);
        Check(effectOnly.Character == occultist && effectOnly.Rolls is [{Total:7,Modifier:3}], "ritual effect is an independent roll");
        var armedT20 = t20 with { Fields = [stateField, weaponField, Numeric("per_luta")] };
        var t20Weapon = Weapon(Make(("per_luta", 30)), new { nome = "Teste T20", @base = "per_luta", dano = "1d8+4", dano_extra = "2d6", margem = 19, multiplicador = 3, municao = -1 });
        Check(Apply(armedT20, t20Weapon, "attack", 20, "0", 1).Message.Contains("errou"), "T20 natural 1 automatically fails");
        Check(Apply(armedT20, t20Weapon, "attack", 20, "0", 19).Message.Contains("dano 40"), "T20 threat range and multiplier preserve extra dice");
        var armedCoc = coc with { Fields = [stateField, weaponField, Numeric("per_lutar")] };
        var cocWeapon = Weapon(Make(("per_lutar", 60)), new { nome = "Teste CoC", @base = "per_lutar", dano = "1d6+2", dano_extra = "1d4", empala = true, tipo = "corpo", falha = 100, municao = -1 });
        var sequence = new Queue<int>([2, 1, 4]);
        var impale = SheetRuleActions.Apply(armedCoc, cocWeapon, new("attack", 1, "0"), _ => sequence.Dequeue());
        Check(impale.Message.Contains("empalamento") && impale.Message.Contains("dano 18"), "CoC impale is max weapon plus rolled weapon plus max bonus");
        var conditioned = Apply(dnd, Make(("deslocamento", 9)), "condition", option: "envenenado").Character;
        Check(Dnd2014Conditions.Mode(new RuleState(conditioned), "ability") == -1 && Dnd2014Conditions.Mode(new RuleState(conditioned), "save") == 0, "poison affects checks and attacks, not saves");
        conditioned = Apply(dnd, conditioned, "condition", option: "invisivel").Character;
        Check(Dnd2014Conditions.Mode(new RuleState(conditioned), "attack") == 0, "advantage and disadvantage cancel regardless of sources");
        conditioned = Apply(dnd, conditioned, "condition", option: "incapacitado").Character;
        Check(Dnd2014Conditions.Stats(new RuleState(conditioned)).Single(stat => stat.Label == "Deslocamento após condições").Value == "9", "incapacitated alone does not reduce movement");
        Reject(() => Apply(armedDnd, Weapon(conditioned, new { nome = "Teste", @base = "mod_forca", dano = "1", municao = -1 }), "attack", 10, "0"), "incapacitated cannot attack");
        var exhausted = Apply(dnd, Make(), "exhaustion", 4).Character;
        Check(exhausted.MaxHealth == 15 && exhausted.Health == 15, "exhaustion halves maximum HP and clamps current");
        exhausted = Apply(dnd, exhausted, "exhaustion", 3).Character;
        Check(exhausted.MaxHealth == 30 && exhausted.Health == 15, "removing exhaustion restores maximum without healing");
        var tiny = Apply(dnd, Make() with { MaxHealth = 1, Health = 1 }, "exhaustion", 4).Character;
        Check(tiny.MaxHealth == 0 && tiny.Health == 0, "zero maximum is represented accurately");
        var concentrating = Apply(dnd, Make(("res_constituicao", 2), ("pontos_temporarios", 10)), "concentrate").Character;
        concentrating = Apply(dnd, concentrating, "damage", 8, "normal", 1).Character;
        Check(concentrating.Health == 20 && new RuleState(concentrating).Get("concentrando") == 0, "absorbed damage still triggers concentration and failed save ends it");
        var autoSaveSystem = dnd with { Fields = [stateField, Numeric("res_destreza", "1d20+{res_destreza}")] };
        var paralyzed = Apply(autoSaveSystem, Make(("res_destreza", 20)), "condition", option: "paralisado").Character;
        Check(Apply(autoSaveSystem, paralyzed, "test", 10, "res_destreza").Rolls.Length == 0, "paralysis automatically fails DEX save without fake roll");
        Console.WriteLine("Edition rule actions: damage, death, rest, slots, costs, wounds, sanity, development and multiclass passed.");
    }
}
