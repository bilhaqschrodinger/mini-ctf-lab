# mini-ctf-lab

Platform lab Capture The Flag (CTF) lokal berbasis monorepo yang memisahkan aplikasi platform utama dari container sandbox challenge.

## Struktur Monorepo

```text
mini-ctf-lab/
├── apps/
│   └── platform/                 # Next.js (App Router) + Prisma + Tailwind
├── challenges/                   # Zona sandbox (terisolasi dari DB utama)
│   ├── 01-idor-receipt/
│   ├── 02-jwt-panel/
│   ├── 03-sqli-catalog/
│   └── 04-ssrf-preview/
├── docker-compose.platform.yml   # PostgreSQL 16 (ctf_platform_net)
├── docker-compose.challenges.yml # Jaringan sandbox terpisah (ctf_sandbox_net)
└── .env.example
```

## Menjalankan Lokal (Tahap 1)

1. Salin `.env.example` ke `apps/platform/.env` lalu ganti `FLAG_PEPPER` dan `SESSION_SECRET` dengan string acak minimal 32 karakter.
2. Jalankan PostgreSQL dan migrasi:

```bash
docker compose -f docker-compose.platform.yml up -d
cd apps/platform
npm install
npx prisma migrate dev --name init
npx prisma db seed
npm run dev
```

3. Pengujian:

```bash
npm test       # Unit & API route tests (Vitest)
npm run build  # Production build Next.js
npm run test:e2e # End-to-end smoke test (memerlukan PostgreSQL & hasil build)
```
