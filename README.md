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
