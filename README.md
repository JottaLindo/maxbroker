# MAX BROKER — International Trading Platform

Official repository for **MAX BROKER** (`JottaLindo/maxbroker`).

## Stack & Features
- **Node.js + Express + WebSocket (`ws`)** real-time 300ms OTC tick & 5s candlestick engine.
- **60fps HTML5 Canvas Traderoom** with Moving Averages, volume histogram, active order lines, and Demo/Real account switching.
- **Mandatory Authentication** (`Sign In` & `Create Account`) with `$10,000` practice balance and `MAX100` (100% first deposit bonus).
- **Multilingual Country Flag Selector** (`EN`, `PT`, `ES`, `FR`).
- **Admin Backoffice** (`/admin.html`) for real-time payout % control, asset status, and trader balance management.

## Deployment (Render / Railway)
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- **Port:** Automatically binds to `process.env.PORT || 3000`

## Google Sign-In
Set the environment variable `GOOGLE_CLIENT_ID` (a Web OAuth client ID from Google Cloud Console) on Render/Railway.
Add your site URL (e.g. `https://maxbroker.onrender.com`) to **Authorized JavaScript origins**.
Without it, the page shows a "coming soon" Google button.

## Admin key
All `/api/admin/*` routes (including identity documents) require the header `x-admin-key`.
Set `ADMIN_KEY` in Render → Environment to a long random value. Without it the admin API stays locked.
Identity documents are stored in `private_uploads/` (never served publicly). On Render's free plan the disk is
temporary, so add a persistent disk before relying on it.

## SumUp deposits (Hosted Checkout)
Set in Render → Environment:
- `SUMUP_API_KEY` — secret API key from SumUp (never put it in the frontend)
- `SUMUP_MERCHANT_CODE` — e.g. `MCXXXXXX`
- `SUMUP_CURRENCY` — optional, default `EUR` (credited to the USD wallet at the current rate)
- `PUBLIC_URL` — optional, e.g. `https://maxbroker.onrender.com`

Flow: app → `POST /api/deposits/checkout` → redirect to SumUp → back to `/traderoom.html?deposit=…` →
server re-reads the checkout from SumUp and credits only when status is `PAID` (also via webhook `/api/sumup/webhook`
and a 60-second safety check).

## Admin dashboard
Open `/admin.html` and enter `ADMIN_KEY`.

## Skrill deposits (Quick Checkout)
Set in Render → Environment:
- `SKRILL_EMAIL` – the merchant Skrill account email
- `SKRILL_SECRET_WORD` – the secret word set in Skrill → Settings → Developer settings
- `SKRILL_CURRENCY` – optional, default `EUR`

When Skrill is configured it is used instead of SumUp. Skrill posts results to `/api/skrill/status`;
the server checks `md5sig`, the payee email, reference, amount and currency before crediting.

## Stripe deposits (Checkout)
Render → Environment:
- `STRIPE_SECRET_KEY` – `sk_live_…` (or `sk_test_…` for testing)
- `STRIPE_WEBHOOK_SECRET` – `whsec_…` from the webhook endpoint `https://<site>/api/stripe/webhook` (event `checkout.session.completed`)
- `STRIPE_CURRENCY` – optional, default `EUR`
- `DEPOSIT_PROVIDER` – optional: `stripe`, `skrill` or `sumup` to force one when several are configured (default order: Stripe, Skrill, SumUp)

## Free persistent database (Neon Postgres)
Set `DATABASE_URL` in Render to a Postgres connection string (e.g. Neon free plan).
The server then loads its data from Postgres at boot and mirrors every change there,
including KYC files, so nothing is lost on redeploys. If Postgres is unreachable at boot
the server refuses to start rather than overwrite data.

## Password recovery
Clients tap "Forgot password?" and get an email with a 30-minute, single-use link to /reset.html.
Email settings (Render → Environment), either:
- Gmail SMTP: `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER=you@gmail.com`, `SMTP_PASS=<Google app password>`
- or Resend: `RESEND_API_KEY`, `MAIL_FROM=noreply@yourdomain.com`
Without email, admins can create the link in Users → View → "Link para nova password".
