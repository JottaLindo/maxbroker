const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());
app.use('/assets', express.static(path.join(__dirname, 'assets')));
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const DB_FILE = path.join(__dirname, 'database.json');

const DEFAULT_DB = {
  assets: {
    'ADAUSDT.OTC': { name: 'Cardano OTC', price: 0.64250, decimals: 5, volatility: 0.00045, payout: 91, active: true },
    'BTCUSDT.OTC': { name: 'Bitcoin OTC', price: 94250.00, decimals: 2, volatility: 22.50, payout: 92, active: true },
    'EUR/USD':     { name: 'Euro / US Dollar', price: 1.08420, decimals: 5, volatility: 0.00018, payout: 88, active: true },
    'ETHUSDT.OTC': { name: 'Ethereum OTC', price: 3180.50, decimals: 2, volatility: 1.85, payout: 89, active: true },
    'XAU/USD':     { name: 'Gold Spot', price: 2645.80, decimals: 2, volatility: 0.95, payout: 86, active: true },
    'SOLUSDT.OTC': { name: 'Solana OTC', price: 188.40, decimals: 2, volatility: 0.25, payout: 90, active: true }
  },
  users: [],
  tradesHistory: []
};

function loadDB() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(DEFAULT_DB, null, 2));
    return JSON.parse(JSON.stringify(DEFAULT_DB));
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function saveDB() {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

let db = loadDB();
const CANDLE_INTERVAL_MS = 5000;
const candlesHistory = {};
const activeTrades = new Map();

function initMarketHistory() {
  const now = Date.now();
  const currentBucket = Math.floor(now / CANDLE_INTERVAL_MS) * CANDLE_INTERVAL_MS;

  for (const [symbol, asset] of Object.entries(db.assets)) {
    candlesHistory[symbol] = [];
    let simPrice = asset.price;

    for (let i = 100; i >= 0; i--) {
      const time = currentBucket - (i * CANDLE_INTERVAL_MS);
      const open = simPrice;
      const move = (Math.random() - 0.495) * asset.volatility * 3;
      const close = Number((open + move).toFixed(asset.decimals));
      const high = Number((Math.max(open, close) + Math.random() * asset.volatility).toFixed(asset.decimals));
      const low = Number((Math.min(open, close) - Math.random() * asset.volatility).toFixed(asset.decimals));

      candlesHistory[symbol].push({ time, open, high, low, close });
      simPrice = close;
    }
    asset.price = simPrice;
  }
}

initMarketHistory();

// ==================== AUTH API ====================
app.post('/api/auth', (req, res) => {
  const { mode, email, password, name, currency, promoCode } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });

  let user = db.users.find(u => u.email.toLowerCase() === email.toLowerCase());

  if (mode === 'register') {
    if (user) return res.status(400).json({ error: 'This email is already registered.' });
    user = {
      id: 'mb_' + Date.now(),
      name: name || email.split('@')[0],
      email,
      password,
      currency: currency || 'USD',
      promoCode: promoCode || 'MAX100',
      wallets: { demo: 10000.00, real: 0.00 },
      createdAt: new Date().toISOString()
    };
    db.users.push(user);
    saveDB();
    const { password: _, ...safeUser } = user;
    return res.json({ user: safeUser });
  } else {
    if (!user) return res.status(401).json({ error: 'Account not found. Please create an account first.' });
    if (!user.password) return res.status(401).json({ error: 'This account uses Google sign-in. Please continue with Google.' });
    if (user.password !== password) return res.status(401).json({ error: 'Invalid password.' });
    const { password: _, ...safeUser } = user;
    return res.json({ user: safeUser });
  }
});

// ==================== GOOGLE SIGN-IN ====================
// Set GOOGLE_CLIENT_ID in Render → Environment to enable the Google button.
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '106452985167-iqhcn81v9bc4qnlfj5vhtjov0k762lre.apps.googleusercontent.com';
let googleClient = null;
if (GOOGLE_CLIENT_ID) {
  const { OAuth2Client } = require('google-auth-library');
  googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);
}

app.get('/api/config', (req, res) => {
  res.json({ googleClientId: GOOGLE_CLIENT_ID || null });
});

app.post('/api/auth/google', async (req, res) => {
  if (!googleClient) return res.status(503).json({ error: 'Google sign-in is not configured yet.' });
  const { credential, currency } = req.body || {};
  if (!credential) return res.status(400).json({ error: 'Missing Google credential.' });

  try {
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: GOOGLE_CLIENT_ID });
    const p = ticket.getPayload();
    if (!p || !p.email || !p.email_verified) return res.status(401).json({ error: 'Google account email is not verified.' });

    let user = db.users.find(u => u.email.toLowerCase() === p.email.toLowerCase());
    if (!user) {
      user = {
        id: 'mb_' + Date.now(),
        name: p.name || p.email.split('@')[0],
        email: p.email,
        password: null,
        provider: 'google',
        googleId: p.sub,
        avatar: p.picture || null,
        currency: currency || 'USD',
        promoCode: 'MAX100',
        wallets: { demo: 10000.00, real: 0.00 },
        createdAt: new Date().toISOString()
      };
      db.users.push(user);
    } else if (!user.googleId) {
      user.googleId = p.sub;
      if (!user.avatar && p.picture) user.avatar = p.picture;
    }
    saveDB();
    const { password: _, ...safeUser } = user;
    return res.json({ user: safeUser });
  } catch (err) {
    return res.status(401).json({ error: 'Google sign-in failed. Please try again.' });
  }
});

// ==================== WALLET API ====================
app.post('/api/wallet/reload-demo', (req, res) => {
  const { userId } = req.body;
  const user = db.users.find(u => u.id === userId);
  if (!user) return res.status(404).json({ error: 'User not found' });

  user.wallets.demo = 10000.00;
  saveDB();
  res.json({ wallets: user.wallets });
});

app.post('/api/wallet/deposit', (req, res) => {
  const { userId, amount, applyBonus } = req.body;
  const user = db.users.find(u => u.id === userId);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const baseAmt = Math.max(10, Number(amount) || 0);
  const credited = applyBonus ? baseAmt * 2 : baseAmt;
  user.wallets.real = Number((user.wallets.real + credited).toFixed(2));
  saveDB();
  res.json({ wallets: user.wallets, credited });
});

// ==================== ADMIN API ====================
app.get('/api/admin/overview', (req, res) => {
  res.json({
    assets: db.assets,
    users: db.users.map(({ password, ...rest }) => rest),
    recentTrades: db.tradesHistory.slice(-30).reverse()
  });
});

app.post('/api/admin/asset', (req, res) => {
  const { symbol, payout, active } = req.body;
  if (!db.assets[symbol]) return res.status(404).json({ error: 'Asset not found' });

  if (payout !== undefined) db.assets[symbol].payout = Number(payout);
  if (active !== undefined) db.assets[symbol].active = Boolean(active);

  saveDB();
  broadcast({ type: 'ASSETS_UPDATED', assets: db.assets });
  res.json({ success: true });
});

app.post('/api/admin/user-balance', (req, res) => {
  const { userId, walletType, amount } = req.body;
  const user = db.users.find(u => u.id === userId);
  if (!user) return res.status(404).json({ error: 'User not found' });

  user.wallets[walletType] = Number(amount);
  saveDB();
  res.json({ success: true });
});

// ==================== REAL-TIME OTC ENGINE ====================
setInterval(() => {
  const now = Date.now();
  const bucketTime = Math.floor(now / CANDLE_INTERVAL_MS) * CANDLE_INTERVAL_MS;
  const ticksUpdate = {};

  for (const [symbol, asset] of Object.entries(db.assets)) {
    if (!asset.active) continue;

    const delta = (Math.random() - 0.498) * asset.volatility;
    const newPrice = Number(Math.max(0.00001, asset.price + delta).toFixed(asset.decimals));
    asset.price = newPrice;

    const history = candlesHistory[symbol];
    const lastCandle = history[history.length - 1];

    if (lastCandle && lastCandle.time === bucketTime) {
      lastCandle.close = newPrice;
      if (newPrice > lastCandle.high) lastCandle.high = newPrice;
      if (newPrice < lastCandle.low) lastCandle.low = newPrice;
    } else {
      history.push({ time: bucketTime, open: newPrice, high: newPrice, low: newPrice, close: newPrice });
      if (history.length > 150) history.shift();
    }

    ticksUpdate[symbol] = { price: newPrice, candle: history[history.length - 1] };
  }

  broadcast({ type: 'TICK', timestamp: now, data: ticksUpdate });
  checkExpiredTrades(now);
}, 300);

function checkExpiredTrades(now) {
  for (const [tradeId, trade] of activeTrades.entries()) {
    if (now >= trade.expiresAt) {
      const currentPrice = db.assets[trade.symbol].price;
      let result = 'DRAW';
      let payoutReturn = 0;

      if (trade.direction === 'CALL') {
        if (currentPrice > trade.entryPrice) {
          result = 'WIN';
          payoutReturn = Number((trade.amount * (1 + trade.payout / 100)).toFixed(2));
        } else if (currentPrice < trade.entryPrice) {
          result = 'LOSS';
        } else {
          payoutReturn = trade.amount;
        }
      } else {
        if (currentPrice < trade.entryPrice) {
          result = 'WIN';
          payoutReturn = Number((trade.amount * (1 + trade.payout / 100)).toFixed(2));
        } else if (currentPrice > trade.entryPrice) {
          result = 'LOSS';
        } else {
          payoutReturn = trade.amount;
        }
      }

      const user = db.users.find(u => u.id === trade.userId);
      if (user && payoutReturn > 0) {
        user.wallets[trade.accountType] = Number((user.wallets[trade.accountType] + payoutReturn).toFixed(2));
      }

      const closedRecord = {
        id: trade.id,
        userId: trade.userId,
        symbol: trade.symbol,
        direction: trade.direction,
        amount: trade.amount,
        entryPrice: trade.entryPrice,
        closePrice: currentPrice,
        result,
        payoutReturn,
        accountType: trade.accountType,
        closedAt: new Date(now).toISOString()
      };

      db.tradesHistory.push(closedRecord);
      if (db.tradesHistory.length > 500) db.tradesHistory.shift();
      saveDB();

      if (trade.ws && trade.ws.readyState === WebSocket.OPEN) {
        trade.ws.send(JSON.stringify({
          type: 'TRADE_RESULT',
          trade: closedRecord,
          wallets: user ? user.wallets : null
        }));
      }

      activeTrades.delete(tradeId);
    }
  }
}

function broadcast(payload) {
  const msg = JSON.stringify(payload);
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) client.send(msg);
  });
}

wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ type: 'INIT', assets: db.assets, history: candlesHistory }));

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw);
      if (msg.type === 'OPEN_TRADE') {
        const asset = db.assets[msg.symbol];
        const user = db.users.find(u => u.id === msg.userId);
        if (!asset || !asset.active || !user) return;

        const amount = Number(msg.amount);
        const accType = msg.accountType || 'demo';

        if (user.wallets[accType] < amount) return;
        user.wallets[accType] = Number((user.wallets[accType] - amount).toFixed(2));
        saveDB();

        const now = Date.now();
        const tradeId = 'trd_' + now + '_' + Math.floor(Math.random() * 1000);

        const trade = {
          id: tradeId,
          ws,
          userId: msg.userId,
          symbol: msg.symbol,
          direction: msg.direction,
          amount,
          payout: asset.payout,
          entryPrice: asset.price,
          openedAt: now,
          expiresAt: now + ((msg.durationSec || 15) * 1000),
          accountType: accType
        };

        activeTrades.set(tradeId, trade);

        ws.send(JSON.stringify({
          type: 'TRADE_OPENED',
          trade: {
            id: trade.id,
            symbol: trade.symbol,
            direction: trade.direction,
            amount: trade.amount,
            payout: trade.payout,
            entryPrice: trade.entryPrice,
            openedAt: trade.openedAt,
            expiresAt: trade.expiresAt,
            accountType: trade.accountType
          },
          wallets: user.wallets
        }));
      }
    } catch (e) {
      console.error('WS Error:', e);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`MAX BROKER Server live on port ${PORT}`);
});
