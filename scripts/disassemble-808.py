#!/usr/bin/env python3
# SPDX-License-Identifier: BSD-3-Clause
# Opcode table adapted from hap's MAME ucom4d.cpp, revision 27b4e602870709ad5225bfde3c553c109439683a.
# Copyright (c) hap. See vendor/mame-ucom4-disasm/LICENSE.
"""Print a linear instruction listing for an 808's 2 KiB µCOM-43 program ROM."""

import argparse
from pathlib import Path
from typing import Iterator, NamedTuple

ROM_SIZE = 0x800

# NEC µCOM-43 opcode map. CLA, L, X, XI and XD are MAME's mnemonics for their zero-index encodings.
MNEMONICS = (
    """
    NOP DI  S   TIT TC  TTM DAA TAL AD  ADS DAS CLC CM  INC OP  DEC
    CMA CIA TLA DED STM LDI CLI CI  EXL ADC XC  STC ?   INM OCD DEM
    FBF FBF FBF FBF TAB TAB TAB TAB X   XM  XM  XM  XD  XMD XMD XMD
    RAR EI  IP  IND CMB CMB CMB CMB L   LM  LM  LM  XI  XMI XMI XMI
    IA  JPA TAZ TAW OE  ?   TLY THX RT  RTS XAZ XAW XLS XHR XLY XHX
    TPB TPB TPB TPB TPA TPA TPA TPA TMB TMB TMB TMB FBT FBT FBT FBT
    RPB RPB RPB RPB REB REB REB REB RMB RMB RMB RMB RFB RFB RFB RFB
    SPB SPB SPB SPB SEB SEB SEB SEB SMB SMB SMB SMB SFB SFB SFB SFB
    """.split()
    + ["LDZ"] * 16 + ["CLA"] + ["LI"] * 15
    + ["JMP"] * 8 + ["CAL"] * 8 + ["CZP"] * 16 + ["JCP"] * 64
)
BIT_INDEX = frozenset("LM XM XMI XMD RMB SMB REB SEB RPB SPB CMB TAB TMB TPA TPB SFB RFB FBT FBF".split())
TWO_BYTE = frozenset("LDI STM CLI CI OCD JMP CAL".split())


class Instruction(NamedTuple):
    raw: bytes
    mnemonic: str
    operand: str
    note: str


def validate_rom(rom: bytes) -> None:
    if len(rom) != ROM_SIZE:
        raise ValueError(f"expected exactly {ROM_SIZE} bytes for a µCOM-43 808 program ROM")


def decode(rom: bytes, pc: int) -> Instruction:
    """Decode one instruction at an 11-bit address, including wrapped operand fetches."""
    validate_rom(rom)
    if not 0 <= pc < ROM_SIZE:
        raise ValueError("instruction address must be in 0x000..0x7ff")

    op = rom[pc]
    name = MNEMONICS[op]
    after_fetch = (pc & 0x700) | ((pc + 1) & 0xff)
    raw = bytes([op])
    note = ""
    if name in TWO_BYTE:
        arg = rom[after_fetch]
        raw += bytes([arg])
        if after_fetch < pc:
            note = f"operand at ${after_fetch:03X} (page wrap)"
        if name in ("JMP", "CAL"):
            operand = f"${((op & 7) << 8) | arg:03X}"
        elif name in ("CI", "CLI"):
            operand = str(arg & 0x0f)
        else:
            operand = f"${arg:02X}"
    elif name == "JCP":
        operand = f"${(after_fetch & 0x7c0) | (op & 0x3f):03X}"
    elif name == "CZP":
        operand = f"${(op & 0x0f) << 2:03X}"
    elif name in ("LI", "LDZ"):
        operand = str(op & 0x0f)
    elif name in BIT_INDEX:
        operand = str(op & 3)
    elif name == "?":
        name, operand, note = ".byte", f"${op:02X}", "unknown opcode"
    else:
        operand = ""
    return Instruction(raw, name, operand, note)


def listing(rom: bytes, start: int = 0, end: int = ROM_SIZE) -> Iterator[str]:
    """Visit instruction starts in ascending physical ROM address order."""
    validate_rom(rom)
    if not 0 <= start <= end <= ROM_SIZE:
        raise ValueError("expected 0 <= start <= end <= 0x800")
    pc = start
    while pc < end:
        raw, name, operand, note = decode(rom, pc)
        text = f"{pc:03X}  {raw.hex(' ').upper():5}  {name:<5} {operand}".rstrip()
        yield f"{text}  ; {note}" if note else text
        # A wrapped operand has already appeared at this page's first address.
        pc += min(len(raw), 0x100 - (pc & 0xff))


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__,
        epilog="Linear sweep; embedded data can appear as instructions. Unknown opcodes are printed as .byte.",
    )
    parser.add_argument("rom", type=Path, help="user-supplied 2048-byte binary")
    parser.add_argument("--start", type=lambda s: int(s, 0), default=0, help="first start address (decimal or 0x hex)")
    parser.add_argument("--end", type=lambda s: int(s, 0), default=ROM_SIZE, help="exclusive end address (default 0x800)")
    args = parser.parse_args()
    try:
        with args.rom.open("rb") as file:
            rom = file.read(ROM_SIZE + 1)
        for line in listing(rom, args.start, args.end):
            print(line)
    except BrokenPipeError:
        return
    except (OSError, ValueError) as error:
        parser.exit(2, f"{parser.prog}: {error}\n")


if __name__ == "__main__":
    main()
