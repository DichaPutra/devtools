import 'vanilla-jsoneditor/themes/jse-theme-dark.css';
import './style.css';
import { createJsonTab } from './json-tab.js';
import { createSqlTab } from './sql-tab.js';
import { createDiffTab } from './diff-tab.js';
import { getSetting, setSetting } from './store.js';

/* ---------- tema ---------- */
const THEMES = ['one-dark', 'dracula', 'nord', 'gruvbox', 'tokyo-night'];
const themeSelect = document.getElementById('theme-select');

function applyTheme(name) {
  const theme = THEMES.includes(name) ? name : 'one-dark';
  document.documentElement.setAttribute('data-theme', theme);
  themeSelect.value = theme;
  setSetting('theme', theme);
  return theme;
}

applyTheme(getSetting('theme', 'one-dark'));
themeSelect.addEventListener('change', () => applyTheme(themeSelect.value));

/* ---------- toast ---------- */
const toastEl = document.getElementById('toast');
let toastTimer = null;
function toast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  toastEl.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('is-visible');
    setTimeout(() => {
      toastEl.hidden = true;
    }, 160);
  }, 1700);
}

/* ---------- tabs ---------- */
const jsonTab = createJsonTab({ toast });
const sqlTab = createSqlTab({ toast });
const diffTab = createDiffTab({ toast });
const TABS = ['json', 'sql', 'diff'];
const mounted = { json: false, sql: false, diff: false };

function activate(tab, { updateHash = true } = {}) {
  if (!TABS.includes(tab)) tab = 'json';
  document.querySelectorAll('.tab').forEach((b) => {
    const on = b.dataset.tab === tab;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-selected', String(on));
  });
  document.querySelectorAll('.panel').forEach((p) => {
    const on = p.id === `panel-${tab}`;
    p.classList.toggle('is-active', on);
    p.hidden = !on;
  });
  if (tab === 'json' && !mounted.json) {
    Promise.resolve(jsonTab.mount()).catch((err) => console.error('[devtools] mount JSON gagal', err));
    mounted.json = true;
  }
  if (tab === 'sql' && !mounted.sql) {
    sqlTab.restore();
    mounted.sql = true;
  }
  if (tab === 'diff' && !mounted.diff) {
    diffTab.mount();
    mounted.diff = true;
  }
  if (updateHash && location.hash !== `#${tab}`) {
    history.replaceState(null, '', `#${tab}`);
  }
  localStorage.setItem('devtools.v1.tab', tab);
}

document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => activate(btn.dataset.tab));
});

window.addEventListener('hashchange', () => activate(location.hash.replace('#', ''), { updateHash: false }));

/* ---------- shortcuts ---------- */
document.addEventListener('keydown', (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (!mod) return;

  // Ctrl/Cmd+Shift+F → format tab aktif (JSON / SQL)
  if (e.shiftKey && e.key.toLowerCase() === 'f') {
    e.preventDefault();
    const active = document.querySelector('.tab.is-active')?.dataset.tab;
    if (active === 'sql') sqlTab.format();
    else if (active === 'json') jsonTab.format();
    return;
  }

  // Ctrl/Cmd+Enter → format SQL / bandingkan diff (tab yang sedang terbuka)
  if (e.key === 'Enter') {
    if (!document.getElementById('panel-sql').hidden) {
      e.preventDefault();
      sqlTab.format();
    } else if (!document.getElementById('panel-diff').hidden) {
      e.preventDefault();
      diffTab.compare();
    }
  }
});

/* ---------- boot ---------- */
const initial = location.hash.replace('#', '') || localStorage.getItem('devtools.v1.tab') || 'json';
activate(initial, { updateHash: true });

// tanda versi untuk debugging cepat
console.info('[devtools] build', __BUILD_STAMP__);
