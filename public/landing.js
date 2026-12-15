/* MAX BROKER landing: animations, live markets and the sign-in dialog */
(function () {
  const $ = id => document.getElementById(id);
  const tr = k => (typeof t === 'function' ? t(k) : k);

  /* ---------- auth dialog ---------- */
  window.openAuth = function (mode, promo) {
    if (mode && typeof switchMode === 'function') switchMode(mode);
    if (promo) { $('promo').value = 'MAX100'; }
    $('authModal').classList.add('show');
    document.body.classList.add('ax-open');
    setTimeout(() => { try { renderGoogleButton(); } catch (_) {} const f = mode === 'register' ? $('fullName') : $('email'); if (f && matchMedia('(pointer:fine)').matches) f.focus({ preventScroll: true }); }, 120);
  };
  window.closeAuth = function () { $('authModal').classList.remove('show'); document.body.classList.remove('ax-open'); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAuth(); });
  if (/[?&]ref=/.test(location.search) || location.hash === '#auth' || location.hash === '#register') setTimeout(() => openAuth(location.hash === '#auth' && !/ref=/.test(location.search) ? 'login' : 'register'), 2500);

  /* ---------- install the app (PWA) ---------- */
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
  window.installApp = async function () {
    if (installEvt) { installEvt.prompt(); installEvt = null; return; }
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
    toast(tr(ios ? 'lxInstallIos' : 'lxInstallOther'));
  };
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

  /* ---------- nav ---------- */
  const nav = $('lxNav');
  const onScroll = () => nav.classList.toggle('solid', scrollY > 20);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* ---------- starfield ---------- */
  const cv = $('lxStars'), cx = cv.getContext('2d');
  let W, H, stars = [], mx = 0, my = 0;
  function size() {
    const r = Math.min(devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight; cv.width = W * r; cv.height = H * r; cx.setTransform(r, 0, 0, r, 0, 0);
    const n = Math.round(W * H / 3800);
    stars = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, z: Math.random() * .9 + .1, p: Math.random() * 6.28, s: Math.random() * .02 + .005 }));
  }
  size(); addEventListener('resize', size);
  addEventListener('pointermove', e => { mx = (e.clientX / innerWidth - .5); my = (e.clientY / innerHeight - .5); }, { passive: true });
  let heroOn = true;
  new IntersectionObserver(([e]) => { heroOn = e.isIntersecting; }).observe($('lxHero'));
  (function frame(ts) {
    if (heroOn) {
      cx.clearRect(0, 0, W, H);
      for (const s of stars) {
        s.p += s.s; s.y -= s.z * .08; if (s.y < -4) { s.y = H + 4; s.x = Math.random() * W; }
        const a = .25 + .75 * (Math.sin(s.p) * .5 + .5) * s.z;
        const x = s.x - mx * 30 * s.z, y = s.y - my * 20 * s.z;
        cx.globalAlpha = a; cx.fillStyle = s.z > .85 ? '#BFFFE0' : '#FFFFFF';
        cx.beginPath(); cx.arc(x, y, s.z * 1.3, 0, 6.283); cx.fill();
      }
      cx.globalAlpha = 1;
      const pl = $('lxPlanet'); if (pl) pl.style.translate = `${-mx * 14}px ${-my * 10 + scrollY * .25}px`;
    }
    requestAnimationFrame(frame);
  })();

  /* ---------- scroll reveal ---------- */
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target); } }), { threshold: .14 });
  document.querySelectorAll('.rv').forEach(el => io.observe(el));

  /* ---------- showcase: the screen tilts up as you scroll ---------- */
  const mon = $('lxMonitor'), ph = $('lxPhone');
  function tilt() {
    const r = mon.getBoundingClientRect(), vh = innerHeight;
    const p = Math.min(1, Math.max(0, (vh - r.top) / (vh * .85)));
    const e = 1 - Math.pow(1 - p, 3);
    mon.style.transform = `rotateX(${(1 - e) * 26}deg) scale(${.86 + e * .14}) translateY(${(1 - e) * 40}px)`;
    mon.style.opacity = .35 + e * .65;
    if (innerWidth > 760) ph.style.transform = `translateY(${(1 - e) * 160}px) rotate(${-9 + (1 - e) * -8}deg)`;
  }
  addEventListener('scroll', tilt, { passive: true }); addEventListener('resize', tilt); tilt();

  /* ---------- orbit ---------- */
  const ORB = [['r1', ['BTC/USDC', 'ETH/USDC', 'SOL/USDC', 'XAU/USD']], ['r2', ['EUR/USD', 'AAPL', 'XRP/USDC', 'TSLA', 'BNB/USDC', 'GBP/USD']], ['r3', ['DOGE/USDC', 'NVDA', 'USD/JPY', 'ADA/USDC', 'XAG/USD', 'AMZN', 'LINK/USDC', 'EUR/GBP']]];
  for (const [r, syms] of ORB) {
    const ring = document.querySelector('.ring.' + r); if (!ring) continue;
    syms.forEach((s, i) => {
      const a = (i / syms.length) * Math.PI * 2 + (r === 'r2' ? .4 : r === 'r3' ? .9 : 0);
      const el = document.createElement('div'); el.className = 'pl';
      el.style.left = (50 + 50 * Math.cos(a)) + '%'; el.style.top = (50 + 50 * Math.sin(a)) + '%';
      el.innerHTML = typeof assetIcon === 'function' ? assetIcon(s, 'oic') : '';
      ring.appendChild(el);
    });
  }

  /* ---------- notifications card: they drop in one after another ---------- */
  const nts = [...document.querySelectorAll('.nt')];
  let ntI = 0;
  function nextNote() {
    nts.forEach(n => n.classList.remove('on'));
    const order = [ntI % nts.length, (ntI + 1) % nts.length, (ntI + 2) % nts.length];
    order.forEach((idx, k) => { const n = nts[idx]; n.style.top = (k * 84) + 'px'; n.style.zIndex = 5 - k; setTimeout(() => n.classList.add('on'), k * 260); });
    ntI++;
  }
  if (nts.length) { nextNote(); setInterval(nextNote, 4200); }

  /* ---------- live prices (public feed) ---------- */
  const TICK = ['BTC/USDC', 'ETH/USDC', 'SOL/USDC', 'XRP/USDC', 'BNB/USDC', 'DOGE/USDC', 'EUR/USD', 'GBP/USD', 'USD/JPY', 'XAU/USD', 'XAG/USD', 'AAPL', 'TSLA', 'NVDA', 'AMZN', 'ADA/USDC'];
  const MK = ['BTC/USDC', 'EUR/USD', 'XAU/USD', 'TSLA', 'ETH/USDC'];
  let assets = {}, hist = {};
  const dec = p => p >= 1000 ? 2 : p >= 10 ? 3 : p >= 1 ? 4 : 5;
  const fmt = p => Number(p).toLocaleString('en-US', { minimumFractionDigits: dec(p), maximumFractionDigits: dec(p) });
  const chg = s => { const a = assets[s]; return a && a.dayOpen ? (a.price - a.dayOpen) / a.dayOpen * 100 : 0; };
  const label = s => s.replace('/USDC', '');
  function buildTicker() {
    const list = TICK.filter(s => assets[s]); if (!list.length) return;
    const one = list.map(s => `<span class="lx-tk" data-s="${s}">${assetIcon(s, 'tic')}<span>${label(s)}</span><span class="px"></span><span class="pc"></span></span>`).join('');
    $('lxTrack').innerHTML = one + one;
    $('lxMk').innerHTML = MK.filter(s => assets[s]).map(s => `<div class="mk-row" data-s="${s}">${assetIcon(s, 'ic')}<div><b>${label(s)}</b><small>${assets[s].category ? tr('lxCat_' + assets[s].category) : ''}</small></div><svg class="sp" viewBox="0 0 90 30" preserveAspectRatio="none"><path fill="none" stroke-width="2"/></svg><div class="r"><b class="px"></b><span class="pc"></span></div></div>`).join('');
    paint();
  }
  function paint() {
    document.querySelectorAll('[data-s]').forEach(el => {
      const s = el.dataset.s, a = assets[s]; if (!a) return;
      const c = chg(s), up = c >= 0;
      const px = el.querySelector('.px'), pc = el.querySelector('.pc');
      if (px) px.textContent = fmt(a.price);
      if (pc) { pc.className = 'pc ' + (up ? 'up' : 'down'); pc.textContent = (up ? '▲ ' : '▼ ') + Math.abs(c).toFixed(2) + '%'; }
      const sp = el.querySelector('.sp path');
      const h = (hist[s] || []).slice(-40).map(x => x.close);
      if (sp && h.length > 2) {
        const lo = Math.min(...h), hi = Math.max(...h), rg = hi - lo || 1;
        sp.setAttribute('d', 'M' + h.map((v, i) => `${(i / (h.length - 1) * 90).toFixed(1)} ${(28 - (v - lo) / rg * 26).toFixed(1)}`).join(' L'));
        sp.setAttribute('stroke', up ? '#00E676' : '#FF3B69');
      }
    });
  }
  let last = 0;
  function connect() {
    let ws;
    try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host); } catch (_) { return; }
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch (_) { return; }
      if (m.type === 'INIT') { assets = m.assets || {}; hist = m.history || {}; buildTicker(); }
      else if (m.type === 'TICK') {
        for (const [s, u] of Object.entries(m.data)) { if (!assets[s]) continue; assets[s].price = u.price; assets[s].dayOpen = u.dayOpen;
          const h = hist[s] || (hist[s] = []); const l = h[h.length - 1]; if (l && l.time === u.candle.time) h[h.length - 1] = u.candle; else { h.push(u.candle); if (h.length > 80) h.shift(); } }
        if (Date.now() - last > 900) { last = Date.now(); paint(); }
      }
    };
    ws.onclose = () => setTimeout(connect, 5000);
  }
  connect();
})();
