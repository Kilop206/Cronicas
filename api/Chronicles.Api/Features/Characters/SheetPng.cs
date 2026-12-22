using System.Buffers.Binary;
using System.IO.Compression;

namespace Chronicles.Api;

internal static class SheetPng
{
    internal const int MaxBytes = 1_048_576;
    private static ReadOnlySpan<byte> Signature => [137, 80, 78, 71, 13, 10, 26, 10];

    internal static byte[]? Normalize(byte[] source)
    {
        if (source.Length > MaxBytes || !source.AsSpan().StartsWith(Signature)) return null;
        using var compressed = new MemoryStream();
        var offset = Signature.Length;
        var rowLength = 0;
        var height = 0;
        var ended = false;
        var header = Array.Empty<byte>();
        for (var chunks = 0; offset <= source.Length - 12 && chunks < 1024; chunks++)
        {
            var length = BinaryPrimitives.ReadInt32BigEndian(source.AsSpan(offset));
            if (length < 0 || length > source.Length - offset - 12) return null;
            var type = source.AsSpan(offset + 4, 4);
            var value = source.AsSpan(offset + 8, length);
            offset += 12 + length;
            if (type.SequenceEqual("IHDR"u8))
            {
                if (chunks != 0 || length != 13) return null;
                var width = BinaryPrimitives.ReadInt32BigEndian(value);
                height = BinaryPrimitives.ReadInt32BigEndian(value[4..]);
                if (width is < 1 or > 768 || height is < 1 or > 768 || value[8] != 8 || value[9] is not (2 or 6) ||
                    value[10] != 0 || value[11] != 0 || value[12] != 0) return null;
                header = value.ToArray();
                rowLength = width * (value[9] == 2 ? 3 : 4) + 1;
            }
            else if (rowLength == 0) return null;
            else if (type.SequenceEqual("IDAT"u8)) compressed.Write(value);
            else if (type.SequenceEqual("IEND"u8))
            {
                ended = length == 0 && offset == source.Length;
                break;
            }
            else if ((type[0] & 32) == 0) return null;
        }
        if (!ended || compressed.Length == 0) return null;

        var scanlines = new byte[rowLength * height];
        try
        {
            compressed.Position = 0;
            using var decoder = new ZLibStream(compressed, CompressionMode.Decompress, leaveOpen: true);
            decoder.ReadExactly(scanlines);
            if (decoder.ReadByte() != -1) return null;
        }
        catch (Exception error) when (error is InvalidDataException or EndOfStreamException) { return null; }
        for (var row = 0; row < height; row++) if (scanlines[row * rowLength] > 4) return null;

        using var image = new MemoryStream();
        image.Write(Signature);
        WriteChunk(image, "IHDR"u8, header);
        compressed.SetLength(0);
        using (var encoder = new ZLibStream(compressed, CompressionLevel.Fastest, leaveOpen: true)) encoder.Write(scanlines);
        WriteChunk(image, "IDAT"u8, compressed.GetBuffer().AsSpan(0, (int)compressed.Length));
        WriteChunk(image, "IEND"u8, []);
        return image.Length <= MaxBytes ? image.ToArray() : null;
    }

    private static void WriteChunk(Stream output, ReadOnlySpan<byte> type, ReadOnlySpan<byte> data)
    {
        Span<byte> number = stackalloc byte[4];
        BinaryPrimitives.WriteInt32BigEndian(number, data.Length);
        output.Write(number);
        output.Write(type);
        output.Write(data);
        var crc = UpdateCrc(UpdateCrc(uint.MaxValue, type), data) ^ uint.MaxValue;
        BinaryPrimitives.WriteUInt32BigEndian(number, crc);
        output.Write(number);
    }

    private static uint UpdateCrc(uint crc, ReadOnlySpan<byte> data)
    {
        foreach (var value in data)
        {
            crc ^= value;
            for (var bit = 0; bit < 8; bit++) crc = (crc >> 1) ^ ((crc & 1) == 1 ? 0xedb88320u : 0);
        }
        return crc;
    }
}
