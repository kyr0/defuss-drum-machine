#!/usr/bin/env python3
"""Exercise the browser's getUserMedia path using a clocked fake audio device and recorded tabletop PCM."""

from pathlib import Path
import json, os, subprocess, tempfile
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[2]
with tempfile.TemporaryDirectory() as tmp:
    mic = Path(tmp) / "mic.wav"
    take = Path(tmp) / "take.wav"
    subprocess.run(
        ["node", root / "tests/tapping/make-browser-audio.mjs", mic, take], check=True
    )
    server = subprocess.Popen(
        ["node", root / "scripts/serve.mjs"],
        cwd=root,
        env={**os.environ, "PORT": "0"},
        stdout=subprocess.PIPE,
        text=True,
    )
    try:
        url = server.stdout.readline().strip()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=os.environ.get("CHROME_PATH") or None,
                args=[
                    "--no-sandbox",
                    "--autoplay-policy=no-user-gesture-required",
                    "--use-fake-ui-for-media-stream",
                    "--use-fake-device-for-media-stream",
                    "--use-file-for-fake-audio-capture=" + str(mic),
                ],
            )
            page = browser.new_page(accept_downloads=True)
            page.set_default_timeout(12000)
            page.add_init_script(
                """const gum=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async (opts)=>{const s=await gum(opts);window.micOpened=performance.now();return s;};"""
            )
            page.goto(url)
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.locator("#tap-example").click()
            page.wait_for_function("!document.querySelector('#tap-apply').disabled")
            assert page.locator("#tap-listen").is_visible()
            page.locator("#tap-connect").click()
            page.wait_for_function("!document.querySelector('#tap-room').disabled")
            page.locator("#tap-room").click()
            page.wait_for_function("!document.querySelector('#tap-learn').disabled")

            def at(t):
                page.wait_for_function(
                    "t => performance.now()-window.micOpened >= t", arg=t * 1000
                )

            at(4)
            page.locator("#tap-learn").click()
            page.wait_for_function("!document.querySelector('#tap-record').disabled")
            at(12)
            page.locator("#tap-record").click()
            at(17.2)
            page.locator("#tap-finish").click()
            page.wait_for_function("!document.querySelector('#tap-apply').disabled")

            def save():
                with page.expect_download() as download:
                    page.locator("#tap-save").click()
                return json.loads(Path(download.value.path()).read_text())

            def verify(d):
                got = [x["step"] for x in d["kicks"]]
                assert got == [0, 3, 6, 8, 11, 14], (got, d["clock"])
                assert abs(d["clock"]["bpm"] - 120) < 0.8
                assert len(d["take"]["taps"]) == 10
                return {
                    "bpm": d["clock"]["bpm"],
                    "steps": got,
                    "taps": len(d["take"]["taps"]),
                    "inputRate": d["take"]["sampleRate"],
                }

            live = verify(save())
            page.locator("#tap-apply").click()
            pressed = page.locator(
                '#grid button[aria-label^="Kick step "][aria-pressed=true]'
            ).count()
            assert pressed == 6
            page.locator("#tap-file").set_input_files(str(take))
            page.wait_for_timeout(250)
            page.wait_for_function("!document.querySelector('#tap-apply').disabled")
            offline = verify(save())
            page.locator("#tap-off").click()
            page.locator("#tap-connect").click()
            page.wait_for_function(
                "document.querySelector('#tap-status').textContent.includes('restored')"
            )
            page.locator("#tap-off").click()
            assert not errors, errors
            print(
                json.dumps(
                    {
                        "chromium": browser.version,
                        "getUserMedia": live,
                        "file": offline,
                        "restored": True,
                        "gridApplied": pressed,
                    }
                ),
                flush=True,
            )
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)
