# devtools

Formatter JSON & SQL + diff checker teks, 100% client-side. Tidak ada request keluar — data
tidak pernah dikirim ke server mana pun, semua proses (parse, format, diff, simpan dokumen)
jalan di browser.

Live: <https://devtools.dichaputra.my.id>

## Fitur

**Tab JSON — dua pane independen (buat compare)**
- Pane **A** dan pane **B** sama-sama default `text`, masing-masing bisa ganti mode
  `text` / `tree` / `table`
- Isi dua pane **tidak saling menyebar**: edit, Load file, Format, Minify, Sort, Repair,
  ganti indentasi, dan Clear semuanya hanya menyentuh **pane aktif** — jadi dua JSON bisa
  ditempel bersebelahan lalu dibandingkan manual
- Pane aktif ditandai garis hijau + label `pane aktif: A|B` di toolbar
- Format, Minify, Sort keys (rekursif A→Z), Repair (jsonrepair + pembersih koma berlebih)
- Indentasi 2 / 4 / tab — tersimpan antar sesi
- Copy, Download, Load dari file (berlaku untuk pane aktif)
- Status validasi per pane + status global pane aktif (ukuran, jumlah baris, error parser)
- Dokumen bernama di localStorage **per pane** (autosave + daftar dokumen), meniru
  perilaku `local.<nama>` di jsoneditoronline

**Tab Diff (teks)** — acuan UX: diffchecker.com, hanya mode teks
- Dua textarea **A (original)** / **B (modified)**, hasil diff langsung tampil (debounce 220 ms)
- `side-by-side`: dua kolom berjajar dengan nomor baris kiri/kanan; baris `same` netral,
  `del` merah, `add` hijau, `mod` di-highlight **per kata** (kata yang berubah saja)
- `unified`: satu kolom dengan penanda `-` / `+` (baris modified dipecah jadi dua baris)
- Opsi `ignore spasi` (spasi berlebih + indentasi dinormalkan) dan `ignore case`
- Tukar A↔B, Copy diff (format `--- A / +++ B`), Download .txt, Clear
- Statistik `+n −m` di toolbar + ringkasan `n sama · n ditambah · n dihapus` di status bar
- Batas render 6000 baris (sisanya diberi notice), normalisasi baris `\r\n` → `\n`
- Isi A/B dan opsi disimpan di localStorage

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
| `Ctrl/Cmd + Shift + F` | Format tab aktif (JSON / SQL) |
| `Ctrl/Cmd + Enter` | Format (tab SQL) / Bandingkan (tab Diff) |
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

Smoke test Playwright: 90 assertion (dua pane JSON independen, tab Diff: baris same/mod/
add/del, word-level highlight, unified, ignore spasi & case, swap, persist, clear, tema warna,
SQL format per dialect, compact, mobile overflow, JS error).

## Deploy

GitHub Pages dari branch `main`, folder `/docs`. `public/CNAME` berisi
`devtools.dichaputra.my.id`; DNS CNAME `devtools` → `dichaputra.github.io` (proxied Cloudflare).

## Lisensi komponen

- `vanilla-jsoneditor` — ISC (Jos de Jong)
- `sql-formatter` — MIT
- `jsonrepair` — ISC
- `diff` (jsdiff) — BSD-3-Clause
