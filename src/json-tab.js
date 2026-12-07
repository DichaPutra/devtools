import { createJSONEditor } from 'vanilla-jsoneditor';
import { jsonrepair } from 'jsonrepair';
import * as store from './store.js';

const SAMPLE = `{"meta":{"tool":"devtools","owner":"dichaputra"},"items":[{"id":1,"ok":true},{"id":2,"ok":false}]}`;

/**
 * Tab JSON: text/tree/table mode dari vanilla-jsoneditor + aksi format/minify/sort/repair.
 */
export function createJsonTab({ toast }) {
  const el = document.getElementById('json-editor');
  const toolbar = document.getElementById('json-toolbar');
  const statusEl = document.getElementById('json-status');
  const indentSelect = document.getElementById('json-indent');
  const fileInput = document.getElementById('json-file');
  const docsBar = document.getElementById('json-docs');
  const docSelect = document.getElementById('json-doc-select');
  const docName = document.getElementById('json-doc-name');
  const docMeta = document.getElementById('json-doc-meta');

  let editor = null;
  let dirty = false;
  let currentDoc = '';

  const indentChars = () =>
    indentSelect.value === 'tab' ? '\t' : ' '.repeat(Number(indentSelect.value));

  function setStatus(kind, text) {
    const map = { ok: 'ok', warn: 'warn', err: 'err', idle: '' };
    statusEl.innerHTML = `<span class="pill ${map[kind] || ''}">${escapeHtml(text)}</span>`;
  }

  function currentText() {
    if (!editor) return '';
    const content = editor.get();
    if (typeof content.text === 'string') return content.text;
    if (content.json !== undefined) return JSON.stringify(content.json, null, indentChars());
    return '';
  }

  function setText(text) {
    editor.updateProps({ mode: 'text', content: { text } });
    refreshStatus();
  }

  function refreshStatus() {
    const text = currentText();
    if (!text.trim()) return setStatus('idle', 'kosong');
    try {
      JSON.parse(text);
      const lines = text.split('\n').length;
      setStatus('ok', `valid JSON · ${store.humanSize(store.bytesOf(text))} · ${lines} baris`);
    } catch (err) {
      // Chrome/Firefox menyertakan posisi di pesan error
      setStatus('err', `invalid · ${err.message}`);
    }
  }

  function persist() {
    store.saveCurrent('json', currentText());
  }

  function parseOrThrow(text) {
    try {
      return JSON.parse(text);
    } catch (err) {
      // fallback: coba repair dulu supaya aksi tetap jalan untuk JSON rusak
      try {
        return JSON.parse(jsonrepair(text));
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

  /**
   * Buang koma berlebih (,{ ,[ ,, },, ],) di luar string.
   * jsonrepair 3.x menolak double comma, padahal itu kasus paling sering
   * muncul dari log/copy-paste SQL.
   */
  function stripRepeatedCommas(text) {
    let out = '';
    let inStr = false;
    let esc = false;
    for (let i = 0; i < text.length; i++) {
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

  const actions = {
    format() {
      const text = currentText();
      if (!text.trim()) return toast('kosong — tidak ada yang diformat');
      try {
        const parsed = JSON.parse(text);
        setText(JSON.stringify(parsed, null, indentChars()));
        toast('formatted');
      } catch (err) {
        setStatus('err', `invalid · ${err.message}`);
        toast('JSON tidak valid — coba Repair');
      }
    },
    minify() {
      try {
        const parsed = parseOrThrow(currentText());
        setText(JSON.stringify(parsed));
        toast('minified');
      } catch (err) {
        setStatus('err', `invalid · ${err.message}`);
        toast('gagal minify');
      }
    },
    sort() {
      try {
        const parsed = sortDeep(parseOrThrow(currentText()));
        setText(JSON.stringify(parsed, null, indentChars()));
        toast('key diurutkan');
      } catch (err) {
        setStatus('err', `invalid · ${err.message}`);
        toast('gagal sort');
      }
    },
    repair() {
      try {
        const cleaned = stripRepeatedCommas(currentText());
        const repaired = jsonrepair(cleaned);
        setText(JSON.stringify(JSON.parse(repaired), null, indentChars()));
        toast('repaired');
      } catch (err) {
        setStatus('err', `tidak bisa diperbaiki · ${err.message}`);
        toast('repair gagal');
      }
    },
    async copy() {
      try {
        await navigator.clipboard.writeText(currentText());
        toast('disalin');
      } catch {
        toast('clipboard diblokir browser');
      }
    },
    download() {
      const text = currentText();
      if (!text.trim()) return toast('kosong');
      const name = (currentDoc || 'data') + '.json';
      downloadBlob(text, name, 'application/json');
    },
    load() {
      fileInput.click();
    },
    clear() {
      if (!confirm('Kosongkan editor JSON? Dokumen tersimpan tidak terhapus.')) return;
      setText('');
      store.saveCurrent('json', '');
      toast('dibersihkan');
    },
    docs() {
      const open = docsBar.hidden;
      docsBar.hidden = !open;
      toolbar.querySelector('[data-act="docs"]').setAttribute('aria-expanded', String(open));
      if (open) refreshDocList();
    },
    'doc-save'() {
      const name = (docName.value || currentDoc || '').trim();
      if (!name) return toast('isi nama dokumen dulu');
      if (!store.saveDoc('json', name, currentText())) return toast('gagal simpan (storage penuh?)');
      currentDoc = name;
      store.setLastDoc('json', name);
      refreshDocList();
      docSelect.value = name;
      toast(`disimpan: ${name}`);
    },
    'doc-delete'() {
      const name = docSelect.value;
      if (!name) return toast('pilih dokumen dulu');
      if (!confirm(`Hapus dokumen "${name}"?`)) return;
      store.deleteDoc('json', name);
      if (currentDoc === name) currentDoc = '';
      refreshDocList();
      toast('dihapus');
    },
    'doc-load'() {
      const name = docSelect.value;
      if (!name) return;
      const text = store.getDoc('json', name);
      if (text === null) return toast('dokumen tidak ada');
      currentDoc = name;
      store.setLastDoc('json', name);
      docName.value = name;
      setText(text);
      refreshDocMeta();
      toast(`dibuka: ${name}`);
    },
  };

  function refreshDocList() {
    const names = store.listDocs('json');
    docSelect.innerHTML = names.length
      ? names.map((n) => `<option value="${escapeAttr(n)}">${escapeHtml(n)}</option>`).join('')
      : '<option value="">— belum ada —</option>';
    if (currentDoc && names.includes(currentDoc)) docSelect.value = currentDoc;
    refreshDocMeta();
  }

  function refreshDocMeta() {
    const n = store.listDocs('json').length;
    docMeta.textContent = `${n} dokumen · ${currentDoc ? 'aktif: ' + currentDoc : 'tanpa nama'}`;
  }

  // listener dipasang di level panel supaya tombol di docs-bar ikut tertangani
  document.getElementById('panel-json').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const fn = actions[btn.dataset.act];
    if (fn) fn();
  });

  docSelect.addEventListener('change', actions['doc-load']);
  indentSelect.addEventListener('change', () => {
    // re-format hanya kalau konten valid, biar indentasi langsung terlihat
    const text = currentText();
    if (!text.trim()) return;
    try {
      setText(JSON.stringify(JSON.parse(text), null, indentChars()));
    } catch {
      /* biarkan apa adanya */
    }
    persist();
  });

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const text = await file.text();
    setText(text);
    currentDoc = file.name.replace(/\.(json|txt)$/i, '');
    docName.value = currentDoc;
    toast(`dimuat: ${file.name}`);
    fileInput.value = '';
  });

  function mount() {
    if (editor) return editor;
    const saved = store.loadCurrent('json');
    editor = createJSONEditor({
      target: el,
      props: {
        content: { text: saved || SAMPLE },
        mode: 'text',
        mainMenuBar: true,
        navigationBar: true,
        statusBar: true,
        indentation: 2,
        tabSize: 2,
        askToFormat: false,
        escapeControlCharacters: false,
        onChange: () => {
          dirty = true;
          refreshStatus();
          persist();
        },
        onError: (err) => setStatus('err', err.message || String(err)),
      },
    });
    refreshStatus();
    refreshDocList();
    const last = store.lastDoc('json');
    if (last) {
      currentDoc = last;
      docName.value = last;
      refreshDocMeta();
    }
    return editor;
  }

  return {
    mount,
    focus: () => editor && editor.focus(),
    format: actions.format,
    getText: currentText,
  };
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
