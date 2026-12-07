import { formatSql, compactSql } from './sql-format.js';
import { downloadBlob, escapeHtml, escapeAttr } from './json-tab.js';
import * as store from './store.js';

export function createSqlTab({ toast }) {
  const input = document.getElementById('sql-in');
  const output = document.getElementById('sql-out');
  const toolbar = document.querySelector('#panel-sql .toolbar');
  const statusEl = document.getElementById('sql-status');
  const dialect = document.getElementById('sql-dialect');
  const keywordCase = document.getElementById('sql-case');
  const tabWidth = document.getElementById('sql-tab');
  const docsBar = document.getElementById('sql-docs');
  const docSelect = document.getElementById('sql-doc-select');
  const docName = document.getElementById('sql-doc-name');
  const docMeta = document.getElementById('sql-doc-meta');
  const inMeta = document.getElementById('sql-in-meta');
  const outMeta = document.getElementById('sql-out-meta');

  let currentDoc = '';

  function setStatus(kind, text) {
    statusEl.innerHTML = `<span class="pill ${kind === 'err' ? 'err' : kind === 'ok' ? 'ok' : ''}">${escapeHtml(text)}</span>`;
  }

  function updateMeta() {
    inMeta.textContent = input.value ? store.humanSize(store.bytesOf(input.value)) : '';
    outMeta.textContent = output.value ? store.humanSize(store.bytesOf(output.value)) : '';
  }

  function persist() {
    store.saveCurrent('sql', input.value);
  }

  function setOutput(text) {
    output.value = text;
    updateMeta();
  }

  const actions = {
    format() {
      const sql = input.value.trim();
      if (!sql) return toast('input masih kosong');
      try {
        const result = formatSql(sql, {
          dialect: dialect.value,
          keywordCase: keywordCase.value,
          tabWidth: Number(tabWidth.value),
        });
        setOutput(result);
        setStatus('ok', `formatted · ${dialect.value} · ${result.split('\n').length} baris`);
        toast('formatted');
      } catch (err) {
        setStatus('err', `gagal format · ${err.message}`);
        toast('sql-formatter gagal — cek sintaks');
      }
    },
    compact() {
      const sql = input.value.trim();
      if (!sql) return toast('input masih kosong');
      try {
        const result = compactSql(sql);
        setOutput(result);
        setStatus('ok', `compacted · ${store.humanSize(store.bytesOf(result))}`);
        toast('compacted');
      } catch (err) {
        setStatus('err', `gagal compact · ${err.message}`);
      }
    },
    async copy() {
      const text = output.value || input.value;
      if (!text) return toast('tidak ada yang disalin');
      try {
        await navigator.clipboard.writeText(text);
        toast(output.value ? 'hasil disalin' : 'input disalin');
      } catch {
        toast('clipboard diblokir browser');
      }
    },
    swap() {
      if (!output.value) return toast('hasil masih kosong');
      input.value = output.value;
      setOutput('');
      persist();
      updateMeta();
      toast('hasil dipindah ke input');
    },
    download() {
      const text = output.value || input.value;
      if (!text) return toast('kosong');
      downloadBlob(text, `${currentDoc || 'query'}.sql`, 'application/sql');
    },
    clear() {
      if (!confirm('Kosongkan input & hasil SQL?')) return;
      input.value = '';
      setOutput('');
      store.saveCurrent('sql', '');
      setStatus('idle', 'siap');
      updateMeta();
    },
    docs() {
      const open = docsBar.hidden;
      docsBar.hidden = !open;
      toolbar.querySelector('[data-act="docs"]').setAttribute('aria-expanded', String(open));
      if (open) refreshDocList();
    },
    'doc-save'() {
      const name = (docName.value || currentDoc || '').trim();
      if (!name) return toast('isi nama query dulu');
      if (!input.value.trim()) return toast('input kosong');
      if (!store.saveDoc('sql', name, input.value)) return toast('gagal simpan (storage penuh?)');
      currentDoc = name;
      store.setLastDoc('sql', name);
      refreshDocList();
      docSelect.value = name;
      toast(`disimpan: ${name}`);
    },
    'doc-delete'() {
      const name = docSelect.value;
      if (!name) return toast('pilih query dulu');
      if (!confirm(`Hapus query "${name}"?`)) return;
      store.deleteDoc('sql', name);
      if (currentDoc === name) currentDoc = '';
      refreshDocList();
      toast('dihapus');
    },
    'doc-load'() {
      const name = docSelect.value;
      if (!name) return;
      const text = store.getDoc('sql', name);
      if (text === null) return toast('query tidak ada');
      currentDoc = name;
      store.setLastDoc('sql', name);
      docName.value = name;
      input.value = text;
      setOutput('');
      persist();
      updateMeta();
      refreshDocMeta();
      toast(`dibuka: ${name}`);
    },
  };

  function refreshDocList() {
    const names = store.listDocs('sql');
    docSelect.innerHTML = names.length
      ? names.map((x) => `<option value="${escapeAttr(x)}">${escapeHtml(x)}</option>`).join('')
      : '<option value="">— belum ada —</option>';
    if (currentDoc && names.includes(currentDoc)) docSelect.value = currentDoc;
    refreshDocMeta();
  }

  function refreshDocMeta() {
    const n = store.listDocs('sql').length;
    docMeta.textContent = `${n} query · ${currentDoc ? 'aktif: ' + currentDoc : 'tanpa nama'}`;
  }

  // listener di level panel: tombol toolbar & docs-bar dua-duanya tertangani
  document.getElementById('panel-sql').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const fn = actions[btn.dataset.act];
    if (fn) fn();
  });

  docSelect.addEventListener('change', actions['doc-load']);
  input.addEventListener('input', () => {
    persist();
    updateMeta();
  });

  // Tab di textarea = 2 spasi, bukan pindah fokus
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      const { selectionStart: s, selectionEnd: t } = input;
      const pad = ' '.repeat(Number(tabWidth.value));
      input.value = input.value.slice(0, s) + pad + input.value.slice(t);
      input.selectionStart = input.selectionEnd = s + pad.length;
      persist();
    }
  });

  function restore() {
    const saved = store.loadCurrent('sql');
    if (saved) input.value = saved;
    refreshDocList();
    const last = store.lastDoc('sql');
    if (last) {
      currentDoc = last;
      docName.value = last;
      refreshDocMeta();
    }
    updateMeta();
  }

  return {
    restore,
    format: actions.format,
    focus: () => input.focus(),
  };
}
