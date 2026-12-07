# devtools

Formatter JSON & SQL, 100% client-side. Tidak ada request keluar — data tidak pernah
dikirim ke server mana pun, semua proses (parse, format, simpan dokumen) jalan di browser.

Live: <https://devtools.dichaputra.my.id>

## Fitur

**Tab JSON**
- Text / tree / table mode (vanilla-jsoneditor)
- Format, Minify, Sort keys (rekursif A→Z), Repair (jsonrepair + pembersih koma berlebih)
- Indentasi 2 / 4 / tab
- Copy, Download, Load dari file
- Status validasi langsung (valid + ukuran + jumlah baris, atau pesan error parser)
- Dokumen bernama di localStorage (autosave + daftar dokumen)

**Tab SQL**
- `sql-formatter`: MySQL, MariaDB, PostgreSQL, Oracle PL/SQL, SQL Server, SQLite, BigQuery, Snowflake, Redshift, Spark, Trino
- Keyword case UPPER / lower / preserve, indent 2 atau 4
- Compact satu baris — string literal, quoted identifier, dan komentar tidak diubah
- Copy hasil, pindahkan hasil ke input, download, query tersimpan

## Keyboard

| Shortcut | Aksi |
| --- | --- |
| `Ctrl/Cmd + Shift + F` | Format tab aktif |
| `Ctrl/Cmd + Enter` | Format (tab SQL) |
| `Tab` di textarea SQL | indentasi 2/4 spasi |

## Develop

```bash
npm install
npm run dev      # dev server
npm run build    # hasil ke docs/ (yang dipakai GitHub Pages)
```

## Test

```bash
npm run build
cd docs && python3 -m http.server 8140 &
cd .. && /usr/bin/python3 e2e/smoke.py
```

Smoke test Playwright: 27 assertion (format, minify, sort, repair, indent, docs persist,
SQL format per dialect, compact, autosave, mobile overflow, JS error).

## Deploy

GitHub Pages dari branch `main`, folder `/docs`. `public/CNAME` berisi
`devtools.dichaputra.my.id`; DNS CNAME `devtools` → `dichaputra.github.io` (proxied Cloudflare).

## Lisensi komponen

- `vanilla-jsoneditor` — ISC (Jos de Jong)
- `sql-formatter` — MIT
- `jsonrepair` — ISC
