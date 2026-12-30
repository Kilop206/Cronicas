namespace Chronicles.Domain;

public sealed record ThreatCommand(string Action, string? Option = null, int Amount = 0, string Visibility = "gm",
    bool Half = false, bool IgnoreResistance = false, string Source = "normal", bool Critical = false, int? NormalAmount = null,
    int AdditionalCreatures = 0, int SneakDamage = 0, ThreatSensoryContext? PerceptionContext = null, int Circumstance = 0,
    bool Narrative = false, ThreatBossSetup? Boss = null, string? PhaseNote = null, ThreatAdaptationCommand? Adaptation = null);
public sealed record ThreatDamageResult(int Raw, int AfterSave, int Multiplier, int Reduction, int Applied, bool Immune, string[] Sources, bool CriticalPrevented = false, int? FortificationRoll = null, bool SneakPrevented = false);
public sealed record ThreatResult(ParanormalThreatSheet Sheet,int Health,string Message,RuleRoll[] Rolls,ThreatDamageResult? Damage=null,ThreatPerceptionView? Perception=null);

public static class ParanormalThreatRules
{
    public static bool IsRoll(string action) => action is "attack" or "attack-damage" or "attack-critical" or "camouflage" or
        "presence" or "maneuver" or "check" or "damage-preview" or "ability" or "initiative-narrative";

    public static ThreatResult Apply(ParanormalThreatSheet sheet,int health,int maximum,ThreatCommand command,Func<int,int> draw,
        bool narrativeEnabled = false, bool bossEnabled = false, bool phaseEnabled = false, bool adaptationEnabled = false,
        bool extraAttributes = false)
    {
        if(ParanormalThreatSchema.Validate(sheet) is {} error) throw new ArgumentException(error);
        RuleState.Require(command.Amount is >= 0 and <= 9999 && command.Circumstance is >= -999 and <= 999 &&
            command.Visibility is "gm" or "private" or "campaign", "Valor ou privacidade inválidos.");
        RuleState.Require(!command.Narrative && command.Action != "initiative-narrative" || narrativeEnabled,
            "Habilite Combate Narrativo na campanha.");
        if (ParanormalThreatDevelopment.IsPhaseCommand(command.Action))
        {
            RuleState.Require(phaseEnabled, "Use uma instância com o Guia de Criação de Ameaças habilitado na campanha.");
            var development = ParanormalThreatDevelopment.SetPhase(sheet.Development, command.Amount, command.PhaseNote);
            return new(sheet with { Development = development }, health, $"Fase {development.Phase} confirmada pelo mestre.", []);
        }
        if (ParanormalThreatDevelopment.IsAdaptationCommand(command.Action))
        {
            RuleState.Require(adaptationEnabled, "Use uma instância com Criaturas Adaptativas habilitado na campanha.");
            var development = ParanormalThreatDevelopment.Adapt(sheet, command, health);
            return new(sheet with { Development = development }, health,
                command.Action == "adaptation-add" ? "Adaptação registrada." : "Adaptação removida.", []);
        }
        if (ParanormalBossEconomy.Handles(command.Action))
        {
            RuleState.Require(bossEnabled && sheet.Horde is null, "Use uma instância individual com o Guia de Criação de Ameaças habilitado.");
            var (round, update) = ParanormalBossEconomy.Apply(sheet, command);
            return new(sheet with { SoloBoss = round }, health, update, []);
        }
        var s=ParanormalThreatSchema.ToState(sheet,health,maximum,draw);
        var horde = sheet.Horde is { } hordeProfile ? ParanormalHorde.Read(hordeProfile, health) : null;
        var perception=command.Action is "attack" or "check" or "maneuver"?ParanormalThreatPerception.Prepare(sheet,s):ParanormalThreatPerception.Resolve(sheet,s);
        var attacks=sheet.Attacks.ToArray();var abilities=sheet.Abilities.ToArray();
        string message;
        ThreatResult Result(string text,ThreatDamageResult? damage=null) => new(IsRoll(command.Action) ? sheet : sheet with
            { Attacks = attacks, Abilities = abilities, Effort = s.Mana, State = new(s.State) }, s.Health, text, s.Rolls.ToArray(), damage, perception);
        switch(command.Action)
        {
            case "attack":
            case "attack-damage":
            case "attack-critical":
                var attack = attacks.SingleOrDefault(a => a.Id == command.Option) ?? throw new ArgumentException("Ataque não encontrado.");
                RuleState.Require(horde is null || horde.CapableAttackers > 0, "A horda está sem integrantes capazes de atacar.");
                var totals = new List<int>();
                var basis = attack.Damage;
                var extra = attack.ExtraDamage;
                var strength = extraAttributes && !sheet.Incorporeal && attack.Style == "melee" && command.Action != "attack"
                    ? EstudosDamageSteps.ReplaceStrength(s, ref basis, ref extra) : "";
                for (var i = 0; i < attack.Count; i++)
                {
                    if (command.Action == "attack")
                    {
                        var attributeKey = sheet.Incorporeal ? "agilidade" : attack.Attribute;
                        var ranged = attack.Style == "ranged";
                        var severity = D20Conditions.Severity(s, attributeKey, ranged ? "per_pontaria" : "per_luta", true, ranged, true);
                        var agility = ranged && extraAttributes ? s.N("agilidade") : 0;
                        totals.Add(s.Roll(D20Checks.ParanormalExpression(s, attributeKey, attack.Bonus + command.Circumstance + agility, severity)));
                    }
                    else
                    {
                        var multiplier = command.Action == "attack-critical" ? attack.Multiplier : 1;
                        var groupMultiplier = horde?.DamageMultiplier ?? 1;
                        totals.Add(command.Narrative
                            ? ParanormalNarrativeCombat.Damage(basis, s, multiplier, extra, command.Circumstance) * groupMultiplier
                            : ParanormalHorde.MultiplyRoll(s, DamageFormula.Roll(basis, s, multiplier, extra, command.Circumstance), groupMultiplier));
                    }
                }
                return Result($"{attack.Name}{(command.Narrative && command.Action != "attack" ? " · dano narrativo" : "")}: {string.Join(" / ", totals)}.{strength}");
            case "initiative-narrative":
                var initiative = sheet.Skills.SingleOrDefault(skill => skill.Id == "iniciativa")
                    ?? throw new ArgumentException("Cadastre a perícia Iniciativa na ficha.");
                var initiativeExpression = D20Checks.ParanormalExpression(s, initiative.Attribute, initiative.Bonus, key: "per_iniciativa");
                return Result($"Iniciativa narrativa: {ParanormalNarrativeCombat.Initiative(initiativeExpression)}. Em empate com um personagem, o personagem age primeiro.");
            case "camouflage":
                return Result($"Camuflagem: d10 = {s.Die(10)}. Chance configurada: {perception.MissChance}%.");
            case "presence":
                RuleState.Require(sheet.Kind == "paranormal" && sheet.Presence.Enabled && command.AdditionalCreatures is >= 0 and <= 20,
                    "Configure a Presença e informe de zero a vinte criaturas adicionais.");
                RuleState.Require(horde is null || horde.Active > 0, "A horda está sem integrantes ativos.");
                var presenceDice = horde?.AdditionalPresenceDice ?? command.AdditionalCreatures;
                var mentalDamage = DamageFormula.Roll(sheet.Presence.Damage, s, extra: presenceDice > 0 ? $"{presenceDice}d6" : "0");
                return Result($"Presença Perturbadora: {mentalDamage} de dano mental. Vontade DT {sheet.Presence.Difficulty}.");
            case "maneuver":
                var profile = sheet.ManeuverProfile;
                RuleState.Require(profile.Configured, "Configure Luta em manobras na ficha.");
                var maneuverAttribute = sheet.Incorporeal ? "agilidade" : profile.Attribute;
                var maneuverBonus = profile.Bonus + command.Circumstance + (profile.IncludesSize ? 0 : ParanormalThreatManeuvers.SizeModifier(sheet.Size));
                var maneuverSeverity = D20Conditions.Severity(s, maneuverAttribute, "per_luta", true, false, true);
                var maneuverRoll = s.Roll(D20Checks.ParanormalExpression(s, maneuverAttribute, maneuverBonus, maneuverSeverity));
                return Result($"Luta para manobra: {maneuverRoll}.");
            case "check":
                var attribute=command.Option is not null && ParanormalThreatSchema.Attributes.Contains(command.Option)?command.Option:null;
                var skill=sheet.Skills.SingleOrDefault(x=>x.Id==command.Option);
                RuleState.Require(attribute is not null || skill is not null,"Teste não encontrado.");
                RuleState.Require(!sheet.Incorporeal || (attribute??skill!.Attribute)!="forca","Ameaças incorpóreas não têm Força e não fazem testes desse atributo.");
                var key=attribute??"per_"+skill!.Id;
                if(skill?.Id=="reflexos" && D20Conditions.Has(s,"indefeso")) return Result("Reflexos: falha automática por indefeso.");
                if(skill?.Id=="percepcao" && (s.Get("sentido_percepcao")==1 && (D20Conditions.Has(s,"cego")||sheet.SensoryContext.Active&&!perception.VisualCheckAvailable) || s.Get("sentido_percepcao")==2 && D20Conditions.Has(s,"surdo"))) return Result("Percepção: sentido exigido indisponível neste contexto. Sentidos alternativos não identificam cores, escrita ou sons automaticamente.");
                var check=D20Checks.ParanormalExpression(s,attribute??skill!.Attribute,skill?.Bonus??0,key:key);
                var checkedTotal=s.Roll(check);message=$"{skill?.Name??attribute}: {check} = {checkedTotal}";
                if(command.Amount>0) message+=$" / DT {command.Amount}: {(D20Checks.Passed(s,checkedTotal,command.Amount,true)?"sucesso":"falha")}";
                return Result(message+".");
            case "damage-preview":
                var resolved = ResolveDamage(sheet, s, command);
                return Result($"Dano estimado: {resolved.Applied}; RD {resolved.Reduction}; multiplicador ×{resolved.Multiplier}.", damage: resolved);
            case "health":
                RuleState.Require(command.Amount <= maximum, "Os PV informados excedem o máximo da ficha.");
                s.Set("cura_impedida", Math.Clamp(s.Get("cura_impedida") - Math.Max(0, command.Amount - s.Health), 0, maximum - command.Amount));
                s.Health = command.Amount;
                return Result($"PV atualizados: {s.Health}/{maximum}.");
            case "horde-capable":
            case "horde-reset":
                RuleState.Require(sheet.Horde is not null && (command.Action == "horde-reset" || command.Amount <= horde!.Active),
                    "Informe um número de atacantes entre zero e a quantidade de integrantes ativos.");
                sheet = sheet with { Horde = sheet.Horde! with { CapableAttackers = command.Action == "horde-reset" ? null : command.Amount } };
                return Result("Participação dos integrantes atualizada pelo mestre.");
            case "effort":
                RuleState.Require(command.Amount <= sheet.MaxEffort, "Os PE informados excedem o máximo da ficha.");
                s.Mana = command.Amount;
                return Result($"PE atualizados: {s.Mana}/{sheet.MaxEffort}.");
            case "ability":
                var ability = abilities.SingleOrDefault(a => a.Id == command.Option) ?? throw new ArgumentException("Habilidade não encontrada.");
                RuleState.Require(ability.Roll.Length > 0, "Esta habilidade não tem uma fórmula de rolagem.");
                return Result($"{ability.Name}: {DamageFormula.Roll(ability.Roll, s)}.");
            case "ability-use":
                var useIndex = Array.FindIndex(abilities, a => a.Id == command.Option);
                RuleState.Require(useIndex >= 0 && abilities[useIndex].RemainingUses > 0, "Sem usos para registrar.");
                abilities[useIndex] = abilities[useIndex] with { RemainingUses = abilities[useIndex].RemainingUses - 1 };
                return Result("Uso registrado pelo mestre.");
            case "ammunition-use":
                var ammoIndex = Array.FindIndex(attacks, a => a.Id == command.Option);
                RuleState.Require(ammoIndex >= 0 && command.Amount > 0 && attacks[ammoIndex].Ammunition >= command.Amount,
                    "Quantidade de munição indisponível.");
                attacks[ammoIndex] = attacks[ammoIndex] with { Ammunition = attacks[ammoIndex].Ammunition - command.Amount };
                return Result("Munição registrada pelo mestre.");
            case "ability-reset":
                var resetIndex=Array.FindIndex(abilities,a=>a.Id==command.Option);RuleState.Require(resetIndex>=0,"Habilidade não encontrada.");abilities[resetIndex]=abilities[resetIndex] with{RemainingUses=abilities[resetIndex].MaximumUses};return Result("Usos restaurados por confirmação do mestre.");
            case "condition":
            case "condition-persistent":
            case "condition-remove":
                RuleState.Require(D20Conditions.Choices(true).Any(c=>c.Value==command.Option),"Condição inválida.");
                if(command.Action!="condition-remove" && ParanormalThreatDefenses.ConditionBlocked(sheet,command) is {} blocked)return Result(blocked);
                if(command.Action!="condition-remove" && ParanormalThreatSchema.ImmuneCondition(sheet,command.Option!)) return Result("Condição impedida por imunidade; ficha preservada.");
                message=D20Conditions.Apply(s,new(command.Action,command.Amount,command.Option));
                if(command.Option=="em_chamas")s.Set("chamas_origem",command.Action=="condition-remove"?0:Array.IndexOf(ParanormalThreatDefenses.EffectSources,command.Source)+1);
                return Result(message);
            case "round": message=D20Conditions.Apply(s,new("condition-round"));return Result(message);
            case "scene":
                D20Conditions.EndScene(s);
                if (sheet.SensoryContext.Active) { s.Set("camuflagem_alvo", 0); s.Set("ignora_camuflagem", 0); }
                sheet = sheet with { SensoryContext = new() };
                perception = ParanormalThreatPerception.Resolve(sheet, s);
                return Result("Durações de cena encerradas e contexto sensorial limpo.");
            case "context":
                var context=command.Option!;var max=context=="dados_zero_penalidade"?40:context is "camuflagem_alvo" or "sentido_percepcao"?2:1;
                RuleState.Require((context is "dados_zero_penalidade" or "arma_leve" or "camuflagem_alvo" or "ignora_camuflagem" or "sentido_percepcao") && command.Amount<=max,"Contexto inválido.");s.Set(context,command.Amount);return Result("Contexto do próximo teste atualizado.");
            case "perception-context":
                RuleState.Require(ParanormalThreatPerception.ValidateContext(command.PerceptionContext) is null,"Informe um contexto sensorial válido.");
                sheet=sheet with{SensoryContext=command.PerceptionContext!};s.Set("camuflagem_alvo",0);
                perception=ParanormalThreatPerception.Resolve(sheet,s);return Result("Contexto do oponente salvo; sentidos aplicados somente conforme a distância e a origem informadas.");
            case "enigma": return Result("Enigma atualizado pelo mestre.") with{Sheet=sheet with{EnigmaSolved=command.Amount==1}};
            default:throw new ArgumentException("Ação de ameaça não suportada.");
        }
    }
    public static ThreatDamageResult ResolveDamage(ParanormalThreatSheet sheet,RuleState s,ThreatCommand command)
    {
        RuleState.Require(ParanormalThreatSchema.DamageTypes.Contains(command.Option!),"Escolha um tipo de dano de Ordem 1.3.");
        RuleState.Require(command.SneakDamage>=0 && command.SneakDamage<=command.Amount,"Dano furtivo deve estar incluído no total informado, entre zero e esse total.");
        RuleState.Require(ParanormalThreatDefenses.EffectSources.Contains(command.Source) || command.Source is "hunger" or "thirst" or "suffocation","Fonte de dano inválida.");
        var sourceLoss=command.Source is "hunger" or "thirst" or "suffocation";
        var defenses=sourceLoss?[]:sheet.Defenses.Concat(ParanormalThreatDevelopment.Resistances(sheet)).Where(d=>(!d.DisabledByEnigma||!sheet.EnigmaSolved) && (d.Type=="all"||d.Type==command.Option||d.Type=="paranormal"&&ParanormalThreatSchema.Elements.Contains(command.Option!)) && d.Except?.Contains(command.Option!)!=true).ToArray();
        var incorporealBlocked=!sourceLoss && !ParanormalThreatDefenses.CanAffect(sheet,command.Source);
        var immune=!sourceLoss && (incorporealBlocked || defenses.Any(d=>d.Effect=="immunity") || sheet.Kind=="paranormal"&&(command.Option=="mental"||command.Source=="fear-ritual"));
        bool criticalPrevented=false,sneakPrevented=false;int? fortificationRoll=null;
        var amount=sourceLoss||immune?command.Amount:ParanormalThreatDefenses.ProtectedDamage(sheet,s,command,out criticalPrevented,out sneakPrevented,out fortificationRoll);
        string Group(ThreatDefense d)=>d.SourceKind=="ability"?$"ability:{d.SourceId}":d.SourceKind;
        var multiplier=1+defenses.Where(d=>d.Effect=="vulnerability").Select(Group).Distinct().Count();
        var reduction=command.IgnoreResistance||sourceLoss?0:defenses.Where(d=>d.Effect=="reduction").GroupBy(Group).Sum(g=>g.Max(d=>d.Amount))+(D20Conditions.Has(s,"petrificado")?10:0);
        var afterSave=!sourceLoss&&command.Half?amount/2:amount;
        var applied=immune?0:Math.Max(0,afterSave*multiplier-reduction);
        string[] sources=[..defenses.Select(d=>d.Source.Length>0?d.Source:d.Effect),..(sheet.Kind=="paranormal"&&(command.Option=="mental"||command.Source=="fear-ritual")?new[]{"Origem Paranormal"}:[]),..incorporealBlocked?new[]{"Incorpóreo"}:[],..criticalPrevented&&sheet.CriticalImmune?new[]{"Imunidade a críticos"}:[],..sneakPrevented||criticalPrevented&&!sheet.CriticalImmune?new[]{"Fortificação"}:[]];
        return new(amount,afterSave,multiplier,reduction,applied,immune,sources.Distinct().ToArray(),criticalPrevented,fortificationRoll,sneakPrevented);
    }
}
