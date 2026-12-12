# PayNest

**One Platform. Every Subscription. Simplified.**

PayNest is an MVP subscription-management workspace for businesses, developers, and subscribers. It includes role-based authentication, plans, customers, subscriptions, demo payments, dashboards, API endpoints, webhook-ready architecture, audit-friendly records, and ERP-compatible CSV exports.

> This MVP uses a simulated payment gateway. No real payments are processed and no card details are collected.

## Architecture

- `client/` - React, React Router, Recharts, Tailwind-ready responsive CSS.
- `server/` - Express REST API, JWT authentication, role guards, rate limiting, demo datastore, Prisma PostgreSQL schema.
- `server/prisma/schema.prisma` - PostgreSQL/Prisma relational database model.
- `server/src/store.js` - local demo seed data and in-memory MVP persistence.
- `server/src/server.js` - API routing and payment/subscription state transitions.

## Folder structure

```text
paynest/
  client/src/main.jsx
  client/src/styles.css
  server/src/server.js
  server/src/store.js
  server/prisma/schema.prisma
  server/prisma/seed.js
  package.json
  README.md
```

## Run locally

```powershell
npm install
npm install --prefix server
npm install --prefix client
npm run dev
```

Open `http://localhost:5173`. The API runs at `http://localhost:4000`.

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Business owner | `owner@paynest.demo` | `Demo123!` |
| Developer | `dev@paynest.demo` | `Demo123!` |
| Customer | `student@paynest.demo` | `Demo123!` |

## PostgreSQL setup

Copy `server/.env.example` to `server/.env`, configure `DATABASE_URL`, then run:

```powershell
npm run prisma:generate --prefix server
npm run prisma:migrate --prefix server
```

The included demo server starts with a seeded in-memory datastore so the MVP can be tested without external services. Replace the in-memory store with the Prisma client for durable multi-instance production use.

## Main API endpoints

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/dashboard`
- `GET /api/plans` / `POST /api/plans`
- `GET /api/customers`
- `GET /api/subscriptions` / `POST /api/subscriptions`
- `POST /api/subscriptions/:id/cancel`
- `POST /api/payments/demo`
- `POST /api/v1/apps`
- `GET /api/v1/plans`
- `GET /api/exports/payments.csv`

Private routes require `Authorization: Bearer <JWT>`. Demo payment requests support `idempotencyKey`; duplicate keys return the original result.

## Demo workflow

1. Register or log in as the demo owner.
2. Open Plans and create or manage a subscription plan.
3. Open the Customer Demo checkout.
4. Choose Premium Learning, a payment method, and the demo result.
5. A successful payment activates the subscription and calculates renewal; failure leaves the subscription pending.
6. View subscriptions, payments, reports, and CSV export in the business workspace.

## Security notes

- Passwords are bcrypt hashed.
- JWTs protect private routes and role checks enforce authorization.
- API responses exclude password hashes and raw credentials.
- API key values in the application model should be stored as hashes in PostgreSQL production use.
- Real card data is never collected or stored.
- Add provider HMAC signatures and webhook delivery retries before real provider integration.
