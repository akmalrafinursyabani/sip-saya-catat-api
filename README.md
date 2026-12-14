# Sip Saya Catat — Backend API (Node.js + Express 5 + Prisma)

[![API CI](https://github.com/akmalrafinursyabani/sip-saya-catat-api/actions/workflows/ci.yml/badge.svg)](https://github.com/akmalrafinursyabani/sip-saya-catat-api/actions/workflows/ci.yml)

Contract-driven REST API and atomic **Last-Write-Wins (LWW) Sync Engine** powering **Sip Saya Catat** across Android and Web — built with **Node.js (ESM)**, **Express 5**, **Zod v4**, **Prisma ORM (SQLite)**, **bcrypt**, and **JWT** on dev port **`1411`**.

> **Part of the 4-repo Sip Saya Catat Case Study:** [SDD Docs & Architecture Hub](https://github.com/akmalrafinursyabani/sip-saya-catat-docs) · [Android App](https://github.com/akmalrafinursyabani/sip-saya-catat-android) · [Web Dashboard](https://github.com/akmalrafinursyabani/sip-saya-catat-web) · [OpenAPI 3.0.3 Contract](https://github.com/akmalrafinursyabani/sip-saya-catat-docs/blob/main/api-contract.yaml)

---

## Architecture (3-Layer ESM)

```text
src/
├── server.js                  # HTTP server bootstrap (default PORT=1411)
├── app.js                     # Express 5 app, CORS, JSON parser, route mounting, 404 & error handler
├── config/                    # env.js, prisma.js (PrismaClient singleton)
├── routes/                    # health.routes.js, auth.routes.js, notes.routes.js
├── controllers/               # auth.controller.js, notes.controller.js
├── services/                  # auth.service.js, notes.service.js, sync.service.js (atomic LWW)
├── validators/                # auth.schema.js, notes.schema.js (Zod v4 mirroring api-contract.yaml)
├── middlewares/               # auth.middleware.js (JWT), validate.middleware.js, error.middleware.js
└── utils/                     # appError.js (Notion-style structured error envelope)
prisma/
├── schema.prisma              # User & Note models (UUID PKs, blocksJson, soft-delete deletedAt)
└── migrations/                # Versioned SQLite migrations
tests/                         # 17 Vitest + Supertest integration tests on isolated prisma/test.db
```

---

## API Endpoints (`/api/v1`)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Public | Health check & server timestamp |
| `POST` | `/api/v1/auth/register` | Public | Register with email & password (min 8 chars, `bcrypt` hashed) → returns 7-day JWT + user |
| `POST` | `/api/v1/auth/login` | Public | Authenticate credentials → returns 7-day JWT + user |
| `GET` | `/api/v1/auth/me` | Bearer JWT | Validate active session and return user profile |
| `GET` | `/api/v1/notes` | Bearer JWT | List user's notes (supports `?search=`, `?updatedAfter=`, `?includeDeleted=true`) |
| `POST` | `/api/v1/notes` | Bearer JWT | Create a note with validated Structured JSON Blocks (`h1–h3`, `body`, lists, `bold`/`italic`/`underline`) |
| `GET` | `/api/v1/notes/:id` | Bearer JWT | Fetch a single user-scoped active note |
| `PUT` | `/api/v1/notes/:id` | Bearer JWT | Update note title, blocks, and optional ISO-8601 UTC `updatedAt` |
| `DELETE` | `/api/v1/notes/:id` | Bearer JWT | Soft-delete note with `deletedAt` tombstone for cross-device sync |
| `POST` | `/api/v1/notes/sync` | Bearer JWT | **Atomic LWW Sync:** Merges client batch by `updatedAt`, blocks cross-account overwrites, returns `serverNotes` delta & `serverSyncedAt` cursor |

### Warm, Jargon-Free Error Envelope
Every `4xx` / `5xx` error returns a structured JSON envelope with a human-friendly message and recovery action:
```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Your session took a little break. Sign in again to keep your notes synced.",
    "action": { "type": "SIGN_IN", "label": "Sign in to your account" }
  }
}
```

---

## Local Setup & Testing

```powershell
# 1. Install dependencies & configure environment
npm ci
Copy-Item .env.example .env

# 2. Apply Prisma SQLite migrations & generate client
npx prisma migrate dev

# 3. Start dev server on http://localhost:1411
npm run dev
```

### Quality Gate (Mirrors `.github/workflows/ci.yml`)
```powershell
npm run lint     # ESLint 10 flat config (0 errors, 0 warnings)
npm test         # 17 Vitest + Supertest integration tests (auth, CRUD, LWW sync)
```
