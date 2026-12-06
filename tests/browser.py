#!/usr/bin/env python3
"""Real AudioContext/AudioWorklet capture and an end-to-end WAV download from the demo."""
from pathlib import Path
import base64
import json
import os
import subprocess
import tempfile
import wave
import zipfile
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
server=subprocess.Popen(["node",root/"scripts/serve.mjs"],cwd=root,env={**os.environ,"PORT":"0"},
                        stdout=subprocess.PIPE,text=True)
try:
    url=server.stdout.readline().strip()
    if not url.startswith("http://127.0.0.1:"):
        raise RuntimeError("Demo server failed to start")
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get("CHROME_PATH") or None,headless=True,
                                    args=["--no-sandbox","--autoplay-policy=no-user-gesture-required"])
        page=browser.new_page(accept_downloads=True)
        page.set_default_timeout(45000)
        page.goto(url)
        assert page.evaluate("crossOriginIsolated")
        blobs=None
        if directory:=os.environ.get("DM909_ROM_DIR"):
            names=dict(firmware="tr909_v4.ic609",factory="tr909_v1.ic609",hihat="hn61256p__c43.ic69",
                       crash="hn61256p__c42.ic62",ride="hn61256p__c44.ic54")
            blobs={k:base64.b64encode((Path(directory)/n).read_bytes()).decode() for k,n in names.items()}
        result=page.evaluate("async data => (await import('/tests/browser_case.js')).renderBrowserCase(data)",
                             {"files":blobs,"latencyFrames":int(os.environ.get("LATENCY_FRAMES","4096")),
                              "oversampling":os.environ.get("OVERSAMPLING","reference")})
        print(json.dumps({"browser":browser.version, **result}),flush=True)
        assert result["peak"]>.05 and result["maxError"]==0 and result["missingFrames"]==0
        # Run the interface a user opens, including editing a step and the actual downloaded file.
        step=page.get_by_role("button",name="Kick step 2", exact=True)
        step.click();assert step.get_attribute("aria-pressed")=="true"
        if blobs:
            with tempfile.TemporaryDirectory() as rom_tmp:
                archive=Path(rom_tmp)/"roms.zip"
                with zipfile.ZipFile(archive,"w",zipfile.ZIP_DEFLATED) as z:
                    for name in names.values():
                        z.write(Path(directory)/name, "kit/"+name)
                page.locator("#roms").set_input_files(str(archive))
                page.wait_for_function("document.querySelector('#rom-status').textContent.includes('ride')")
        page.locator("#play").click();page.wait_for_function("!document.querySelector('#stop').disabled")
        page.locator("#stop").click()
        with page.expect_download() as download:
            page.locator("#export").click()
        with tempfile.TemporaryDirectory() as tmp:
            out=Path(tmp)/"bar.wav";download.value.save_as(out)
            with wave.open(str(out)) as w:
                assert w.getnchannels()==2 and w.getframerate()==48000 and w.getsampwidth()==2
                assert w.getnframes()==162000
                print(json.dumps({"download_wav_frames":w.getnframes(),"demo":"pass"}))
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
