#!/usr/bin/env python3
"""Check all 256 µCOM-43 opcodes against the pinned MAME disassembler and exercise the CLI."""

import re
import runpy
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "disassemble-808.py"
api = runpy.run_path(str(SCRIPT))
decode, listing = api["decode"], api["listing"]
SIZE = 2048


def upstream_tables():
    source = (ROOT / "vendor" / "mame-ucom4-disasm" / "ucom4d.cpp").read_text()
    source = re.sub(r"//[^\n]*", "", source)
    def table(name):
        match = re.search(r"::" + name + r"\[[^]]*\]\s*=\s*\{([^}]+)};", source)
        if not match:
            raise AssertionError(f"missing MAME table {name}")
        return match.group(1)
    names = re.findall(r'"([^"]+)"', table("s_mnemonics"))
    widths = list(map(int, re.findall(r"\d+", table("s_bits"))))
    assert len(names) == len(widths)
    opcodes = ["?" if code == "0" else code[1:] for code in re.findall(r"\bm[A-Z]+\b|\b0\b", table("ucom4_mnemonic"))]
    return opcodes, dict(zip(names, widths))


class DisassemblerTests(unittest.TestCase):
    def test_all_encodings_and_operand_widths(self):
        names, widths = upstream_tables()
        self.assertEqual(len(names), 256)
        pc = 0x2a5
        rom = bytearray(SIZE)
        for opcode, name in enumerate(names):
            bits_in_arg, bits_in_op = divmod(widths[name], 10)
            for arg in (0x00, 0xf5, 0xff):
                with self.subTest(opcode=hex(opcode), arg=hex(arg)):
                    rom[pc:pc + 2] = bytes([opcode, arg])
                    result = decode(rom, pc)
                    self.assertEqual(result.raw, bytes([opcode, arg]) if bits_in_arg else bytes([opcode]))
                    if name == "?":
                        self.assertEqual((result.mnemonic, result.operand, result.note), (".byte", f"${opcode:02X}", "unknown opcode"))
                        continue
                    self.assertEqual(result.mnemonic, name)
                    value = (((opcode & ((1 << bits_in_op) - 1)) << bits_in_arg)
                             | (arg & ((1 << bits_in_arg) - 1)))
                    if name == "JCP":
                        expected = f"${0x280 | value:03X}"
                    elif name == "CZP":
                        expected = f"${4 * value:03X}"
                    elif name in ("JMP", "CAL"):
                        expected = f"${value:03X}"
                    elif bits_in_op + bits_in_arg > 4:
                        expected = f"${value:02X}"
                    elif bits_in_op + bits_in_arg:
                        expected = str(value)
                    else:
                        expected = ""
                    self.assertEqual(result.operand, expected)

    def test_jcp_uses_pc_after_opcode_fetch_on_every_page(self):
        rom = bytes([0xd5]) * SIZE
        for base in range(0, SIZE, 0x100):
            for low, expected_low in ((0x3e, 0x15), (0x3f, 0x55), (0x7f, 0x95), (0xbf, 0xd5), (0xfe, 0xd5), (0xff, 0x15)):
                with self.subTest(pc=hex(base + low)):
                    self.assertEqual(decode(rom, base + low).operand, f"${base + expected_low:03X}")

    def test_wrapped_fetch_and_physical_listing(self):
        rom = bytearray(SIZE)
        for base in range(0, SIZE, 0x100):
            rom[base], rom[base + 0xff] = 0x33, 0xa6
        for base in range(0, SIZE, 0x100):
            pc = base + 0xff
            result = decode(rom, pc)
            self.assertEqual(result.raw, b"\xa6\x33")
            self.assertEqual(result.operand, "$633")
            self.assertIn(f"${base:03X}", result.note)
            lines = list(listing(rom, pc, min(SIZE, pc + 2)))
            self.assertEqual(lines[0], f"{pc:03X}  A6 33  JMP   $633  ; operand at ${base:03X} (page wrap)")
            if pc + 1 < SIZE:
                self.assertEqual(lines[1], f"{pc + 1:03X}  33     IND")

    def test_range_delimits_starts_and_linear_sweep_skips_immediate(self):
        rom = bytearray(SIZE)
        # 2-byte immediate across a 64-byte jump block, with a following unknown byte.
        rom[0x33f:0x342] = b"\x1e\x2b\x45"
        self.assertEqual(list(listing(rom, 0x33f, 0x340)), ["33F  1E 2B  OCD   $2B"])
        self.assertEqual(list(listing(rom, 0x33f, 0x342)), ["33F  1E 2B  OCD   $2B", "341  45     .byte $45  ; unknown opcode"])
        self.assertEqual(list(listing(rom, SIZE, SIZE)), [])
        for location in (-1, SIZE):
            with self.assertRaises(ValueError):
                decode(rom, location)
        for start, end in ((-1, 0), (1, 0), (0, SIZE + 1)):
            with self.assertRaises(ValueError):
                list(listing(rom, start, end))

    def test_command_line_and_malformed_inputs(self):
        def command(*args):
            return subprocess.run([sys.executable, str(SCRIPT), *args], capture_output=True, text=True)
        with tempfile.TemporaryDirectory() as tmp:
            image = Path(tmp) / "sample.bin"
            self.assertNotEqual(command(str(image)).returncode, 0)
            for length in (0, 2047, 2049):
                image.write_bytes(bytes(length))
                bad = command(str(image))
                self.assertEqual(bad.returncode, 2)
                self.assertEqual(bad.stdout, "")
                self.assertIn("exactly 2048 bytes", bad.stderr)
            image.write_bytes(b"\x90\xba\xab\xff\x17\xf3\x45" + bytes(SIZE - 7))
            ok = command(str(image), "--start", "0x0", "--end", "7")
            self.assertEqual(ok.returncode, 0, ok.stderr)
            self.assertEqual(ok.stdout.splitlines(), [
                "000  90     CLA", "001  BA     CZP   $028", "002  AB FF  CAL   $3FF",
                "004  17 F3  CI    3", "006  45     .byte $45  ; unknown opcode",
            ])
            self.assertEqual(command(str(image), "--end", "0x801").returncode, 2)


if __name__ == "__main__":
    unittest.main()
