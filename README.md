# OpenTimetable

OpenTimetable is a multilingual school timetable generator for lower/middle school classes and upper school course systems. It provides a React + TypeScript frontend, a Fastify + Prisma REST API, PostgreSQL persistence, privacy-aware data handling (GDPR/DSGVO + KDG), and a rule-based scheduler.

## Monorepo structure

```text
apps/
  api/        Fastify REST API + Prisma schema + seed
  web/        React + Vite + Tailwind frontend
packages/
  shared/     shared DTOs and validation schemas
  scheduler/  scheduling engine and tests
locales/      German and English UI translations
```

## Requirements

- Node.js 20+
- npm 10+
- Docker Desktop or another local PostgreSQL instance

## Quick start in WebStorm

```bash
cp .env.example .env
npm install
docker compose up -d postgres
npm run db:generate
npm run db:push
npm run db:seed
npm run dev
```

Frontend: `http://localhost:5173`
API: `http://localhost:4000/api`

## Demo accounts

- Admin: `admin@opentimetable.local` / `Admin123!`
- Staff: `staff@opentimetable.local` / `Staff123!`

## Main features

- Student, teacher, subject, class and course administration
- Rule engine for fixed blocks, free-period restrictions, daily limits and teacher constraints
- Heuristic timetable generation with conflict avoidance and compactness scoring
- Audit logs for administrative changes
- Student deletion and data export (CSV, JSON, PDF)
- German / English language switching
- UI design aligned with the supplied `style` specification

## Commands

```bash
npm run dev
npm run build
npm run test
npm run typecheck
npm run db:push
npm run db:seed
```

## Privacy notes

The schema stores only the necessary student fields requested in the specification. Scheduling uses internal IDs instead of names whenever lessons are generated and scored.

Developed by OpenERA | An Open-Source Initiative by MIXERA Lino V.