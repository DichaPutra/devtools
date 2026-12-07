# devtools

Formatter JSON & SQL, 100% client-side. Tidak ada request keluar — data tidak pernah
dikirim ke server mana pun, semua proses (parse, format, simpan dokumen) jalan di browser.

Live: <https://devtools.dichaputra.my.id>

## Fitur

**Tab JSON — split view dua pane**
- Pane **A** (default `text`) dan pane **B** (default `tree`), masing-masing bisa ganti
  mode `text` / `tree` / `table`
- Edit di satu pane langsung tercermin di pane lain (debounce 180 ms). Kalau isi pane
  sumber tidak valid, pane sebelah dibiarkan utuh supaya tidak ikut rusak
- Pane aktif ditandai garis hijau + label; toolbar bekerja pada isi model (kedua pane)
- Format, Minify, Sort keys (rekursif A→Z), Repair (jsonrepair + pembersih koma berlebih)
- Indentasi 2 / 4 / tab — tersimpan antar sesi
- Copy, Download, Load dari file (berlaku untuk pane aktif)
- Status validasi per pane + status global pane aktif (ukuran, jumlah baris, error parser)
- Dokumen bernama di localStorage **per pane** (autosave + daftar dokumen), meniru
  perilaku `local.<nama>` di jsoneditoronline

**Tema warna**
- 5 pilihan: *One Dark Pro* (default), *Dracula*, *Nord*, *Gruvbox Dark*, *Tokyo Night*
- Satu select di header; pilihan disimpan di localStorage dan diterapkan sebelum paint
  (inline script) supaya tidak ada flash warna default saat reload
- Tema berlaku ke chrome **dan** editor: token warna dipetakan ke variabel
  `--jse-*` milik vanilla-jsoneditor lewat satu blok `[data-theme] .jse-theme-dark`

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
