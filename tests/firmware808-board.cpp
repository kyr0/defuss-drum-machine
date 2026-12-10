// SPDX-License-Identifier: AGPL-3.0-only
// Runs the shipped µCOM-43 binary on the same board used by the native/Wasm engines.
#include "machine.h"
#include "voiceboard.h"

#include <algorithm>
#include <cstdlib>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <iterator>
#include <stdexcept>
#include <vector>

using tr808::Machine;
using namespace tr808;

void check(bool condition, const char* message) {
    if (!condition) throw std::runtime_error(message);
}

struct Rig {
    static constexpr int rate = 48000;
    Machine machine;
    std::vector<uint16_t> hits;

    explicit Rig(const std::vector<uint8_t>& rom) {
        check(machine.setRom(rom.data(),rom.size()),"ROM size");
        machine.powerOn();
        machine.setMode(Machine::Mode::ManualPlay);
        advance(50);
    }
    void advance(int ms) {
        for (int i=0; i<ms*(rate/1000); ++i) {
            unsigned before = machine.stepPulses();
            machine.tick(rate);
            if (before != machine.stepPulses()) hits.push_back(machine.instrumentData());
        }
    }
    void clock(int n, int half=8) {
        for (int i=0; i<n; ++i) {
            machine.setClock(true); advance(half);
            machine.setClock(false); advance(half);
        }
    }
    void start() { machine.setClock(false); machine.setRun(true); advance(20); }
    void stop() { machine.setRun(false); advance(30); }
    void key(int k) {
        machine.setStepKey(k,true); advance(70);
        machine.setStepKey(k,false); advance(50);
    }
    void tap() {
        machine.setFillIn(true); advance(32);
        machine.setFillIn(false); advance(32);
    }
    void clear() {
        machine.setClearKey(true); advance(80);
        machine.setClearKey(false); advance(60);
    }
    void expect(std::initializer_list<uint16_t> wanted, const char* test) {
        std::vector<uint16_t> compare(wanted);
        if(hits!=compare) {
            std::cerr << test << ": got";
            for(auto v:hits) std::cerr << " " << std::hex << v;
            std::cerr << ", expected";
            for(auto v:compare) std::cerr << " " << std::hex << v;
            std::cerr << std::dec << ", PC " << std::hex << machine.cpu().pc() << "\n";
            throw std::runtime_error(test);
        }
        hits.clear();
    }
};

void checkTriggerTiming(const std::vector<uint8_t>& rom) {
    Machine machine;
    check(machine.setRom(rom.data(),rom.size()),"ROM size for timing test");
    machine.powerOn();
    machine.setMode(Machine::Mode::ManualPlay);
    machine.writePattern(0,0,{0x0fff},2);
    auto advanceCycles = [&](int count) {
        while (count-- > 0) machine.tick(Machine::kCycleHz);
    };
    advanceCycles(6000);
    machine.setRun(true);
    advanceCycles(3000);
    machine.setClock(true);

    int rise=-1, fall=-1, busChange=-1;
    for (int cycle=0; cycle<1000; ++cycle) {
        advanceCycles(1);
        ucom43::Cpu::State state;
        machine.cpu().save(state);
        const bool high=(state.portOut[ucom43::I]&4)!=0;
        if (rise<0 && high) rise=cycle;
        if (rise>=0 && fall<0 && !high) fall=cycle;
        if (fall>=0 && machine.instrumentData()!=0x0fff) {
            busChange=cycle;
            break;
        }
    }
    check(rise>=0 && fall-rise==2,"PI2 strobe is two 8-microsecond machine cycles");
    check(busChange-rise>=125,"voice bus held throughout the 1 ms trigger");
}

int main(int argc, char** argv) {
    if (argc != 2) return 2;
    std::ifstream file(argv[1], std::ios::binary);
    std::vector<uint8_t> rom{std::istreambuf_iterator<char>(file),{}};
    try {
        checkTriggerTiming(rom);
        Rig r(rom);
        r.machine.writePattern(0,0,{kBitBD|kBitAC,kBitSD},{kBitRS},2);
        r.start(); r.clock(19); r.stop();
        r.expect({kBitBD|kBitAC,kBitSD,kBitRS,kBitBD|kBitAC},"two parts and accent");
        r.clock(12); r.expect({},"clock while stopped");

        for(int p=0; p<4; ++p) {
            r.machine.writePattern(0,0,{0x0fff},p);
            r.start(); r.clock(1+2*Machine::prescaleClocks(p)); r.stop();
            r.expect({0xfff,0xfff,0xfff},"all prescales and trigger lines");
        }
        // The length and the enable bit are independent on IC9. Zero low
        // scale bits mean eight clocks, zero length means sixteen steps.
        for (int clocks : {6,8}) {
            r.machine.writePattern(0,0,{kBitBD},std::vector<uint16_t>(16,kBitSD),2);
            auto ram=r.machine.ram();
            ram[0xe00]=uint8_t(clocks&7);
            r.machine.setRam(ram.data(),ram.size()); r.start(); r.clock(1+17*clocks); r.stop();
            check(r.hits.size()==18 && r.hits.front()==kBitBD && r.hits.back()==kBitBD
                  && std::count(r.hits.begin(),r.hits.end(),kBitSD)==16,"full second part including scale 1");
            r.hits.clear();
            ram[0xe00]|=8;
            for (int staleLength : {0,1,15}) {
                ram[0xd00]=uint8_t(staleLength);
                r.machine.setRam(ram.data(),ram.size()); r.start(); r.clock(1+2*clocks); r.stop();
                r.expect({kBitBD,kBitBD,kBitBD},"disabled second part ignores its stored length");
            }
        }
        r.machine.writePattern(0,0,{kBitBD},2);
        r.machine.writePattern(0,1,{kBitSD},2);
        r.machine.setVariation(Machine::Variation::AB); r.advance(40);
        r.start(); r.clock(13); r.stop();
        r.expect({kBitBD,kBitSD,kBitBD},"AB alternation");

        r.machine.writePattern(12,1,{kBitCB},2);
        r.machine.setIfVariationB(true); r.advance(40); r.tap();
        r.start(); r.clock(13); r.stop();
        r.expect({kBitCB,kBitBD,kBitSD},"intro preserves AB phase");

        r.machine.setAutoFill(Machine::AutoFill::M2);
        r.machine.setVariation(Machine::Variation::A); r.advance(40);
        r.start(); r.clock(19); r.stop();
        r.expect({kBitBD,kBitCB,kBitBD,kBitCB},"auto fill every two bars");
        const struct { Machine::AutoFill selector; int bars; } fillIntervals[] = {
            {Machine::AutoFill::M4,4}, {Machine::AutoFill::M8,8},
            {Machine::AutoFill::M12,12}, {Machine::AutoFill::M16,16},
        };
        for (auto fill : fillIntervals) {
            r.machine.setAutoFill(fill.selector); r.advance(50);
            r.start(); r.clock(1+6*fill.bars); r.stop();
            check(r.hits.size()==size_t(fill.bars+1),"automatic fill measure count");
            for (int i=0; i<=fill.bars; ++i)
                check(r.hits[size_t(i)]==(i+1==fill.bars?kBitCB:kBitBD),"automatic fill placement");
            r.hits.clear();
        }
        r.machine.setAutoFill(Machine::AutoFill::Manual); r.advance(50);
        r.start(); r.clock(1); r.tap(); r.clock(12); r.stop();
        r.expect({kBitBD,kBitCB,kBitBD},"live manual fill plays once");

        r.machine.setMode(Machine::Mode::PatternClear); r.key(4); r.clear();
        r.machine.setMode(Machine::Mode::FirstPart); r.machine.setInstrument(1);
        r.advance(30); r.start(); r.clock(1); r.key(2);
        check((r.machine.ram()[0x842]&4)!=0,"write BD on step 3");
        r.key(2); check((r.machine.ram()[0x842]&4)==0,"erase BD on step 3");
        r.key(1);
        r.machine.setClearKey(true); r.advance(55); r.key(2);
        r.machine.setClearKey(false); r.advance(40);
        check(r.machine.ram()[0xc04]==3,"first part length");
        r.machine.setMode(Machine::Mode::SecondPart); r.machine.setInstrument(2);
        r.advance(50); r.key(0);
        r.machine.setClearKey(true); r.advance(55); r.key(0);
        r.machine.setClearKey(false); r.advance(40);
        check(r.machine.ram()[0xd04]==1,"second part length");
        r.machine.setPrescale(3); r.advance(40); r.clear();
        check(r.machine.ram()[0xe04]==3,"scale latch");
        r.stop(); r.hits.clear();
        r.machine.setMode(Machine::Mode::ManualPlay); r.advance(50);
        r.start(); r.clock(13); r.stop();
        r.expect({0,kBitBD,0,kBitSD,0},"play edited pattern");
        // Change just before the second beat. The new rhythm's own prescale
        // puts that beat at first-part length 3 plus second-part offset 3.
        Rig b(rom);
        b.machine.writePattern(0,0,std::vector<uint16_t>(16,kBitBD),2);
        b.machine.writePattern(1,0,{0,0,0},{kBitRS,kBitRS,kBitRS,kBitCB,kBitSD},1);
        b.start(); b.clock(19); b.key(1); b.clock(6); b.clock(4); b.stop();
        b.expect({kBitBD,kBitBD,kBitBD,kBitBD,kBitCB,kBitSD},"first-beat rhythm change");

        Rig w(rom);
        w.machine.setMode(Machine::Mode::PatternClear); w.advance(50); w.key(6); w.clear();
        w.machine.setMode(Machine::Mode::FirstPart); w.machine.setInstrument(1);
        w.advance(50); w.start(); w.clock(1); w.clock(2); w.tap();
        check((w.machine.ram()[0x860]&4)!=0 && w.machine.ram()[0x861]==0,"early TAP rounds back");
        w.clock(1); w.tap(); w.tap();
        check((w.machine.ram()[0x861]&4)!=0,"late TAP rounds forward and repeated TAP preserves hit");
        w.clock(3); w.machine.setResetStart(true); w.advance(30);
        w.machine.setResetStart(false); w.advance(30); w.clock(1); w.stop();
        w.expect({0,kBitBD,kBitBD},"DIN RESET restarts on step one");
        w.machine.setVariation(Machine::Variation::B); w.advance(180);
        check(w.machine.led(Machine::Led::VariationB)>0.8f,"B variation LED while stopped");
        w.machine.setMode(Machine::Mode::SecondPart); w.advance(180);
        check(w.machine.led(Machine::Led::SecondPart)>0.8f,"second part LED while stopped");

        Rig e(rom);
        e.machine.writePattern(8,0,{kBitCB},2);
        e.machine.writePattern(9,0,{0xfff},{0xfff},2);
        e.machine.writePattern(9,1,{0xfff},{0xfff},2);
        e.machine.setMode(Machine::Mode::PatternClear);
        e.machine.setVariation(Machine::Variation::AB); e.advance(60); e.key(9); e.clear();
        for (int chip=0; chip<3; ++chip)
            for (int partBank=0; partBank<4; ++partBank)
                check(e.machine.ram()[(chip<<10)|(partBank<<8)|0x90]==0,"AB clears both parts and banks");
        check(e.machine.ram()[0x80]==8,"clear preserves other rhythms");
        e.machine.setVariation(Machine::Variation::A);
        e.machine.setMode(Machine::Mode::FirstPart); e.advance(50); e.start(); e.clock(1);
        for (int i=0; i<16; ++i) {
            e.machine.setInstrument(std::min(i,11)); e.advance(40); e.key(i);
        }
        e.advance(100);
        check(e.machine.stepLed(15)>0.3f && e.machine.stepLed(7)<0.1f,"matrix step data LEDs");
        e.stop(); e.hits.clear();
        e.machine.powerOn(); e.machine.setMode(Machine::Mode::ManualPlay); e.advance(80);
        e.key(9); e.start(); e.clock(1+15*6); e.stop();
        e.expect({kBitAC,kBitBD,kBitSD,kBitLT,kBitMT,kBitHT,kBitRS,kBitCP,kBitCB,
                  kBitCY,kBitOH,kBitCH,kBitCH,kBitCH,kBitCH,kBitCH},"all keys and instrument selectors survive reboot");
        e.tap();
        float minimum=1, maximum=0;
        for (int i=0; i<80; ++i) {
            e.advance(20);
            minimum=std::min(minimum,e.machine.stepLed(12));
            maximum=std::max(maximum,e.machine.stepLed(12));
        }
        check(minimum<0.08f && maximum>0.3f,"armed intro blinks on fill key");

        Rig h(rom);
        h.machine.writePattern(0,0,{kBitBD,kBitRS},3);
        h.start(); h.clock(97,4); h.stop();
        check(h.hits.size()==33,"clock polling above 300 BPM");
        for (size_t i=0; i<h.hits.size(); ++i)
            check(h.hits[i]==(i%2?kBitRS:kBitBD),"timed trigger order at 300 BPM");
        Rig t(rom);
        t.machine.writePattern(0,0,{kBitBD},2);
        t.machine.writePattern(1,0,{kBitSD},2);
        t.machine.writePattern(2,0,{kBitCB},2);
        t.machine.setMode(Machine::Mode::Compose); t.advance(50);
        t.clear(); t.key(0); t.start(); t.clock(1);
        t.key(1); t.clock(6); t.key(2); t.clock(6); t.stop();
        t.expect({kBitBD,kBitSD,kBitCB},"record three measures in track 1");
        check(t.machine.ram()[0xc40]==0 && t.machine.ram()[0xc41]==1
              && t.machine.ram()[0xc42]==2,"measure data in battery RAM");
        check(t.machine.ram()[0xc14]==2 && t.machine.ram()[0xd14]==0,"track length");
        const auto saved=t.machine.ram();
        t.machine.setMode(Machine::Mode::Play); t.advance(50);
        t.start(); t.clock(25); t.stop();
        t.expect({kBitBD,kBitSD,kBitCB,kBitBD,kBitSD},"playback loops to track start");
        t.start(); t.clock(1); t.key(2); t.clock(12); t.stop();
        t.expect({kBitBD,kBitCB,kBitCB},"temporary rhythm override on play");
        t.clear(); t.tap(); t.start(); t.clock(1); t.stop(); t.hits.clear();
        check(t.machine.ram()==saved,"playback write protection");
        t.machine.setMode(Machine::Mode::Compose); t.advance(50);
        t.start(); t.clock(1); t.key(2); t.clock(6); t.stop();
        t.expect({kBitBD,kBitCB},"overdub existing measure in compose");
        check(t.machine.ram()[0xc41]==2 && t.machine.ram()[0xc14]==2,"overdub preserves length");
        t.machine.setInstrument(11); t.advance(50);
        const auto beforeClear=t.machine.ram();
        t.clear();
        check(t.machine.ram()==beforeClear,"track CLEAR leaves battery RAM unchanged");
        t.key(0); t.start(); t.clock(1+6*63); t.key(1); t.clock(6);
        check(t.machine.ram()[0xc1f]==0 && t.machine.ram()[0xd1f]==8,"track twelve continuation");
        check(t.machine.ram()[0xc14]==2,"destination length is preserved before STOP");
        t.stop();
        check(t.machine.ram()[0xc14]==0 && t.machine.ram()[0xd14]==0,"STOP sets destination length");
        check(t.hits.size()==65 && t.hits[63]==kBitBD && t.hits[64]==kBitSD,"compose track chain");
        t.hits.clear();
        t.machine.setMode(Machine::Mode::Play); t.advance(50);
        t.start(); t.clock(1+65*6); t.stop();
        check(t.hits.size()==66 && t.hits[63]==kBitBD && t.hits[64]==kBitSD
              && t.hits[65]==kBitBD,"track 12 wraps to 1 then loops");
        std::cout << "DM-808 firmware board checks passed\n";
    } catch (const std::exception& e) {
        std::cerr << e.what() << "\n"; return 1;
    }
}
