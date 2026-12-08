"""E2E devtools: JSON dua pane INDEPENDEN (buat compare 2 JSON) + SQL formatter."""
import json
import os
import re
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("DEVTOOLS_BASE", "http://127.0.0.1:8140/")
MESSY = '{"zeta":1,"alpha":{"c":3,"b":[1,2,{"y":9,"x":8}]},"mid":"keep  spaces"}'
OTHER = '{"beta":2,"gamma":{"z":1},"delta":"pane-b-sendiri"}'
BROKEN = '{"a":1, "b": [1,2,,], "c": "x"'

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (" :: " + str(detail)[:280] if detail else ""))


def pane_text(page, pane):
    return page.evaluate("p => window.__devtools.json.text(p)", pane)


def pane_mode(page, pane):
    return page.evaluate("p => window.__devtools.json.mode(p)", pane)


THEMES = {
    "one-dark": (40, 44, 52),
    "dracula": (40, 42, 54),
    "nord": (46, 52, 64),
    "gruvbox": (40, 40, 40),
    "tokyo-night": (26, 27, 38),
}


def rgb(t):
    return "rgb(%d, %d, %d)" % t


def write_tmp(path, text):
    with open(path, "w") as f:
        f.write(text)


def load_into(page, pane, path):
    page.click(".json-pane[data-pane='%s'] .editor-host" % pane)
    page.wait_for_timeout(150)
    page.set_input_files("#json-file", path)
    page.wait_for_timeout(800)


with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append("console:" + m.text) if m.type == "error" else None)

    page.goto(BASE, wait_until="load")
    page.wait_for_selector("#json-editor-a .cm-content", timeout=20000)
    page.wait_for_timeout(600)

    # ---------- struktur split view ----------
    check("dua pane JSON ada", page.eval_on_selector_all(".json-pane", "els => els.length") == 2)
    check("pane A default text", pane_mode(page, "a") == "text", pane_mode(page, "a"))
    check("pane B default text", pane_mode(page, "b") == "text", pane_mode(page, "b"))
    check("pane B kosong saat boot (tidak disemai dari A)", pane_text(page, "b").strip() == "", pane_text(page, "b")[:100])
    check("pane A terisi sample", "devtools" in pane_text(page, "a"), pane_text(page, "a")[:100])
    check("tanpa JS error saat boot", not errors, errors[:2])

    # ---------- independensi: load ke A tidak menyentuh B ----------
    write_tmp("/tmp/devtools-messy.json", MESSY)
    load_into(page, "a", "/tmp/devtools-messy.json")
    a_after_load = pane_text(page, "a")
    check("load ke A -> A terisi", "keep  spaces" in a_after_load, a_after_load[:120])
    check("load ke A -> B tidak tersentuh", pane_text(page, "b").strip() == "", pane_text(page, "b")[:100])

    # ---------- independensi: load ke B tidak menyentuh A ----------
    write_tmp("/tmp/devtools-other.json", OTHER)
    load_into(page, "b", "/tmp/devtools-other.json")
    b_before = pane_text(page, "b")
    check("load ke B -> B terisi json lain", "pane-b-sendiri" in b_before, b_before[:120])
    check("load ke B -> A tetap seperti semula", pane_text(page, "a") == a_after_load, pane_text(page, "a")[:100])

    # ---------- Format hanya pane aktif ----------
    page.click(".json-pane[data-pane='a'] .editor-host")
    page.wait_for_timeout(150)
    page.click('#json-toolbar [data-act="format"]')
    page.wait_for_timeout(700)
    a_txt = pane_text(page, "a")
    check("Format -> A multi-baris 2 spasi", re.search(r'^  "zeta"', a_txt, re.M) is not None, a_txt[:120])
    check("Format -> urutan key dipertahankan", a_txt.find('"zeta"') < a_txt.find('"alpha"'))
    check("Format -> B tidak ikut berubah", pane_text(page, "b") == b_before, pane_text(page, "b")[:120])

    # ---------- Sort keys hanya pane aktif ----------
    page.click('#json-toolbar [data-act="sort"]')
    page.wait_for_timeout(700)
    a_txt = pane_text(page, "a")
    check("Sort -> alpha sebelum zeta", a_txt.find('"alpha"') < a_txt.find('"zeta"'), a_txt[:120])
    check("Sort -> B tidak ikut tersortir", pane_text(page, "b") == b_before)

    # ---------- indent 4 hanya pane aktif ----------
    page.select_option("#json-indent", "4")
    page.wait_for_timeout(600)
    a_txt = pane_text(page, "a")
    check("Indent 4 -> A 4 spasi", re.search(r'^ {4}"alpha"', a_txt, re.M) is not None, a_txt[:100])
    check("Indent 4 -> B tidak berubah", pane_text(page, "b") == b_before)

    # ---------- Minify hanya pane aktif ----------
    page.click('#json-toolbar [data-act="minify"]')
    page.wait_for_timeout(600)
    a_txt = pane_text(page, "a")
    check("Minify -> A satu baris", "\n" not in a_txt.strip(), a_txt[:120])
    check("Minify -> B tetap utuh", pane_text(page, "b") == b_before)

    # ---------- JSON rusak di A tidak merusak B ----------
    b_snapshot = pane_text(page, "b")
    write_tmp("/tmp/devtools-broken.json", BROKEN)
    load_into(page, "a", "/tmp/devtools-broken.json")
    check("status invalid untuk JSON rusak", "invalid" in page.inner_text("#json-status"), page.inner_text("#json-status"))
    check("pane B tidak tersentuh input invalid", pane_text(page, "b") == b_snapshot)

    page.click('#json-toolbar [data-act="repair"]')
    page.wait_for_timeout(800)
    check("Repair -> valid lagi", "valid JSON" in page.inner_text("#json-status"), page.inner_text("#json-status"))
    check("Repair -> isi terbaca di pane A", json.loads(pane_text(page, "a")).get("a") == 1)
    check("Repair -> B tetap punya isi sendiri", pane_text(page, "b") == b_snapshot)
    a_final = pane_text(page, "a")

    # ---------- dokumen per-pane ----------
    check("docs pane B tersembunyi saat boot", not page.is_visible("#json-docs-b"))
    page.click('[data-act="pane-docs"][data-pane="b"]')
    page.wait_for_timeout(250)
    check("docs pane B terbuka", page.is_visible("#json-docs-b"))
    page.click('[data-act="pane-docs"][data-pane="b"]')
    page.wait_for_timeout(250)
    check("docs pane B bisa ditutup", not page.is_visible("#json-docs-b"))
    page.click('[data-act="pane-docs"][data-pane="b"]')
    page.wait_for_timeout(250)

    page.fill("#json-doc-name-b", "ticoso")
    page.click('#json-docs-b [data-act="doc-save"]')
    page.wait_for_timeout(500)
    check("pane B simpan dokumen", "ticoso" in page.inner_text("#json-foot-b"), page.inner_text("#json-foot-b"))

    page.reload(wait_until="load")
    page.wait_for_selector("#json-editor-a .cm-content", timeout=20000)
    page.wait_for_timeout(800)
    opts_b = page.eval_on_selector_all("#json-doc-select-b option", "els => els.map(e => e.value)")
    check("dokumen pane B persist setelah reload", "ticoso" in opts_b, opts_b)
    check("nama dokumen pane B dipulihkan", page.evaluate("() => window.__devtools.json.docName('b')") == "ticoso")
    check("indent pilihan ikut tersimpan", page.input_value("#json-indent") == "4", page.input_value("#json-indent"))
    check("pane A pulih dengan isinya sendiri", pane_text(page, "a").strip() == a_final.strip(), pane_text(page, "a")[:100])
    check("pane B pulih dengan isinya sendiri", pane_text(page, "b").strip() == b_snapshot.strip(), pane_text(page, "b")[:100])
    check("A dan B tidak saling menimpa setelah reload", pane_text(page, "a").strip() != pane_text(page, "b").strip())

    # ---------- pindah pane aktif ----------
    page.click(".json-pane[data-pane='b'] .pane-head")
    page.wait_for_timeout(300)
    check("pane aktif pindah ke B", page.evaluate("() => window.__devtools.json.active()") == "b")
    check("label pane aktif ikut", "pane aktif: B" in page.inner_text("#json-target"), page.inner_text("#json-target"))
    check("status bar ikut pane B", "pane B" in page.inner_text("#json-status"), page.inner_text("#json-status"))

    # ---------- ganti mode per pane (tidak menyalin isi) ----------
    a_before_mode = pane_text(page, "a")
    page.select_option("#json-mode-b", "tree")
    page.wait_for_timeout(700)
    check("pane B bisa jadi tree", pane_mode(page, "b") == "tree" and page.eval_on_selector_all("#json-editor-b .jse-tree-mode", "e => e.length") >= 1)
    check("ganti mode B tidak mengubah A", pane_text(page, "a") == a_before_mode)
    page.select_option("#json-mode-b", "text")
    page.wait_for_timeout(600)
    check("pane B balik ke text dengan isi sendiri", "pane-b-sendiri" in pane_text(page, "b"), pane_text(page, "b")[:100])
    page.select_option("#json-mode-a", "tree")
    page.wait_for_timeout(700)
    check("pane A bisa jadi tree", pane_mode(page, "a") == "tree")
    page.select_option("#json-mode-a", "text")
    page.wait_for_timeout(500)

    # ---------- Clear hanya pane aktif ----------
    page.click(".json-pane[data-pane='b'] .pane-head")
    page.wait_for_timeout(200)
    a_keep = pane_text(page, "a")
    page.once("dialog", lambda d: d.accept())
    page.click('#json-toolbar [data-act="clear"]')
    page.wait_for_timeout(600)
    check("Clear -> pane aktif (B) kosong", pane_text(page, "b").strip() == "", pane_text(page, "b")[:80])
    check("Clear -> pane A tidak ikut dikosongkan", pane_text(page, "a") == a_keep, pane_text(page, "a")[:80])

    # ---------- tema warna ----------
    for name, expected in THEMES.items():
        page.select_option("#theme-select", name)
        page.wait_for_timeout(300)
        attr = page.evaluate("() => document.documentElement.dataset.theme")
        body_bg = page.evaluate("() => getComputedStyle(document.body).backgroundColor")
        jse_bg = page.evaluate(
            "() => getComputedStyle(document.getElementById('json-editor-a')).getPropertyValue('--jse-background-color').trim()"
        )
        check("tema %s -> data-theme" % name, attr == name, attr)
        check("tema %s -> body bg" % name, body_bg.replace(" ", "") == rgb(expected).replace(" ", ""), body_bg)
        check("tema %s -> editor jse bg" % name, jse_bg.lower() == "#%02x%02x%02x" % expected, jse_bg)

    page.reload(wait_until="load")
    page.wait_for_selector("#json-editor-a .cm-content", timeout=20000)
    page.wait_for_timeout(700)
    check("tema terakhir persist setelah reload",
          page.evaluate("() => document.documentElement.dataset.theme") == "tokyo-night",
          page.evaluate("() => document.documentElement.dataset.theme"))
    check("select tema ikut nilai tersimpan", page.input_value("#theme-select") == "tokyo-night")
    page.select_option("#theme-select", "one-dark")
    page.wait_for_timeout(300)

    # ---------- SQL ----------
    page.click("#tab-sql")
    page.wait_for_timeout(400)
    check("tab SQL aktif", page.is_visible("#sql-in"))
    sql = ("select a.id,b.name,count(*) as c from users a left join orders b on b.user_id=a.id "
           "where a.status in (1,2) and b.created_at>='2026-01-01' group by a.id,b.name "
           "having count(*)>3 order by c desc limit 10")
    page.fill("#sql-in", sql)
    page.click('#panel-sql [data-act="format"]')
    page.wait_for_timeout(600)
    out = page.input_value("#sql-out")
    check("SQL format keyword uppercase", "SELECT" in out and "FROM" in out, out[:160])
    check("SQL format multi-baris", out.count("\n") >= 8, out.count("\n"))

    page.click('#panel-sql [data-act="compact"]')
    page.wait_for_timeout(500)
    compact = page.input_value("#sql-out")
    check("SQL compact satu baris", "\n" not in compact, compact[:120])
    check("SQL compact jaga string literal", "'2026-01-01'" in compact)

    page.select_option("#sql-dialect", "postgresql")
    page.select_option("#sql-case", "preserve")
    page.fill("#sql-in", 'select * from "Users" where id=$1')
    page.click('#panel-sql [data-act="format"]')
    page.wait_for_timeout(500)
    check("SQL postgres jaga quoted identifier", '"Users"' in page.input_value("#sql-out"), page.input_value("#sql-out")[:120])

    # ---------- DIFF ----------
    page.click("#tab-diff")
    page.wait_for_timeout(500)
    check("tab Diff aktif", page.is_visible("#diff-a"))
    check("diff kosong -> placeholder", "tempel teks" in page.inner_text("#diff-out"), page.inner_text("#diff-out")[:80])

    A_TXT = "alpha\nbeta\ngamma\ndelta"
    B_TXT = "alpha\nBETA\ngamma\ndelta\nepsilon"
    page.fill("#diff-a", A_TXT)
    page.fill("#diff-b", B_TXT)
    page.wait_for_timeout(800)

    def diff_counts():
        return page.evaluate(
            """() => {
              const c = {same:0, mod:0, add:0, del:0};
              document.querySelectorAll('#diff-out .drow').forEach(r => {
                for (const k in c) if (r.classList.contains(k)) c[k]++;
              });
              return c;
            }"""
        )

    c0 = diff_counts()
    check("diff: 3 baris sama", c0["same"] == 3, c0)
    check("diff: 1 baris modified", c0["mod"] == 1, c0)
    check("diff: 1 baris added", c0["add"] == 1, c0)
    check("diff: 0 baris deleted", c0["del"] == 0, c0)
    check("diff: word-level highlight ada di baris modified",
          page.eval_on_selector_all("#diff-out .drow.mod .w-del", "e => e.length") >= 1
          and page.eval_on_selector_all("#diff-out .drow.mod .w-add", "e => e.length") >= 1)
    check("diff: status menyebut 3 sama / 2 tambah / 1 hapus",
          "3 sama" in page.inner_text("#diff-status") and "2 ditambah" in page.inner_text("#diff-status"),
          page.inner_text("#diff-status"))
    check("diff: stats +2 -1", page.inner_text("#diff-stats").replace(" ", "") == "+2−1", page.inner_text("#diff-stats"))

    # unified view
    page.select_option("#diff-view", "unified")
    page.wait_for_timeout(500)
    urows = page.eval_on_selector_all("#diff-out .urow", "e => e.length")
    check("diff unified: baris mod dipecah jadi -/+", urows == 6, urows)
    page.select_option("#diff-view", "split")
    page.wait_for_timeout(400)

    # ignore case
    page.check("#diff-ignore-case")
    page.wait_for_timeout(600)
    c1 = diff_counts()
    check("ignore case -> BETA == beta", c1["mod"] == 0 and c1["same"] == 4, c1)
    page.uncheck("#diff-ignore-case")
    page.wait_for_timeout(500)

    # ignore whitespace
    page.fill("#diff-a", "  alpha\nbeta")
    page.fill("#diff-b", "alpha\nbeta")
    page.wait_for_timeout(700)
    check("tanpa ignore spasi -> 1 baris beda", diff_counts()["mod"] == 1, diff_counts())
    page.check("#diff-ignore-ws")
    page.wait_for_timeout(700)
    c2 = diff_counts()
    check("ignore spasi -> dianggap sama", c2["mod"] == 0 and c2["same"] == 2, c2)
    page.uncheck("#diff-ignore-ws")
    page.wait_for_timeout(400)

    # swap
    page.fill("#diff-a", A_TXT)
    page.fill("#diff-b", B_TXT)
    page.wait_for_timeout(800)
    page.click('#panel-diff [data-act="swap"]')
    page.wait_for_timeout(700)
    c3 = diff_counts()
    check("swap -> added jadi deleted", c3["del"] == 1 and c3["add"] == 0, c3)
    check("swap -> isi textarea tertukar", page.input_value("#diff-a") == B_TXT.strip() or page.input_value("#diff-a") == B_TXT,
          page.input_value("#diff-a")[:40])

    # persist setelah reload
    page.reload(wait_until="load")
    page.wait_for_selector("#diff-a", state="visible", timeout=20000)
    page.wait_for_timeout(800)
    check("hash tab diff bertahan setelah reload", page.evaluate("() => location.hash") == "#diff", page.evaluate("() => location.hash"))
    page.wait_for_timeout(600)
    check("diff A persist setelah reload", page.input_value("#diff-a") == B_TXT, page.input_value("#diff-a")[:60])
    check("diff B persist setelah reload", page.input_value("#diff-b") == A_TXT, page.input_value("#diff-b")[:60])
    check("diff hasil render ulang setelah reload", page.eval_on_selector_all("#diff-out .drow", "e => e.length") > 0)

    # clear
    page.once("dialog", lambda d: d.accept())
    page.click('#panel-diff [data-act="clear"]')
    page.wait_for_timeout(600)
    check("diff clear -> dua sisi kosong", page.input_value("#diff-a") == "" and page.input_value("#diff-b") == "")
    check("diff clear -> placeholder balik", "tempel teks" in page.inner_text("#diff-out"))

    # ---------- mobile ----------
    page.click("#tab-json")
    page.wait_for_timeout(700)
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(600)
    box_a = page.locator("#json-editor-a").bounding_box()
    box_b = page.locator("#json-editor-b").bounding_box()
    check("mobile: pane B di bawah pane A", box_b["y"] > box_a["y"], f"a.y={box_a['y']} b.y={box_b['y']}")
    overflow = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
    check("mobile: tanpa horizontal overflow", overflow <= 1, overflow)
    page.screenshot(path="/tmp/devtools-mobile.png")
    page.set_viewport_size({"width": 1440, "height": 900})
    page.wait_for_timeout(600)
    page.screenshot(path="/tmp/devtools-desktop.png")

    check("tanpa JS error sepanjang sesi", not [e for e in errors if "favicon" not in e], errors[:3])
    browser.close()

failed = [r for r in results if not r[1]]
print("\n==== %d/%d PASS ====" % (len(results) - len(failed), len(results)))
sys.exit(1 if failed else 0)
