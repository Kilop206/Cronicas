using System.Globalization;

namespace Chronicles.Domain;

public sealed record RitualCommand(string Variant = "base", string Source = "class", int Stage = 1,
    bool Confirmed = false, int? ActualEffort = null, bool Secondary = false);
public sealed record KnownRitual(string Id, string Name, string Element, int Circle, int Acquisition);
public sealed record RitualLearningSlot(int Level, int Remaining, int MaximumCircle);
public sealed record ParanormalRitualView(KnownRitual[] Known, RitualLearningSlot[] ClassSlots, int MaximumCircle,
    int PowerSlots, int PowerCircle, bool FieldStudy, bool UnknownAllowed);

public static class ParanormalRituals
{
    public const string SlowLearning = "aprendizado-lento";
    public const string FieldLearning = "aprendizado-em-campo";
    public const string UnknownRitual = "rituais-desconhecidos";
    private const string Prefix = "op_ritual_";
    private const int Power = 30, Study = 31, Granted = 32;
    // O custo básico também é exposto pelo catálogo para consulta antes do aprendizado.

    public static bool Handles(string action) => action is "ritual-register" or "ritual-assess" or "ritual-study-check" or
        "ritual-known-cost" or "ritual-known-effect" or "ritual-unknown-check" or "ritual-disaster";
    public static bool IsQuery(string action) => Handles(action) && action != "ritual-register";
    public static bool Reserved(string key) => key.StartsWith(Prefix, StringComparison.Ordinal);
    private static string Key(RitualDefinition ritual) => Prefix + ritual.Id;
    private static int ClassCircle(int level) => level switch { >= 17 => 4, >= 11 => 3, >= 5 => 2, >= 1 => 1, _ => 0 };
    private static int PowerCircle(int nex) => nex switch { >= 75 => 3, >= 45 => 2, _ => 1 };
    private static bool IsOccultist(RuleState state) => ParanormalIdentity.Class(state) == "ocultista";

    public static ParanormalRitualView Read(RuleState state, ParanormalProgressionView progression)
    {
        var known = state.State.Where(pair => Reserved(pair.Key))
            .Select(pair => (Entry: ParanormalRitualCatalogue.Get(pair.Key[Prefix.Length..]), Acquisition: pair.Value))
            .Where(item => item.Entry is not null)
            .Select(item => new KnownRitual(item.Entry!.Id, item.Entry.Name, item.Entry.Element, item.Entry.Circle, item.Acquisition))
            .OrderBy(ritual => ritual.Circle).ThenBy(ritual => ritual.Name, StringComparer.Ordinal).ToArray();
        var fieldStudy = state.CampaignRules?.Has(FieldLearning) == true && IsOccultist(state);
        var slow = state.CampaignRules?.Has(SlowLearning) == true;
        var occultist = IsOccultist(state);
        var latest = occultist ? Math.Clamp(progression.Level, 0, 20) : 0;
        var slots = Enumerable.Range(1, latest).Where(level => level == 1 || !fieldStudy && (!slow || level % 2 == 1))
            .Select(level => new RitualLearningSlot(level, (level == 1 ? 3 : 1) - known.Count(item => item.Acquisition == level), ClassCircle(level)))
            .Where(slot => slot.Remaining > 0).ToArray();
        var initiated = progression.SurvivorStage >= 4 && ParanormalSurvivor.Path(state, "esoterico");
        if (initiated && known.All(item => item.Acquisition != 4)) slots = [new RitualLearningSlot(4,1,1)];
        var maximum = Math.Max(initiated ? 1 : occultist ? ClassCircle(latest) : 0, known.Select(item => item.Circle).DefaultIfEmpty(0).Max());
        return new(known, slots, maximum, Math.Max(0, state.N("intelecto") - known.Count(item => item.Acquisition == Power)),
            PowerCircle(progression.Nex), fieldStudy, state.CampaignRules?.Has(UnknownRitual) == true);
    }

    public static bool NeedsMaster(ParanormalCampaignRules? rules, RuleCommand command)
    {
        if (command.Action != "ritual-register") return false;
        var origin = command.Ritual?.Source ?? "class";
        return origin != "class" || ParanormalRitualCatalogue.Get(command.Option) is { } ritual &&
            rules?.ApprovalRequired.Any(key => key == ritual.Material || key == ritual.Id) == true;
    }

    internal static void RetainInitiated(RuleState state)
    {
        var ritual = state.State.SingleOrDefault(item => Reserved(item.Key) && item.Value == 4);
        RuleState.Require(ritual.Key is not null, "Escolha o ritual de Iniciado antes do treinamento.");
        state.Set(ritual.Key!, Granted);
    }

    public static string? Validate(RuleState state)
    {
        foreach (var pair in state.State.Where(pair => Reserved(pair.Key)))
        {
            var ritual = ParanormalRitualCatalogue.Get(pair.Key[Prefix.Length..]);
            if (ritual is null || pair.Value is not (>= 1 and <= 20 or Power or Study or Granted) ||
                pair.Value <= 20 && (ritual.RequiredPath is not null || ritual.Circle > ClassCircle(pair.Value)) ||
                pair.Value is Power or Study && ritual.RequiredPath is not null)
                return "Registro de aprendizado ritualístico inválido.";
        }
        var classLimits = state.State.Where(pair => Reserved(pair.Key) && pair.Value <= 20)
            .GroupBy(pair => pair.Value).Any(group => group.Count() > (group.Key == 1 ? 3 : 1));
        return classLimits ? "Vagas de aprendizado ritualístico excedidas." : null;
    }

    public static string Apply(RuleState state, RuleCommand command, ParanormalProgressionView progression)
    {
        var ritual = ParanormalRitualCatalogue.Get(command.Option) ?? throw new ArgumentException("Selecione um ritual do catálogo.");
        var input = command.Ritual ?? new();
        var view = Read(state, progression);
        var registered = state.Get(Key(ritual)) != 0;
        // A later edit to permitted materials does not revoke knowledge already recorded.
        RuleState.Require(registered || ParanormalRitualCatalogue.Available(ritual, state.CampaignRules),
            "O material do ritual não está disponível nesta campanha.");
        switch (command.Action)
        {
            case "ritual-register":
                return Register(state, ritual, input, progression, view);
            case "ritual-study-check":
                CheckStudy(ritual, view, registered);
                RuleState.Require(input.Confirmed, "Confirme a ação de interlúdio e a fonte de estudo com a mesa.");
                var studyDifficulty = 15 + ritual.Circle * 5;
                var studyTotal = RollOccultism(state, command.Circumstance);
                var studyPassed = D20Checks.Passed(state, studyTotal, studyDifficulty, true);
                return $"{ritual.Name}: Ocultismo {studyTotal}, DT {studyDifficulty} ({(studyPassed ? "sucesso" : "falha")}). A mesa confirma o aprendizado.";
            case "ritual-disaster":
                VerifyUnknown(state, ritual, view, registered, input);
                return RollDisaster(state, ritual, progression);
        }

        var unknown = command.Action == "ritual-unknown-check";
        if (unknown) VerifyUnknown(state, ritual, view, registered, input);
        else RuleState.Require(registered, "Registre o ritual conhecido antes de consultar a conjuração.");
        var variant = Variant(ritual, input, view, state, unknown);
        var effort = input.ActualEffort ?? (ritual.BaseEffort + (variant?.ExtraEffort ?? 0));
        RuleState.Require(effort is >= 1 and <= 100, "Informe o custo final entre 1 e 100 PE.");
        var ritualDt = RitualDifficulty(state, progression.Level);
        var costDt = 20 + effort;
        var fear = ritual.Element == "medo";
        var fearLoss = input.Variant switch { "discente" => 2, "verdadeiro" => 3, _ => 1 };
        return command.Action switch
        {
            "ritual-assess" => $"{ritual.Name}: {effort} PE, DT de resistência {ritualDt}. " + EffortSummary(state, progression.Level, effort) +
                (fear ? $"Medo: {effort} SAN e {fearLoss} SAN máxima para a mesa registrar." : $"Custo do Paranormal: Ocultismo DT {costDt}."),
            "ritual-known-cost" when fear => $"{ritual.Name}: {effort} SAN e {fearLoss} SAN máxima. A mesa registra as perdas.",
            "ritual-known-cost" => CastCheck(state, ritual, costDt, costDt, effort, command.Circumstance, false),
            "ritual-unknown-check" => CastCheck(state, ritual, costDt + 5, costDt, effort, command.Circumstance, true, fearLoss),
            "ritual-known-effect" => RollEffect(state, ritual, variant, input, command.Narrative),
            _ => throw new ArgumentException("Ação de ritual inválida.")
        };
    }

    private static string Register(RuleState state, RitualDefinition ritual, RitualCommand input, ParanormalProgressionView progression,
        ParanormalRitualView view)
    {
        RuleState.Require(state.Get(Key(ritual)) == 0, "O ritual já está registrado.");
        switch (input.Source)
        {
            case "class":
                var slot = view.ClassSlots.FirstOrDefault(item => item.Level == input.Stage);
                RuleState.Require(slot is not null && ritual.RequiredPath is null && ritual.Circle <= slot.MaximumCircle,
                    "Selecione uma vaga disponível de classe e um círculo permitido nesse marco.");
                state.Set(Key(ritual), input.Stage);
                break;
            case "power":
                RuleState.Require(input.Confirmed && view.PowerSlots > 0 && ritual.RequiredPath is null && ritual.Circle <= view.PowerCircle,
                    "Confirme Aprender Ritual e confira o limite de Intelecto e o círculo permitido pelo NEX.");
                state.Set(Key(ritual), Power);
                break;
            case "study":
                CheckStudy(ritual, view, false);
                RuleState.Require(input.Confirmed, "Confirme o estudo bem-sucedido antes de registrar o ritual.");
                state.Set(Key(ritual), Study);
                break;
            case "granted":
                RuleState.Require(input.Confirmed && ritual.RequiredPath is not null && PathMatches(state, ritual) &&
                    (ritual.Material != ParanormalOriginCatalogue.Core || progression.Level >= 20),
                    "Confirme a habilidade da trilha exigida pelo ritual.");
                state.Set(Key(ritual), Granted);
                break;
            default: throw new ArgumentException("Fonte de aprendizado inválida.");
        }
        if (!progression.IndependentNex || state.CampaignRules is not { } rules) return $"{ritual.Name} registrado.";
        var nex = ParanormalProgression.ProgressNex(progression.Nex, ritual.Circle, rules.MaximumNex);
        ParanormalProgression.ApplyExposure(state, progression.Level, nex);
        return $"{ritual.Name} registrado. NEX {nex}%.";
    }

    private static void CheckStudy(RitualDefinition ritual, ParanormalRitualView view, bool registered) =>
        RuleState.Require(view.FieldStudy && !registered && ritual.RequiredPath is null && ritual.Circle <= view.MaximumCircle,
            "O estudo em campo exige um ritual desconhecido de um círculo acessível ao ocultista.");

    private static void VerifyUnknown(RuleState state, RitualDefinition ritual, ParanormalRitualView view, bool registered, RitualCommand input) =>
        RuleState.Require(view.UnknownAllowed && !registered && ritual.RequiredPath is null && input.Confirmed &&
            ParanormalTraining.Bonus(state, "per_ocultismo") >= 5,
            "Confirme a referência e as etapas da conjuração. Rituais desconhecidos exigem treinamento em Ocultismo e a regra opcional.");

    private static RitualVariant? Variant(RitualDefinition ritual, RitualCommand input, ParanormalRitualView view, RuleState state, bool unknown)
    {
        if (input.Variant == "base") return null;
        var variant = input.Variant switch { "discente" => ritual.Discente, "verdadeiro" => ritual.Verdadeiro, _ => null };
        var maximum = view.MaximumCircle + (unknown ? 1 : 0);
        RuleState.Require(variant is not null && variant.MinimumCircle <= maximum &&
            (!variant.Affinity || SameText(ritual.Element, state.Text("afinidade"))),
            "A forma exige acesso ao círculo ou afinidade indicados no catálogo.");
        return variant;
    }

    private static bool SameText(string left, string right) => CultureInfo.InvariantCulture.CompareInfo.Compare(
        left, right.Trim(), CompareOptions.IgnoreCase | CompareOptions.IgnoreNonSpace) == 0;

    private static bool PathMatches(RuleState state, RitualDefinition ritual) =>
        ritual.RequiredPath is { } path && SameText(path.Replace('-', ' '), state.Text("trilha").Replace('-', ' '));

    private static int RitualDifficulty(RuleState state, int level) => 10 + level + state.N("presenca") + state.Get("dt_bonus");

    private static string EffortSummary(RuleState state, int level, int effort)
    {
        var remaining = Math.Max(0, ParanormalOriginBenefits.EffortLimit(state, level) - state.Get("pe_turno"));
        return $"Disponível na ficha: {state.Mana} PE. Margem no limite do turno: {remaining} PE. " +
            (effort > remaining ? "Confira com a mesa a exceção de custo mínimo e os ajustes de limite. " : "");
    }

    private static int RollOccultism(RuleState state, int circumstance) =>
        state.Roll(D20Checks.ParanormalExpression(state, "intelecto", state.ParanormalSkill("per_ocultismo") + circumstance, key: "per_ocultismo"));

    private static string CastCheck(RuleState state, RitualDefinition ritual, int checkDifficulty, int costDifficulty, int effort, int circumstance,
        bool unknown, int fearLoss = 1)
    {
        if (ritual.Element == "medo" && !unknown) throw new ArgumentException("Rituais de Medo registram perda direta de SAN.");
        var total = RollOccultism(state, circumstance);
        var success = D20Checks.Passed(state, total, checkDifficulty, true);
        var result = $"Ocultismo {total}, DT {checkDifficulty}.";
        if (unknown)
        {
            result += success ? " Conjuração bem-sucedida." : " Conjuração falhou. A mesa pode rolar o desastre paranormal.";
            if (success && ritual.Element == "medo") result += $" Custo a registrar: {effort} SAN e {fearLoss} SAN máxima.";
        }
        if (ritual.Element != "medo" && !D20Checks.Passed(state, total, costDifficulty, true))
            result += total <= costDifficulty - 5 ? $" Custo a registrar: {effort} SAN e 1 SAN máxima." : $" Custo a registrar: {effort} SAN.";
        return result;
    }

    private static string RollEffect(RuleState state, RitualDefinition ritual, RitualVariant? advanced, RitualCommand input, bool narrative)
    {
        var secondary = input.Variant == "base" ? ritual.Secondary : advanced?.Secondary;
        var formula = input.Secondary ? secondary?.Formula : input.Variant == "base" ? ritual.Formula : advanced?.Formula;
        var kind = input.Secondary ? secondary?.Kind : ritual.FormulaKind;
        RuleState.Require(formula is not null, "Use a rolagem de fórmula livre para este efeito.");
        if (narrative)
        {
            RuleState.Require(kind == "dano" && state.CampaignRules?.Has(ParanormalNarrativeCombat.Option) == true,
                "O dano fixo exige Combate Narrativo e um efeito de dano.");
            return $"{ritual.Name}: dano narrativo {ParanormalNarrativeCombat.Damage(formula!, state, 1, "0", 0)}.";
        }
        return $"{ritual.Name}: {kind} {DamageFormula.Roll(formula!, state)}. A mesa aplica o resultado.";
    }

    private static string RollDisaster(RuleState state, RitualDefinition ritual, ParanormalProgressionView progression) =>
        state.Die(8) switch
        {
            1 => $"Consumido pelo Outro Lado. Criatura do mesmo elemento, VD de referência {4 * progression.Nex}.",
            2 => $"Surto elemental: {DamageFormula.Roll($"{3 * ritual.Circle}d12", state)} de dano de {ritual.Element} ao conjurador e em raio de 9 m. Outros seres: Reflexos DT {RitualDifficulty(state, progression.Level) + 5} reduz à metade.",
            3 => $"Assalto psíquico: {DamageFormula.Roll($"{2 * ritual.Circle}d10", state)} de dano mental.",
            4 => "Decrepitude motora: −1 Agilidade permanente e desprevenido até o fim da cena.",
            5 => "Definhamento muscular: −1 Força permanente e debilitado até o fim da cena.",
            6 => "Oblívio mental: −1 Intelecto permanente e esmorecido até o fim da cena.",
            7 => "Eu perdido: −1 Presença permanente e alquebrado até o fim da cena.",
            _ => "Dor profunda: −1 Vigor permanente e enjoado até o fim da cena."
        };
}
