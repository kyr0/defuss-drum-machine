# MAME µCOM-4 disassembler

`ucom4d.cpp` is hap’s unmodified BSD-3-Clause opcode reference at MAME revision
`27b4e602870709ad5225bfde3c553c109439683a`
(SHA-256 `4c4447d8e2153bb9b8dbb9307c478e919106172bc38d491634e51a9b19d19e80`).
The Python tool adapts the opcode names, encodings and operand widths. Tests read
the pinned C++ tables independently. The executable tool only requires Python’s
standard library. [Upstream source](https://github.com/mamedev/mame/blob/27b4e602870709ad5225bfde3c553c109439683a/src/devices/cpu/ucom4/ucom4d.cpp) · [License](LICENSE)

Run `python3 scripts/disassemble-808.py path/to/2048-byte.bin`. Optional
`--start 0x200 --end 0x280` selects instruction start addresses in a half-open
range. Output columns give the physical ROM offset in hex, the instruction bytes
in CPU fetch order, the mnemonic and its operand. Unknown opcodes are emitted as
`.byte`. This linear sweep may decode embedded data or unreachable addresses as
instructions.

The CPU increments the low eight PC bits on each fetch. Two-byte instructions at
`$xFF` therefore read their operand at `$x00`, printed with an address note.
The sweep then resumes at the next physical page. A starting offset already
visited can consequently also supply a wrapped operand. The range chooses
instruction starts; the full ROM supplies operands even outside that range.
`JCP` shows the resolved 11-bit target using the PC after fetching the opcode.
`CZP` shows its page-zero vector address. `JPA` computes its target from the
accumulator at runtime. [CPU fetch](https://github.com/mamedev/mame/blob/27b4e602870709ad5225bfde3c553c109439683a/src/devices/cpu/ucom4/ucom4.cpp) · [Branch semantics](https://github.com/mamedev/mame/blob/27b4e602870709ad5225bfde3c553c109439683a/src/devices/cpu/ucom4/ucom4op.cpp)
