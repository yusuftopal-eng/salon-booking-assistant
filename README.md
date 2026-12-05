# Salon Booking Assistant

AI-assisted appointment system for beauty salons. Clients book from a link (no app to install), an assistant answers price, opening-hour and availability questions 24/7, and the salon manages everything — including bookings taken by phone — from one panel.

![Booking page](docs/screenshots/booking.png)

## Features

- **Conflict-free availability engine** – accounts for service duration, preparation buffer, staff working hours, the services each staff member performs, split opening hours, lead time and shared resources (e.g. a single laser device).
- **Race-safe booking** – appointments are created in a transaction guarded by a per-salon PostgreSQL advisory lock, and availability is re-checked inside it. An integration test fires concurrent requests at the same slot and asserts exactly one succeeds.
- **AI assistant with tool use** – Claude answers from the salon's own data and calls a `find_available_slots` tool for real availability. Without an API key the app runs a rule-based Turkish assistant (intent detection, fuzzy service matching, relative dates such as "yarın" or "cumartesi"), which is also the fallback when the provider is unavailable.
- **Privacy by design (KVKK)** – names and phone numbers go through the booking form straight to the database and are never sent to the AI provider; phone numbers, e-mails and national IDs typed into the chat are masked before any request. Chat messages are not stored.
- **Usage quota** – per-salon monthly reply counter with soft (billing) and hard (fallback) limits, shown in the panel.
- **Salon panel** – day view, confirm/cancel/no-show actions, phone bookings in seconds, one-tap WhatsApp reminders for tomorrow's appointments, open/close the booking page.
- **Calendar feed** – an iCalendar (RFC 5545) subscription URL that shows bookings in iPhone, Android and Google calendars.
- **Multi-tenant** – one deployment serves many salons, each with its own link, data and login.

| Panel | Mobile |
| --- | --- |
| ![Panel](docs/screenshots/panel.png) | ![Mobile](docs/screenshots/mobile.png) |

## Tech stack

Next.js 16 (App Router, Server Actions, Route Handlers, Proxy) · React 19 · TypeScript · Tailwind CSS 4 · PostgreSQL · Drizzle ORM · Anthropic Claude API · Zod · jose (JWT sessions) · Vitest · Docker · GitHub Actions

## Architecture

```
src/
  app/
    s/[slug]/            public booking page + privacy notice
    panel/               salon panel (server actions, login)
    api/s/[slug]/        slots, appointments, chat (route handlers)
    api/ics/[token]      calendar subscription feed
  lib/                   pure, unit-tested logic
    availability.ts      slot engine
    demo-assistant.ts    rule-based assistant
    privacy.ts           masking and phone normalisation
    ics.ts, quota.ts, time.ts, session.ts, validation.ts
  server/                database access, booking transaction, AI orchestration
  db/schema.ts           Drizzle schema
drizzle/                 SQL migrations
tests/                   unit + PostgreSQL integration tests
```

## Getting started

Requirements: Node.js 20.9+ and PostgreSQL 14+ (or Docker).

```bash
cp .env.example .env.local        # set DATABASE_URL and SESSION_SECRET
npm install
npm run db:migrate
npm run db:seed                   # demo salon "demo", password demo1234
npm run dev
```

Open http://localhost:3000/s/demo for the booking page and http://localhost:3000/panel/login for the panel.

### With Docker

```bash
docker compose up --build
```

This starts PostgreSQL, applies migrations, seeds the demo salon and serves the app on port 3000.

### Enabling the AI assistant

Set `ANTHROPIC_API_KEY` (and optionally `ANTHROPIC_MODEL`, default `claude-haiku-4-5`). The system prompt is cached, so a typical reply costs a fraction of a cent.

## Testing

```bash
npm test          # unit tests; integration tests run when DATABASE_URL is set
npm run typecheck
npm run lint
```

## Configuration

| Variable | Description |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `SESSION_SECRET` | 32+ character secret for panel sessions |
| `ANTHROPIC_API_KEY` | Optional; enables the Claude assistant |
| `ANTHROPIC_MODEL` | Optional model override |
| `AI_MONTHLY_SOFT_LIMIT` / `AI_MONTHLY_HARD_LIMIT` | Monthly reply quota per salon (defaults 5000 / 7500) |
| `PUBLIC_BASE_URL` | Optional public origin used in calendar links |

## Türkçe özet

Güzellik salonları için yapay zeka destekli randevu sistemi. Müşteri uygulama indirmeden linkten randevu alır; asistan fiyat, çalışma saati ve boş saat sorularını salonun kendi bilgileriyle 7/24 cevaplar. Salon, telefonla gelen randevular dahil her şeyi tek panelden yönetir. Müsaitlik motoru hizmet süresi, hazırlık süresi, personel saatleri ve cihaz kapasitesini hesaba katar; aynı saate iki randevu düşmez. Ad ve telefon yapay zekaya gönderilmez (KVKK).

## License

MIT
