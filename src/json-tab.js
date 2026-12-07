import { createJSONEditor } from 'vanilla-jsoneditor';
import { jsonrepair } from 'jsonrepair';
import * as store from './store.js';

const SAMPLE =
  '{"meta":{"tool":"devtools","owner":"dichaputra"},"items":[{"id":1,"ok":true},{"id":2,"ok":false}]}';
const PANE_IDS = ['a', 'b'];
const SYNC_DELAY = 180;

export function createJsonTab({ toast }) {
  const indentSelect = document.getElementById('json-indent');
  const targetLabel = document.getElementById('json-target');
  const statusEl = document.getElementById('json-status');
  const fileInput = document.getElementById('json-file');
  const panel = document.getElementById('panel-json');

  const panes = {};
  let active = 'a';
  let syncTimer = null;
  let mounted = false;

  const indentChars = () =>
    indentSelect.value === 'tab' ? '\t' : ' '.repeat(Number(indentSelect.value));

  function setStatus(kind, text) {
    const cls = { ok: 'ok', err: 'err' }[kind] || '';
    statusEl.innerHTML = `<span class="pill ${cls}">${escapeHtml(text)}</span>`;
  }

  /* ---------------- satu pane ---------------- */
  function makePane(id) {
    const host = document.getElementById(`json-editor-${id}`);
    const modeSel = document.getElementById(`json-mode-${id}`);
    const docsRow = document.getElementById(`json-docs-${id}`);
    const docSel = document.getElementById(`json-doc-select-${id}`);
    const docName = document.getElementById(`json-doc-name-${id}`);
    const docsBtn = panel.querySelector(`[data-act="pane-docs"][data-pane="${id}"]`);
    const foot = document.getElementById(`json-foot-${id}`);

    let editor = null;
    let applying = false;
    let currentDoc = store.lastDoc(`json.${id}`) || '';

    // mode pane ikut tersimpan, supaya reload tidak mengembalikan ke default HTML
    const savedMode = store.getSetting(`json.mode.${id}`, modeSel.value);
    if (['text', 'tree', 'table'].includes(savedMode)) modeSel.value = savedMode;

    const pane = {
      id,
      get mounted() {
        return Boolean(editor);
      },
      mode: () => modeSel.value,
      content() {
        if (!editor) return { text: '' };
        return editor.get();
      },
      /** Representasi teks dari isi pane (tree/table diserialisasi dengan indent aktif). */
      text() {
        const c = pane.content();
        if (typeof c.text === 'string') return c.text;
        if (c.json !== undefined) return JSON.stringify(c.json, null, indentChars());
        return '';
      },
      /** Pasang konten tanpa memicu sync balik. */
      apply(content) {
        if (!editor) return;
        applying = true;
        editor.updateProps({ content });
        store.saveCurrent(`json.${id}`, pane.text());
        queueMicrotask(() => {
          applying = false;
        });
        renderFoot();
        if (id === active) renderStatus();
      },
      async mount(initialContent) {
        if (editor) return;
        editor = createJSONEditor({
          target: host,
          props: {
            content: initialContent,
            mode: modeSel.value,
            mainMenuBar: true,
            navigationBar: true,
            statusBar: false,
            indentation: 2,
            tabSize: 2,
            askToFormat: false,
            onChange: (content, previous, { contentErrors }) => {
              if (applying) return;
              store.saveCurrent(`json.${id}`, pane.text());
              renderFoot();
              if (id === active) renderStatus();
              if (!contentErrors) scheduleSync(id);
            },
            onError: (err) => {
              if (id === active) setStatus('err', err.message || String(err));
            },
          },
        });
        renderFoot();
        pane.refreshDocList();
      },
      setMode(mode) {
        modeSel.value = mode;
        if (editor) editor.updateProps({ mode });
        renderFoot();
      },
      focus() {
        setActive(id);
        if (editor) editor.focus();
      },
      destroy() {
        if (editor) editor.destroy();
        editor = null;
      },
      // --- docs
      refreshDocList(reset) {
        const names = store.listDocs(`json.${id}`);
        const options = names.map(
          (n) => `<option value="${escapeAttr(n)}">${escapeHtml(n)}</option>`
        );
        docSel.innerHTML = options.length ? options.join('') : '<option value="">— belum ada —</option>';
        if (!reset && currentDoc && names.includes(currentDoc)) docSel.value = currentDoc;
      },
      setCurrentDoc(name) {
        currentDoc = name || '';
        store.setLastDoc(`json.${id}`, currentDoc);
        docName.value = currentDoc;
        if (currentDoc) {
          pane.refreshDocList(false);
          docSel.value = currentDoc;
        }
        renderFoot();
      },
      getCurrentDoc: () => currentDoc,
      // --- ui
      toggleDocs(force) {
        const open = force === undefined ? docsRow.hidden : force;
        docsRow.hidden = !open;
        docsBtn.setAttribute('aria-expanded', String(open));
        if (open) pane.refreshDocList();
      },
      saveDoc() {
        const name = (docName.value || currentDoc || '').trim();
        if (!name) return toast('isi nama dokumen dulu');
        if (!store.saveDoc(`json.${id}`, name, pane.text())) return toast('gagal simpan (storage penuh?)');
        pane.setCurrentDoc(name);
        pane.refreshDocList(false);
        toast(`pane ${id.toUpperCase()} disimpan: ${name}`);
      },
      deleteDoc() {
        const name = docSel.value;
        if (!name) return toast('pilih dokumen dulu');
        if (!confirm(`Hapus dokumen "${name}" dari pane ${id.toUpperCase()}?`)) return;
        store.deleteDoc(`json.${id}`, name);
        if (currentDoc === name) pane.setCurrentDoc('');
        pane.refreshDocList(true);
        toast('dihapus');
      },
      loadDoc() {
        const name = docSel.value;
        if (!name) return;
        const text = store.getDoc(`json.${id}`, name);
        if (text === null) return toast('dokumen tidak ada');
        pane.setCurrentDoc(name);
        pane.apply(modeSel.value === 'text' ? { text } : safeJsonContent(text));
        toast(`pane ${id.toUpperCase()} dibuka: ${name}`);
      },
    };

    function renderFoot() {
      const errors = [];
      if (modeSel.value === 'text') {
        try {
          JSON.parse(pane.text());
        } catch {
          errors.push('invalid');
        }
      }
      foot.textContent = [
        modeSel.value,
        currentDoc || 'tanpa nama',
        ...errors,
      ].join(' · ');
      foot.classList.toggle('is-err', errors.length > 0);
    }

    modeSel.addEventListener('change', () => {
      store.setSetting(`json.mode.${id}`, modeSel.value);
      if (editor) editor.updateProps({ mode: modeSel.value });
      renderFoot();
      if (id === active) renderStatus();
      // teks pane lain tetap sumber kebenaran; tarik ulang isi bila jadi text mode
      if (modeSel.value === 'text') scheduleSync(id === 'a' ? 'b' : 'a');
    });

    docSel.addEventListener('change', () => pane.loadDoc());

    return pane;
  }

  function safeJsonContent(text) {
    try {
      return { json: JSON.parse(text) };
    } catch {
      return { text };
    }
  }

  /* ---------------- sync antar pane ---------------- */
  function scheduleSync(fromId) {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => syncFrom(fromId), SYNC_DELAY);
  }

  function syncFrom(fromId) {
    const from = panes[fromId];
    const to = panes[fromId === 'a' ? 'b' : 'a'];
    if (!from || !to || !from.mounted || !to.mounted) return;

    const source = from.content();
    const targetIsText = to.mode() === 'text';

    if (typeof source.text === 'string') {
      let parsed;
      try {
        parsed = JSON.parse(source.text);
      } catch {
        return; // input tidak valid: biarkan pane sebelah utuh
      }
      to.apply(targetIsText ? { text: JSON.stringify(parsed, null, indentChars()) } : { json: parsed });
    } else if (source.json !== undefined) {
      to.apply(targetIsText ? { text: JSON.stringify(source.json, null, indentChars()) } : { json: source.json });
    }
  }

  /* ---------------- status global ---------------- */
  function renderStatus() {
    if (!panes[active]?.mounted) return;
    const text = panes[active].text();
    if (!text.trim()) return setStatus('idle', 'kosong');
    try {
      JSON.parse(text);
      const lines = text.split('\n').length;
      setStatus('ok', `pane ${active.toUpperCase()} · valid JSON · ${store.humanSize(store.bytesOf(text))} · ${lines} baris`);
    } catch (err) {
      setStatus('err', `pane ${active.toUpperCase()} · invalid · ${err.message}`);
    }
  }

  function setActive(id) {
    if (!PANE_IDS.includes(id)) return;
    if (!panes[id]?.mounted) return;
    active = id;
    targetLabel.textContent = `pane aktif: ${id.toUpperCase()}`;
    panel.querySelectorAll('.json-pane').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.pane === id);
    });
    renderStatus();
  }

  /* ---------------- aksi toolbar (model-wide) ---------------- */
  function applyModel(text, { parse = true } = {}) {
    const content = parse ? { json: JSON.parse(text) } : null;
    for (const id of PANE_IDS) {
      const pane = panes[id];
      if (!pane.mounted) continue;
      if (pane.mode() === 'text') pane.apply({ text });
      else if (content) pane.apply(content);
      else pane.apply(safeJsonContent(text));
    }
  }

  function parseActiveOrThrow() {
    const text = panes[active].text();
    if (!text.trim()) throw new Error('kosong');
    try {
      return JSON.parse(text);
    } catch (err) {
      try {
        return JSON.parse(jsonrepair(stripRepeatedCommas(text)));
      } catch {
        throw err;
      }
    }
  }

  function sortDeep(value) {
    if (Array.isArray(value)) return value.map(sortDeep);
    if (value && typeof value === 'object') {
      return Object.keys(value)
        .sort((a, b) => a.localeCompare(b))
        .reduce((acc, k) => {
          acc[k] = sortDeep(value[k]);
          return acc;
        }, {});
    }
    return value;
  }

  const actions = {
    format() {
      const text = panes[active].text();
      if (!text.trim()) return toast('kosong — tidak ada yang diformat');
      try {
        applyModel(JSON.stringify(JSON.parse(text), null, indentChars()));
        toast('formatted');
      } catch (err) {
        setStatus('err', `invalid · ${err.message}`);
        toast('JSON tidak valid — coba Repair');
      }
    },
    minify() {
      try {
        applyModel(JSON.stringify(parseActiveOrThrow()));
        toast('minified');
      } catch (err) {
        setStatus('err', `invalid · ${err.message}`);
        toast('gagal minify');
      }
    },
    sort() {
      try {
        applyModel(JSON.stringify(sortDeep(parseActiveOrThrow()), null, indentChars()));
        toast('key diurutkan');
      } catch (err) {
        setStatus('err', `invalid · ${err.message}`);
        toast('gagal sort');
      }
    },
    repair() {
      try {
        const text = panes[active].text();
        const repaired = jsonrepair(stripRepeatedCommas(text));
        applyModel(JSON.stringify(JSON.parse(repaired), null, indentChars()));
        toast('repaired');
      } catch (err) {
        setStatus('err', `tidak bisa diperbaiki · ${err.message}`);
        toast('repair gagal');
      }
    },
    async copy() {
      try {
        await navigator.clipboard.writeText(panes[active].text());
        toast(`pane ${active.toUpperCase()} disalin`);
      } catch {
        toast('clipboard diblokir browser');
      }
    },
    download() {
      const text = panes[active].text();
      if (!text.trim()) return toast('kosong');
      downloadBlob(text, `${panes[active].getCurrentDoc() || 'data'}.json`, 'application/json');
    },
    load() {
      fileInput.click();
    },
    clear() {
      if (!confirm('Kosongkan kedua pane? Dokumen tersimpan tidak terhapus.')) return;
      for (const id of PANE_IDS) panes[id].apply(id === 'a' || panes[id].mode() === 'text' ? { text: '' } : { json: null });
      setStatus('idle', 'kosong');
      toast('dibersihkan');
    },
    'pane-docs'(btn) {
      panes[btn.dataset.pane].toggleDocs();
    },
    'doc-save'(btn) {
      panes[btn.dataset.pane].saveDoc();
    },
    'doc-delete'(btn) {
      panes[btn.dataset.pane].deleteDoc();
    },
  };

  /* ---------------- wiring ---------------- */
  panel.addEventListener('click', (e) => {
    const paneEl = e.target.closest('.json-pane');
    if (paneEl) setActive(paneEl.dataset.pane);

    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const fn = actions[btn.dataset.act];
    if (fn) fn(btn);
  });

  panel.addEventListener('focusin', (e) => {
    const paneEl = e.target.closest('.json-pane');
    if (paneEl) setActive(paneEl.dataset.pane);
  });

  indentSelect.addEventListener('change', () => {
    store.setSetting('json.indent', indentSelect.value);
    const parsed = parseActiveOrThrowSafe();
    if (parsed !== undefined) applyModel(JSON.stringify(parsed, null, indentChars()));
  });

  function parseActiveOrThrowSafe() {
    try {
      return JSON.parse(panes[active].text());
    } catch {
      return undefined;
    }
  }

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const text = await file.text();
    const id = active;
    const pane = panes[id];
    pane.apply(pane.mode() === 'text' ? { text } : safeJsonContent(text));
    pane.setCurrentDoc(file.name.replace(/\.(json|txt)$/i, ''));
    scheduleSync(id);
    toast(`dimuat ke pane ${id.toUpperCase()}: ${file.name}`);
    fileInput.value = '';
  });

  /* ---------------- mount ---------------- */
  async function mount() {
    if (mounted) return;
    mounted = true;

    // migrasi key lama (satu pane) -> pane A
    let legacyText = '';
    try {
      const raw = localStorage.getItem('devtools.v1.current.json');
      if (raw) legacyText = JSON.parse(raw);
    } catch {
      legacyText = '';
    }
    const savedA = store.loadCurrent('json.a') || (typeof legacyText === 'string' ? legacyText : '');
    const savedB = store.loadCurrent('json.b');

    const savedIndent = store.getSetting('json.indent', indentSelect.value);
    if (['2', '4', 'tab'].includes(savedIndent)) indentSelect.value = savedIndent;

    panes.a = makePane('a');
    panes.b = makePane('b');

    await panes.a.mount({ text: savedA || SAMPLE });
    await panes.b.mount(
      savedB
        ? panes.b.mode() === 'text'
          ? { text: savedB }
          : safeJsonContent(savedB)
        : safeJsonContent(panes.a.text() || SAMPLE)
    );

    PANE_IDS.forEach((id) => {
      panes[id].refreshDocList();
      const last = store.lastDoc(`json.${id}`);
      if (last) panes[id].setCurrentDoc(last);
    });

    setActive('a');
    renderStatus();

    // hook read-only untuk e2e
    window.__devtools = Object.assign(window.__devtools || {}, {
      json: {
        text: (id) => panes[id]?.text() ?? '',
        mode: (id) => panes[id]?.mode() ?? '',
        active: () => active,
        setActive,
        docName: (id) => panes[id]?.getCurrentDoc() ?? '',
      },
    });
  }

  return {
    mount,
    format: actions.format,
    focus: () => panes[active]?.focus(),
  };
}

/* ---------------- util ---------------- */

/** Buang koma berlebih (,{ ,[ ,, },, ],) di luar string sebelum jsonrepair. */
function stripRepeatedCommas(text) {
  let out = '';
  let inStr = false;
  let esc = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inStr) {
      out += ch;
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      out += ch;
      continue;
    }
    if (ch === ',') {
      let j = out.length - 1;
      while (j >= 0 && /\s/.test(out[j])) j -= 1;
      const prev = j >= 0 ? out[j] : '';
      if (prev === ',' || prev === '[' || prev === '{') continue;
    }
    out += ch;
  }
  return out;
}

export function downloadBlob(text, filename, mime) {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function escapeAttr(s) {
  return escapeHtml(s);
}
