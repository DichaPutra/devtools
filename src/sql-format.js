import { format } from 'sql-formatter';

export const DIALECTS = [
  'mysql', 'mariadb', 'postgresql', 'plsql', 'tsql', 'sqlite',
  'bigquery', 'snowflake', 'redshift', 'spark', 'trino',
];

/**
 * Format SQL. Melempar error kalau tokenizer sql-formatter gagal.
 */
export function formatSql(sql, { dialect = 'mysql', keywordCase = 'upper', tabWidth = 2 } = {}) {
  return format(sql, {
    language: dialect,
    keywordCase,
    tabWidth,
    linesBetweenQueries: 1,
    useTabs: false,
    expressionWidth: 60,
  });
}

/**
 * Compact SQL: semua whitespace di luar string literal & komentar diciutkan jadi satu spasi.
 * String literal, quoted identifier, dan komentar disalin apa adanya — supaya query tetap valid
 * dan optimizer hint MySQL (/*+ ... *\/) tidak hilang.
 */
export function compactSql(sql) {
  let out = '';
  let pendingSpace = false;
  let i = 0;
  const n = sql.length;

  const NO_SPACE_BEFORE = new Set([')', ',', ';', '.', ']']);
  const NO_SPACE_AFTER = new Set(['(', '[', '.']);

  const emit = (chunk) => {
    out += chunk;
    pendingSpace = false;
  };
  const maybeSpace = (next) => {
    if (!pendingSpace || !out) return;
    const prev = out[out.length - 1];
    if (NO_SPACE_BEFORE.has(next) || NO_SPACE_AFTER.has(prev)) return;
    out += ' ';
    pendingSpace = false;
  };

  while (i < n) {
    const ch = sql[i];
    const next = sql[i + 1];

    // --- line comment
    if (ch === '-' && next === '-') {
      maybeSpace('-');
      const end = sql.indexOf('\n', i);
      const stop = end === -1 ? n : end;
      emit(sql.slice(i, stop));
      i = stop;
      pendingSpace = true;
      continue;
    }

    // --- block comment (termasuk /*! ... */ dan /*+ ... */)
    if (ch === '/' && next === '*') {
      maybeSpace('/');
      const end = sql.indexOf('*/', i + 2);
      const stop = end === -1 ? n : end + 2;
      emit(sql.slice(i, stop));
      i = stop;
      pendingSpace = true;
      continue;
    }

    // --- string / quoted identifier
    if (ch === "'" || ch === '"' || ch === '`') {
      maybeSpace(ch);
      let j = i + 1;
      while (j < n) {
        const c = sql[j];
        if (c === '\\' && ch === "'") { j += 2; continue; }
        if (c === ch) {
          if (sql[j + 1] === ch) { j += 2; continue; } // '' escape
          j += 1;
          break;
        }
        j += 1;
      }
      emit(sql.slice(i, j));
      i = j;
      continue;
    }

    // --- dollar-quoted string (Postgres): $$...$$ atau $tag$...$tag$
    if (ch === '$') {
      const m = /^\$[A-Za-z0-9_]*\$/.exec(sql.slice(i, i + 40));
      if (m) {
        const tag = m[0];
        maybeSpace('$');
        const close = sql.indexOf(tag, i + tag.length);
        const stop = close === -1 ? n : close + tag.length;
        emit(sql.slice(i, stop));
        i = stop;
        continue;
      }
    }

    if (/\s/.test(ch)) {
      pendingSpace = true;
      i += 1;
      continue;
    }

    maybeSpace(ch);
    emit(ch);
    i += 1;
  }

  return out.trim();
}
