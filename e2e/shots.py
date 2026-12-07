"""Ambil screenshot live site untuk dokumentasi."""
import json
import os
from playwright.sync_api import sync_playwright

FILE = "/tmp/devtools-sample.json"
sample = {
    "responseCode": "200",
    "responseMessage": "Success",
    "data": {
        "accountNo": "00380986",
        "customerName": "DICHA PUTRA ARWINDRA",
        "balances": [
            {"currency": "IDR", "availableBalance": "1250000.00", "holdAmount": "0.00"},
            {"currency": "USD", "availableBalance": "42.10", "holdAmount": "0.00"}
        ],
        "transactions": [
            {"date": "2026-12-06", "amount": -45000, "remark": "TRSF E-BANKING DB 0612/FTSCY/WS95051"},
            {"date": "2026-12-06", "amount": 1200000, "remark": "GAJI DESEMBER"}
        ]
    }
}
with open(FILE, "w") as f:
    f.write(json.dumps(sample, separators=(",", ":")))

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
    pg = ctx.new_page()
    pg.goto("https://devtools.dichaputra.my.id/", wait_until="load")
    pg.wait_for_selector("#json-editor-a .cm-content", timeout=20000)
    pg.set_input_files("#json-file", FILE)
    pg.wait_for_timeout(500)
    pg.click('#json-toolbar [data-act="format"]')
    pg.wait_for_timeout(700)
    # default split: A text, B tree
    pg.select_option("#json-mode-b", "tree")
    pg.wait_for_timeout(800)
    pg.evaluate("() => document.querySelectorAll('#json-editor-b .jse-button')[3]?.click()")  # expand-all
    pg.wait_for_timeout(600)
    pg.screenshot(path="/tmp/devtools-live-json.png")

    pg.click("#tab-sql")
    pg.wait_for_timeout(400)
    pg.fill("#sql-in", "select a.account_no, b.customer_name, sum(a.amount) as total from txn a join cust b on b.id=a.cust_id where a.post_date between '2026-11-01' and '2026-11-30' and a.status='S' group by a.account_no, b.customer_name order by total desc limit 20")
    pg.click('#panel-sql [data-act="format"]')
    pg.wait_for_timeout(700)
    pg.screenshot(path="/tmp/devtools-live-sql.png")
    print("shots:", os.path.getsize("/tmp/devtools-live-json.png"), os.path.getsize("/tmp/devtools-live-sql.png"))
    b.close()
