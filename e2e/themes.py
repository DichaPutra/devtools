"""Screenshot tiap tema untuk review visual."""
import json
from playwright.sync_api import sync_playwright

import os
BASE = os.environ.get("DEVTOOLS_BASE", "https://devtools.dichaputra.my.id/")
SAMPLE = "/tmp/theme-sample.json"

data = {
    "responseCode": "200",
    "responseMessage": "Success",
    "data": {
        "accountNo": "00380986",
        "customerName": "DICHA PUTRA ARWINDRA",
        "balances": [
            {"currency": "IDR", "availableBalance": "1250000.00", "holdAmount": "0.00"},
            {"currency": "USD", "availableBalance": "42.10", "holdAmount": "0.00"},
        ],
        "transactions": [
            {"date": "2026-12-06", "amount": -45000, "remark": "TRSF E-BANKING DB 0612"},
            {"date": "2026-12-06", "amount": 1200000, "remark": "GAJI DESEMBER", "flag": True},
        ],
    },
}
with open(SAMPLE, "w") as f:
    f.write(json.dumps(data, separators=(",", ":")))

THEMES = ["one-dark", "dracula", "nord", "gruvbox", "tokyo-night"]

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1280, "height": 780}, device_scale_factor=2)
    pg = ctx.new_page()
    pg.goto(BASE, wait_until="load")
    pg.wait_for_selector("#json-editor-a .cm-content", timeout=20000)
    pg.set_input_files("#json-file", SAMPLE)
    pg.wait_for_timeout(500)
    pg.click('#json-toolbar [data-act="format"]')
    pg.wait_for_timeout(600)
    pg.select_option("#json-mode-b", "tree")
    pg.wait_for_timeout(500)
    # expand all di pane B
    pg.evaluate("() => document.querySelector('#json-editor-b .jse-expand-all')?.click()")
    pg.wait_for_timeout(500)
    for theme in THEMES:
        pg.select_option("#theme-select", theme)
        pg.wait_for_timeout(450)
        pg.screenshot(path="/tmp/theme-%s.png" % theme)
    print("done", THEMES)
    b.close()
