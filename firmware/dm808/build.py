#!/usr/bin/env python3
"""Assemble the DM-808 replacement program for the NEC µCOM-43. Python standard library."""
# SPDX-License-Identifier: AGPL-3.0-only
from argparse import ArgumentParser
from dataclasses import dataclass
from hashlib import sha256
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
CPU = {
    "NOP": 0x00, "DI": 0x01, "S": 0x02, "TTM": 0x05, "TAL": 0x07,
    "AD": 0x08, "CLC": 0x0B, "CM": 0x0C, "INC": 0x0D, "OP": 0x0E,
    "DEC": 0x0F, "CMA": 0x10, "CIA": 0x11, "TLA": 0x12, "EXL": 0x18,
    "ADC": 0x19, "INM": 0x1D, "DEM": 0x1F, "RAR": 0x30, "IP": 0x32,
    "IND": 0x33, "IA": 0x40, "TAZ": 0x42, "TAW": 0x43, "OE": 0x44,
    "RT": 0x48, "RTS": 0x49, "XAZ": 0x4A, "XAW": 0x4B,
}
BITS = {"TAB":0x24, "LM":0x38, "TMB":0x58, "RPB":0x60, "REB":0x64,
        "RMB":0x68, "SPB":0x70, "SEB":0x74, "SMB":0x78}
BYTE = {"STM":0x14, "LDI":0x15, "CI":0x17, "OCD":0x1E}
PORTS = {p:i for i,p in enumerate("ABCDEFGHI")}


@dataclass
class Op:
    name: str
    arg: object
    line: int
    address: int = 0


class Assembler:
    def __init__(self):
        self.symbols = {}
        self.source = []
        self.line = 0
        self.serial = 0

    def add(self, op, arg=None):
        self.source.append(Op(op, arg, self.line))

    def number(self, word):
        if word in self.symbols:
            return self.symbols[word]
        return int(word, 0)

    def label(self, name):
        self.add(":", name)

    def branch_when_skip(self, op, arg, dest):
        self.serial += 1
        after = ".next" + str(self.serial)
        self.add(op, arg)
        self.add("JMP", after)
        self.add("JMP", dest)
        self.label(after)

    def address(self, name):
        n = self.number(name)
        if not (0 <= n < 0x50 or 0x70 <= n < 0x80):
            raise ValueError(f"unmapped internal RAM: {name}")
        self.add("LDZ" if n < 16 else "LDI", n)

    def parse(self, text):
        for self.line, line in enumerate(text.splitlines(), 1):
            line = line.partition("#")[0].strip()
            if not line:
                continue
            if line.endswith(":"):
                self.label(line[:-1])
                continue
            for clause in line.split(";"):
                words = re.split("[,\\s]+", clause.strip())
                op, args = words[0].upper(), words[1:]
                n = self.number
                if op == "VAR":
                    self.symbols[args[0]] = n(args[1])
                elif op == "PAGE":
                    self.add("PAGE")
                elif op in ("GET", "PUT", "DP", "SET"):
                    self.address(args[0])
                    if op == "SET":
                        self.add("LI", n(args[1]))
                    if op != "DP":
                        self.add("LM" if op == "GET" else "S", 0 if op == "GET" else None)
                elif op in ("IN", "OUT", "DRIVE"):
                    p = PORTS[args[0]]
                    if op == "DRIVE":
                        self.add("LI", n(args[1]))
                    if op == "IN" and p == 0:
                        self.add("IA")
                    elif op != "IN" and p == 4:
                        self.add("OE")
                    else:
                        self.add("LDZ", p)
                        self.add("IP" if op == "IN" else "OP")
                elif op in ("BEQ", "BSET"):
                    self.branch_when_skip("CI" if op == "BEQ" else "TAB", n(args[0]), args[1])
                elif op in ("BNE", "BCLR"):
                    self.add("CI" if op == "BNE" else "TAB", n(args[0]))
                    self.add("JMP", args[1])
                elif op in ("JMP", "CAL"):
                    self.add(op, args[0])
                elif op in CPU or op in BITS or op in BYTE or op in ("LI", "LDZ"):
                    self.add(op, n(args[0]) if args else None)
                else:
                    raise ValueError(f"line {self.line}: unknown {op}")

    @staticmethod
    def length(op):
        return 2 if op.name in BYTE or op.name in ("CAL", "JMP") else 1

    def place(self, short):
        # The PC increments within a 256-byte page. Link basic blocks with a real
        # cross-page JMP wherever a sequential path would wrap inside its page.
        groups = []
        for op in self.source:
            if not groups or op.name == ":" or op.name == "PAGE":
                groups.append([])
            groups[-1].append(op)
        pc, labels, code = 0, {}, []
        for group in groups:
            alignment = group[0].name == "PAGE"
            ops = [o for o in group if o.name not in (":", "PAGE")]
            size = sum(1 if id(o) in short else self.length(o) for o in ops)
            if size > 254:
                raise ValueError(f"line {group[0].line}: a block exceeds one PC page")
            if alignment or (pc & 255) + size > 254:
                if pc & 255:
                    to = (pc + 255) & ~255
                    if to - pc < 2:
                        raise ValueError(f"cannot bridge 0x{pc:x}")
                    code.append((pc, Op("JMP", to, 0)))
                    pc = to
            for o in group:
                if o.name == ":":
                    if o.arg in labels:
                        raise ValueError(f"duplicate label {o.arg}")
                    labels[o.arg] = pc
                elif o.name != "PAGE":
                    code.append((pc, o))
                    pc += 1 if id(o) in short else self.length(o)
        return labels, code, pc

    def build(self):
        # Relax absolute jumps within a 64-byte JCP page. Freeze any candidate
        # whose displacement changes out of its page on the next layout.
        short, blocked = set(), set()
        for _ in range(50):
            labels, code, end = self.place(short)
            candidates = {id(o) for p,o in code if o.name == "JMP" and isinstance(o.arg,str)
                          and (p & 0xFF) != 0xFF and (p+1)//64 == labels[o.arg]//64}
            blocked |= short - candidates
            new = candidates - blocked
            if new == short:
                break
            short = new
        else:
            raise ValueError("jump relaxation did not converge")
        if end > 2048:
            raise ValueError(f"program uses {end} of 2048 bytes")
        data = bytearray(2048)
        listing = []
        for p,o in code:
            op, v = o.name, o.arg
            if op in ("JMP", "CAL"):
                dest = v if isinstance(v,int) else labels[v]
                if not 0 <= dest < 2048:
                    raise ValueError(f"invalid target: {dest}")
                raw = [0xC0 | (dest & 63)] if id(o) in short else [
                    (0xA8 if op=="CAL" else 0xA0) | (dest >> 8), dest & 255]
            elif op in BITS:
                if v not in range(4):
                    raise ValueError(f"invalid bit: {v}")
                raw = [BITS[op] + v]
            elif op in BYTE:
                # The NEC encoding specifies fixed high bits on these immediates.
                if op == "CI":
                    if not 0 <= v < 16:
                        raise ValueError(f"invalid comparison: {v}")
                    v |= 0xc0
                elif op == "STM":
                    if not 0 <= v < 64:
                        raise ValueError(f"invalid timer count: {v}")
                    v |= 0x80
                raw = [BYTE[op], v]
            elif op in ("LDZ","LI"):
                if not 0 <= v < 16:
                    raise ValueError(f"invalid nibble: {v}")
                raw = [(0x80 if op=="LDZ" else 0x90) + v]
            else:
                raw = [CPU[op]]
            data[p:p+len(raw)] = bytes(raw)
            listing.append(f"{p:03x}  {bytes(raw).hex(' '):5s}  {op} {v if v is not None else ''}")
        return bytes(data), listing, labels, end


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--out",type=Path,default=ROOT/"engines/dm808-free.bin")
    parser.add_argument("--listing",type=Path)
    parser.add_argument("--check",action="store_true")
    args = parser.parse_args()
    asm = Assembler()
    asm.parse(Path(__file__).with_name("controller.asm").read_text())
    data, listing, labels, end = asm.build()
    if args.check:
        if data != args.out.read_bytes():
            raise SystemExit("replacement ROM differs: rebuild using build.py")
    else:
        args.out.parent.mkdir(parents=True,exist_ok=True)
        args.out.write_bytes(data)
    if args.listing:
        args.listing.write_text("\n".join(f"{n} = {p:03x}" for n,p in labels.items() if not n.startswith(".")) +
                                "\n\n" + "\n".join(listing) + "\n")
    print(f"{len(data)} bytes, final instruction ends at 0x{end:03x}, sha256 {sha256(data).hexdigest()}")


if __name__ == "__main__":
    main()
