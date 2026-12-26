#!/usr/bin/env python3
"""Write simple PNG app icons without third-party image libraries."""

from __future__ import annotations

import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "public" / "icons"


def chunk(tag: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def write_png(path: Path, size: int) -> None:
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            nx = x / (size - 1)
            ny = y / (size - 1)
            # Rounded-square background.
            inset = 0.08
            radius = 0.18
            dx = min(nx - inset, 1 - inset - nx)
            dy = min(ny - inset, 1 - inset - ny)
            inside = dx >= 0 and dy >= 0 and (dx >= radius or dy >= radius or (radius - dx) ** 2 + (radius - dy) ** 2 <= radius ** 2)
            if not inside:
                row.extend((11, 17, 32, 0))
                continue
            r, g, b = 11, 17, 32
            # Rising line.
            line_y = 0.68 - 0.38 * nx
            if abs(ny - line_y) < 0.045 and 0.18 < nx < 0.82:
                r, g, b = 56, 189, 248
            # End dot.
            if (nx - 0.78) ** 2 + (ny - 0.30) ** 2 < 0.012:
                r, g, b = 34, 197, 94
            row.extend((r, g, b, 255))
        rows.append(bytes(row))
    raw = b"".join(rows)
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    path.write_bytes(png)


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    write_png(ROOT / "icon-192.png", 192)
    write_png(ROOT / "icon-512.png", 512)
    write_png(ROOT / "apple-touch-icon.png", 180)
    write_png(ROOT / "favicon-32.png", 32)


if __name__ == "__main__":
    main()
