# App subscription checkout (parents)

The mobile app lets a **parent** pick a plan and a billing period (**month** or **year**), then opens a Stripe Checkout URL.

**Auth:** `Authorization: Bearer <owner JWT>` and `x-api-key: <API_KEY>`  
**Who can pay:** only the family `ownerId`. A co-parent (`isParent: true` on a QR account) can open parent screens but checkout and auto-renew return **403**.  
**Swagger:** tag `Billing` at `/docs`

---

## 1. Load prices

`GET /public/subscription-plans`

No auth. Each paid plan includes both amounts:

| Field | Meaning |
|-------|---------|
| `features.backendId` | Send this as `backendPlanId` |
| `monthlyPrice` | Price when `interval` is `month`. `null` means no monthly option |
| `yearlyPrice` | Price when `interval` is `year`. `null` means no yearly option |
| `currency` | ISO code, e.g. `USD` |

Show a monthly/yearly switch only when `yearlyPrice` is greater than 0.

---

## 2. Start checkout

`POST /billing/stripe/checkout-session`

Parent only. The app must send the period the user selected.

### Body

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `backendPlanId` | string | yes | `features.backendId` from the plan list |
| `interval` | string | yes for a chosen period | `month` or `year` (`monthly` / `yearly` also accepted) |
| `successUrl` | string | no | Opened after payment |
| `cancelUrl` | string | no | Opened if the user cancels |

### Monthly

```http
POST /billing/stripe/checkout-session
x-api-key: <API_KEY>
Authorization: Bearer <owner-jwt>
Content-Type: application/json

{
  "backendPlanId": "family_pro",
  "interval": "month",
  "successUrl": "https://app.neyome.com/billing/success",
  "cancelUrl": "https://app.neyome.com/billing/cancel"
}
```

### Yearly

```json
{
  "backendPlanId": "family_pro",
  "interval": "year"
}
```

If `interval` is omitted, the server infers it from the id: `_yearly` or `_annual` → year, otherwise month. Send `interval` explicitly after the user picks a period.

### Success — 200

Open `data.url` in the browser or WebView. Do not treat this response as an active subscription; activation happens after Stripe payment via webhook.

Reload the family (including `plan`) with `GET /families/{familyId}` using the same `x-api-key` and owner bearer token. The id must be the caller's own family.

```json
{
  "success": true,
  "message": "Stripe checkout session created",
  "data": {
    "url": "https://checkout.stripe.com/c/pay/cs_test_123",
    "sessionId": "cs_test_123"
  }
}
```

The server charges the Stripe price for that interval. Period end is Stripe's `current_period_end` (calendar month or calendar year), not a fixed 30 or 365 days.

### Errors

| Status | When |
|--------|------|
| 400 | Unknown plan, or that interval has no price |
| 401 | Missing or invalid JWT |
| 403 | Caller is not a parent |
| 409 | Family already has an active paid subscription |

---

## 3. Read the active subscription

`GET /billing/stripe/subscription`

Any family member JWT. `billingInterval` is `month` or `year`. `currentPeriodEnd` is the same instant Stripe will renew or end the period.

```json
{
  "success": true,
  "data": {
    "backendId": "family_pro",
    "billingInterval": "year",
    "status": "active",
    "currentPeriodStart": "2026-09-26T10:00:00.000Z",
    "currentPeriodEnd": "2027-09-26T10:00:00.000Z",
    "autoRenew": true,
    "plan": {
      "monthlyPrice": 9.99,
      "yearlyPrice": 99.99,
      "currency": "USD"
    }
  }
}
```

`PATCH /billing/stripe/subscription/auto-renew` with `{ "autoRenew": false }` keeps access until `currentPeriodEnd` and stops the next charge. Parent only.

---

## 4. Invoices

`GET /billing/stripe/invoices`

Auth: family member JWT and `x-api-key`. A family with no paid period gets an empty list.

One invoice is stored per paid period. The first fetch creates the invoice for the period currently stored on the family. A renewal whose `currentPeriodStart` changes creates the next number. Free plans are skipped.

### Number

`NY-MM-YY-XXXX`

| Part | Meaning |
|------|---------|
| `MM` | Month of `period.start`, two digits |
| `YY` | Year of `period.start`, two digits |
| `XXXX` | Serial inside that month, starting at `0001` |

A subscription from 11 Dec 2026 to 11 Jan 2027 is `NY-12-26-0001`. The next subscriber whose period also starts in December 2026 is `NY-12-26-0002`. January 2027 starts again at `NY-01-27-0001`.

### Response

| Field | Meaning |
|-------|---------|
| `invoiceNumber` | Unique number, shape above |
| `period.start` / `period.end` | Subscription period |
| `user.id` / `user.name` / `user.email` | Family owner at the time the invoice was created |
| `subscription.backendId` | Plan id |
| `subscription.title` | Localized plan title |
| `subscription.interval` | `month` or `year` |
| `subscription.status` | `active`, `trialing`, or `past_due` |
| `billing.amount` | Price for that interval |
| `billing.currency` | ISO code, e.g. `USD` |
| `billing.autoRenew` | Whether the period renews |
| `billing.stripeCustomerId` / `billing.stripeSubscriptionId` | Stripe ids when the plan is billed by Stripe |
| `createdAt` | When this invoice row was stored |

```json
{
  "success": true,
  "message": "Invoices fetched",
  "data": [
    {
      "invoiceNumber": "NY-12-26-0001",
      "period": { "start": "2026-12-11T00:00:00.000Z", "end": "2027-01-11T00:00:00.000Z" },
      "user": { "id": "8f6a9c0e-4c7a-4c72-8a3d-1b3fc0f0aa11", "name": "Sara", "email": "sara@example.com" },
      "subscription": {
        "backendId": "family_pro_monthly",
        "title": { "en": "Family Pro", "ar": "العائلة برو" },
        "interval": "month",
        "status": "active"
      },
      "billing": {
        "amount": 9.99,
        "currency": "USD",
        "interval": "month",
        "autoRenew": true,
        "stripeCustomerId": "cus_123",
        "stripeSubscriptionId": "sub_123"
      },
      "createdAt": "2026-12-11T00:00:05.000Z"
    }
  ]
}
```

Admins list every invoice with `GET /admin/billing/invoices?page=1&limit=20`. The payload is `{ items, total, page, limit }` and each item has the same fields. One invoice is `GET /admin/billing/invoices/NY-12-26-0001`. Swagger: tag **Billing** for the app, tag **Admin Billing** for the admin list.

### Invoice for the current subscription

`GET /billing/stripe/subscription/invoice`

Same auth as the list. This is the call for the subscription screen: one invoice for the paid period currently stored on the family. The first call creates that invoice when it is missing.

`data` is `null` on the free plan, or when the subscription has no period yet. A paid period returns the same object as one item in the list above.

### One invoice by number

`GET /billing/stripe/invoices/NY-12-26-0001`

Returns that invoice only when it belongs to the caller’s family. A wrong shape returns **400**. Another family’s number returns **404**.


