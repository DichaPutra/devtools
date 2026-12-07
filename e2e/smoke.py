"""E2E check untuk devtools (JSON + SQL formatter) pakai Chromium headless."""
import json
import re
import sys
from playwright.sync_api import sync_playwright

import os
BASE = os.environ.get("DEVTOOLS_BASE", "http://127.0.0.1:8140/")
MESSY = '{"zeta":1,"alpha":{"c":3,"b":[1,2,{"y":9,"x":8}]},"mid":"keep  spaces"}'
BROKEN = '{"a":1, "b": [1,2,,], "c": "x"'

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail)[:300] if detail else ""))


def editor_text(page):
    return page.evaluate("""() => {
        const cm = document.querySelector('#json-editor .cm-content');
        return cm ? cm.innerText : '';
    }""")


with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append("console:" + m.text) if m.type == "error" else None)

    page.goto(BASE, wait_until="load")
    page.wait_for_selector("#json-editor .cm-content", timeout=20000)
    check("editor termount", True)
    check("tanpa JS error saat boot", not errors, errors[:2])

    # --- masukkan JSON berantakan lewat file input
    with open("/tmp/devtools-messy.json", "w") as f:
        f.write(MESSY)
    page.set_input_files("#json-file", "/tmp/devtools-messy.json")
    page.wait_for_timeout(600)
    status = page.inner_text("#json-status")
    check("status valid setelah load", "valid JSON" in status, status)

    # --- Format
    page.click('#json-toolbar [data-act="format"]')
    page.wait_for_timeout(500)
    txt = editor_text(page)
    check("Format -> multi-baris terindentasi", '\n' in txt and re.search(r'^  "zeta"', txt, re.M) is not None, txt[:160])
    check("Format -> urutan key dipertahankan", txt.find('"zeta"') < txt.find('"alpha"'))

    # --- Sort keys
    page.click('#json-toolbar [data-act="sort"]')
    page.wait_for_timeout(500)
    txt = editor_text(page)
    check("Sort keys -> alpha sebelum zeta", txt.find('"alpha"') < txt.find('"zeta"'), txt[:160])
    check("Sort keys -> nested b sebelum c", txt.find('"b"') < txt.find('"c"'))

    # --- indentasi 4 spasi
    page.select_option("#json-indent", "4")
    page.wait_for_timeout(500)
    txt = editor_text(page)
    check("Indent 4 -> 4 spasi di level pertama", re.search(r'^ {4}"alpha"', txt, re.M) is not None, txt[:120])

    # --- Minify
    page.click('#json-toolbar [data-act="minify"]')
    page.wait_for_timeout(400)
    txt = editor_text(page)
    check("Minify -> satu baris", '\n' not in txt.strip(), txt[:120])

    # --- Repair JSON rusak
    with open("/tmp/devtools-broken.json", "w") as f:
        f.write(BROKEN)
    page.set_input_files("#json-file", "/tmp/devtools-broken.json")
    page.wait_for_timeout(400)
    check("status invalid untuk JSON rusak", "invalid" in page.inner_text("#json-status"), page.inner_text("#json-status"))
    page.click('#json-toolbar [data-act="repair"]')
    page.wait_for_timeout(600)
    status = page.inner_text("#json-status")
    check("Repair -> valid lagi", "valid JSON" in status, status)
    raw = page.evaluate("""() => {
        const cm = document.querySelector('#json-editor .cm-content');
        return cm ? cm.innerText : '';
    }""").replace("\u00a0", " ")
    try:
        reparsed = json.loads(raw)
    except Exception as e:  # noqa: BLE001
        reparsed = {"__error__": str(e), "raw": raw[:120]}
    check("Repair -> isi JSON terbaca", reparsed.get("a") == 1, reparsed)

    # --- Repair varian lain: key tanpa quote + trailing comma
    with open("/tmp/devtools-broken2.json", "w") as f:
        f.write("{id: 7, tags: ['a','b',], nested: {x: 1,}, }")
    page.set_input_files("#json-file", "/tmp/devtools-broken2.json")
    page.wait_for_timeout(300)
    page.click('#json-toolbar [data-act="repair"]')
    page.wait_for_timeout(600)
    status2 = page.inner_text("#json-status")
    check("Repair varian unquoted key + trailing comma", "valid JSON" in status2, status2)

    # --- docs: toggle harus benar-benar menyembunyikan/menampilkan
    check("docs bar tersembunyi saat boot", not page.is_visible("#json-docs"))
    page.click('#json-toolbar [data-act="docs"]')
    page.wait_for_timeout(250)
    check("panel docs terbuka setelah toggle", page.is_visible("#json-docs"))
    page.click('#json-toolbar [data-act="docs"]')
    page.wait_for_timeout(250)
    check("panel docs tertutup saat toggle kedua", not page.is_visible("#json-docs"))
    page.click('#json-toolbar [data-act="docs"]')
    page.wait_for_timeout(250)
    page.fill("#json-doc-name", "ticoso")
    page.click('#json-docs [data-act="doc-save"]')
    page.wait_for_timeout(400)
    page.reload(wait_until="load")
    page.wait_for_selector("#json-editor .cm-content", timeout=20000)
    page.click('#json-toolbar [data-act="docs"]')
    page.wait_for_timeout(300)
    opts = page.eval_on_selector_all("#json-doc-select option", "els => els.map(e => e.value)")
    check("dokumen 'ticoso' persist setelah reload", "ticoso" in opts, opts)
    page.select_option("#json-doc-select", "ticoso")
    page.wait_for_timeout(400)
    check("muat dokumen -> konten balik", '"a"' in editor_text(page), editor_text(page)[:80])

    # --- tree mode
    page.click('#json-toolbar [data-act="clear"]') if False else None

    # --- SQL tab
    page.click("#tab-sql")
    page.wait_for_timeout(300)
    check("tab SQL aktif", page.is_visible("#sql-in"))
    sql = ("select a.id,b.name,count(*) as c from users a left join orders b on b.user_id=a.id "
           "where a.status in (1,2) and b.created_at>='2026-01-01' group by a.id,b.name "
           "having count(*)>3 order by c desc limit 10")
    page.fill("#sql-in", sql)
    page.click('#panel-sql [data-act="format"]')
    page.wait_for_timeout(600)
    out = page.input_value("#sql-out")
    check("SQL format -> keyword uppercase", "SELECT" in out and "FROM" in out, out[:200])
    check("SQL format -> multi-baris", out.count("\n") >= 8, out.count("\n"))
    check("SQL status formatted", "formatted" in page.inner_text("#sql-status"), page.inner_text("#sql-status"))

    # --- SQL compact
    page.click('#panel-sql [data-act="compact"]')
    page.wait_for_timeout(400)
    compact = page.input_value("#sql-out")
    check("SQL compact -> satu baris", "\n" not in compact, compact[:160])
    check("SQL compact -> string literal utuh", "'2026-01-01'" in compact)

    # --- SQL dialect ganti ke postgres + preserve case
    page.select_option("#sql-dialect", "postgresql")
    page.select_option("#sql-case", "preserve")
    page.fill("#sql-in", 'select * from "Users" where id=$1')
    page.click('#panel-sql [data-act="format"]')
    page.wait_for_timeout(500)
    out2 = page.input_value("#sql-out")
    check("SQL postgres -> quoted identifier dijaga", '"Users"' in out2, out2[:160])

    # --- SQL docs persist
    page.click('#panel-sql [data-act="docs"]')
    page.wait_for_timeout(200)
    page.fill("#sql-doc-name", "report-harian")
    page.click('#sql-docs [data-act="doc-save"]')
    page.wait_for_timeout(300)
    page.reload(wait_until="load")
    page.wait_for_timeout(800)
    page.click("#tab-sql")
    page.wait_for_timeout(300)
    check("SQL autosave pulih setelah reload", "select" in page.input_value("#sql-in").lower(), page.input_value("#sql-in")[:80])
    page.click('#panel-sql [data-act="docs"]')
    page.wait_for_timeout(300)
    opts2 = page.eval_on_selector_all("#sql-doc-select option", "els => els.map(e => e.value)")
    check("query SQL tersimpan", "report-harian" in opts2, opts2)

    # --- mobile viewport sanity
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(400)
    overflow = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
    check("tidak ada horizontal overflow di mobile", overflow <= 1, overflow)
    page.screenshot(path="/tmp/devtools-mobile.png", full_page=False)
    page.set_viewport_size({"width": 1440, "height": 900})
    page.click("#tab-json")
    page.wait_for_timeout(700)
    page.screenshot(path="/tmp/devtools-desktop.png", full_page=False)

    check("tanpa JS error sepanjang sesi", not [e for e in errors if "favicon" not in e], errors[:3])
    browser.close()

failed = [r for r in results if not r[1]]
print("\n==== %d/%d PASS ====" % (len(results) - len(failed), len(results)))
sys.exit(1 if failed else 0)
