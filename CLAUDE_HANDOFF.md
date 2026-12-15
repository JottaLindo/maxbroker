# MAX BROKER — Complete Project Handoff & Claude Instructions

## 1. Mission & Immediate Action Required
You are taking over the deployment and live updates of **MAX BROKER**, an international OTC & Digital Options trading platform (inspired by RexBroker / institutional dark fintech terminals).

### Immediate Tasks for Claude:
1. **Push this entire project structure** directly to the user's GitHub repository: `JottaLindo/maxbroker` (branch `main`).
2. Ensure the folder structure (`package.json`, `server.js`, `public/`, `assets/`) is intact so it deploys out-of-the-box on **Render.com** or **Railway.app** (`npm install` && `npm start`).
3. Assist the user with live updates directly from their iPhone by committing changes to `JottaLindo/maxbroker` whenever requested.

---

## 2. Core Product Rules (Strictly Approved by User)
- **Brand Name:** `MAX BROKER` ("MAX" in pure white `#FFFFFF`, "BROKER" in emerald green `#00E676`).
- **Clean Institutional Aesthetic (NO "AI Slop"):** Avoid over-the-top 3D floating clutter, neon purple gradients, or sci-fi effects. Stick strictly to the flat, sharp, institutional dark navy palette (`#06090F` background, `#0D121D` cards, `#1E2536` 1px borders, subtle 48px technical grid).
- **Mandatory Authentication (NO Anonymous Demo Button):** Users MUST register or sign in via the clean `Sign In` / `Create Account` card on `index.html` before accessing `traderoom.html`. Every registered account starts with `$10,000.00` Demo balance and `$0.00` Real balance.
- **Compact Horizontal Promo Banner:** Positioned cleanly below the header on `index.html`. Headline: `DOUBLE YOUR FIRST DEPOSIT` (`DOUBLE` in `#00E676`), Promo Code badge: `PROMO CODE: MAX100` (`100% BONUS`), and minimal emerald candlestick graphic on the right. Slim horizontal height so it does not dominate vertical screen space.
- **International Language Selector with Country Flags:** Top-right dropdown using crisp inline SVG country flags (`EN` default, `PT`, `ES`, `FR`) translating the UI dynamically.

---

## 3. Brand Identity & Design Tokens

### Color Palette
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--bg-main` | `#06090F` | Deep dark navy main background + subtle `#FFFFFF` (2.5% opacity) 48px grid |
| `--bg-panel` / `--bg-card` | `#0D121D` | Solid institutional cards, topbar, sidebar, right order panel |
| `--bg-elevated` / `--bg-input` | `#131926` | Input fields, asset tabs, steppers, wallet pill |
| `--border` | `#1E2536` | Clean 1px structural borders |
| `--text-primary` | `#F8FAFC` | Primary headings, prices, active labels |
| `--text-secondary` | `#8A96AD` | Muted labels, timestamps, secondary metadata |
| `--green` | `#00E676` | Bullish candles, "BROKER" wordmark, HIGHER button, primary CTAs, active borders |
| `--red` | `#FF3B69` | Bearish candles, LOWER button, loss indicators |
| `--orange` | `#FFB020` | DEMO account badge label |

### Typography
- **UI & Headings:** `Inter` (400, 500, 600, 700, 800)
- **Prices, Timers, Payouts & Promo Codes:** `JetBrains Mono` (500, 700)

### Official Logo Geometry
- Square rounded container (`rx="10"`, fill `#131926`, stroke `#1E2536`).
- Left half of the `M`: geometric white (`#FFFFFF`) letterform.
- Right half of the `M`: ascending emerald green (`#00E676`) bullish candlestick with top wick.
- Standalone SVG files are located in `/assets/`.

---

## 4. Technical Architecture
- **Backend (`server.js`):**
  - Node.js + Express + `ws` (WebSocket server sharing the HTTP server for seamless Render/Railway single-port deployment via `process.env.PORT || 3000`).
  - **Stochastic OTC Engine:** Ticks every `300ms`, aggregates 5-second OHLC candles (`CANDLE_INTERVAL_MS = 5000`), maintains 150-candle rolling history per asset.
  - **Supported Assets:** `ADAUSDT.OTC` (91%), `BTCUSDT.OTC` (92%), `EUR/USD` (88%), `ETHUSDT.OTC` (89%), `XAU/USD` (86%), `SOLUSDT.OTC` (90%).
  - **Persistence:** Auto-saves users, demo/real wallets, asset payouts, and trade history to `database.json` (upgradeable to SQLite/PostgreSQL when scaling).
  - **Trade Settlement:** Server-authoritative expiration check (`CALL` / `PUT`), instant payout calculation, and live WebSocket push (`TRADE_OPENED`, `TRADE_RESULT`, `ASSETS_UPDATED`).
- **Frontend (`public/`):**
  - `public/index.html` — Landing & Auth screen with flag switcher, slim `MAX100` promo banner, and Sign In / Create Account tabs.
  - `public/traderoom.html` — 60fps HTML5 Canvas candlestick chart with Moving Average line, bottom volume histogram, dashed order entry lines, live price tag, Demo/Real wallet switcher, Deposit modal (`MAX100` 100% bonus), and Recent Trades feed.
  - `public/admin.html` — Backoffice Risk & User Management panel to edit asset payouts %, pause/activate pairs in real time, and adjust user Demo/Real balances.
