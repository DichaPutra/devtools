from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_context(viewport={"width": 1280, "height": 800}).new_page()
    pg.goto("http://127.0.0.1:8142/", wait_until="load")
    pg.wait_for_selector("#json-editor-a .cm-content", timeout=20000)
    pg.wait_for_timeout(800)
    info = pg.evaluate(
        """() => {
      const pick = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const cs = getComputedStyle(el);
        return { bg: cs.backgroundColor, color: cs.color, border: cs.borderColor };
      };
      return {
        selected: pick('#json-editor-a .jse-group-button.jse-selected'),
        menu: pick('#json-editor-a .jse-menu'),
        menus: Array.from(document.querySelectorAll('#json-editor-a .jse-menu *')).slice(0, 6).map(e => ({
          cls: (e.className || '').toString().slice(0, 60),
          bg: getComputedStyle(e).backgroundColor,
          color: getComputedStyle(e).color,
        })),
        btnPrimary: pick('#json-toolbar [data-act="format"]'),
      };
    }"""
    )
    import json as j

    print(j.dumps(info, indent=1)[:1600])
    b.close()
