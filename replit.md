# Bot Pulsa — WhatsApp Bot Dashboard

Bot WhatsApp untuk jualan pulsa & paket data, terintegrasi dengan isipulsa.web.id API. Dashboard web untuk monitoring bot, manajemen katalog, dan konfigurasi.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — jalankan API server + WhatsApp bot (port 8080)
- `pnpm --filter @workspace/wa-bot-dashboard run dev` — jalankan dashboard frontend
- `pnpm run typecheck` — full typecheck
- `pnpm run build` — typecheck + build semua package
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks dan Zod schemas
- Required env: tidak ada (file-based, tanpa DB)

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- WhatsApp: @whiskeysockets/baileys
- isipulsa API: https (built-in Node.js)
- Frontend: React + Vite + Tailwind CSS + shadcn/ui
- State: File JSON (pulsa_catalog.json, pulsa_users.json, settings.json)
- API codegen: Orval (dari OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — sumber kebenaran API contract
- `artifacts/api-server/src/services/whatsapp.ts` — Baileys bot + plugin pulsa
- `artifacts/api-server/src/services/isipulsa.ts` — isipulsa.web.id API client
- `artifacts/api-server/src/services/catalog.ts` — catalog & user file IO
- `artifacts/api-server/src/services/settings.ts` — settings file IO
- `artifacts/api-server/database/` — pulsa_catalog.json, pulsa_users.json, settings.json, wa_auth/
- `artifacts/wa-bot-dashboard/src/pages/` — Dashboard, Catalog, Transactions, Settings

## Architecture decisions

- File JSON sebagai storage (tidak perlu DB — data volume kecil, portabel)
- WhatsApp bot dan API server berjalan dalam satu process
- Bot auto-reconnect jika koneksi terputus (delay 5 detik)
- Kredensial isipulsa disimpan di settings.json (bukan environment variable)
- QR code di-generate sebagai base64 PNG dan di-poll setiap 3 detik di frontend

## Product

- Dashboard: Scan QR WhatsApp, monitor status bot, statistik paket & transaksi, saldo isipulsa
- Katalog Paket: CRUD paket pulsa, filter per operator, import bulk JSON isipulsa
- Transaksi: Riwayat transaksi real-time dari isipulsa API
- Pengaturan: Konfigurasi kredensial isipulsa, nomor owner, nama bot

## WhatsApp Commands (via chat)

### Owner only:
- `.saldo` — cek saldo bot
- `.trx [n]` — n transaksi terakhir + Voucher ID
- `.addpaket` — tambah paket (multi-step)
- `.importpaket` — import bulk JSON
- `.delpaket <kode>` — hapus paket
- `.editpaket <kode> harga <baru>` — edit harga

### Semua User:
- `.loginpulsa` — login akun isipulsa
- `.logoutpulsa` — logout
- `.saldoku` — cek saldo sendiri
- `.listpaket [op]` — daftar paket (filter: xl/indosat/telkomsel/dll)
- `.cekop <nomor>` — deteksi operator
- `.beli <nomor> <kode>` — beli paket (ada konfirmasi)

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Selalu restart API server setelah mengubah settings.json agar perubahan token isipulsa berlaku
- QR code WhatsApp expire setelah ~20 detik — dashboard auto-poll untuk QR baru
- `pnpm --filter @workspace/db run push` tidak diperlukan (tidak menggunakan PostgreSQL)
- Setelah login WhatsApp, session tersimpan di `artifacts/api-server/database/wa_auth/`

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
