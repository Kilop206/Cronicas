namespace Chronicles.Domain;

public static class ParanormalThreatManeuvers
{
    public static int SizeModifier(string size) => size switch {
        "tiny"=>-5,"small"=>-2,"medium"=>0,"large"=>2,"huge"=>5,"colossal"=>10,
        _=>throw new ArgumentException("Tamanho de manobra inválido.") };
}
