public static class ParanormalThreatManeuverTests
{
    public static void Run()
    {
        var sheet = new ParanormalThreatSheet { Kind = "human", Attributes = new(4, 3, 1, 1, 1), Size = "large", ManeuverProfile = new(true, "forca", 5, false) };
        var rolled = ParanormalThreatRules.Apply(sheet, 30, 30, new("maneuver", Circumstance: -1), _ => 7);
        if (rolled.Rolls is not [{ Expression: "3d20kh1+6", Total: 13 }] || rolled.Sheet != sheet)
            throw new InvalidOperationException("The opposed maneuver includes size and circumstance without resolving a defender.");
        var incorporeal = sheet with { Kind = "paranormal", Incorporeal = true, ManeuverProfile = new(true,"agilidade",5,true) };
        var ghost = ParanormalThreatRules.Apply(incorporeal, 30, 30, new("maneuver"), _ => 7);
        if (ghost.Rolls is not [{ Expression: "4d20kh1+5" }]) throw new InvalidOperationException("Incorporeal maneuvers use Agility.");
    }
}
