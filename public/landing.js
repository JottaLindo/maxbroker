/* MAX BROKER landing: animations, live markets and the sign-in dialog */
(function () {
  const $ = id => document.getElementById(id);
  const tr = k => (typeof t === 'function' ? t(k) : k);

  /* ---------- auth dialog ---------- */
  window.openAuth = function (mode, promo) {
    if (mode && typeof switchMode === 'function') switchMode(mode);
    if (promo) { const a = (typeof getAcq === 'function' && getAcq()) || {}; $('promo').value = a.promo || 'MAX100'; }
    $('authModal').classList.add('show');
    document.body.classList.add('ax-open');
    setTimeout(() => { try { renderGoogleButton(); } catch (_) {} const f = mode === 'register' ? $('fullName') : $('email'); if (f && matchMedia('(pointer:fine)').matches) f.focus({ preventScroll: true }); }, 120);
  };
  window.closeAuth = function () { $('authModal').classList.remove('show'); document.body.classList.remove('ax-open'); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAuth(); });
  if (location.hash === '#auth' || location.hash === '#register') setTimeout(() => openAuth(location.hash === '#auth' ? 'login' : 'register'), 2300);
  // Telegram channel button, when the admin has set one
  fetch('/api/config').then(r => r.json()).then(c => { if (!c.telegramUrl) return; document.querySelectorAll('.tg-link').forEach(a => { a.href = c.telegramUrl; a.hidden = false; }); }).catch(() => {});

  /* ---------- clickable amounts in the cards ---------- */
  window.cpPick = (b, v) => { b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); $('cpAmt').textContent = '$' + v; };
  window.dpPick = (b, v) => { b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); $('dpAmt').innerHTML = '$' + v + '<small>USD</small>'; };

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
    const r = Math.min(devicePixelRatio || 1, 1.5);
    W = cv.clientWidth; H = cv.clientHeight; cv.width = W * r; cv.height = H * r; cx.setTransform(r, 0, 0, r, 0, 0);
    const n = Math.round(W * H / 3800);
    stars = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, z: Math.random() * .9 + .1, p: Math.random() * 6.28, s: Math.random() * .02 + .005 }));
  }
  size(); addEventListener('resize', size);
  addEventListener('pointermove', e => { mx = (e.clientX / innerWidth - .5); my = (e.clientY / innerHeight - .5); }, { passive: true });
  // shooting stars: one every few seconds, sometimes two
  const shots = []; let nextShot = performance.now() + 900;
  function spawnShot(now) {
    const ang = (205 + Math.random() * 18) * Math.PI / 180, sp = 900 + Math.random() * 700;
    shots.push({ x: W * (0.35 + Math.random() * 0.75), y: -20 + Math.random() * H * 0.35, vx: Math.cos(ang) * sp, vy: -Math.sin(ang) * sp, len: 140 + Math.random() * 160, born: now, life: 900 + Math.random() * 600 });
    nextShot = now + 450 + Math.random() * 1100;
  }
  // live chart behind the title: a trend that keeps growing. The head stays still while the line
  // flows into it, and the vertical scale eases instead of jumping, so the motion is smooth.
  const CH = { pts: [], v: 0, acc: 0, step: 0.22, lo: null, hi: null };
  const nextV = () => (CH.v += 0.6 + (Math.random() - 0.45) * 2.2);
  for (let i = 0; i < 70; i++) CH.pts.push(nextV());
  function drawChart(dt) {
    CH.acc += dt;
    while (CH.acc > CH.step) { CH.acc -= CH.step; CH.pts.push(nextV()); CH.pts.shift(); }
    const n = CH.pts.length, f = CH.acc / CH.step, ef = f * f * (3 - 2 * f);
    const lo = Math.min(...CH.pts), hi = Math.max(...CH.pts);
    if (CH.lo === null) { CH.lo = lo; CH.hi = hi; }
    const k = Math.min(1, dt * 1.5); CH.lo += (lo - CH.lo) * k; CH.hi += (hi - CH.hi) * k;
    const top = H * 0.30, bot = H * 0.72, xs = W * 0.88 / (n - 2);
    const Y = (v) => bot - (v - CH.lo) / (CH.hi - CH.lo || 1) * (bot - top);
    const P = [];
    for (let i = 0; i < n - 1; i++) P.push([(i - f) * xs, Y(CH.pts[i])]);
    const head = [(n - 2) * xs, Y(CH.pts[n - 2] + (CH.pts[n - 1] - CH.pts[n - 2]) * ef)];
    P.push(head);
    const path = () => { cx.beginPath(); cx.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length - 1; i++) { const mx = (P[i][0] + P[i + 1][0]) / 2, my = (P[i][1] + P[i + 1][1]) / 2; cx.quadraticCurveTo(P[i][0], P[i][1], mx, my); } cx.lineTo(head[0], head[1]); };
    // the glow under the line, drawn at half size and faded out on both sides
    const oc = CH.oc || (CH.oc = document.createElement('canvas')), ox = oc.getContext('2d');
    if (oc.width !== Math.ceil(W / 2) || oc.height !== Math.ceil(H / 2)) { oc.width = Math.ceil(W / 2); oc.height = Math.ceil(H / 2); }
    ox.setTransform(1, 0, 0, 1, 0, 0); ox.clearRect(0, 0, oc.width, oc.height); ox.setTransform(.5, 0, 0, .5, 0, 0);
    ox.beginPath(); ox.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length; i++) ox.lineTo(P[i][0], P[i][1]); ox.lineTo(head[0], H); ox.lineTo(P[0][0], H); ox.closePath();
    const g2 = ox.createLinearGradient(0, top, 0, H); g2.addColorStop(0, 'rgba(0,230,118,0.12)'); g2.addColorStop(1, 'rgba(0,230,118,0)'); ox.fillStyle = g2; ox.fill();
    ox.globalCompositeOperation = 'destination-out';
    const hz = ox.createLinearGradient(0, 0, W, 0); hz.addColorStop(0, 'rgba(0,0,0,1)'); hz.addColorStop(.25, 'rgba(0,0,0,0)'); hz.addColorStop(Math.max(.3, head[0] / W - .18), 'rgba(0,0,0,0)'); hz.addColorStop(Math.min(1, head[0] / W), 'rgba(0,0,0,1)'); hz.addColorStop(1, 'rgba(0,0,0,1)');
    ox.fillStyle = hz; ox.fillRect(0, 0, W, H); ox.globalCompositeOperation = 'source-over';
    cx.drawImage(oc, 0, 0, W, H);
    const lg = cx.createLinearGradient(0, 0, W, 0); lg.addColorStop(0, 'rgba(0,230,118,0)'); lg.addColorStop(.3, 'rgba(0,230,118,.45)'); lg.addColorStop(1, 'rgba(124,255,192,.95)');
    cx.lineJoin = 'round'; cx.lineCap = 'round';
    path(); cx.strokeStyle = 'rgba(0,230,118,.12)'; cx.lineWidth = 9; cx.stroke();
    path(); cx.strokeStyle = lg; cx.lineWidth = 2.4; cx.stroke();
    const pul = (Math.sin(performance.now() / 260) + 1) / 2;
    cx.fillStyle = `rgba(0,230,118,${.18 + pul * .2})`; cx.beginPath(); cx.arc(head[0], head[1], 9 + pul * 8, 0, 6.283); cx.fill();
    cx.fillStyle = '#BFFFE0'; cx.beginPath(); cx.arc(head[0], head[1], 4, 0, 6.283); cx.fill();
  }
  let lastTs = performance.now();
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
      const now = performance.now(), dt = Math.min(0.05, (now - lastTs) / 1000);
      drawChart(dt);
      if (now > nextShot) { spawnShot(now); if (Math.random() < .4) spawnShot(now); if (Math.random() < .12) spawnShot(now); }
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i], age = (now - s.born) / s.life;
        if (age >= 1) { shots.splice(i, 1); continue; }
        s.x += s.vx * dt; s.y += s.vy * dt;
        const m = Math.hypot(s.vx, s.vy), ux = s.vx / m, uy = s.vy / m;
        const fade = age < .15 ? age / .15 : 1 - (age - .15) / .85;
        const tx = s.x - ux * s.len, ty = s.y - uy * s.len;
        const g = cx.createLinearGradient(s.x, s.y, tx, ty);
        g.addColorStop(0, `rgba(255,255,255,${.95 * fade})`); g.addColorStop(.3, `rgba(170,255,215,${.7 * fade})`); g.addColorStop(1, 'rgba(0,230,118,0)');
        cx.strokeStyle = g; cx.lineWidth = 2.6; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(s.x, s.y); cx.lineTo(tx, ty); cx.stroke();
        cx.fillStyle = `rgba(190,255,224,${.35 * fade})`; cx.beginPath(); cx.arc(s.x, s.y, 4.5, 0, 6.283); cx.fill(); cx.fillStyle = `rgba(255,255,255,${fade})`; cx.beginPath(); cx.arc(s.x, s.y, 1.8, 0, 6.283); cx.fill();
      }
      lastTs = now;
      const pl = $('lxPlanet'); if (pl) pl.style.translate = `${-mx * 14}px ${-my * 10 + scrollY * .25}px`;
    }
    if (!heroOn) lastTs = performance.now();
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
  let ntQ = [];        // shown notes, newest first
  let ntNext = 0;
  function place(n, k) { n.style.transform = `translateY(${k * 92}px)`; n.style.zIndex = 10 - k; }
  function dropNote() {
    const n = nts[ntNext % nts.length]; ntNext++;
    ntQ = ntQ.filter(x => x !== n);
    n.classList.remove('gone', 'on'); n.style.transition = 'none'; n.style.transform = 'translateY(-130px) scale(.92)'; void n.offsetWidth; n.style.transition = '';
    ntQ.unshift(n);
    ntQ.forEach((x, k) => { if (k < 3) { x.classList.add('on'); place(x, k); } else { x.classList.add('gone'); place(x, k); } });
    ntQ = ntQ.slice(0, 4);
  }
  if (nts.length) { dropNote(); setTimeout(dropNote, 700); setTimeout(dropNote, 1400); setInterval(dropNote, 2200); }

  /* ---------- live prices (public feed) ---------- */
  const TICK = ['BTC/USDC', 'ETH/USDC', 'SOL/USDC', 'XRP/USDC', 'BNB/USDC', 'DOGE/USDC', 'EUR/USD', 'GBP/USD', 'USD/JPY', 'XAU/USD', 'XAG/USD', 'AAPL', 'TSLA', 'NVDA', 'AMZN', 'ADA/USDC'];
  const MK = ['BTC/USDC', 'EUR/USD', 'XAU/USD', 'TSLA', 'ETH/USDC', 'US500', 'GBP/USD', 'SOL/USDC', 'NVDA', 'WTI/USD', 'USD/JPY', 'AAPL', 'DE40', 'XRP/USDC', 'XAG/USD', 'AMZN'];
  let assets = {}, hist = {};
  const dec = p => p >= 1000 ? 2 : p >= 10 ? 3 : p >= 1 ? 4 : 5;
  const fmt = p => Number(p).toLocaleString('en-US', { minimumFractionDigits: dec(p), maximumFractionDigits: dec(p) });
  const chg = s => { const a = assets[s]; return a && a.dayOpen ? (a.price - a.dayOpen) / a.dayOpen * 100 : 0; };
  const label = s => s.replace('/USDC', '');
  function buildTicker() {
    const list = TICK.filter(s => assets[s]); if (!list.length) return;
    const one = list.map(s => `<span class="lx-tk" data-s="${s}">${assetIcon(s, 'tic')}<span>${label(s)}</span><span class="px"></span><span class="pc"></span></span>`).join('');
    $('lxTrack').innerHTML = one + one;
    const mkRows = MK.filter(s => assets[s]).map(s => `<div class="mk-row" data-s="${s}">${assetIcon(s, 'ic')}<div><b>${label(s)}</b><small>${assets[s].category ? tr('lxCat_' + assets[s].category) : ''}</small></div><svg class="sp" viewBox="0 0 90 30" preserveAspectRatio="none"><path fill="none" stroke-width="2"/></svg><div class="r"><b class="px"></b><span class="pc"></span></div></div>`).join('');
    $('lxMk').innerHTML = mkRows + mkRows;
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
