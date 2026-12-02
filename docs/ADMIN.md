# Neyome Admin API & Dashboard

## Overview

- **API base**: `http://localhost:3000` (or `PORT` from `.env`)
- **Admin dashboard**: Next.js app in `admin-dashboard/` (default `http://localhost:3001`)
- **Swagger**: `http://localhost:3000/docs` (Admin routes grouped under **Admin Dashboard**)
- **HTML API reference (English)**: `http://localhost:3000/api-reference.html`
- **Public CMS (no auth)**: see [API-PUBLIC.md](./API-PUBLIC.md) — `/public/support-faqs`, `/public/pages/privacy`, `/public/pages/terms`
- **Auth**: JWT Bearer (`Authorization: Bearer <token>`) for all `/admin/*` routes except login
- **Admin session length**: `ADMIN_JWT_EXPIRES_IN` (default **30 days**), separate from app `JWT_EXPIRES_IN`

## Seed admin & CMS data

Loads CMS-compatible collections from `firebase-export.json` and creates the admin user.

```bash
npm run seed:admin
```

| Variable | Default | Description |
|----------|---------|-------------|
| `ADMIN_EMAIL` | `admin@neyome.com` | Admin login email |
| `ADMIN_PASSWORD` | `Admin123!ChangeMe` | Admin password (change in production) |
| `ADMIN_NAME` | `Neyome Admin` | Display name |

**Seeded collections** (from Firebase export):

| Collection | Count (typical) |
|------------|-----------------|
| `subscription_plans` | 3 |
| `pages` | 3 (privacy, terms, about_us) |
| `support_categories` | 3 |
| `support_faqs` | 5 |
| `support_requests` | 17 |
| `daily_quotes` | 20 |

**Users table:** never bulk-deleted. Only `ADMIN_EMAIL` is created or updated (no duplicate emails). See [SEEDING.md](./SEEDING.md).

Re-running the seed **upserts** CMS rows by primary key (idempotent).

Optional reset before seed (CMS only — **not** users):

```bash
SEED_RESET=true npm run seed:admin
```

**Firebase ID mapping:** Firestore string ids (e.g. `free`, `privacy`) are converted to stable UUIDs via `src/database/stable-id.ts`. Plan `features.backendId` keeps the original Firebase id for billing lookups.

## CORS

Set in API `.env`:

```env
ADMIN_CORS_ORIGINS=http://localhost:3001
```

## Response envelope

All endpoints return:

```json
{
  "success": true,
  "data": {},
  "message": "Human-readable message"
}
```

Errors:

```json
{
  "success": false,
  "data": null,
  "message": "Error description"
}
```

---

## Admin password (dashboard)

Change the **admin dashboard** login password from **Settings** (`/settings` in the admin SPA) or via API:

### `POST /admin/auth/change-password`

**Headers:** `Authorization: Bearer <admin JWT>`

**Body**

| Field | Type | Required |
|-------|------|----------|
| `currentPassword` | string | yes (min 8) |
| `newPassword` | string | yes (min 8) |

---

## Admin Auth

### `POST /admin/auth/login`

**Public** — no Bearer token.

**Token lifetime:** controlled by `ADMIN_JWT_EXPIRES_IN` (default `30d`). After changing `.env`, restart the API and sign in again to get a new token.

**Body**

| Field | Type | Required | Rules |
|-------|------|----------|-------|
| `email` | string | yes | Valid email |
| `password` | string | yes | Min 8 characters |

**Example**

```json
{
  "email": "admin@neyome.com",
  "password": "Admin123!ChangeMe"
}
```

**Response `data`**

| Field | Type | Description |
|-------|------|-------------|
| `accessToken` | string | JWT (7d default) |
| `user` | object | Admin profile (no password) |

---

### `GET /admin/auth/me`

**Headers**: `Authorization: Bearer <token>`  
**Requires**: `isAdmin: true` in JWT

**Response `data`**: Admin user record.

---

## Admin Navigation

### `GET /admin/links`

Returns dashboard routes and matching API bases for the SPA sidebar.

**Response `data.sections[]`**

| Field | Description |
|-------|-------------|
| `key` | Stable id |
| `title` / `titleAr` | EN / AR labels |
| `dashboardPath` | Next.js path (e.g. `/plans`) |
| `apiBase` | API path prefix |
| `methods` | Allowed HTTP methods |

---

## Admin Users

All require **Admin JWT**.

### `GET /admin/users`

**Query**

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `page` | number | no | Default `1` |
| `limit` | number | no | Default `20` |
| `sortBy` | string | no | Column name |
| `sortOrder` | `ASC` \| `DESC` | no | |
| `search` | string | no | Search **name or email** across all pages (`ILIKE`, OR) |

**App user email change** (not admin): `POST /auth/change-email/request` and `POST /auth/change-email/verify` — see [AUTH-EMAIL-CHANGE.md](./AUTH-EMAIL-CHANGE.md) and [api-reference.html](http://localhost:3000/api-reference.html).
| `name` | string | no | `ILIKE %name%` (ignored if `search` is set) |
| `email` | string | no | `ILIKE %email%` (ignored if `search` is set) |

**Response `data`**: `{ items: User[], total, page, limit }`

### `GET /admin/users/:id`

`:id` — user UUID.

### `PATCH /admin/users/:id`

**Body** (all optional): `name`, `email`, `isParent`, `points`, `locale`, `profileImageUrl`, `emojiOption`, `age`, …

### `DELETE /admin/users/:id`

Soft-deletes the user.

---

## Admin Subscription Plans

### `GET /admin/subscription-plans`

Pagination query: `page`, `limit`, `sortBy`, `sortOrder`.

### `GET /admin/subscription-plans/:id`

`:id` — plan UUID.

### `POST /admin/subscription-plans`

**Body**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string (UUID) | yes | Plan unique identifier |
| `title` | object | no | Localized title: `{ en, ar, de }` |
| `subtitle` | object | no | Localized subtitle: `{ en, ar, de }` |
| `periodShort` | object | no | Localized period text: `{ en, ar, de }` (e.g., "/month") |
| `badge` | object | no | Localized badge: `{ en, ar, de }` (e.g., "Popular") |
| `features` | object | no | Localized features array: `{ en: string[], ar: string[], de: string[] }` |
| `price` | number \| null | no | Display price for landing page (e.g. `9.99`). Use `0` or omit for free plans |
| `currency` | string | no | ISO 4217 code (e.g. `USD`, `EUR`, `SAR`). Default: `USD` |
| `productId` | string \| null | no | Stripe product/price ID |
| `sort` | number | no | Sort order (lower = first). Highlighted plan typically has sort=1 |
| `limitsVersion` | number | no | Limits version number |
| `limits` | object | no | Plan limits: `{ users, tasks, rewards, ... }` |

**Example**

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "title": {
    "en": "Family Pro",
    "ar": "العائلة برو",
    "de": "Familie Pro"
  },
  "subtitle": {
    "en": "Perfect for growing families",
    "ar": "مثالي للعائلات المتنامية",
    "de": "Perfekt für wachsende Familien"
  },
  "badge": {
    "en": "Popular",
    "ar": "الأكثر شيوعاً",
    "de": "Beliebt"
  },
  "periodShort": {
    "en": "/month",
    "ar": "/شهر",
    "de": "/Monat"
  },
  "features": {
    "en": ["Up to 10 family members", "Unlimited tasks", "Priority support"],
    "ar": ["حتى 10 أفراد من العائلة", "مهام غير محدودة", "دعم أولوية"],
    "de": ["Bis zu 10 Familienmitglieder", "Unbegrenzte Aufgaben", "Prioritäts-Support"]
  },
  "productId": "price_1234567890",
  "sort": 1,
  "limits": {
    "users": 10,
    "tasks": 1000,
    "rewards": 50
  }
}
```

### `PATCH /admin/subscription-plans/:id`

Partial update — same fields as POST (all optional).

### `DELETE /admin/subscription-plans/:id`

Soft delete.

---

## Admin Pages (Privacy, Terms, CMS)

### `GET /admin/pages`

**Query**: pagination + optional `type` (`privacy`, `terms`, …).

### `GET /admin/pages/type/:type`

Fetch single page by `type` (e.g. `privacy`).

### `GET /admin/pages/:id`

`:id` — page id (e.g. `privacy`, `terms`, `about_us`).

### `POST /admin/pages`

| Field | Type | Required |
|-------|------|----------|
| `id` | string | yes |
| `type` | string | no |
| `version` | string | no |
| `locales` | object | no |
| `content` | object | no |
| `cards` | object | no |
| `updatedAt` | ISO date string | no |

### `PATCH /admin/pages/:id`

Partial update.

### `DELETE /admin/pages/:id`

Soft delete.

**Privacy / Terms content shape** (from Firebase):

```json
{
  "locales": {
    "en": { "title": "Privacy Policy", "body": "..." },
    "ar": { "title": "...", "body": "..." },
    "de": { "title": "...", "body": "..." }
  },
  "type": "privacy",
  "version": "2025-09-24"
}
```

---

## Admin Support FAQs

### `GET /admin/support-faqs` — paginated list

### `GET /admin/support-faqs/:id`

### `POST /admin/support-faqs`

| Field | Type | Required |
|-------|------|----------|
| `id` | string | yes |
| `question` | object (i18n) | no |
| `answer` | object (i18n) | no |

### `PATCH /admin/support-faqs/:id`

### `DELETE /admin/support-faqs/:id`

---

## Admin Support Categories

### `GET /admin/support-categories`

### `POST /admin/support-categories`

| Field | Required |
|-------|----------|
| `id` | yes |
| `name_en`, `name_ar`, `name_de` | no |

### `PATCH /admin/support-categories/:id`

### `DELETE /admin/support-categories/:id`

---

## Admin Support Requests

### `GET /admin/support-requests` — paginated

### `PATCH /admin/support-requests/:id`

Optional: `name`, `message`, `email`, `categoryId`, `categoryName`, `attachmentUrl`.

### `DELETE /admin/support-requests/:id`

---

## Admin invoices

`GET /admin/billing/invoices?page=1&limit=20`

Admin JWT. Paginated list of the app invoices (`NY-MM-YY-XXXX`), newest first. Each item includes the period, owner name and email, plan, and billing amount. This is separate from `GET /admin/billing/payments`, which reads Stripe's own invoices.

`GET /admin/billing/invoices/NY-12-26-0001` returns one invoice. The app reads the current subscription’s invoice at `GET /billing/stripe/subscription/invoice`.

---

## Admin chat reports

Family chat abuse reports. The dashboard page is **بلاغات المحادثة**.

### `GET /admin/chat/reports`

Returns up to 200 reports, newest first, with reporter name, reported user name, and the message text when `messageId` is set.

### `PATCH /admin/chat/reports/:id`

```json
{ "status": "reviewed" }
```

`status` is `reviewed` or `dismissed`.

---

## Admin Daily Quotes

### `GET /admin/daily-quotes`

### `POST /admin/daily-quotes`

| Field | Type | Required |
|-------|------|----------|
| `id` | string | yes |
| `text` | string | no |
| `createdAt` | ISO date | no |

### `PATCH /admin/daily-quotes/:id`

### `DELETE /admin/daily-quotes/:id`

---

## Dashboard (Next.js)

```bash
cd admin-dashboard
cp .env.local.example .env.local
npm install
npm run dev
```

| Env | Description |
|-----|-------------|
| `NEXT_PUBLIC_API_URL` | API origin (e.g. `http://localhost:3000`) |

Default login after seed: credentials from `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
