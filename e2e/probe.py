from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_context().new_page()
    pg.goto("http://127.0.0.1:8141/", wait_until="load")
    pg.wait_for_timeout(1500)
    print("mode a:", pg.evaluate("() => window.__devtools.json.mode('a')"))
    print("mode b:", pg.evaluate("() => window.__devtools.json.mode('b')"))
    print("text b:", repr(pg.evaluate("() => window.__devtools.json.text('b')"))[:200])
    print("text a:", repr(pg.evaluate("() => window.__devtools.json.text('a')"))[:200])
    print("classes B:", pg.evaluate("""() => Array.from(document.querySelectorAll('#json-editor-b *')).slice(0,25).map(e => e.className && e.className.toString()).filter(Boolean).slice(0,20)"""))
    print("B html head:", pg.evaluate("() => document.getElementById('json-editor-b').innerHTML.slice(0,600)"))
    b.close()
