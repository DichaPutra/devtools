/* localStorage helpers: autosave per tab + named documents (pengganti "local.xxx" ala jsoneditoronline) */

const PREFIX = 'devtools.v1';

function safeGet(key, fallback) {
  try {
    const raw = localStorage.getItem(`${PREFIX}.${key}`);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeSet(key, value) {
  try {
    localStorage.setItem(`${PREFIX}.${key}`, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadCurrent(tab) {
  return safeGet(`current.${tab}`, '');
}

export function saveCurrent(tab, text) {
  if (!text) return safeSet(`current.${tab}`, '');
  return safeSet(`current.${tab}`, text);
}

export function listDocs(tab) {
  const docs = safeGet(`docs.${tab}`, {});
  return Object.keys(docs).sort((a, b) => a.localeCompare(b));
}

export function getDoc(tab, name) {
  const docs = safeGet(`docs.${tab}`, {});
  return Object.prototype.hasOwnProperty.call(docs, name) ? docs[name] : null;
}

export function saveDoc(tab, name, text) {
  const docs = safeGet(`docs.${tab}`, {});
  docs[name] = text;
  return safeSet(`docs.${tab}`, docs);
}

export function deleteDoc(tab, name) {
  const docs = safeGet(`docs.${tab}`, {});
  if (!Object.prototype.hasOwnProperty.call(docs, name)) return false;
  delete docs[name];
  return safeSet(`docs.${tab}`, docs);
}

export function lastDoc(tab) {
  return safeGet(`docs.last.${tab}`, '');
}

export function setLastDoc(tab, name) {
  return safeSet(`docs.last.${tab}`, name || '');
}

export function getSetting(key, fallback) {
  return safeGet(`setting.${key}`, fallback);
}

export function setSetting(key, value) {
  return safeSet(`setting.${key}`, value);
}

export function bytesOf(text) {
  return new Blob([text]).size;
}

export function humanSize(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}
