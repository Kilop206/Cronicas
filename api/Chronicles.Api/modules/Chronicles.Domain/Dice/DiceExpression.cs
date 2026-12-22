using System.Globalization;
using System.Text.RegularExpressions;

namespace Chronicles.Domain;

public sealed partial class DiceExpression
{
    public const int MaximumLength = 80;
    private const int MaximumDice = 40;
    private readonly Pool[] pools;
    public int Modifier { get; }
    public int Count => pools.Sum(pool => pool.Count);
    public int Sides => pools.Length == 1 ? pools[0].Sides : throw new InvalidOperationException("A expressão tem mais de um grupo de dados.");

    private DiceExpression(Pool[] pools, int modifier) => (this.pools, Modifier) = (pools, modifier);

    [GeneratedRegex(@"\G(?<sign>[+-]?)(?:(?<count>[1-9][0-9]?)?d(?<sides>[1-9][0-9]{0,2})(?:(?<keep>kh|kl)(?<kept>[1-9][0-9]?))?|(?<constant>[0-9]{1,4}))", RegexOptions.CultureInvariant | RegexOptions.IgnoreCase)]
    private static partial Regex Term();

    [GeneratedRegex(@"\A[1-9][0-9]?d(?:4|6|8|10|12|20|100)(?:kh1|kl1)?(?:[+-][0-9]{1,4})?\z", RegexOptions.CultureInvariant | RegexOptions.IgnoreCase)]
    private static partial Regex SinglePool();

    public static bool TryParse(string? source, out DiceExpression? expression)
    {
        expression = null;
        return source is { Length: <= 40 } && SinglePool().IsMatch(source.Trim()) && TryParseRoll(source, out expression);
    }

    public static bool TryParseRoll(string? source, out DiceExpression? expression)
    {
        expression = null;
        if (source is null || source.Length > MaximumLength) return false;
        var input = source.Trim();
        var pools = new List<Pool>();
        var count = 0;
        var modifier = 0;
        var position = 0;
        var terms = 0;
        while (position < input.Length)
        {
            var match = Term().Match(input, position);
            if (!match.Success || ++terms > 12 || position != 0 && !match.Groups["sign"].ValueSpan.ContainsAny('+', '-')) return false;
            position += match.Length;
            var sign = match.Groups["sign"].Value == "-" ? -1 : 1;
            if (match.Groups["constant"] is { Success: true } constant)
            {
                modifier += sign * int.Parse(constant.ValueSpan, CultureInfo.InvariantCulture);
                continue;
            }

            var quantity = match.Groups["count"] is { Success: true } amount ? int.Parse(amount.ValueSpan, CultureInfo.InvariantCulture) : 1;
            var sides = int.Parse(match.Groups["sides"].ValueSpan, CultureInfo.InvariantCulture);
            var keep = match.Groups["kept"] is { Success: true } selection ? int.Parse(selection.ValueSpan, CultureInfo.InvariantCulture) : (int?)null;
            count += quantity;
            if (sides is < 2 or > 100 || count > MaximumDice || keep >= quantity) return false;
            pools.Add(new Pool(quantity, sides, sign, keep, match.Groups["keep"].Value.Equals("kl", StringComparison.OrdinalIgnoreCase)));
        }
        if (pools.Count == 0 || Math.Abs(modifier) > 9999) return false;
        expression = new DiceExpression(pools.ToArray(), modifier);
        return true;
    }

    public DiceResult Roll(Func<int, int> draw)
    {
        var rolls = new List<int>();
        var kept = new List<int>();
        var total = Modifier;
        foreach (var pool in pools)
        {
            var start = rolls.Count;
            for (var index = 0; index < pool.Count; index++)
            {
                var result = draw(pool.Sides);
                if (result < 1 || result > pool.Sides) throw new ArgumentOutOfRangeException(nameof(draw));
                rolls.Add(result);
            }
            var indexes = Enumerable.Range(start, pool.Count);
            if (pool.Keep is { } limit)
                indexes = (pool.Low ? indexes.OrderBy(index => rolls[index]) : indexes.OrderByDescending(index => rolls[index]))
                    .Take(limit).Order();
            foreach (var index in indexes)
            {
                kept.Add(index);
                total += pool.Sign * rolls[index];
            }
        }
        return new DiceResult(rolls.ToArray(), kept.ToArray(), total);
    }

    private sealed record Pool(int Count, int Sides, int Sign, int? Keep, bool Low);
}

public sealed record DiceResult(int[] Rolls, int[] KeptIndexes, int Total);
