# DM-808 controller. SPDX-License-Identifier: AGPL-3.0-only
# The board presents 4-bit switch columns on A/B, RAM on C and a common
# trigger at I2. No host service or special opcode is used.
# GET/PUT address a nibble. A µCOM test skips the next instruction if true.
# Routines ending in RTS return true by skipping the caller's next instruction.
VAR base 0
VAR playing 1
VAR step 2
VAR bank 3
VAR clocks 4
VAR length 5
VAR scale 6
VAR lastStep 7
VAR status 8
VAR mode 9
VAR variation 10
VAR instrument 11
VAR fills 12
VAR flags 13
VAR fillSlot 14
VAR word 15
# flags: bit 0 = fill armed, 1 = next AB variation, 2 = begin bar, 3 = first bar.
VAR prevStatus 0x10
VAR changes 0x11
VAR wasClear 0x12
VAR column 0x13
VAR row 0x14
VAR key 0x15
VAR bitIndex 0x16
VAR numberLeds 0x17
VAR lastBank 0x18
VAR bars 0x19
VAR dData 0x1a
VAR eData 0x1b
VAR fData 0x1c
VAR editkey 0x1d
VAR tapWrite 0x1e
VAR instrBit 0x1f
VAR keyState 0x20
VAR display 0x30
VAR workBank 0x34
VAR clearBank 0x35
VAR clearStep 0x36
VAR clearMode 0x37
VAR currentRaw 0x38
VAR lastLow 0x39
VAR lastHigh 0x3a
VAR barLow 0x3b
VAR barHigh 0x3c
VAR armedTrack 0x3d
VAR trackFlags 0x3f
# trackFlags: bit 0 = recording, 1 = override queued, 2 = actual compose.
VAR trackNo 0x40
VAR arg 0x41
VAR heldKey 0x42
VAR mark 0x43
VAR firstBeat 0x44
VAR firstTrack 0x45
VAR trackJump 0x46
VAR blinkTick 0x47
VAR blinkPhase 0x48
VAR recordedLow 0x49
VAR recordedHigh 0x4a

reset:
DI
DRIVE I 1
LI 0
LDI 0x00
zero0:
S; IND; JMP zero0
LDI 0x10
zero1:
S; IND; JMP zero1
LDI 0x20
zero2:
S; IND; JMP zero2
LDI 0x30
zero3:
S; IND; JMP zero3
LDI 0x40
zero4:
S; IND; JMP zero4
SET fillSlot 12
SET flags 12
DRIVE H 15

scan:
GET column
LDI display; TAL; LM 0; OUT G
GET column
BNE 0 col1
DRIVE H 14
IA; PUT currentRaw
DP currentRaw; RMB 3; LM 0; PUT mode
IA; BCLR 3 clearUp
GET wasClear; BNE 0 keys
SET wasClear 1
CAL clearDown
JMP keys
clearUp:
SET wasClear 0
JMP keys
col1:
BNE 1 col2
DRIVE H 13
IA; PUT variation
JMP keys
col2:
BNE 2 col3
DRIVE H 11
IA; PUT instrument
JMP keys
col3:
DRIVE H 7
IA; PUT fills

keys:
GET row; PUT bitIndex
IN B; CAL testBit; JMP keyUp
GET key; LDI keyState; TAL; LM 0
BNE 0 led
LI 1; S
CAL pressed
JMP led
keyUp:
GET key; LDI keyState; TAL; LI 0; S
led:
CAL lamp; JMP advanceKey
GET row; CAL oneHot
DP numberLeds; AD; NOP; S
advanceKey:
DP key; INM; NOP
GET row; BNE 3 nextRow
GET numberLeds; TAZ
GET column; LDI display; TAL; XAZ; S
SET numberLeds 0
SET row 0
GET column; BNE 3 nextColumn
SET column 0
DP blinkTick; INM; JMP readStatus
DP blinkPhase; INM; NOP
JMP readStatus
nextColumn:
DP column; INM; NOP
JMP readStatus
nextRow:
DP row; INM; NOP

readStatus:
# Idle PE0/1 present the most recently played part and variation to the RC LEDs.
DRIVE I 1
GET status; BSET 0 runningLeds
SET lastBank 0
GET variation; BCLR 2 stoppedPart
DP lastBank; SMB 1
stoppedPart:
GET mode; BNE 7 runningLeds
DP lastBank; SMB 0
runningLeds:
GET lastBank; OE
DRIVE H 15
IA; PUT status
DP prevStatus; EXL; PUT changes
GET status; PUT prevStatus
GET changes; BCLR 1 noTap
GET status; BCLR 1 noTap
CAL tap
noTap:
GET changes; BCLR 2 runChange
GET status; BCLR 2 runChange
CAL rewind
GET status; BCLR 0 runChange
GET mode; BNE 3 runChange
CAL trackStart
runChange:
GET changes; BCLR 0 clockEdge
GET status; BCLR 0 stopped
CAL rewind
GET mode; BNE 3 clockEdge
CAL trackStart
JMP clockEdge
stopped:
GET mode; BNE 3 stopTransport
GET trackFlags; BCLR 0 stopTransport
GET flags; BSET 3 stopTransport
CAL finishTrack
stopTransport:
CAL rewind
JMP scan
clockEdge:
GET status; BCLR 0 scan
BCLR 3 scan
GET changes; BCLR 3 scan
GET clocks; BEQ 0 playStep
DP clocks; DEM; NOP
JMP scan

rewind:
SET step 0
SET clocks 0
SET bank 0
SET bars 0
SET barLow 0
SET barHigh 0
DP flags; RMB 1; SMB 2; SMB 3
DP trackFlags; RMB 1
RT

playStep:
GET flags; BCLR 2 continueBar
CAL startBar
JMP ready
continueBar:
GET firstBeat; BEQ 0 ready
DP firstBeat; DEM; NOP; LM 0
BNE 0 ready
GET mode; BEQ 1 manualBeat
BNE 3 ready
GET trackFlags; BCLR 0 ready
manualBeat:
GET playing; BCLR 3 checkBase
BSET 2 ready
checkBase:
GET base; DP playing; CM; JMP changeAtBeat
JMP ready
changeAtBeat:
GET base; PUT playing
GET mode; BNE 3 seekBeat
GET recordedHigh; PUT word; LI 12; AD; NOP; OE
GET recordedLow; OUT F; GET trackNo; OUT D
DRIVE I 3; GET base; CAL writeRam
seekBeat:
DP bank; RMB 0
CAL readMeta
CAL stepsPerBeat; PUT step
# Locate beat two within the new pattern, including a short first part.
withinFirst:
GET length; BEQ 0 ready
CIA; DP step; AD; JMP ready
PUT word
GET scale; BSET 3 noSecondAtBeat
GET playing; OUT F; DRIVE D 0; DRIVE E 13; DRIVE I 3
IN C; PUT length; BEQ 0 switchPart
CIA; DP word; AD; JMP switchPart
JMP wrapNewPattern
noSecondAtBeat:
GET word
wrapNewPattern:
PUT step; CAL readMeta
JMP withinFirst
switchPart:
DP bank; SMB 0
GET word; PUT step
ready:
GET step; PUT lastStep; OUT F
GET playing; OUT D
DRIVE C 0
DRIVE I 3
GET bank; PUT lastBank; OE
IN C; PUT dData
SEB 2
IN C; PUT eData
REB 2; SEB 3
IN C; PUT fData
DRIVE I 1
GET dData; OUT D
GET eData; OE
GET fData; OUT F
# One 16-microsecond pulse into the physical ~1 ms monostable.
LDZ 8; SPB 2; NOP; RPB 2
STM 1
holdData:
TTM; JMP holdData
GET lastBank; OE
# Clock count is stored modulo eight: zero means eight clocks.
GET scale; PUT word; DP word; RMB 3; LM 0
BNE 0 setCount
LI 8
setCount:
DEC; NOP; PUT clocks
DP step; INM; NOP; LM 0
DP length; CM; JMP scan
SET step 0
GET bank; BSET 0 endBar
# Bit 3 independently disables the second part, including stale length data.
GET scale; BSET 3 endBar
GET playing; OUT F
DRIVE D 0; DRIVE E 13; DRIVE I 3
IN C; PUT length
DP bank; SMB 0
JMP scan
endBar:
DP flags; SMB 2
JMP scan

startBar:
SET step 0; SET bank 0
GET variation; BSET 2 baseB
BCLR 3 baseChosen
GET flags; BCLR 1 baseChosen
baseB:
DP bank; SMB 1
baseChosen:
GET base; PUT playing
GET mode; BNE 3 manualBar
CAL trackMove
GET trackFlags; BSET 0 recordingBar
CAL trackChoose
JMP trackBank
recordingBar:
GET flags; BCLR 0 countBar
BSET 3 intro
JMP countBar
manualBar:
BNE 1 finishBar
GET flags; BCLR 0 countBar
BSET 3 intro
countBar:
DP bars; INM; NOP
GET fills; PUT word; DP word; RMB 3; LM 0
BEQ 0 pendingFill
BNE 1 auto4
GET bars; BNE 2 pendingFill
JMP autoDue
auto4:
BNE 2 auto8
GET bars; BNE 4 pendingFill
JMP autoDue
auto8:
BNE 3 auto12
GET bars; BNE 8 pendingFill
JMP autoDue
auto12:
BNE 4 auto16
GET bars; BNE 12 pendingFill
JMP autoDue
auto16:
GET bars; BNE 0 pendingFill
autoDue:
SET bars 0
JMP useFill
pendingFill:
GET flags; BCLR 0 finishBar
JMP useFill
intro:
# An intro does not consume A in AB alternation.
DP flags; SMB 1
useFill:
GET fillSlot; PUT playing
DP bank; RMB 1
GET fills; BCLR 3 finishBar
DP bank; SMB 1
finishBar:
GET mode; BNE 3 barReady
trackBank:
# Track memory stores the rhythm number. Fill keys use the I/F variation.
GET playing; BCLR 3 storeTrackBar
BCLR 2 storeTrackBar
DP bank; RMB 1
GET fills; BCLR 3 storeTrackBar
DP bank; SMB 1
storeTrackBar:
CAL trackAdvance
barReady:
DP flags; RMB 0; RMB 2; RMB 3
LI 2; EXL; S
CAL readMeta
CAL stepsPerBeat; PUT firstBeat
RT
stepsPerBeat:
GET scale; PUT word; DP word; RMB 3; LM 0
BNE 3 beat4
LI 8; RT
beat4:
BNE 4 beat6
LI 6; RT
beat6:
BNE 6 beat3
LI 4; RT
beat3:
LI 3; RT

readMeta:
GET playing; OUT F
DRIVE D 0; DRIVE C 0; DRIVE I 3
DRIVE E 14; IN C; PUT scale
DRIVE E 12; IN C; PUT length
RT

# Pause/resume, keyboard assignment, panel switches and all RAM editing occur
# on the processor. PB presents one nibble, so multiple held keys stay distinct.
pressed:
GET mode; BEQ 3 trackKey
GET status; BCLR 0 chooseKey
GET mode; BCLR 2 chooseKey
BCLR 1 chooseKey
GET key; PUT editkey
GET wasClear; BEQ 0 toggleKey
JMP writeLength
toggleKey:
SET tapWrite 0
JMP writeNote
trackKey:
DP trackFlags; SMB 1
chooseKey:
GET key; PUT heldKey
GET mode; BEQ 1 manualKey
BEQ 3 manualKey
GET key; PUT base
RT
manualKey:
GET key; BCLR 3 basicKey
BCLR 2 basicKey
PUT fillSlot
RT
basicKey:
PUT base
RT

tap:
GET mode; BEQ 1 armFill
BEQ 3 armCompose
BCLR 2 tapDone
BCLR 1 tapDone
GET status; BCLR 0 tapDone
# Half of the stored inter-step clock interval is the rounding threshold.
GET scale; PUT word; DP word; RMB 3; LM 0; BNE 0 halfInterval
LI 8
halfInterval:
CLC; RAR; CIA; DP clocks; AD; JMP nextTap
GET lastStep; JMP tapPosition
nextTap:
GET step
tapPosition:
PUT editkey
SET tapWrite 1
JMP writeNote
armCompose:
GET status; BSET 0 knownMode
CAL trackProbe
knownMode:
GET trackFlags; BCLR 2 tapDone
armFill:
DP flags; SMB 0
tapDone:
RT

clearDown:
GET mode; BEQ 5 clearPattern
BEQ 3 trackClear
BCLR 2 clearDone
BCLR 1 clearDone
GET status; BCLR 0 clearDone
# Change the stored scale only when CLEAR is pressed.
CAL panelScale; PUT arg
GET base; OUT F
DRIVE D 0; DRIVE C 0; DRIVE E 14; DRIVE I 3
IN C; BCLR 3 saveScale
DP arg; SMB 3
saveScale:
GET arg; JMP writeRam
clearDone:
RT

panelScale:
GET variation; PUT word; DP word; RMB 2; RMB 3; LM 0
BNE 0 code1
LI 3; RT
code1:
BNE 1 code2
LI 4; RT
code2:
BNE 2 code3
LI 6; RT
code3:
# Zero encodes eight, leaving bit 3 available for the empty second part.
LI 0; RT

# Set D/E for the active write row (also used to paint the step LEDs).
# Input selector bits 2/3 are the RAM chip, bits 0/1 the instrument bit.
editAddress:
GET base; OUT D
GET instrument; PUT workBank; PUT instrBit
DP instrBit; RMB 2; RMB 3
DP workBank; RMB 0; RMB 1
GET mode; BCLR 0 editPartSet
DP workBank; SMB 0
editPartSet:
GET variation; BSET 2 editB
BCLR 3 editBankSet
GET lastBank; BCLR 1 editBankSet
editB:
DP workBank; SMB 1
editBankSet:
GET workBank; OE
DRIVE C 0; DRIVE I 3
RT

writeNote:
CAL editAddress
GET editkey; OUT F
GET instrBit; CAL oneHot; PUT arg
IN C; PUT currentRaw
GET tapWrite; BEQ 0 xorWrite
GET instrBit; PUT bitIndex
GET currentRaw; CAL testBit; JMP xorWrite
RT
xorWrite:
GET currentRaw; DP arg; EXL
JMP writeRam

writeLength:
GET base; OUT F
DRIVE D 0; DRIVE C 0; DRIVE I 3
GET mode; BCLR 0 firstLength
DRIVE E 14; IN C; PUT arg; DP arg; RMB 3; LM 0
CAL writeRam
DRIVE E 13
JMP lengthValue
firstLength:
DRIVE E 12
lengthValue:
GET editkey; INC; NOP; JMP writeRam

writeRam:
OUT C
DRIVE I 2
DRIVE I 3
DRIVE C 0
RT

clearPattern:
SET clearBank 0; SET clearMode 1
GET variation; BSET 3 clearBoth
BCLR 2 clearStart
SET clearBank 2
JMP clearStart
clearBoth:
SET clearMode 2
clearStart:
GET base; OUT D
SET clearStep 0
DRIVE C 0; DRIVE I 3
clearCell:
GET clearStep; OUT F
GET clearBank; OE
# Strobe /WE for each RAM chip. Data remains zero.
LDZ 8; RPB 0; SPB 0
SEB 2; RPB 0; SPB 0
REB 2; SEB 3; RPB 0; SPB 0
DP clearStep; INM; JMP clearCell
DP clearBank; INM; NOP; LM 0
BSET 0 clearCell
DP clearMode; DEM; NOP; LM 0
BNE 0 clearCell
GET base; OUT F
DRIVE D 0; DRIVE E 12
LDZ 8; RPB 0; SPB 0
DRIVE E 13; LDZ 8; RPB 0; SPB 0
DRIVE E 14
CAL panelScale; PUT arg; DP arg; SMB 3; LM 0
JMP writeRam

lamp:
GET status; BCLR 0 lampMode
GET key; DP lastStep; CM; JMP lampMode
RTS
lampMode:
GET mode; BCLR 2 lampSelection
BCLR 1 lampSelection
CAL editAddress
GET key; OUT F
GET instrBit; PUT bitIndex
IN C; CAL testBit; RT
RTS
lampSelection:
GET key; DP base; CM; JMP lampFill
RTS
lampFill:
DP fillSlot; CM; RT
GET status; BSET 0 ledOn
GET flags; BCLR 0 ledOn
DP blinkPhase; TMB 0; RT
ledOn:
RTS

testBit:
PUT word
GET bitIndex; BNE 0 bit1
DP word; TMB 0; RT; RTS
bit1:
BNE 1 bit2
DP word; TMB 1; RT; RTS
bit2:
BNE 2 bit3
DP word; TMB 2; RT; RTS
bit3:
DP word; TMB 3; RT; RTS

oneHot:
BNE 0 mask2
LI 1; RT
mask2:
BNE 1 mask4
LI 2; RT
mask4:
BNE 2 mask8
LI 4; RT
mask8:
LI 8; RT
# Track RAM on IC9, verified by exchanging newly composed panel data.
# The track selector is the address nibble 4..15 (AC..CH).
# F = bar modulo 16, D = track, E = 12 + bar divided by 16.
# Inclusive end: chip-3 offsets 0x014+t and 0x114+t. A high nibble of
# 8 continues after 64 bars into the next track; 0..3 ends the composition.
trackStart:
SET trackFlags 0; SET trackJump 0
CAL trackNumber; PUT firstTrack; PUT trackNo
CAL trackProbe; CAL readTrackSize
GET trackFlags; BCLR 2 trackStarted
GET armedTrack; DP trackNo; CM; JMP trackStarted
DP trackFlags; SMB 0
SET armedTrack 0
trackStarted:
RT

trackProbe:
# SW1b gates /WE. Both PLAY and COMPOSE present the same bits at PA.
DP trackFlags; RMB 2
DRIVE C 0; DRIVE I 3; DRIVE E 15; DRIVE D 3; DRIVE F 15
IN C; PUT mark; CMA; CAL writeRam
IN C; DP mark; CM; JMP writable
RT
writable:
DP trackFlags; SMB 2
GET mark; JMP writeRam

trackClear:
GET status; BSET 0 trackStarted
CAL trackProbe
GET trackFlags; BCLR 2 trackStarted
CAL trackNumber; PUT armedTrack
RT

trackNumber:
GET instrument; CMA; RT

readTrackSize:
GET trackNo; OUT F
DRIVE C 0; DRIVE I 3; DRIVE E 12; DRIVE D 1
IN C; PUT lastLow; DRIVE E 13
IN C; PUT lastHigh
RT

finishTrack:
# Finish the current composition on STOP. CLEAR itself only arms recording.
GET trackNo; OUT F
DRIVE D 1; DRIVE E 12; DRIVE I 3
GET recordedLow; CAL writeRam
DRIVE E 13; GET recordedHigh; JMP writeRam

trackMove:
GET trackJump; BEQ 0 trackStarted
BNE 2 nextTrack
GET firstTrack; PUT trackNo
JMP moved
nextTrack:
GET trackFlags; BCLR 0 chooseNextTrack
GET trackNo; OUT F
DRIVE D 1; DRIVE E 12; DRIVE I 3
LI 0; CAL writeRam
DRIVE E 13; LI 8; CAL writeRam
chooseNextTrack:
GET trackNo; INC; JMP nextTrackSet
LI 4
nextTrackSet:
PUT trackNo
moved:
SET trackJump 0; SET barLow 0; SET barHigh 0
JMP readTrackSize

trackAddress:
GET barHigh; PUT word; LI 12; AD; NOP; OE
GET trackNo; OUT D; GET barLow; OUT F
DRIVE C 0; DRIVE I 3
RT

trackChoose:
GET trackFlags; BCLR 1 trackRead
GET heldKey; PUT playing
RT
trackRead:
CAL trackAddress
IN C; PUT playing
RT

trackAdvance:
GET trackFlags; BSET 0 recordMeasure
BCLR 1 advanceTrack
BCLR 2 advanceTrack
CAL trackAddress; GET playing; CAL writeRam
JMP advanceTrack
recordMeasure:
GET barLow; PUT recordedLow; GET barHigh; PUT recordedHigh
CAL trackAddress; GET playing; CAL writeRam
JMP checkChainEnd
advanceTrack:
DP trackFlags; RMB 1
GET lastHigh; BEQ 8 checkChainEnd
GET barHigh; DP lastHigh; CM; JMP bumpBar
GET barLow; DP lastLow; CM; JMP bumpBar
SET trackJump 2
RT
checkChainEnd:
GET barHigh; BNE 3 bumpBar
GET barLow; BNE 15 bumpBar
SET trackJump 1
RT
bumpBar:
DP trackFlags; RMB 1
DP barLow; INM; RT
DP barHigh; INM; NOP
RT
