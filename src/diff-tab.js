import { diffArrays, diffWordsWithSpace } from 'diff';
import { downloadBlob } from './json-tab.js';
import * as store from './store.js';

const MAX_ROWS = 6000;
const MAX_WORD_DIFF_CHARS = 4000; // baris sangat panjang: lompati highlight per-kata

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

export function createDiffTab({ toast }) {
  const inA = document.getElementById('diff-a');
  const inB = document.getElementById('diff-b');
  const outEl = document.getElementById('diff-out');
  const statusEl = document.getElementById('diff-status');
  const statsEl = document.getElementById('diff-stats');
  const metaA = document.getElementById('diff-meta-a');
  const metaB = document.getElementById('diff-meta-b');
  const ignoreWs = document.getElementById('diff-ignore-ws');
  const ignoreCase = document.getElementById('diff-ignore-case');
  const viewSel = document.getElementById('diff-view');
  const toolbar = document.querySelector('#panel-diff .toolbar');

  let rows = null;
  let timer = null;

  const lines = (text) => (text === '' ? [] : text.replace(/\r\n?/g, '\n').split('\n'));

  const key = (line) => {
    let s = line;
    if (ignoreWs.checked) s = s.replace(/\s+/g, ' ').trim();
    if (ignoreCase.checked) s = s.toLowerCase();
    return s;
  };

  const metaText = (text) => (text ? `${lines(text).length} baris · ${store.humanSize(store.bytesOf(text))}` : '');

  function setStatus(kind, text) {
    statusEl.textContent = '';
    statusEl.append(el('span', `pill${kind === 'ok' ? ' ok' : kind === 'err' ? ' err' : ''}`, text));
  }

  /* ---------------- hitung baris diff ---------------- */

  /**
   * Bangun model baris side-by-side. Pasangan removed+added yang berdampingan
   * digabung jadi satu baris "modified" supaya bisa di-highlight per kata.
   */
  function computeRows() {
    const aLines = lines(inA.value);
    const bLines = lines(inB.value);
    const parts = diffArrays(aLines.map(key), bLines.map(key));
    const out = [];
    let ai = 0;
    let bi = 0;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const n = part.value.length;

      if (!part.added && !part.removed) {
        for (let k = 0; k < n; k++) {
          out.push({ type: 'same', aNo: ai + 1, bNo: bi + 1, a: aLines[ai], b: bLines[bi] });
          ai++;
          bi++;
        }
        continue;
      }

      if (part.removed) {
        const next = parts[i + 1];
        const added = next && next.added ? next : null;
        const del = aLines.slice(ai, ai + n);
        const ins = added ? bLines.slice(bi, bi + added.value.length) : [];
        const paired = Math.min(del.length, ins.length);

        for (let k = 0; k < paired; k++) {
          out.push({ type: 'mod', aNo: ai + 1, bNo: bi + 1, a: del[k], b: ins[k] });
          ai++;
          bi++;
        }
        for (let k = paired; k < del.length; k++) {
          out.push({ type: 'del', aNo: ai + 1, bNo: null, a: del[k], b: null });
          ai++;
        }
        for (let k = paired; k < ins.length; k++) {
          out.push({ type: 'add', aNo: null, bNo: bi + 1, a: null, b: ins[k] });
          bi++;
        }
        if (added) i++; // part added sudah dikonsumsi
        continue;
      }

      // murni penambahan
      for (let k = 0; k < n; k++) {
        out.push({ type: 'add', aNo: null, bNo: bi + 1, a: null, b: bLines[bi] });
        bi++;
      }
    }
    return out;
  }

  /* ---------------- render ---------------- */

  function wordParts(aText, bText) {
    if (!aText || !bText) return null;
    if (aText.length + bText.length > MAX_WORD_DIFF_CHARS) return null;
    return diffWordsWithSpace(aText, bText);
  }

  function cellWords(parts, side) {
    const frag = document.createDocumentFragment();
    for (const p of parts) {
      if (side === 'l' && p.added) continue;
      if (side === 'r' && p.removed) continue;
      const mark = side === 'l' ? p.removed : p.added;
      frag.append(el('span', mark ? (side === 'l' ? 'w-del' : 'w-add') : '', p.value));
    }
    return frag;
  }

  function numberCell(no, cls) {
    return el('span', `dno${cls ? ' ' + cls : ''}`, no === null ? '' : String(no));
  }

  function renderSplit(list) {
    const view = el('div', 'dview split');
    for (const row of list) {
      const r = el('div', `drow ${row.type}`);
      const parts = row.type === 'mod' ? wordParts(row.a, row.b) : null;

      r.append(numberCell(row.aNo, row.type === 'del' || row.type === 'mod' ? 'is-del' : ''));
      const left = el('span', `dcode l${row.type === 'del' || row.type === 'mod' ? ' is-del' : ''}`);
      if (row.a === null) left.classList.add('is-void');
      else if (parts) left.append(cellWords(parts, 'l'));
      else left.textContent = row.a;
      r.append(left);

      r.append(numberCell(row.bNo, row.type === 'add' || row.type === 'mod' ? 'is-add' : ''));
      const right = el('span', `dcode r${row.type === 'add' || row.type === 'mod' ? ' is-add' : ''}`);
      if (row.b === null) right.classList.add('is-void');
      else if (parts) right.append(cellWords(parts, 'r'));
      else right.textContent = row.b;
      r.append(right);

      view.append(r);
    }
    return view;
  }

  function renderUnified(list) {
    const view = el('div', 'dview unified');
    const push = (type, aNo, bNo, text, parts, side) => {
      const r = el('div', `urow ${type}`);
      r.append(numberCell(aNo));
      r.append(numberCell(bNo));
      const code = el('span', 'dcode');
      const sign = el('span', 'dsign', type === 'add' ? '+' : type === 'del' ? '-' : ' ');
      code.append(sign);
      if (parts) code.append(cellWords(parts, side));
      else code.append(document.createTextNode(text === null ? '' : text));
      r.append(code);
      view.append(r);
    };
    for (const row of list) {
      if (row.type === 'mod') {
        const parts = wordParts(row.a, row.b);
        push('del', row.aNo, null, row.a, parts, 'l');
        push('add', null, row.bNo, row.b, parts, 'r');
      } else if (row.type === 'del') push('del', row.aNo, null, row.a);
      else if (row.type === 'add') push('add', null, row.bNo, row.b);
      else push('same', row.aNo, row.bNo, row.a);
    }
    return view;
  }

  function render() {
    const aEmpty = inA.value === '';
    const bEmpty = inB.value === '';
    metaA.textContent = metaText(inA.value);
    metaB.textContent = metaText(inB.value);

    if (aEmpty && bEmpty) {
      outEl.className = 'diff-out is-empty';
      outEl.textContent = 'tempel teks di A dan B, hasil diff muncul di sini';
      statsEl.textContent = '+0 −0';
      setStatus('idle', 'siap');
      return;
    }
    outEl.className = 'diff-out';

    const list = (rows = computeRows());
    const shown = list.length > MAX_ROWS ? list.slice(0, MAX_ROWS) : list;
    const add = list.filter((r) => r.type === 'add').length;
    const del = list.filter((r) => r.type === 'del').length;
    const mod = list.filter((r) => r.type === 'mod').length;
    const same = list.filter((r) => r.type === 'same').length;
    const changed = add + del + mod;

    outEl.textContent = '';
    outEl.append(viewSel.value === 'unified' ? renderUnified(shown) : renderSplit(shown));

    if (list.length > MAX_ROWS) {
      const more = el('div', 'dmore', `… ${list.length - MAX_ROWS} baris lagi tidak dirender (batas ${MAX_ROWS}). Persempit input untuk melihat sisanya.`);
      outEl.append(more);
    }

    statsEl.textContent = `+${add + mod} −${del + mod}`;
    if (changed === 0) setStatus('ok', `identik · ${same} baris${ignoreWs.checked || ignoreCase.checked ? ' (setelah normalisasi)' : ''}`);
    else if (aEmpty || bEmpty) setStatus('err', `salah satu sisi kosong · ${add + mod} ditambah, ${del + mod} dihapus`);
    else setStatus('idle', `${same} sama · ${add + mod} ditambah · ${del + mod} dihapus`);
  }

  function compare({ silent = false } = {}) {
    const started = performance.now();
    render();
    if (!silent) {
      const ms = Math.round(performance.now() - started);
      toast(`diff selesai · ${ms} ms`);
    }
    store.saveCurrent('diff.a', inA.value);
    store.saveCurrent('diff.b', inB.value);
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => compare({ silent: true }), 220);
  }

  /* ---------------- ekspor ---------------- */

  function toText() {
    const list = rows || computeRows();
    const out = ['--- A (original)', '+++ B (modified)'];
    for (const row of list) {
      if (row.type === 'same') out.push(` ${row.a}`);
      else if (row.type === 'del') out.push(`-${row.a}`);
      else if (row.type === 'add') out.push(`+${row.b}`);
      else {
        out.push(`-${row.a}`);
        out.push(`+${row.b}`);
      }
    }
    return out.join('\n');
  }

  /* ---------------- aksi toolbar ---------------- */

  const actions = {
    compare() {
      compare();
    },
    swap() {
      const a = inA.value;
      inA.value = inB.value;
      inB.value = a;
      compare({ silent: true });
      toast('A ↔ B ditukar');
    },
    async copy() {
      if (!rows || rows.every((r) => r.type === 'same')) return toast('tidak ada perbedaan untuk disalin');
      try {
        await navigator.clipboard.writeText(toText());
        toast('diff disalin');
      } catch {
        toast('clipboard diblokir browser');
      }
    },
    download() {
      if (!rows) return toast('belum ada hasil');
      downloadBlob(toText(), 'diff.txt', 'text/plain');
    },
    clear() {
      if (!confirm('Kosongkan kedua sisi diff?')) return;
      inA.value = '';
      inB.value = '';
      rows = null;
      store.saveCurrent('diff.a', '');
      store.saveCurrent('diff.b', '');
      render();
      toast('dibersihkan');
    },
  };

  function mount() {
    inA.value = store.loadCurrent('diff.a') || '';
    inB.value = store.loadCurrent('diff.b') || '';
    ignoreWs.checked = store.getSetting('diff.ignoreWs', false);
    ignoreCase.checked = store.getSetting('diff.ignoreCase', false);
    viewSel.value = store.getSetting('diff.view', 'split');

    toolbar.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn || !toolbar.contains(btn)) return;
      const fn = actions[btn.dataset.act];
      if (fn) fn();
    });

    inA.addEventListener('input', schedule);
    inB.addEventListener('input', schedule);

    ignoreWs.addEventListener('change', () => {
      store.setSetting('diff.ignoreWs', ignoreWs.checked);
      compare({ silent: true });
    });
    ignoreCase.addEventListener('change', () => {
      store.setSetting('diff.ignoreCase', ignoreCase.checked);
      compare({ silent: true });
    });
    viewSel.addEventListener('change', () => {
      store.setSetting('diff.view', viewSel.value);
      render();
    });

    if (inA.value || inB.value) compare({ silent: true });
    else render();
  }

  return { mount, compare: () => compare(), swap: actions.swap };
}
