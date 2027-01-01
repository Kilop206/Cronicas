namespace Chronicles.Domain;

public static class ParanormalRules
{
    public static RuleView Describe(RuleState s, ParanormalCampaignRules? rules = null, SystemDefinition? system = null)
    {
        var progression = ParanormalProgression.Read(s, rules);
        progression = progression with
        {
            Studies = EstudosCatalogue.Read(s), StudyLimits = EstudosCatalogue.Limits(s),
            Benefits = ParanormalChoices.Read(s, progression),
            SpecialTraining = ParanormalSurvivor.TrainingOptions(s),
            FormerStage = ParanormalSurvivor.FormerStage(s),
            CountAmmo = rules?.Has("municao") == true && system?.Fields.Any(f => f.Key == WeaponActions.FieldKey &&
                f.Columns?.Any(c => c.Key == "municao" && c.Type == "number") == true) == true,
            DamageSteps = rules?.Has(EstudosDamageSteps.Option) == true,
            DefensiveReactions = new(
                ParanormalTraining.Bonus(s, "per_fortitude") >= 5 ? Math.Max(0, s.ParanormalSkill("per_fortitude") +
                    (ParanormalChoices.ThickSkin(s) ? s.N("vigor") : 0)) : null,
                ParanormalTraining.Bonus(s, "per_reflexos") >= 5 ? s.ParanormalSkill("per_reflexos") : null,
                ParanormalTraining.Bonus(s, "per_luta") >= 5)
        };
        var level = progression.Level;
        var capacity = ParanormalInventory.Capacity(s, s.Inventory);
        RuleAction[] actions =
        [
            new("limits-pin", "Preservar máximo personalizado", Options: [new("pv", "PV"), new("pe", "PE"), new("san", "SAN")], Hidden: true),
            new("spend", "Registrar gasto de PE", "Custo", [new("normal", "Custo normal"), new("minimum", "Custo mínimo de uma habilidade")]),
            new("custom-roll", "Rolar fórmula personalizada", Hidden: true),
            new("ritual-roll", "Rolar efeito de ritual", Hidden: true),
            new("ritual-concentration", "Rolar Vontade para concentração", "DT informada pela mesa"),
            new("ritual-cost", "Rolar Ocultismo para custo paranormal", "Custo total em PE"),
            new("health-set", "Ajustar PV", "PV atuais"),
            new("temporary-scene", "Registrar pontos temporários de cena", Hidden: true),
            new("temporary-manual", "Registrar pontos temporários de outra duração", Hidden: true),
            new("temporary-adjust", "Ajustar saldo com temporários", Hidden: true),
            new("effort-set", "Ajustar PE", "PE atuais"),
            new("sanity-set", "Ajustar SAN", "SAN atual"),
            new("turn", "Zerar PE gastos no turno"), new("scene", "Encerrar durações de cena"),
            new("stabilize", "Confirmar estabilização", Options: [new("medicine", $"Medicina DT {20 + 5 * s.Get("estabilizacoes_cena")} bem-sucedida"), new("effect", "Efeito confirmado")]),
            new("calm", "Confirmar que foi acalmado", Options: [new("diplomacy", $"Diplomacia DT {20 + 5 * s.Get("acalmado_cena")} bem-sucedida")]),
            new("breathe", "Confirmar retorno da respiração"), new("stop-bleeding", "Confirmar fim do sangramento"),
            new("sleep", "Calcular recuperação de PV e PE", Options: RuleState.RestOptions),
            new("relax", "Calcular recuperação de SAN", "Participantes (incluindo você)", RuleState.RestOptions)
        ];
        if (progression.CountAmmo)
            actions = [.. actions, new("ammo-set", "Registrar saldo de munição", Hidden: true)];
        if (rules?.Has("inspiracao-resoluta") == true)
            actions = [.. actions, new("resolute-inspiration", "Inspiração Resoluta · início da rodada após morrer"),
                new("resolute-recovery", "Resoluto · rolar recuperação de PV e PE")];
        if (rules?.Has("lesoes") == true)
            actions = [.. actions, new("injury-test", "Lesões · Vigor no segundo turno morrendo"),
                new("injury-location", "Lesões · atributo após falha confirmada")];
        if (progression.Determination is not null)
            actions = [.. actions, new("determination-set", "Registrar PD", Hidden: true)];
        actions = [.. actions, new("study-mark", "Registrar em Estudos", Hidden: true),
            new("study-remove", "Remover registro de Estudos", Hidden: true)];
        actions = [.. actions, new("power-free", "Registrar poder gratuito", Hidden: true),
            new("power-class", "Registrar poder de classe", Hidden: true)];
        if (system?.Fields.Any(f => f.Key == "trilha" && f.Type == "text") == true)
            actions = [.. actions, new("path-select", "Escolher trilha", Hidden: true)];
        if (s.Inventory is { } totals)
        {
            var inventory = ParanormalInventory.Read(s, totals);
            if (system is not null && ParanormalWeaponCatalogue.CanAdd(system) && totals.Equipped is { Length: > 0 } equipped)
            {
                var allowed = inventory.Catalogue.Where(e => e.Weapon is not null).ToDictionary(e => e.Id);
                var choices = new List<RuleChoice>();
                foreach (var item in equipped)
                {
                    if (!allowed.TryGetValue(item.Reference, out var entry) ||
                        item.Modifications is { Length: > 0 } && !ParanormalWeaponModifications.MaterialAllowed(rules)) continue;
                    var skill = entry.Weapon!.Style == "melee" ? "per_luta" : "per_pontaria";
                    if (!system.Fields.Any(field => field.Key == skill && field.RollExpression is not null)) continue;
                    var mods = ParanormalWeaponModifications.Select(entry, item.Modifications);
                    var damage = ParanormalWeaponModifications.WeaponDamage(entry.Weapon.Damage, mods);
                    var label = item.Name == entry.Label ? item.Name : $"{item.Name} · {entry.Label}";
                    choices.Add(new(item.Option, $"{label} · {damage}" + (mods.Length == 0 ? "" : " · " + string.Join(", ", mods.Select(m => m.Label)))));
                }
                inventory = inventory with { Equipped = choices.ToArray() };
            }
            progression = progression with { Inventory = inventory };
            if (progression.SurvivorStage == 0) actions = [.. actions, new("inventory-rank", "Registrar patente", Options: ParanormalInventory.RankOptions)];
        }
        if (system is not null && ParanormalWeaponCatalogue.CanAdd(system))
            actions = [.. actions, new("weapon-catalogue-add", "Registrar ataque do catálogo", Hidden: true)];
        if (system is not null && (rules?.Has(ParanormalPursuits.Option) == true || s.State.Keys.Any(ParanormalPursuits.Reserved)))
        {
            progression = progression with { Pursuit = ParanormalPursuits.Read(system, s) };
            actions = [.. actions, new("pursuit-start", "Registrar perseguição", Hidden: true),
                new("pursuit-roll", "Rolar teste de perseguição", Hidden: true),
                new("pursuit-support", "Rolar teste auxiliar de perseguição", Hidden: true),
                new("pursuit-confirm", "Confirmar resultado de perseguição", Hidden: true),
                new("pursuit-close", "Encerrar perseguição", Hidden: true)];
        }
        if (system is not null && rules?.Has(EstudosToxicology.Option) == true)
        {
            actions = [.. actions, .. EstudosToxicology.Actions];
            progression = progression with { Toxicology = EstudosToxicology.Read(s,system) };
        }
        if (system is not null && rules?.Has(EstudosEngineering.Option) == true)
        {
            progression = progression with { Engineering = EstudosEngineering.Tiers };
            actions = [.. actions, new("engineering-roll", "Rolar etapa de projeto", Hidden: true),
                new("engineering-defect", "Rolar defeito de fabricação", Hidden: true)];
        }
        if (system?.Fields.Any(field => field.Key == "nex" && field.Type == "number") == true)
        {
            var rituals = ParanormalRituals.Read(s, progression);
            progression = progression with { Rituals = rituals };
            actions = [.. actions, new("ritual-register", "Registrar aprendizado", Hidden: true),
                new("ritual-assess", "Consultar conjuração", Hidden: true),
                new("ritual-known-cost", "Rolar ou consultar Custo do Paranormal", Hidden: true),
                new("ritual-known-effect", "Rolar efeito de ritual conhecido", Hidden: true)];
            if (rituals.FieldStudy)
                actions = [.. actions, new("ritual-study-check", "Rolar estudo de ritual", Hidden: true)];
            if (rituals.UnknownAllowed)
                actions = [.. actions, new("ritual-unknown-check", "Rolar tentativa de ritual desconhecido", Hidden: true),
                    new("ritual-disaster", "Rolar desastre paranormal", Hidden: true)];
        }
        if (progression.SpecialTraining is { Length: > 0 } special)
            actions = [.. actions, new("survivor-training", "Treinamento especial", Options: special, Hidden: true)];
        if (progression.SurvivorStage is > 0 and < 5)
            actions = [.. actions, new("survivor-stage", "Avançar estágio após a missão", Hidden: true)];
        if (progression.SurvivorStage == 0 && !progression.IndependentNex && system?.Fields.Any(f => f.Key == "nex" && f.Type == "number") == true)
            actions = [.. actions, new("nex-advance", "Avançar NEX", Hidden: true)];
        if (progression.IndependentNex)
            actions = [.. actions, new("experience-level", "Registrar nível confirmado", "Nível"),
                new("nex-exposure", "Registrar exposição confirmada", Options: [
                    new("branda", "Branda"), new("moderada", "Moderada"), new("profunda", "Profunda"), new("total", "Total"),
                    new("ritual-1", "Ritual de 1º círculo"), new("ritual-2", "Ritual de 2º círculo"),
                    new("ritual-3", "Ritual de 3º círculo"), new("ritual-4", "Ritual de 4º círculo")]),
                .. ParanormalExposureRules.Actions(s, progression.Nex)];
        if (system is not null && ParanormalAttributes.Supports(system))
        {
            var ledger = ParanormalAttributes.Read(s, level);
            progression = progression with { AttributeProgression = ledger };
            if (ledger.Initial is null) actions = [.. actions, new("attributes-assign", "Distribuir atributos iniciais", Hidden: true)];
            if (ledger.AvailableLevels.Length != 0 && ParanormalIdentity.Class(s) is "combatente" or "especialista" or "ocultista" or ParanormalSurvivor.Id)
                actions = [.. actions, new("attribute-increase", "Aumentar atributo", Hidden: true)];
            if (ParanormalTraining.Read(system, s, level) is { } training)
            {
                progression = progression with { Training = training };
                if (training.Origin is { Id: "amalgamado" } dual)
                {
                    var view = EstudosConsciousness.Read(s, system, level, dual);
                    progression = progression with { Consciousness = view, BaseResources = view.Shared ?? progression.BaseResources };
                    if (view.OtherName is not null)
                        actions = [.. actions, new("consciousness-switch", "Confirmar troca de consciência", Hidden: true),
                            new("consciousness-mission", "Escolher consciência inicial", Hidden: true)];
                    else actions = [.. actions, new("consciousness-create", "Vincular consciência", Hidden: true)];
                }
                if (training.Origin?.Limit is not null && progression.Consciousness?.OtherName is null)
                    actions = [.. actions, new("origin-use", "Registrar uso da origem", Hidden: true)];
                actions = [.. actions, new(training.Registered ? "training-advance" : "training-initial", "Registrar treinamento", Hidden: true)];
            }
        }
        if (rules?.Has("estudos-idiomas") == true && system?.Fields.Any(field => field.Key == EstudosLanguages.Field) == true)
        {
            actions = [.. actions, .. EstudosLanguages.Actions];
            progression = progression with { Languages = EstudosLanguages.Read(s) };
        }
        if (rules?.Has("estudos-atributos") == true && system is not null)
        {
            var mastery = EstudosMastery.Read(system, s);
            progression = progression with { Mastery = mastery };
            if (mastery.IntellectChoices.Length > 0)
                actions = [.. actions, new("estudos-intellect-skill", "Confirmar perícia de Intelecto", Hidden: true)];
        }
        if (rules?.Has(ParanormalNarrativeCombat.Option) == true)
        {
            progression = progression with { NarrativeCombat = true };
            if (system?.Fields.Any(field => field.Key == "per_iniciativa" && field.RollExpression is not null) == true)
                actions = [.. actions, new("initiative-narrative", "Calcular Iniciativa narrativa")];
        }
        var attributes = progression.ExtraAttributes;
        RuleStat[] studyStats = attributes is null ? [] :
        [
            new("Arremesso", $"{attributes.ThrowSquares} quadrados"), new("Deslocamento adicional", $"{attributes.AdditionalMovement} m"),
            new("Auxílios simultâneos", attributes.SimultaneousHelpers.ToString()), new("Pessoas protegidas", attributes.PeopleCovered.ToString()),
            new("Rodadas de corrida", attributes.SprintRounds.ToString()), new("Bônus em ataque à distância", attributes.RangedAttackBonus.ToString())
        ];
        return new("Ordem Paranormal 1.3", actions, [
            new("Nível", level.ToString()), new("NEX", $"{progression.Nex}%"),
            new("Limite básico de PE/turno", progression.EffortLimit.ToString()),
            new("PE gastos no turno", s.Get("pe_turno").ToString()),
            new("DT de rituais", (10 + level + s.N("presenca") + s.Get("dt_bonus")).ToString()),
            new("Carga sem penalidade / máxima", $"{capacity} / {capacity * 2}"),
            new("Estado", s.Get("morto") > 0 ? "Morto" : s.Get("morrendo") > 0 ? "Morrendo" : s.Health * 2 <= s.MaxHealth ? "Machucado" : "Ativo"),
            new("Estado mental", s.Get("insano") > 0 ? "Insano" : s.Get("enlouquecendo") > 0 ? "Enlouquecendo" : s.Sanity * 2 <= s.MaxSanity ? "Perturbado" : "Estável"),
            ..studyStats,
            ..(progression.Mastery is { DefenseBonus: > 0 } masteryDefense ? new RuleStat[] {
                new("Defesa por Vigor", $"+{masteryDefense.DefenseBonus}") } : []),
            ..(progression.Nex >= 25 && progression.IndependentNex ? new RuleStat[] {
                new("Ocultismo", "Permitido sem treino; +2 se treinado.") } : []),
            ..(progression.Nex >= 35 && progression.IndependentNex ? new RuleStat[] {
                new("PE por exposição", progression.ExposureEffort.ToString()) } : []),
            ..(progression.Nex >= 50 && progression.IndependentNex && string.IsNullOrWhiteSpace(s.Text("afinidade")) ? new RuleStat[] {
                new("Afinidade", "Elegível na próxima transcendência.") } : [])
        ], [
            new("limite_pe_bonus", "Ajuste ao limite de PE", -20, 20), new("dt_bonus", "Ajuste à DT de rituais", -50, 50),
            new("carga_bonus", "Espaços extras de carga", 0, 100), new("morrendo", "Morrendo", 0, 1),
            new("morto", "Morto", 0, 1), new("enlouquecendo", "Enlouquecendo", 0, 1), new("insano", "Insano", 0, 1),
            new("turnos_morrendo", "Turnos morrendo na cena", 0, 9999), new("turnos_loucura", "Turnos enlouquecendo na cena", 0, 9999)
        ], s.State, Progression: progression);
    }

    public static string Apply(RuleState s, RuleCommand command, ParanormalCampaignRules? rules = null, SystemDefinition? system = null)
    {
        var progression = ParanormalProgression.Read(s, rules);
        if (progression.SurvivorStage > 0 && command.Action is "experience-level" or "nex-advance" or "nex-exposure" or "inventory-rank")
            throw new ArgumentException("Sobreviventes avançam por estágio e não usam patente.");
        switch (command.Action)
        {
            case "limits-pin":
                RuleState.Require(command.Amount is 0 or 1 && progression.BaseResources is not null &&
                    !s.Fields.ContainsKey(EstudosConsciousness.Field) && ParanormalProgression.IsPinnedKey("op_fixo_" + command.Option),
                    "Escolha um máximo individual válido.");
                s.Set("op_fixo_" + command.Option, command.Amount);
                return command.Amount == 1 ? "Máximo personalizado preservado." : "Máximo liberado para revisão.";
            case "consciousness-create" or "consciousness-switch" or "consciousness-mission":
                return EstudosConsciousness.Apply(s, command, system!);
            case "study-mark" or "study-remove":
                return EstudosCatalogue.Record(s, command);
            case "power-free" or "power-class" or "path-select" or "determination-set":
                return ParanormalChoices.Apply(s, progression, command);
            case "origin-use":
                return EstudosOrigins.RegisterUse(s, command);
            case "ammo-set":
                RuleState.Require(rules?.Has("municao") == true, "Ative Contagem de Munição.");
                return WeaponActions.SetAmmunition(s, command);
            case "injury-test" or "injury-location" or "resolute-inspiration" or "resolute-recovery":
                return ParanormalOptionalRolls.Roll(s, command.Action, rules);
            case "custom-roll":
                RuleState.Require(command.Expression is { Length: > 0 and <= 80 }, "Informe uma fórmula de dados com até 80 caracteres.");
                var label = command.Option is { Length: > 0 and <= 80 } ? command.Option : "Rolagem personalizada";
                return $"{label}: {s.Roll(command.Expression!, multiplePools: true)}.";
            case "temporary-scene" or "temporary-manual" or "temporary-adjust":
                return ParanormalTemporaryPoints.Record(s, command);
            case "health-set":
                RuleState.Require(command.Amount <= s.MaxHealth, "O valor excede os PV máximos.");
                s.Health = command.Amount;
                return $"PV atualizados: {s.Health}/{s.MaxHealth}.";
            case "effort-set":
                RuleState.Require(command.Amount <= s.MaxMana, "O valor excede os PE máximos.");
                s.Mana = command.Amount;
                return $"PE atualizados: {s.Mana}/{s.MaxMana}.";
            case "sanity-set":
                RuleState.Require(command.Amount <= s.MaxSanity, "O valor excede a SAN máxima.");
                s.Sanity = command.Amount;
                return $"SAN atualizada: {s.Sanity}/{s.MaxSanity}.";
            case "spend":
                var cost = command.Amount + D20Conditions.CostIncrease(s);
                var spent = s.Get("pe_turno");
                var limit = progression.EffortLimit;
                RuleState.Require(spent + cost <= limit || command.Option == "minimum" && spent == 0,
                    "O gasto ultrapassa o limite do turno. A exceção exige uma habilidade no custo mínimo e nenhum gasto anterior.");
                ParanormalTemporaryPoints.SpendEffort(s, cost);
                s.Set("pe_turno", spent + cost);
                return $"Gasto confirmado de {cost} PE.";
            case "ritual-roll":
                if (!command.Narrative) return $"Efeito do ritual: {DamageFormula.Roll(command.Expression ?? "", s)}.";
                RuleState.Require(rules?.Has(ParanormalNarrativeCombat.Option) == true, "Habilite Combate Narrativo na campanha.");
                return $"Dano narrativo do ritual: {ParanormalNarrativeCombat.Damage(command.Expression ?? "", s, 1, "0", 0)}.";
            case "initiative-narrative":
                RuleState.Require(rules?.Has(ParanormalNarrativeCombat.Option) == true && system is not null, "Habilite Combate Narrativo na campanha.");
                return $"Iniciativa narrativa: {ParanormalNarrativeCombat.Initiative(D20Checks.Expression(system!, s, "per_iniciativa"))}.";
            case "weapon-catalogue-add":
                return ParanormalWeaponCatalogue.Add(system!, s, command.Option, command.Expression, command.WeaponModifications);
            case "ritual-concentration":
                var will = s.Roll(D20Checks.ParanormalExpression(s, "presenca", s.ParanormalSkill("per_vontade"), key: "per_vontade"));
                return command.Amount > 0 ? $"Concentração: Vontade {will}, DT {command.Amount}." : $"Concentração: Vontade {will}.";
            case "ritual-cost":
                var occultism = s.Roll(D20Checks.ParanormalExpression(s, "intelecto", s.ParanormalSkill("per_ocultismo"), key: "per_ocultismo"));
                return $"Custo paranormal: Ocultismo {occultism}, DT {20 + command.Amount}.";
            case "turn":
                s.Set("pe_turno", 0);
                return "Contador de PE do turno zerado.";
            case "scene":
                ParanormalTemporaryPoints.EndScene(s);
                if (rules?.Has(EstudosToxicology.Option) == true) EstudosToxicology.EndScene(s);
                if (s.Fields.ContainsKey(EstudosConsciousness.Field)) s.Set(EstudosOrigins.Used, 0);
                D20Conditions.EndScene(s);
                foreach (var key in new[] { "turnos_morrendo", "turnos_loucura", "pe_turno", "estabilizacoes_cena", "acalmado_cena" }) s.Set(key, 0);
                return "Durações e contadores da cena encerrados.";
            case "stabilize":
                RuleState.Require(s.Get("morrendo") > 0, "O personagem não está morrendo.");
                s.Set("morrendo", 0);
                s.Set("estabilizacoes_cena", s.Get("estabilizacoes_cena") + 1);
                return "Estabilização registrada.";
            case "calm":
                RuleState.Require(s.Get("enlouquecendo") > 0, "O personagem não está enlouquecendo.");
                s.Set("enlouquecendo", 0);
                s.Set("acalmado_cena", s.Get("acalmado_cena") + 1);
                return "Acalmado registrado.";
            case "stop-bleeding":
                s.Set("sangrando", 0);
                return "Fim do sangramento registrado.";
            case "breathe":
                foreach (var key in new[] { "cond_asfixiado", "asfixia_rodadas", "asfixia_testes", "asfixia_inconsciente" }) s.Set(key, 0);
                return "Retorno da respiração registrado.";
            case "sleep":
                return $"Recuperação no interlúdio: {RuleState.Recovery(progression.Level, command.Option)} PV e PE.";
            case "relax":
                RuleState.Require(command.Amount is >= 1 and <= 50, "Informe de 1 a 50 participantes.");
                return $"Recuperação no interlúdio: {RuleState.Recovery(progression.Level, command.Option) + command.Amount} SAN.";
            case "survivor-training":
                return ParanormalSurvivor.Train(system!, s, command.Option);
            case "survivor-stage":
                return ParanormalSurvivor.Advance(s, command.Amount);
            case "nex-advance":
                RuleState.Require(command.Amount > progression.Nex, "Informe o próximo NEX.");
                if (ParanormalProgression.ValidateNex(command.Amount, rules ?? new(), false) is { } invalid)
                    throw new ArgumentException(invalid);
                s.Field("nex", command.Amount);
                return $"NEX registrado: {command.Amount}%.";
            case "experience-level":
                RuleState.Require(rules is not null && command.Amount >= rules.InitialLevel && command.Amount <= rules.MaximumLevel,
                    "Nível fora da faixa da campanha.");
                s.Set(ParanormalProgression.LevelKey, command.Amount);
                return $"Nível registrado: {command.Amount}.";
            case "nex-exposure":
                RuleState.Require(rules is not null && s.Fields.ContainsKey("nex"), "Configure NEX na ficha.");
                var option = command.Option!;
                var exposure = option.StartsWith("ritual-", StringComparison.Ordinal)
                    ? ParanormalProgression.Exposure("ritual", option[^1] - '0')
                    : ParanormalProgression.Exposure(option);
                if (command.ExposureGain is { } reduced)
                {
                    RuleState.Require(!option.StartsWith("ritual-", StringComparison.Ordinal) && reduced >= 0 && reduced <= exposure,
                        "A redução de exposição deve ficar dentro do grau escolhido. Aprender ritual usa o círculo integral.");
                    exposure = reduced;
                }
                var nex = ParanormalProgression.ProgressNex(progression.Nex, exposure, rules!.MaximumNex);
                ParanormalProgression.ApplyExposure(s, progression.Level, nex);
                return $"NEX registrado: {nex}%.";
            case "nex-social":
            case "nex-physical":
            case "nex-effort":
                return ParanormalExposureRules.ApplyChoice(s, command);
            case "attributes-assign":
                return ParanormalAttributes.Assign(s, command.InitialAttributes);
            case "attribute-increase":
                return ParanormalAttributes.Increase(s, progression.Level, command.Amount, command.Option ?? "");
            case "training-initial":
            case "training-advance":
                return ParanormalTraining.Apply(system ?? throw new ArgumentException("A ficha não oferece a distribuição de perícias."), s, progression.Level, command);
            case "inventory-rank":
                return ParanormalInventory.ChooseRank(s, command.Option);
            case "estudos-intellect-skill":
                RuleState.Require(rules?.Has("estudos-atributos") == true && system is not null, "Habilite os usos extras de atributos na campanha.");
                return EstudosMastery.Choose(system!, s, command.Option);
            default:
                if (EstudosLanguages.Handles(command.Action)) return EstudosLanguages.Apply(s, command);
                if (ParanormalRituals.Handles(command.Action)) return ParanormalRituals.Apply(s, command, progression);
                if (system is not null && ParanormalPursuits.Handles(command.Action)) return ParanormalPursuits.Apply(system, s, command);
                if (system is not null && command.Action.StartsWith("tox-", StringComparison.Ordinal)) return EstudosToxicology.Apply(system, s, command);
                if (system is not null && EstudosEngineering.Handles(command.Action)) return EstudosEngineering.Apply(system, s, command);
                throw new ArgumentException("Ação desconhecida.");
        }
    }
}
