/* MAX BROKER — Admin dashboard */
const $ = id => document.getElementById(id);
const ico = (id, st = '') => `<svg class="i" ${st ? `style="${st}"` : ''}><use href="#${id}"/></svg>`;
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let TOKEN = localStorage.getItem('mb_admin_token') || '';
let ME = null;
const ROLE = { owner: 'Proprietário', admin: 'Administrador', support: 'Suporte' };
const can = () => ME && ME.role !== 'support';
const isOwner = () => ME && ME.role === 'owner';
let D = null, view = 'overview', sub = {}, lastFetch = 0;
const openGroups = { users: true };
const imgCache = {};

/* ================= API ================= */
async function api(path, opts = {}) {
  opts.headers = Object.assign({ Authorization: 'Bearer ' + TOKEN }, opts.headers || {});
  if (opts.body && typeof opts.body !== 'string') { opts.body = JSON.stringify(opts.body); opts.headers['Content-Type'] = 'application/json'; }
  const r = await fetch(path, opts);
  if (r.status === 401) { localStorage.removeItem('mb_admin_token'); location.reload(); throw new Error('Sessão expirada'); }
  if (!r.ok) { let e = 'Erro ' + r.status; try { e = (await r.json()).error || e; } catch (_) {} throw new Error(e); }
  return r;
}
async function doLogin(e) {
  e.preventDefault();
  const btn = $('lgBtn'), card = $('lgCard');
  $('loginErr').textContent = '';
  const username = $('lgUser').value.trim(), password = $('lgPass').value;
  if (!username || !password) { $('loginErr').textContent = 'Preencha o utilizador e a palavra-passe.'; return; }
  btn.classList.add('busy'); btn.disabled = true;
  try {
    const r = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      $('loginErr').textContent = r.status === 429 ? 'Demasiadas tentativas. Tente de novo dentro de 15 minutos.' : 'Utilizador ou palavra-passe incorretos.';
      card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
      btn.classList.remove('busy'); btn.disabled = false; return;
    }
    TOKEN = d.token; ME = d.admin;
    localStorage.setItem('mb_admin_token', TOKEN);
    D = await (await api('/api/admin/data')).json(); lastFetch = Date.now();
    $('login').classList.add('success');
    if (document.activeElement) document.activeElement.blur();
    setTimeout(() => { start(); $('login').classList.add('out'); }, 450);
    setTimeout(() => $('login').classList.add('hidden'), 1200);
  } catch (_) {
    $('loginErr').textContent = 'Sem ligação ao servidor.';
    btn.classList.remove('busy'); btn.disabled = false;
  }
}
function logoutAdmin() {
  if (TOKEN) fetch('/api/admin/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN } }).catch(() => {});
  localStorage.removeItem('mb_admin_token'); TOKEN = '';
  setTimeout(() => location.reload(), 150);
}
async function refresh(manual) {
  try {
    D = await (await api('/api/admin/data')).json(); lastFetch = Date.now();
    if (view !== 'assistant') render();
    renderNav(); renderBell();
    if (manual) { toast('Dados atualizados'); closeMenus(); }
  } catch (_) {}
}

/* ================= HELPERS ================= */
const usd = (v, d = 2) => (v < 0 ? '-' : '') + '$' + Math.abs(v || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const cur = (v, c) => (({ EUR: '€', USD: '$', GBP: '£', BRL: 'R$' })[c] || (c + ' ')) + Number(v || 0).toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dt = v => v ? new Date(v).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const dday = v => v ? new Date(v).toLocaleDateString('pt-PT') : '—';
const ago = v => { const s = (Date.now() - new Date(v)) / 1000; if (s < 60) return 'agora'; if (s < 3600) return Math.floor(s / 60) + ' min'; if (s < 86400) return Math.floor(s / 3600) + ' h'; return Math.floor(s / 86400) + ' d'; };
const userById = id => D.users.find(u => u.id === id);
const initials = u => (u.name || u.email || '?').split(/\s+/).map(s => s[0]).join('').slice(0, 2).toUpperCase();
const av = (u, size) => `<div class="uav" style="${size ? `width:${size}px;height:${size}px;font-size:${Math.round(size / 2.8)}px;` : ''}${u.avatar ? `background-image:url('${esc(u.avatar)}')` : ''}">${u.avatar ? '' : esc(initials(u))}</div>`;
const uCell = u => u ? `<div class="u">${av(u)}<div><b>${esc(u.name)}</b><span>@${esc(u.username || '')}</span></div></div>` : '<span class="dim">—</span>';
const kst = u => (u.kyc && u.kyc.status) || 'none';
const KYC = { none: ['n', 'Não verificado'], pending: ['b', 'Em análise'], approved: ['g', 'Verificado'], rejected: ['r', 'Rejeitado'] };
const kycPill = u => { const [c, l] = KYC[kst(u)]; return `<span class="pill ${c}">${l}</span>`; };
const ST = { paid: ['g', 'Pago'], pending: ['a', 'Pendente'], failed: ['r', 'Falhado'], expired: ['n', 'Expirado'], rejected: ['r', 'Rejeitado'] };
const stPill = s => { const [c, l] = ST[s] || ['n', s]; return `<span class="pill ${c}">${esc(l)}</span>`; };
const DOC = { id_card: 'Cartão de Cidadão / ID', passport: 'Passaporte', driving_licence: 'Carta de condução' };
const region = c => { try { return new Intl.DisplayNames(['pt'], { type: 'region' }).of(c); } catch (_) { return c; } };
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const delta = (v, suffix = '') => v === 0 ? `<span class="delta dim">0${suffix}</span>` : `<span class="delta ${v > 0 ? 'up' : 'down'}">${ico(v > 0 ? 'i-trend' : 'i-chev-d')}${v > 0 ? '+' : ''}${v}${suffix}</span>`;
const fmtNum = (v, f) => f === 'usd' ? usd(v, Math.abs(v) >= 1000 ? 0 : 2) : f === 'usd0' ? '$' + Math.round(v).toLocaleString('en-US') : f === 'pct' ? Math.round(v) + '%' : Math.round(v).toLocaleString('pt-PT');
let animNext = true;
function animateNums(root) {
  root.querySelectorAll('[data-count]').forEach((el, i) => {
    const to = Number(el.dataset.count), f = el.dataset.fmt; if (!isFinite(to) || !to) return;
    const t0 = performance.now() + i * 40, dur = 900;
    const step = now => { const k = Math.max(0, Math.min(1, (now - t0) / dur)), e = 1 - Math.pow(1 - k, 4); el.textContent = fmtNum(to * e, f); if (k < 1) requestAnimationFrame(step); };
    el.textContent = fmtNum(0, f); requestAnimationFrame(step);
  });
}
let toastT;
function toast(msg, type = 'ok') { const t = $('toast'); t.innerHTML = emo(type === 'ok' ? 'check' : 'cross', 18) + esc(msg); t.className = 'toast on ' + type; clearTimeout(toastT); toastT = setTimeout(() => t.className = 'toast', 2600); }
function copyTxt(t) { if (navigator.clipboard) navigator.clipboard.writeText(t); toast('Copiado'); }

const PERIODS = { today: ['Hoje', 1], week: ['Esta semana', 7], month: ['Este mês', 30], year: ['Este ano', 365], all: ['Tudo', 0] };
let period = 'month';
const inPeriod = (date, days = PERIODS[period][1]) => !days || Date.now() - new Date(date) < days * 86400000;
const inPrev = (date, days = PERIODS[period][1]) => { if (!days) return false; const a = Date.now() - new Date(date); return a >= days * 86400000 && a < 2 * days * 86400000; };

/* ================= NAV ================= */
const NAV = [
  { sec: 'Principal' },
  { id: 'overview', label: 'Visão geral', icon: 'i-home', desc: 'Métricas principais e estado da plataforma' },
  { id: 'assistant', label: 'Assistente', icon: 'i-bot', desc: 'Relatórios automáticos e perguntas sobre os dados', tag: 'Ferramentas' },
  { id: 'users', label: 'Utilizadores', icon: 'i-users', desc: 'Gerir contas e acessos', group: [{ id: 'users', s: 'all', label: 'Todos', icon: 'i-user', desc: 'Todos os utilizadores' }, { id: 'users', s: 'blocked', label: 'Bloqueados', icon: 'i-user-x', desc: 'Contas bloqueadas' }] },
  { id: 'kyc', label: 'Verificações', icon: 'i-shield', desc: 'Rever documentos de identidade', count: () => D.users.filter(u => kst(u) === 'pending').length },
  { sec: 'Finanças' },
  { id: 'deposits', label: 'Depósitos', icon: 'i-in', desc: 'Pagamentos recebidos' },
  { id: 'withdrawals', label: 'Levantamentos', icon: 'i-out', desc: 'Pedidos de levantamento', count: () => D.withdrawals.filter(w => w.status === 'pending').length },
  { id: 'campaigns', label: 'Campanhas', icon: 'i-trend', desc: 'Origem dos clientes, códigos e links de anúncio' },
  { sec: 'Mercado' },
  { id: 'trades', label: 'Operações', icon: 'i-candles', desc: 'Operações abertas e histórico' },
  { id: 'markets', label: 'Mercados', icon: 'i-gauge', desc: 'Payout e disponibilidade dos ativos' },
  { sec: 'Comunicação' },
  { id: 'notifications', label: 'Notificações', icon: 'i-bell', desc: 'Enviar notificações para o telemóvel' },
  { id: 'emails', label: 'Emails', icon: 'i-mail', desc: 'Campanhas e emails automáticos' },
  { sec: 'Admin' },
  { id: 'logs', label: 'Registos', icon: 'i-activity', desc: 'Atividade da app e ações da equipa' },
  { id: 'team', label: 'Equipa', icon: 'i-key', desc: 'Membros e permissões' },
  { id: 'settings', label: 'Definições', icon: 'i-gear', desc: 'Integrações e configuração' }
];
const NAV_EMO = { overview: 'home', assistant: 'spark', users: 'users', kyc: 'idcard', deposits: 'cash', withdrawals: 'wallet', campaigns: 'target', trades: 'candles', markets: 'coin', notifications: 'bell', emails: 'mail', logs: 'log', team: 'crown', settings: 'gear' };
const navIco = (id, s) => `<span class="nv-e">${emo(s === 'blocked' ? 'userx' : s === 'all' ? 'users' : NAV_EMO[id] || 'star', 18)}</span>`;
function renderNav() {
  $('navList').innerHTML = NAV.map(n => {
    if (n.sec) return `<div class="sb-sec">${n.sec}</div>`;
    const c = n.count ? n.count() : 0;
    if (n.group) {
      const open = openGroups[n.id];
      return `<button class="nv ${open ? 'open' : ''}" onclick="openGroups['${n.id}']=!openGroups['${n.id}']; renderNav()">${navIco(n.id)}${n.label}<svg class="i chev"><use href="#i-chev"/></svg></button>
        ${open ? `<div class="subnav">${n.group.map(g => `<button class="nv ${view === g.id && (sub[g.id] || 'all') === g.s ? 'on' : ''}" onclick="go('${g.id}','${g.s}')">${navIco(g.id, g.s)}${g.label}</button>`).join('')}</div>` : ''}`;
    }
    return `<button class="nv ${view === n.id ? 'on' : ''}" onclick="go('${n.id}')">${navIco(n.id)}${n.label}${c ? `<span class="cnt">${c}</span>` : ''}</button>`;
  }).join('');
}
function go(v, s) {
  view = v; if (s) sub[v] = s; animNext = true;
  if (v === 'settings' || v === 'team' || v === 'logs') TEAM = null;
  closeSidebar(); closeMenus(); closePalette(); closeDrawer();
  renderNav(); render(); $('contentWrap').scrollTop = 0;
}
function toggleSidebar() {
  if (window.innerWidth > 900) { $('app').classList.toggle('collapsed'); return; }
  $('sidebar').classList.toggle('on'); $('scrim').classList.toggle('on', $('sidebar').classList.contains('on'));
}
function closeSidebar() { $('sidebar').classList.remove('on'); if (!$('drawer').classList.contains('on')) $('scrim').classList.remove('on'); }
function toggleMenu(id, e) { if (e) e.stopPropagation(); const m = $('m-' + id), was = m.classList.contains('hidden'); closeMenus(); if (was) m.classList.remove('hidden'); }
function closeMenus() { document.querySelectorAll('.menu').forEach(m => { if (m.dataset.float) m.remove(); else m.classList.add('hidden'); }); }
document.addEventListener('click', e => { if (!e.target.closest('.menu')) closeMenus(); });

function renderBell() {
  const items = [
    ...D.users.filter(u => kst(u) === 'pending').map(u => ({ at: u.kyc.submittedAt, h: `<button class="mi" onclick="openKyc('${u.id}')">${ico('i-shield', 'color:var(--blue)')}<span><b style="font-weight:600;color:var(--text)">Verificação por rever</b><br><span class="dim">${esc(u.name)} · há ${ago(u.kyc.submittedAt)}</span></span></button>` })),
    ...D.withdrawals.filter(w => w.status === 'pending').map(w => ({ at: w.createdAt, h: `<button class="mi" onclick="go('withdrawals')">${ico('i-out', 'color:var(--amber)')}<span><b style="font-weight:600;color:var(--text)">Levantamento ${usd(w.amount)}</b><br><span class="dim">${esc((userById(w.userId) || {}).name || '')} · há ${ago(w.createdAt)}</span></span></button>` }))
  ].sort((a, b) => new Date(b.at) - new Date(a.at));
  const dot = $('bellDot'); dot.classList.toggle('hidden', !items.length); dot.textContent = items.length;
  $('m-notif').innerHTML = `<div class="mh">Notificações</div>` + (items.length ? items.slice(0, 8).map(i => i.h).join('') : '<div class="empty" style="padding:14px">Tudo em dia</div>');
}

/* ================= CHARTS ================= */
function dayBuckets(n) { const out = [], d = new Date(); d.setHours(0, 0, 0, 0); for (let i = n - 1; i >= 0; i--) { const x = new Date(d); x.setDate(d.getDate() - i); out.push(x); } return out; }
function byDay(items, key, val, n) {
  return dayBuckets(n).map(day => { const nx = new Date(day); nx.setDate(day.getDate() + 1); return { label: day.toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit' }), v: items.filter(x => { const t = new Date(x[key]); return t >= day && t < nx; }).reduce((s, x) => s + val(x), 0) }; });
}
function bars(labels, values, color = '#00E676', h = 200, fmt = v => v, bare = false) {
  const W = 600, pl = bare ? 0 : 40, pb = bare ? 0 : 24, pt = bare ? 2 : 10, max = Math.max(1, ...values), bw = (W - pl) / Math.max(1, values.length);
  const every = Math.ceil(values.length / 8);
  return `<svg class="chart" viewBox="0 0 ${W} ${h}" style="height:${h}px" preserveAspectRatio="none">
    ${bare ? '' : [0, .5, 1].map(f => { const y = pt + (1 - f) * (h - pb - pt); return `<line x1="${pl}" x2="${W}" y1="${y}" y2="${y}" stroke="#1F1F23"/><text x="${pl - 6}" y="${y + 4}" fill="#68686F" font-size="10.5" text-anchor="end">${esc(fmt(max * f))}</text>`; }).join('')}
    ${values.map((v, i) => { const bh = v / max * (h - pb - pt), x = pl + i * bw + bw * .18; return `<rect x="${x}" y="${h - pb - Math.max(bh, bare ? 4 : 0)}" width="${bw * .64}" height="${Math.max(bh, v ? 2 : bare ? 4 : 0)}" rx="3" fill="${color}" ${bare && !v ? 'opacity=".35"' : ''}><title>${esc(labels[i])}: ${esc(fmt(v))}</title></rect>${bare || i % every ? '' : `<text x="${x + bw * .32}" y="${h - 7}" fill="#68686F" font-size="10" text-anchor="middle">${esc(labels[i])}</text>`}`; }).join('')}
  </svg>`;
}
function line(labels, values, color = '#00E676', h = 200, fmt = v => v) {
  if (!values.length) return '';
  const W = 600, pl = 44, pb = 24, pt = 12, max = Math.max(1, ...values);
  const X = i => pl + i / Math.max(1, values.length - 1) * (W - pl - 8), Y = v => pt + (1 - v / max) * (h - pb - pt);
  const pts = values.map((v, i) => [X(i), Y(v)]);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], cx = (x0 + x1) / 2; d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`; }
  const gid = 'g' + Math.random().toString(36).slice(2, 7), every = Math.ceil(values.length / 8);
  return `<svg class="chart" viewBox="0 0 ${W} ${h}" style="height:${h}px" preserveAspectRatio="none">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".25"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    ${[0, .5, 1].map(f => { const y = Y(max * f); return `<line x1="${pl}" x2="${W}" y1="${y}" y2="${y}" stroke="#1F1F23"/><text x="${pl - 6}" y="${y + 4}" fill="#68686F" font-size="10.5" text-anchor="end">${esc(fmt(max * f))}</text>`; }).join('')}
    <path d="${d} L${X(values.length - 1)},${h - pb} L${X(0)},${h - pb} Z" fill="url(#${gid})"/>
    <path d="${d}" fill="none" stroke="${color}" stroke-width="2.2" vector-effect="non-scaling-stroke"/>
    ${pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="3" fill="${color}"><title>${esc(labels[i])}: ${esc(fmt(values[i]))}</title></circle>`).join('')}
    ${labels.map((l, i) => i % every ? '' : `<text x="${X(i)}" y="${h - 7}" fill="#68686F" font-size="10" text-anchor="middle">${esc(l)}</text>`).join('')}
  </svg>`;
}
function gaugeRing(p) {
  const R = 62, C = 2 * Math.PI * R, arc = C * .75, val = arc * Math.min(100, p) / 100;
  return `<svg viewBox="0 0 160 160" style="width:168px;height:168px">
    <circle cx="80" cy="80" r="${R}" fill="none" stroke="#1F1F23" stroke-width="12" stroke-linecap="round" stroke-dasharray="${arc} ${C}" transform="rotate(135 80 80)"/>
    <circle cx="80" cy="80" r="${R}" fill="none" stroke="url(#gg)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${val} ${C}" transform="rotate(135 80 80)"/>
  </svg>`;
}

/* ================= ROUTER ================= */
const crumbs = (...parts) => `<div class="crumbs">${ico('i-home')}${parts.map((p, i) => `${ico('i-chev')}${i === parts.length - 1 ? `<b>${p}</b>` : p}`).join('')}</div>`;
function render() {
  if (!D) return;
  const f = { overview: vOverview, assistant: vAssistant, users: vUsers, kyc: vKyc, deposits: vDeposits, withdrawals: vWithdrawals, trades: vTrades, markets: vMarkets, settings: vSettings, campaigns: vCampaigns, notifications: vNotifications, emails: vEmails, logs: vLogs, team: vTeam }[view];
  $('content').innerHTML = f();
  const pg = $('content').querySelector('.page');
  if (pg && animNext) { pg.classList.add('anim'); animateNums(pg); }
  animNext = false;
  $('content').querySelectorAll('.empty').forEach(e => { if (!e.querySelector('svg')) e.insertAdjacentHTML('afterbegin', emo('spark', 34) + '<br>'); });
  $('foot').classList.toggle('hidden', view === 'assistant');
  if (view === 'users') applyUserFilters();
  if (view === 'overview') { tickClock(); renderTasks(); renderCal(); }
  if (view === 'assistant') afterAssistant();
  if (view === 'settings') { loadHof(); }
  if (view === 'campaigns') loadPromos();
  if (view === 'markets') loadFeed();
  if (view === 'notifications') { loadBroadcast(); pushPrev(); }
  if (view === 'emails') { loadMailStatus().then(loadMailAud); mailPrev(); loadCampaigns(); }
}

/* ================= CAMPAIGNS ================= */
let campRange = 30, campBy = 'source', PROMOS = null;
const SOURCES = ['telegram', 'coinzilla', 'cointraffic', 'tiktok', 'instagram', 'youtube', 'affiliate'];
function acqSource(u) { const a = u.acq || {}; return (a.source || (u.referredBy ? 'affiliate' : null) || (a.promo && a.promo !== 'MAX100' ? 'code' : null) || 'direct').toLowerCase(); }
function campKey(u) {
  const a = u.acq || {};
  if (campBy === 'campaign') return a.campaign || '(sem campanha)';
  if (campBy === 'code') return u.promoCode || '—';
  if (campBy === 'affiliate') return u.referredBy ? '@' + ((userById(u.referredBy) || {}).username || '?') : '(sem afiliado)';
  return acqSource(u);
}
function vCampaigns() {
  const since = campRange ? Date.now() - campRange * 864e5 : 0;
  const users = D.users.filter(u => new Date(u.createdAt).getTime() >= since);
  const rows = {};
  for (const u of users) {
    const k = campKey(u), r = rows[k] || (rows[k] = { k, sign: 0, dep: 0, first: 0, total: 0, bonus: 0 });
    r.sign++;
    const deps = u.deposits || [];
    if (deps.length) { r.dep++; r.first += deps[0].amount || 0; r.total += deps.reduce((s, d) => s + (d.amount || 0), 0); r.bonus += deps.reduce((s, d) => s + Math.max(0, (d.credited || 0) - (d.amount || 0)), 0); }
  }
  const list = Object.values(rows).sort((a, b) => b.total - a.total || b.sign - a.sign);
  const tot = list.reduce((t, r) => ({ sign: t.sign + r.sign, dep: t.dep + r.dep, total: t.total + r.total }), { sign: 0, dep: 0, total: 0 });
  const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
  const base = location.origin;
  return `<div class="page">${crumbs('Painel', 'Finanças', 'Campanhas')}
  <div class="ph"><div><h1>Campanhas</h1><p>De onde vêm os clientes e quanto depositam, por anúncio, código e afiliado. Atualiza com os dados ao vivo.</p></div></div>
  <div class="minis" style="margin:0 0 14px">
    <div class="mini"><div class="mt"><span class="mi2">${ico('i-users')}</span>Registos</div><div class="mv"><b>${tot.sign}</b></div></div>
    <div class="mini"><div class="mt"><span class="mi2">${ico('i-in')}</span>Depositantes</div><div class="mv"><b>${tot.dep}</b></div></div>
    <div class="mini"><div class="mt"><span class="mi2">${ico('i-trend')}</span>Conversão</div><div class="mv"><b>${pct(tot.dep, tot.sign)}</b></div></div>
    <div class="mini"><div class="mt"><span class="mi2">${ico('i-in')}</span>Depositado</div><div class="mv"><b>${usd(tot.total)}</b></div></div>
  </div>
  <div class="card">
    <div class="ch"><div><b>Resultados</b><span>Clientes registados no período</span></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">${[['source', 'Fonte'], ['campaign', 'Campanha'], ['code', 'Código'], ['affiliate', 'Afiliado']].map(([k, l]) => `<button class="btn ${campBy === k ? 'btn-w' : 'btn-gh'}" onclick="campBy='${k}'; render()">${l}</button>`).join('')}
      <select class="inp" style="width:auto" onchange="campRange=+this.value; render()">${[[7, '7 dias'], [30, '30 dias'], [90, '90 dias'], [0, 'Sempre']].map(([v, l]) => `<option value="${v}" ${campRange === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
    <div class="tbl"><table><thead><tr><th>${{ source: 'Fonte', campaign: 'Campanha', code: 'Código', affiliate: 'Afiliado' }[campBy]}</th><th>Registos</th><th>Depositantes</th><th>Conversão</th><th>1.º depósito</th><th>Total depositado</th><th>Bónus dado</th><th>Por registo</th></tr></thead><tbody>
      ${list.length ? list.map(r => `<tr><td><b>${esc(r.k)}</b></td><td>${r.sign}</td><td>${r.dep}</td><td>${pct(r.dep, r.sign)}</td><td class="mono">${usd(r.first)}</td><td class="mono up">${usd(r.total)}</td><td class="mono">${usd(r.bonus)}</td><td class="mono">${usd(r.sign ? r.total / r.sign : 0)}</td></tr>`).join('') : '<tr><td colspan="8" class="dim" style="text-align:center;padding:28px">Ainda sem registos neste período.</td></tr>'}
    </tbody></table></div>
  </div>
  <div class="card">
    <div class="ch"><div><b>Criar link de anúncio</b><span>Abre o registo com o código já preenchido e regista a origem</span></div></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px">
      <select class="inp" id="lbSrc" onchange="buildLink()">${SOURCES.map(s => `<option>${s}</option>`).join('')}</select>
      <input class="inp" id="lbCamp" placeholder="Campanha (ex.: otc-weekend)" oninput="buildLink()">
      <input class="inp" id="lbCode" placeholder="Código (ex.: MAX100)" value="MAX100" oninput="buildLink()">
    </div>
    <div style="display:flex;gap:8px;margin-top:8px"><input class="inp mono" id="lbOut" readonly style="flex:1;font-size:12.5px"><button class="btn btn-w" onclick="navigator.clipboard.writeText($('lbOut').value); toast('Link copiado')">${ico('i-check')}Copiar</button></div>
    <p class="muted" style="font-size:12px;margin-top:8px">Também funcionam <span class="mono">?code=</span>, <span class="mono">?src=</span> e os IDs de clique (fbclid, ttclid, click_id) das redes de anúncios.</p>
  </div>
  <div class="card">
    <div class="ch"><div><b>Códigos promocionais</b><span>Bónus no 1.º depósito · ligue um código a um afiliado para lhe atribuir os clientes</span></div></div>
    <div id="promoList" class="dim">A carregar…</div>
    ${can() ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:12px">
      <input class="inp" id="pcCode" placeholder="CÓDIGO" style="text-transform:uppercase"><input class="inp" id="pcPct" inputmode="numeric" placeholder="Bónus %" value="100">
      <input class="inp" id="pcAff" placeholder="@afiliado (opcional)"><input class="inp" id="pcNote" placeholder="Nota (opcional)">
    </div><button class="btn btn-w btn-full" style="margin-top:8px" onclick="savePromo()">${ico('i-check')}Guardar código</button>` : ''}
  </div>
  <div class="card">
    <div class="ch"><div><b>Canal de Telegram</b><span>Mostra um botão do Telegram no site</span></div></div>
    <div style="display:flex;gap:8px"><input class="inp" id="tgUrl" placeholder="https://t.me/maxbroker" style="flex:1"><button class="btn btn-w" onclick="saveTelegram()">${ico('i-check')}Guardar</button></div>
  </div>
  </div>`;
}
function buildLink() {
  if (!$('lbOut')) return;
  const q = new URLSearchParams({ utm_source: $('lbSrc').value }); if ($('lbCamp').value.trim()) q.set('utm_campaign', $('lbCamp').value.trim().toLowerCase().replace(/\s+/g, '-'));
  const c = $('lbCode').value.trim().toUpperCase(); if (c) q.set('promo', c);
  $('lbOut').value = location.origin + '/?' + q.toString();
}
async function loadPromos() {
  buildLink();
  try { const c = await (await fetch('/api/config')).json(); if ($('tgUrl')) $('tgUrl').value = c.telegramUrl || ''; } catch (_) {}
  try {
    PROMOS = await (await api('/api/admin/promos')).json();
    $('promoList').innerHTML = `<div class="tbl"><table><thead><tr><th>Código</th><th>Bónus</th><th>Afiliado</th><th>Registos</th><th>Depósitos c/ bónus</th><th>Estado</th><th style="text-align:right">Ações</th></tr></thead><tbody>${PROMOS.map(p => `<tr><td class="mono"><b>${esc(p.code)}</b>${p.note ? `<div class="dim" style="font-size:11.5px">${esc(p.note)}</div>` : ''}</td><td>${p.bonusPct}%</td><td>${p.affiliate ? '@' + esc(p.affiliate) : '—'}</td><td>${D.users.filter(u => u.promoCode === p.code).length}</td><td>${p.deposits || 0}</td><td>${p.active ? '<span class="pill g">Ativo</span>' : '<span class="pill n">Desativado</span>'}</td><td style="text-align:right">${can() ? `<button class="btn btn-gh" onclick="editPromo('${esc(p.code)}')">Editar</button> <button class="btn btn-gh" onclick="togglePromoCode('${esc(p.code)}')">${p.active ? 'Desativar' : 'Ativar'}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
  } catch (e) { $('promoList').textContent = 'Não foi possível carregar os códigos.'; }
}
function editPromo(code) { const p = PROMOS.find(x => x.code === code); if (!p) return; $('pcCode').value = p.code; $('pcPct').value = p.bonusPct; $('pcAff').value = p.affiliate ? '@' + p.affiliate : ''; $('pcNote').value = p.note || ''; $('pcCode').focus(); }
async function savePromo(extra) {
  const body = Object.assign({ code: $('pcCode').value, bonusPct: $('pcPct').value, affiliate: $('pcAff').value.replace(/^@/, '').trim() || null, note: $('pcNote').value, active: true }, extra || {});
  try { await api('/api/admin/promos', { method: 'POST', body }); toast('Código guardado'); ['pcCode', 'pcAff', 'pcNote'].forEach(i => $(i) && ($(i).value = '')); loadPromos(); } catch (e) { toast(e.message, 'bad'); }
}
async function togglePromoCode(code) {
  const p = PROMOS.find(x => x.code === code); if (!p) return;
  try { await api('/api/admin/promos', { method: 'POST', body: { code: p.code, bonusPct: p.bonusPct, affiliate: p.affiliate, note: p.note, active: !p.active } }); loadPromos(); } catch (e) { toast(e.message, 'bad'); }
}
async function saveTelegram() { try { await api('/api/admin/settings/telegram', { method: 'POST', body: { url: $('tgUrl').value.trim() } }); toast('Telegram guardado'); } catch (e) { toast(e.message, 'bad'); } }

/* ================= OVERVIEW ================= */
let revRange = 'quarter';
function vOverview() {
  const h = new Date().getHours(), greet = h < 6 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 20 ? 'Boa tarde' : 'Boa noite';
  const users = D.users, paid = D.payments.filter(p => p.status === 'paid');
  const newP = users.filter(u => inPeriod(u.createdAt)).length;
  const depP = paid.filter(p => inPeriod(p.paidAt)).reduce((s, p) => s + (p.creditedUsd || 0), 0), depPrev = paid.filter(p => inPrev(p.paidAt)).reduce((s, p) => s + (p.creditedUsd || 0), 0);
  const verified = users.filter(u => kst(u) === 'approved').length;
  const active7 = users.filter(u => u.lastLoginAt && Date.now() - new Date(u.lastLoginAt) < 7 * 86400000).length;
  const real = D.trades.filter(t => t.accountType === 'real');
  const wins = D.trades.filter(t => t.result === 'WIN').length;
  const wdPend = D.withdrawals.filter(w => w.status === 'pending');
  const dep14 = byDay(paid, 'paidAt', p => p.creditedUsd || 0, 14);
  const reg14 = byDay(users, 'createdAt', () => 1, 14);
  const weeks = Math.min(13, Math.ceil({ month: 30, quarter: 90, year: 365 }[revRange] / 7));
  const wk = Array.from({ length: weeks }, (_, i) => { const end = Date.now() - (weeks - 1 - i) * 7 * 86400000, start = end - 7 * 86400000; return { l: new Date(end).toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit' }), v: paid.filter(p => { const t = new Date(p.paidAt).getTime(); return t > start && t <= end; }).reduce((s, p) => s + (p.creditedUsd || 0), 0) }; });
  const house = real.reduce((s, t) => s + (t.amount - t.payoutReturn), 0);
  const chg = (a, b) => b ? Math.round((a - b) / b * 100) : (a ? 100 : 0);
  const money0 = v => '$' + Math.round(v).toLocaleString('en-US');
  const gEmo = emo(h < 6 ? 'moon' : h < 12 ? 'sun' : h < 20 ? 'cloudsun' : 'moon', 26);
  const d0 = new Date(); d0.setHours(0, 0, 0, 0);
  const paidToday = paid.filter(p => new Date(p.paidAt) >= d0);
  const t24 = real.filter(t => !t.refunded && Date.now() - new Date(t.closedAt) < 86400000);
  const tToday = real.filter(t => !t.refunded && new Date(t.closedAt) >= d0);
  const houseToday = tToday.reduce((s, t) => s + (t.amount - t.payoutReturn), 0);
  const kycPend = users.filter(u => kst(u) === 'pending').length;
  const on = D.online || { users: 0, sockets: 0 };
  const tile = (i, emoN, label, v, fmt, note, c, fn) => `<div class="pt pt-${c} ${fn ? 'click' : ''}" style="--i:${i}" ${fn ? `onclick="${fn}"` : ''}><div class="pt-emo"><span>${emo(emoN, 26)}</span></div><div class="pt-tx"><span>${label}</span><b data-count="${v}" data-fmt="${fmt}">${fmtNum(v, fmt)}</b><small>${note}</small></div></div>`;
  const st24 = {}; t24.forEach(t => { const m = st24[t.symbol] || (st24[t.symbol] = { v: 0, n: 0 }); m.v += t.amount; m.n++; });
  const hot = Object.entries(st24).sort((a, b) => b[1].v - a[1].v).slice(0, 5);
  const movers = Object.entries(D.assets).filter(([, a]) => a.active).map(([s, a]) => [s, (a.price - a.dayOpen) / a.dayOpen * 100]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 5);
  const hotMax = hot.length ? hot[0][1].v : 1;

  return `<div class="page">
  ${crumbs('Painel')}
  <div class="ph"><div><h1>Visão geral</h1><p>Acompanhe as métricas principais e gira a plataforma</p></div>
    <div class="acts">
      <span class="dd-wrap"><button class="btn btn-o" onclick="toggleMenu('period', event)">${ico('i-cal')}${PERIODS[period][0]}${ico('i-chev-d')}</button>
      <div class="menu hidden dd-menu" id="m-period">${Object.entries(PERIODS).map(([k, [l]]) => `<button class="mi" onclick="period='${k}'; render()">${period === k ? ico('i-check') : '<span style="width:16px"></span>'}${l}</button>`).join('')}</div></span>
      <button class="btn btn-o" onclick="exportCsv()">${ico('i-download')}Exportar</button>
    </div></div>
  <div class="pulse">
    ${tile(0, 'online', 'Online agora', on.users, 'int', `${on.sockets} ligações abertas`, 'g')}
    ${tile(1, 'cash', 'Depósitos hoje', paidToday.reduce((s, p) => s + (p.creditedUsd || 0), 0), 'usd', `${paidToday.length} pagamento${paidToday.length === 1 ? '' : 's'}`, 'g', "go('deposits','paid')")}
    ${tile(2, 'chart', 'Volume 24h', t24.reduce((s, t) => s + t.amount, 0), 'usd', `${t24.length} operações reais`, 'b', "go('trades','real')")}
    ${tile(3, 'bank', 'Casa hoje', houseToday, 'usd', houseToday >= 0 ? 'Resultado positivo' : 'Clientes a ganhar', houseToday >= 0 ? 'a' : 'r')}
    ${tile(4, 'target', 'Acerto 24h', pct(t24.filter(t => t.result === 'WIN').length, t24.length), 'pct', `${t24.filter(t => t.result === 'WIN').length} de ${t24.length} ganhas`, 'p')}
    ${tile(5, 'hourglass', 'Por tratar', kycPend + wdPend.length, 'int', `${kycPend} KYC · ${wdPend.length} levantamentos`, kycPend + wdPend.length ? 'r' : 'n', kycPend ? "go('kyc')" : "go('withdrawals')")}
  </div>
  <div class="ov">
    <div class="col">
      <div class="card hero">
        <i class="aur a1"></i><i class="aur a2"></i>
        <div class="hero-top">
          <div>
            <h2>${greet}, ${esc(ME.name.split(' ')[0])} <span class="wave">${gEmo}</span></h2>
            <div class="sub">Pronto para mais um dia produtivo? ${ico('i-pen', 'width:13px;height:13px')}</div>
            <div class="clock" id="clock">--:--</div>
          </div>
          <div class="hero-viz"><span class="lbl">Depósitos · últimos 14 dias</span>${bars(dep14.map(d => d.label), dep14.map(d => d.v), '#3F3F46', 92, money0, true)}</div>
        </div>
        <div class="minis">
          <div class="mini"><div class="mt"><span class="mi2">${emo('users', 16)}</span>Utilizadores</div><div class="mv"><b data-count="${users.length}" data-fmt="int">${users.length.toLocaleString('pt-PT')}</b>${delta(newP)}</div></div>
          <div class="mini"><div class="mt"><span class="mi2">${emo('cash', 16)}</span>Depósitos</div><div class="mv"><b data-count="${depP}" data-fmt="usd0">${money0(depP)}</b>${delta(chg(depP, depPrev), '%')}</div></div>
          <div class="mini"><div class="mt"><span class="mi2">${emo('shield', 16)}</span>Verificados</div><div class="mv"><b data-count="${pct(verified, users.length)}" data-fmt="pct">${pct(verified, users.length)}%</b><span class="delta dim">${verified}/${users.length}</span></div></div>
          <div class="mini"><div class="mt"><span class="mi2">${emo('wallet', 16)}</span>Levant. pendentes</div><div class="mv"><b data-count="${wdPend.length}" data-fmt="int">${wdPend.length}</b><span class="delta ${wdPend.length ? 'down' : 'dim'}">${money0(wdPend.reduce((s, w) => s + w.amount, 0))}</span></div></div>
        </div>
      </div>
      <div class="row2">
        <div class="card">
          <div class="ch"><div><b>${emo('check', 18)} Tarefas rápidas</b><span>As suas tarefas do dia</span></div></div>
          <div class="tabs2"><button id="tkA" onclick="taskTab='active'; renderTasks()">${ico('i-clock')}<span>Ativas (<span id="tkAn">0</span>)</span></button><button id="tkD" onclick="taskTab='done'; renderTasks()">${ico('i-check')}<span>Concluídas (<span id="tkDn">0</span>)</span></button></div>
          <form class="task-in" onsubmit="addTask(event)"><input class="inp" id="taskIn" placeholder="Adicionar tarefa rápida…" maxlength="120"><button class="btn" type="submit" aria-label="Adicionar">${ico('i-plus')}</button></form>
          <div class="tasks" id="tasks"></div>
        </div>
        <div class="card">
          <div class="ch"><div><b>${emo('calendar', 18)} Calendário</b><span>${new Date().toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span></div></div>
          <div id="cal"></div>
        </div>
      </div>
      <div class="card">
        <div class="ch"><div><b>${emo('clock', 18)} Atividade recente</b><span>Registos, depósitos, verificações e levantamentos</span></div><button class="btn btn-gh" onclick="go('users','all')">Ver tudo${ico('i-chev')}</button></div>
        ${feedHtml(7)}
      </div>
    </div>
    <div class="col">
      <div class="card">
        <div class="ch"><div><b>${emo('fire', 18)} Mercados em alta</b><span>${hot.length ? 'Mais negociados nas últimas 24h' : 'Maiores movimentos de hoje'}</span></div><button class="btn btn-gh" onclick="go('markets')">Ver${ico('i-chev')}</button></div>
        ${hot.length ? hot.map(([s, m], i) => `<div class="hb" style="--i:${i}"><span class="hb-l">${esc(s.replace('/USDC', ''))}</span><div class="hb-b"><i style="width:${Math.max(5, m.v / hotMax * 100)}%"></i></div><span class="hb-v">${money0(m.v)}</span><span class="hb-r dim">${m.n} op.</span></div>`).join('')
          : movers.map(([s, c], i) => `<div class="hb" style="--i:${i}"><span class="hb-l">${esc(s.replace('/USDC', ''))}</span><div class="hb-b ${c >= 0 ? '' : 'neg'}"><i style="width:${Math.min(100, Math.max(6, Math.abs(c) * 20))}%"></i></div><span class="hb-v ${c >= 0 ? 'up' : 'down'}">${c >= 0 ? '▲' : '▼'} ${Math.abs(c).toFixed(2)}%</span></div>`).join('')}
      </div>
      <div class="card">
        <div class="ch"><div><b>${emo('bolt', 18)} Operações ao vivo</b><span>${D.openTrades.length} aberta${D.openTrades.length === 1 ? '' : 's'} agora</span></div><button class="btn btn-gh" onclick="go('trades','all')">Ver${ico('i-chev')}</button></div>
        ${D.openTrades.length ? D.openTrades.slice(0, 5).map(t => `<div class="mini-row rowc" onclick="go('trades','all')"><span>${emo(t.direction === 'CALL' ? 'up' : 'down', 16)} <b>${esc(t.symbol.replace('/USDC', ''))}</b> · ${esc((userById(t.userId) || {}).name || '—')}</span><span class="pill ${t.accountType === 'real' ? 'g' : 'a'}">${usd(t.amount)}</span><span class="cd dim" data-exp="${t.expiresAt}">${Math.max(0, Math.ceil((t.expiresAt - Date.now()) / 1000))}s</span></div>`).join('') : `<div class="empty">${emo('sleep', 30)}<br>Nenhuma operação aberta neste momento</div>`}
      </div>
      <div class="card">
        <div class="ch"><div><b>${emo('report', 18)} Novos registos</b><span>Últimos 14 dias</span></div><button class="btn btn-gh" onclick="go('users','all')">Ver${ico('i-chev')}</button></div>
        ${line(reg14.map(d => d.label), reg14.map(d => d.v), '#60A5FA', 170, v => Math.round(v))}
        <div class="ins">
          <div class="ins-i"><span class="ii" style="color:var(--blue)">${ico('i-users')}</span><div><b>Registos</b><span>Últimos 14 dias</span></div><em>${reg14.reduce((x, d) => x + d.v, 0)}</em></div>
          <div class="ins-i"><span class="ii" style="color:var(--green)">${ico('i-activity')}</span><div><b>Ativos esta semana</b><span>Fizeram login nos últimos 7 dias</span></div><em>${active7}</em></div>
          <div class="ins-i"><span class="ii">${ico('i-scale')}</span><div><b>Resultado contas reais</b><span>Total acumulado</span></div><em class="${house >= 0 ? 'up' : 'down'}">${usd(house, 0)}</em></div>
        </div>
      </div>
      <div class="card">
        <div class="ch"><div><b>${emo('coin', 18)} Análise de receita</b><span>Depósitos confirmados por semana</span></div>
          <div style="position:relative"><button class="sel-btn" onclick="toggleMenu('rev', event)">${{ month: 'Este mês', quarter: 'Este trimestre', year: 'Este ano' }[revRange]}${ico('i-chev-d', 'width:12px;height:12px')}</button>
          <div class="menu hidden" id="m-rev" style="top:34px;right:0;min-width:160px">${[['month', 'Este mês'], ['quarter', 'Este trimestre'], ['year', 'Este ano']].map(([k, l]) => `<button class="mi" onclick="revRange='${k}'; render()">${l}</button>`).join('')}</div></div></div>
        ${bars(wk.map(x => x.l), wk.map(x => x.v), '#00E676', 190, money0)}
        <div class="cal-note"><span>Total: <b style="color:var(--text)">${usd(wk.reduce((s, x) => s + x.v, 0), 0)}</b></span><span>Bónus atribuído: <b style="color:var(--text)">${usd(paid.reduce((s, p) => s + (p.bonusUsd || 0), 0), 0)}</b></span></div>
      </div>
    </div>
  </div></div>`;
}
let clockT;
function tickClock() {
  clearInterval(clockT);
  const f = () => { const el = $('clock'); if (!el) return clearInterval(clockT); const d = new Date(); let hh = d.getHours(); const ap = hh < 12 ? 'AM' : 'PM'; hh = hh % 12 || 12; el.innerHTML = `${String(hh).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}<small>${ap}</small>`; };
  f(); clockT = setInterval(f, 10000);
}
function feedHtml(n) {
  const f = [
    ...D.users.map(u => ({ at: u.createdAt, h: `<div class="feed-i">${av(u)}<div class="ft"><b>${esc(u.name)}</b> registou-se<span>há ${ago(u.createdAt)}</span></div></div>` })),
    ...D.payments.filter(p => p.status === 'paid').map(p => ({ at: p.paidAt, h: `<div class="feed-i"><span class="fi" style="color:var(--green)">${ico('i-in')}</span><div class="ft"><b>${esc((userById(p.userId) || {}).name || '')}</b> depositou<span>há ${ago(p.paidAt)}</span></div><span class="fv up">+${cur(p.amount, p.currency)}</span></div>` })),
    ...D.withdrawals.map(w => ({ at: w.createdAt, h: `<div class="feed-i"><span class="fi" style="color:var(--amber)">${ico('i-out')}</span><div class="ft"><b>${esc((userById(w.userId) || {}).name || '')}</b> pediu um levantamento<span>há ${ago(w.createdAt)}</span></div><span class="fv">${usd(w.amount)}</span></div>` })),
    ...D.users.filter(u => u.kyc && u.kyc.submittedAt).map(u => ({ at: u.kyc.submittedAt, h: `<div class="feed-i"><span class="fi" style="color:var(--blue)">${ico('i-shield')}</span><div class="ft"><b>${esc(u.name)}</b> submeteu verificação<span>há ${ago(u.kyc.submittedAt)}</span></div>${kycPill(u)}</div>` }))
  ].filter(x => x.at).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, n);
  return f.length ? f.map(x => x.h).join('') : '<div class="empty">Sem atividade</div>';
}
function exportCsv() {
  const rows = [['Nome', 'Utilizador', 'Email', 'Telefone', 'Verificação', 'Saldo real (USD)', 'Saldo demo (USD)', 'Registo', 'Último login', 'Bloqueado']].concat(
    D.users.map(u => [u.name, u.username, u.email, (u.kyc && u.kyc.personal && u.kyc.personal.phone) || '', KYC[kst(u)][1], u.wallets.real, u.wallets.demo == null ? '' : u.wallets.demo, u.createdAt, u.lastLoginAt || '', u.blocked ? 'sim' : 'não']));
  const csv = rows.map(r => r.map(v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(';')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
  a.download = `maxbroker-utilizadores-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  toast('Exportação criada');
}

/* tasks — saved on this device */
let taskTab = 'active';
const getTasks = () => { try { return JSON.parse(localStorage.getItem('mb_admin_tasks') || '[]'); } catch (_) { return []; } };
const setTasks = t => localStorage.setItem('mb_admin_tasks', JSON.stringify(t));
function addTask(e) { e.preventDefault(); const v = $('taskIn').value.trim(); if (!v) return; const t = getTasks(); t.unshift({ id: Date.now(), text: v, done: false }); setTasks(t); $('taskIn').value = ''; taskTab = 'active'; renderTasks(); }
function toggleTask(id) { const t = getTasks(), x = t.find(k => k.id === id); if (x) x.done = !x.done; setTasks(t); renderTasks(); }
function delTask(id) { setTasks(getTasks().filter(k => k.id !== id)); renderTasks(); }
function renderTasks() {
  if (!$('tasks')) return;
  const auto = [
    ...D.users.filter(u => kst(u) === 'pending').map(u => ({ auto: true, text: `Rever verificação de ${u.name}`, fn: `openKyc('${u.id}')`, tag: 'KYC' })),
    ...D.withdrawals.filter(w => w.status === 'pending').map(w => ({ auto: true, text: `Pagar levantamento de ${usd(w.amount)}`, fn: `go('withdrawals')`, tag: 'Financeiro' }))
  ];
  const t = getTasks(), act = t.filter(x => !x.done), done = t.filter(x => x.done);
  $('tkAn').textContent = act.length + auto.length; $('tkDn').textContent = done.length;
  $('tkA').classList.toggle('on', taskTab === 'active'); $('tkD').classList.toggle('on', taskTab === 'done');
  const list = taskTab === 'active' ? [...auto, ...act] : done;
  $('tasks').innerHTML = list.length ? list.map(x => x.auto
    ? `<div class="task"><span class="cb">${ico('i-chev')}</span><span style="cursor:pointer" onclick="${x.fn}">${esc(x.text)}</span><span class="tag">${x.tag}</span></div>`
    : `<div class="task ${x.done ? 'done' : ''}"><button class="cb ${x.done ? 'on' : ''}" onclick="toggleTask(${x.id})">${x.done ? ico('i-check') : ''}</button><span>${esc(x.text)}</span><button class="ib" style="width:26px;height:26px" onclick="delTask(${x.id})">${ico('i-x')}</button></div>`).join('')
    : `<div class="empty">${taskTab === 'active' ? 'Sem tarefas ativas' : 'Sem tarefas concluídas'}</div>`;
}

/* calendar */
let calRef = new Date(), calSel = null;
function renderCal() {
  if (!$('cal')) return;
  const y = calRef.getFullYear(), m = calRef.getMonth(), first = new Date(y, m, 1), startDow = first.getDay();
  const days = new Date(y, m + 1, 0).getDate(), prevDays = new Date(y, m, 0).getDate();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const evts = d => { const s = d.getTime(), e = s + 86400000, inD = v => { const tt = new Date(v).getTime(); return tt >= s && tt < e; }; return { reg: D.users.filter(u => inD(u.createdAt)).length, dep: D.payments.filter(p => p.status === 'paid' && inD(p.paidAt)).length, wd: D.withdrawals.filter(w => inD(w.createdAt)).length }; };
  let cells = '';
  const total = Math.ceil((startDow + days) / 7) * 7;
  for (let i = 0; i < total; i++) {
    const dn = i - startDow + 1; let d, out = false;
    if (dn < 1) { d = new Date(y, m - 1, prevDays + dn); out = true; } else if (dn > days) { d = new Date(y, m + 1, dn - days); out = true; } else d = new Date(y, m, dn);
    const e = evts(d), has = e.reg + e.dep + e.wd > 0, isToday = d.getTime() === today.getTime();
    cells += `<button class="${out ? 'out' : ''} ${isToday ? 'today' : ''} ${calSel && d.getTime() === calSel.getTime() && !isToday ? 'sel' : ''}" onclick="calSel=new Date(${d.getTime()}); renderCal()">${d.getDate()}${has && !isToday ? '<i></i>' : ''}</button>`;
  }
  const sel = calSel || today, se = evts(sel);
  $('cal').innerHTML = `<div class="cal-h"><button class="ib" onclick="calRef=new Date(${y}, ${m - 1}, 1); renderCal()">${ico('i-chev-l')}</button><b>${first.toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' }).replace(/^./, c => c.toUpperCase())}</b><button class="ib" onclick="calRef=new Date(${y}, ${m + 1}, 1); renderCal()">${ico('i-chev')}</button></div>
    <div class="cal">${['Do', 'Se', 'Te', 'Qu', 'Qu', 'Se', 'Sá'].map(x => `<div class="dw">${x}</div>`).join('')}${cells}</div>
    <div class="cal-note"><span>${sel.toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' })}:</span><span>${se.reg} registos</span><span>${se.dep} depósitos</span><span>${se.wd} levantamentos</span></div>`;
}

/* ================= AI ASSISTANT ================= */
let aiMsgs = [], aiBusy = false, aiStatus = null;
const orb = (cls = '') => `<div class="orb ${cls}"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" fill="none" stroke="#1F1F23" stroke-width="3"/><circle cx="32" cy="32" r="26" fill="none" stroke="url(#orbg)" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="120 60"/></svg></div>`;
function vAssistant() {
  const sugs = ['Resumo dos últimos 7 dias', 'Gráfico de registos por dia', 'Quanto entrou em depósitos esta semana?', 'Quais os mercados mais negociados?', 'Quantas verificações estão por rever?'];
  const off = aiStatus && !aiStatus.enabled;
  return `<div class="ai" style="height:calc(100dvh - var(--top))">
    <div class="ai-top"><span class="ai-title">${emo('spark', 18)}Assistente</span>
      <button class="ib" onclick="aiMsgs=[]; render()" title="Nova conversa">${ico('i-new')}</button></div>
    <div class="ai-body" id="aiBody">
      ${aiMsgs.length ? `<div class="msgs">${aiMsgs.map(mm => mm.role === 'user' ? `<div class="m-user">${esc(mm.content)}</div>` : `<div class="m-ai"><span class="ai-av">${emo('spark', 18)}</span><div class="txt">${md(mm.content)}</div></div>`).join('')}${aiBusy ? `<div class="m-ai"><span class="ai-av busy">${emo('spark', 18)}</span><div class="txt dim">A analisar os dados…</div></div>` : ''}</div>`
        : `<div class="ai-hello2">
            <div class="ai-head"><div class="ai-orb2"><span>${emo('spark', 30)}</span></div>
              <div><h2>${(() => { const h = new Date().getHours(); return h < 6 ? 'Boa noite' : h < 13 ? 'Bom dia' : h < 20 ? 'Boa tarde' : 'Boa noite'; })()}, ${esc(ME.name.split(' ')[0])}</h2><p class="ai-sub">O que queres ver hoje?</p></div></div>
            ${(() => { const d0 = new Date(); d0.setHours(0, 0, 0, 0); const dep = D.payments.filter(p => p.status === 'paid' && new Date(p.paidAt) >= d0).reduce((a, p) => a + (p.creditedUsd || 0), 0); const vol = D.trades.filter(t => t.accountType === 'real' && !t.refunded && Date.now() - new Date(t.closedAt) < 864e5).reduce((a, t) => a + t.amount, 0); const todo = D.users.filter(u => kst(u) === 'pending').length + D.withdrawals.filter(w => w.status === 'pending').length;
              return `<div class="ai-snap"><div><span>${emo('cash', 16)}Entrou hoje</span><b>${usd(dep)}</b></div><div><span>${emo('chart', 16)}Volume 24h</span><b>${usd(vol, 0)}</b></div><div class="${todo ? 'warn' : ''}"><span>${emo('hourglass', 16)}Por tratar</span><b>${todo}</b></div></div>`; })()}
            ${off ? '' : `<div class="sugs">${sugs.map(s => `<button onclick="askAI('${esc(s)}')">${esc(s)}</button>`).join('')}</div>`}
            <div class="ai-sec">Relatórios</div>
            <div class="qgrid">${QUICK.slice(0, 4).map((q, k) => `<button class="qcard" style="--i:${k}" onclick="QUICK[${k}][2]()"><span class="tpl-ic pt-${q[4]}">${emo(q[0], 22)}</span><div><b>${q[1]}</b><span>${q[3]}</span></div><i class="qgo">${ico('i-chev')}</i></button>`).join('')}</div>
            <div class="ai-sec">Ações rápidas</div>
            <div class="qgrid">${QUICK.slice(4).map((q, k) => `<button class="qcard" style="--i:${k + 4}" onclick="QUICK[${k + 4}][2]()"><span class="tpl-ic pt-${q[4]}">${emo(q[0], 22)}</span><div><b>${q[1]}</b><span>${q[3]}</span></div><i class="qgo">${ico('i-chev')}</i></button>`).join('')}</div>
          </div>`}
    </div>
    ${aiMsgs.length ? `<div class="quick">${QUICK.map((q, i) => `<button onclick="QUICK[${i}][2]()">${emo(q[0], 16)}${q[1]}</button>`).join('')}</div>` : ''}
    <form class="ai-in" onsubmit="event.preventDefault(); askAI()">
      <textarea id="aiIn" rows="1" placeholder="Pergunte qualquer coisa…" oninput="this.style.height='auto'; this.style.height=this.scrollHeight+'px'" onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault(); askAI()}"></textarea>
      <button class="send" type="submit" ${aiBusy ? 'disabled' : ''} aria-label="Enviar">${ico('i-send')}</button>
    </form>

  </div>`;
}
async function afterAssistant() {
  const b = $('aiBody'); if (b) b.scrollTop = aiMsgs.length ? b.scrollHeight : 0;
  if (!aiStatus) { try { aiStatus = await (await api('/api/admin/assistant/status')).json(); } catch (_) { aiStatus = { enabled: false }; } if (view === 'assistant') render(); }
}
async function askAI(q) {
  const text = (q || ($('aiIn') && $('aiIn').value) || '').trim();
  if (!text || aiBusy) return;
  if (aiStatus && !aiStatus.enabled) return toast('Use os relatórios e atalhos acima', 'bad');
  aiMsgs.push({ role: 'user', content: text }); aiBusy = true; render();
  try {
    const r = await api('/api/admin/assistant', { method: 'POST', body: { messages: aiMsgs } });
    aiMsgs.push({ role: 'assistant', content: (await r.json()).reply || '' });
  } catch (e) {
    aiMsgs.push({ role: 'assistant', content: 'Não consegui responder agora. Tente novamente dentro de momentos.' });
  }
  aiBusy = false; if (view === 'assistant') render();
}
function md(src) {
  const charts = [];
  src = String(src).replace(/```chart\s*([\s\S]*?)```/g, (_, j) => { try { charts.push(JSON.parse(j)); return `@@CHART${charts.length - 1}@@`; } catch (_) { return ''; } });
  const h = esc(src).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
  const out = []; let list = null;
  for (const l of h.split('\n')) {
    const ul = /^\s*[-*•]\s+(.*)/.exec(l), ol = /^\s*\d+[.)]\s+(.*)/.exec(l);
    if (ul || ol) { const tag = ul ? 'ul' : 'ol'; if (list !== tag) { if (list) out.push(`</${list}>`); out.push(`<${tag}>`); list = tag; } out.push(`<li>${(ul || ol)[1]}</li>`); continue; }
    if (list) { out.push(`</${list}>`); list = null; }
    if (/^#{1,4}\s/.test(l)) out.push(`<p><b>${l.replace(/^#{1,4}\s/, '')}</b></p>`);
    else if (l.trim()) out.push(`<p>${l}</p>`);
  }
  if (list) out.push(`</${list}>`);
  return out.join('').replace(/<p>@@CHART(\d+)@@<\/p>|@@CHART(\d+)@@/g, (_, a, b) => {
    const c = charts[Number(a != null ? a : b)]; if (!c || !Array.isArray(c.values)) return '';
    const col = /^#[0-9a-f]{3,8}$/i.test(c.color || '') ? c.color : '#00E676';
    const labels = (c.labels || []).map(String), vals = c.values.map(Number);
    return `<div class="ai-chart"><b>${esc(c.title || '')}</b>${c.type === 'line' ? line(labels, vals, col, 200) : bars(labels, vals, col, 200)}</div>`;
  });
}

/* ================= USERS ================= */
let uf = { user: '', email: '', phone: '', first: '', last: '', from: '', to: '' };
function vUsers() {
  const s = sub.users || 'all';
  const total = D.users.length, blocked = D.users.filter(u => u.blocked).length, verified = D.users.filter(u => kst(u) === 'approved').length;
  const stat = (icon, label, v, note) => `<div class="stat"><div class="st"><span class="si">${ico(icon)}</span>${label}<span class="dots">${ico('i-dots')}</span></div><b>${v}</b><small>${note}</small></div>`;
  const f = (k, label, ph, type) => `<div><label>${label}</label><input class="inp" ${type === 'date' ? 'type="date"' : ''} data-f="${k}" placeholder="${ph}" value="${esc(uf[k])}"></div>`;
  return `<div class="page">
  ${crumbs('Painel', 'Utilizadores', s === 'blocked' ? 'Bloqueados' : 'Todos')}
  <div class="ph"><div><h1>${s === 'blocked' ? 'Utilizadores bloqueados' : 'Todos os utilizadores'}</h1><p>Gerir utilizadores e contas da plataforma</p></div>
    <div class="acts">${can() ? `<button class="btn btn-w" onclick="openCreate()">${ico('i-plus')}Criar utilizador</button>` : ''}</div></div>
  <div class="stats">
    ${stat('i-users', 'Total de utilizadores', total, `+${D.users.filter(u => Date.now() - new Date(u.createdAt) < 7 * 86400000).length} esta semana`)}
    ${stat('i-user-x', 'Bloqueados', blocked, 'Sem acesso')}
    ${stat('i-user', 'Não verificados', total - verified, 'Sem KYC aprovado')}
    ${stat('i-user-check', 'Verificados', verified, `${pct(verified, total)}% do total`)}
  </div>
  <form class="filters" onsubmit="event.preventDefault(); readFilters(); applyUserFilters()">
    <div class="fgrid">
      ${f('user', 'Utilizador', 'Filtrar por utilizador')}${f('email', 'Email', 'Filtrar por email')}${f('phone', 'Telefone', 'Filtrar por telefone')}${f('first', 'Nome', 'Filtrar por nome')}
      ${f('last', 'Apelido', 'Filtrar por apelido')}${f('from', 'Desde', 'AAAA-MM-DD', 'date')}${f('to', 'Até', 'AAAA-MM-DD', 'date')}
      <div class="f-acts"><button class="btn btn-w" type="submit">${ico('i-filter')}Filtrar</button><button class="btn btn-gh" type="button" onclick="uf={user:'',email:'',phone:'',first:'',last:'',from:'',to:''}; render()">${ico('i-refresh')}Limpar</button></div>
    </div>
  </form>
  <div class="tbl"><table><thead><tr><th>Nome</th><th>Email</th><th>Telefone</th><th>Estado</th><th>Origem</th><th>Saldo real</th><th>Registo</th><th style="text-align:right">Ações</th></tr></thead><tbody id="uBody"></tbody></table></div>
  </div>`;
}
function readFilters() { document.querySelectorAll('[data-f]').forEach(el => uf[el.dataset.f] = el.value.trim()); }
function applyUserFilters() {
  const s = sub.users || 'all', has = (v, q) => !q || String(v || '').toLowerCase().includes(q.toLowerCase());
  const list = D.users.filter(u => {
    if (s === 'blocked' && !u.blocked) return false;
    const p = (u.kyc && u.kyc.personal) || {}, parts = (u.name || '').split(' ');
    if (!has(u.username, uf.user) || !has(u.email, uf.email) || !has(p.phone, uf.phone)) return false;
    if (!has(p.firstName || parts[0], uf.first) || !has(p.lastName || parts.slice(1).join(' '), uf.last)) return false;
    if (uf.from && new Date(u.createdAt) < new Date(uf.from)) return false;
    if (uf.to && new Date(u.createdAt) > new Date(uf.to + 'T23:59:59')) return false;
    return true;
  }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  $('uBody').innerHTML = list.length ? list.map(u => `<tr>
    <td>${uCell(u)}</td><td class="muted">${esc(u.email)}</td><td class="muted">${esc((u.kyc && u.kyc.personal && u.kyc.personal.phone) || '—')}</td>
    <td>${u.blocked ? '<span class="pill r">Bloqueado</span>' : kycPill(u)}${u.pro && u.pro.active ? ` <span class="pill b" title="${u.pro.comp ? 'Oferecido' : 'Subscrição'}">Pro${u.pro.comp ? ' ★' : ''}</span>` : ''}</td>
    <td><span class="pill n">${esc(acqSource(u))}</span>${u.promoCode && u.promoCode !== 'MAX100' ? ` <span class="mono dim" style="font-size:11.5px">${esc(u.promoCode)}</span>` : ''}</td>
    <td class="mono">${usd(u.wallets.real)}</td><td class="muted">${dday(u.createdAt)}</td>
    <td><div class="ra"><button class="btn btn-gh" onclick="openUser('${u.id}')">${ico('i-eye')}Ver</button><button class="ib" onclick="rowMenu(event, '${u.id}')">${ico('i-dots-v')}</button></div></td></tr>`).join('')
    : `<tr><td colspan="8"><div class="empty">Nenhum utilizador encontrado</div></td></tr>`;
}
function rowMenu(e, id) {
  e.stopPropagation(); closeMenus();
  const u = userById(id), m = document.createElement('div');
  m.className = 'menu'; m.dataset.float = '1';
  m.style.cssText = `position:fixed;top:${Math.min(e.clientY + 8, window.innerHeight - 190)}px;left:${Math.max(10, e.clientX - 200)}px;right:auto`;
  m.innerHTML = `<button class="mi" onclick="openUser('${id}')">${ico('i-eye')}Ver detalhes</button>
    ${u.kyc && !u.kyc.manual ? `<button class="mi" onclick="openKyc('${id}')">${ico('i-shield')}Ver verificação</button>` : ''}
    ${can() && (!u.kyc || u.kyc.status !== 'approved') ? `<button class="mi" onclick="manualKyc('${id}','approve')">${ico('i-check')}Verificar manualmente</button>` : ''}
    <button class="mi" data-v="${esc(u.email)}" onclick="copyTxt(this.dataset.v)">${ico('i-copy')}Copiar email</button>
    ${can() && !(u.pro && u.pro.active && !u.pro.comp) ? `<button class="mi" onclick="setProComp('${id}', ${!(u.pro && u.pro.comp)})">${ico('i-check')}${u.pro && u.pro.comp ? 'Retirar Max Pro' : 'Dar Max Pro'}</button>` : ''}${can() ? `<hr>
    <button class="mi" style="color:${u.blocked ? 'var(--green)' : '#FB7185'}" onclick="toggleBlock('${id}', ${!u.blocked})">${ico(u.blocked ? 'i-check' : 'i-ban')}${u.blocked ? 'Desbloquear' : 'Bloquear conta'}</button>` : ''}`;
  document.body.appendChild(m);
}
function openModal(html) { $('modal').innerHTML = html; $('modalBg').classList.add('on'); }
function closeModal() { $('modalBg').classList.remove('on'); }
function openCreate() {
  openModal(`<h3>Criar utilizador</h3><p>A conta fica logo ativa com esta palavra-passe. Envie-a ao cliente por um canal seguro.</p>
    <form onsubmit="createUser(event)"><label>Nome completo</label><input class="inp" id="cuName" required>
    <label>Email</label><input class="inp" id="cuEmail" type="email" required>
    <label>Palavra-passe</label><input class="inp" id="cuPass" type="text" minlength="6" required value="${Math.random().toString(36).slice(2, 8)}${Math.floor(Math.random() * 90 + 10)}">
    <div class="acts"><button class="btn btn-gh" type="button" onclick="closeModal()">Cancelar</button><button class="btn btn-w" type="submit">${ico('i-plus')}Criar</button></div></form>`);
  setTimeout(() => $('cuName').focus(), 50);
}
async function createUser(e) {
  e.preventDefault();
  try { await api('/api/admin/users', { method: 'POST', body: { name: $('cuName').value, email: $('cuEmail').value, password: $('cuPass').value } }); closeModal(); toast('Utilizador criado'); await refresh(); } catch (err) { toast(err.message, 'bad'); }
}

/* ================= DRAWER ================= */
function openDrawer(t, html) { closeMenus(); closePalette(); $('drTitle').textContent = t; $('drBody').innerHTML = html; $('drawer').classList.add('on'); $('scrim').classList.add('on'); $('drBody').scrollTop = 0; }
function closeDrawer() { $('drawer').classList.remove('on'); if (!$('sidebar').classList.contains('on')) $('scrim').classList.remove('on'); }
function openUser(id) {
  const u = userById(id); if (!u) return;
  const trades = D.trades.filter(t => t.userId === id).slice(-12).reverse();
  const deps = D.payments.filter(p => p.userId === id).slice(-8).reverse();
  const wds = D.withdrawals.filter(w => w.userId === id).slice(-8).reverse();
  const pnl = D.trades.filter(t => t.userId === id && t.accountType === 'real').reduce((s, t) => s + (t.payoutReturn - t.amount), 0);
  openDrawer('Detalhes do utilizador', `
    <div class="u" style="margin-bottom:14px">${av(u, 52)}<div><b style="font-size:16px">${esc(u.name)}</b><span>@${esc(u.username || '')} · ${esc(u.email)}</span><div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">${kycPill(u)}${u.blocked ? '<span class="pill r">Bloqueado</span>' : '<span class="pill g">Ativo</span>'}${u.provider === 'google' ? '<span class="pill n">Google</span>' : ''}</div></div></div>
    <div class="kv"><div>ID</div><div class="mono" style="font-size:11.5px">${esc(u.id)}</div><div>Registo</div><div>${dt(u.createdAt)}</div><div>Último login</div><div>${dt(u.lastLoginAt)}</div><div>1.º depósito</div><div>${dt(u.firstDepositAt)}</div><div>Resultado real</div><div class="${pnl >= 0 ? 'up' : 'down'}">${usd(pnl)}</div></div>
    <div class="sec">Origem</div>
    <div class="kv">${(() => { const a = u.acq || {}; return `<div>Fonte</div><div>${esc(acqSource(u))}</div><div>Campanha</div><div>${esc(a.campaign || '—')}</div><div>Código</div><div class="mono">${esc(u.promoCode || '—')}</div><div>Afiliado</div><div>${u.referredBy ? '@' + esc((userById(u.referredBy) || {}).username || '?') : '—'}</div><div>Entrada</div><div class="mono" style="font-size:11px;word-break:break-all">${esc(a.landing || '—')}</div>`; })()}</div>
    <div class="sec">Saldos</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div><label class="dim" style="font-size:12px;display:block;margin-bottom:5px">Conta real (USD)</label><input class="inp" id="edReal" inputmode="decimal" value="${u.wallets.real}"></div><div><label class="dim" style="font-size:12px;display:block;margin-bottom:5px">Conta demo (USD)</label><input class="inp" id="edDemo" inputmode="decimal" value="${u.wallets.demo == null ? '' : u.wallets.demo}" placeholder="Não criada"></div></div>
    ${can() ? `<button class="btn btn-w btn-full" onclick="saveBalances('${u.id}')">${ico('i-check')}Guardar saldos</button>` : ''}
    <div class="sec">Max Pro</div>
    <div class="kv"><div>Estado</div><div>${u.pro && u.pro.active ? `<span class="pill g">Ativo${u.pro.comp ? ' · oferta' : ''}</span>` : '<span class="pill n">Sem Max Pro</span>'}</div>${u.pro && u.pro.periodEnd && !u.pro.comp ? `<div>${u.pro.cancelAtPeriodEnd ? 'Termina' : 'Renova'}</div><div>${dt(new Date(u.pro.periodEnd * 1000).toISOString())}</div>` : ''}</div>
    ${can() ? `<button class="btn btn-gh btn-full" onclick="setProComp('${u.id}', ${!(u.pro && u.pro.comp)})">${ico('i-check')}${u.pro && u.pro.comp ? 'Retirar Max Pro oferecido' : 'Oferecer Max Pro (grátis)'}</button>` : ''}
    <div class="sec">Afiliado · bancas bónus</div>
    ${(() => {
      const refs = D.users.filter(x => x.referredBy === u.id), refIds = new Set(refs.map(x => x.id));
      const refDep = D.payments.filter(p => refIds.has(p.userId) && p.status === 'paid').reduce((s, p) => s + (p.creditedUsd || 0), 0);
      const sent = (D.transfers || []).filter(t => t.from === u.id), got = (D.transfers || []).filter(t => t.to === u.id);
      const by = u.referredBy ? userById(u.referredBy) : null;
      return `<div class="kv"><div>Orçamento para enviar</div><div><b>${usd(u.bonusAllowance || 0)}</b></div>
        <div>Bancas enviadas</div><div>${sent.length} · ${usd(sent.reduce((s, t) => s + t.amount, 0))}</div>
        <div>Clientes trazidos</div><div>${refs.length} · depositaram ${usd(refDep)}</div>
        <div>Bónus recebido</div><div>${usd(got.reduce((s, t) => s + t.amount, 0))} · bloqueado ${usd(u.bonusLocked || 0)}</div>
        <div>Levantável</div><div>${usd(u.withdrawable || 0)}</div>
        <div>Trazido por</div><div>${by ? '@' + esc(by.username) : '—'}</div></div>
        ${can() ? `<div style="display:flex;gap:8px;margin-top:8px"><input class="inp" id="edAllow" inputmode="decimal" placeholder="Orçamento (USD)" value="${u.bonusAllowance || 0}" style="flex:1"><button class="btn btn-w" onclick="saveAllowance('${u.id}')">${ico('i-check')}Guardar</button></div>
        <div class="dim" style="font-size:12px;margin-top:6px">Com orçamento acima de 0, esta pessoa vira influenciador: pode enviar bancas bónus a outros utilizadores a partir do perfil deles. O bónus não pode ser levantado.</div>` : ''}`;
    })()}
    <div class="sec">Verificação</div>
    ${u.kyc && u.kyc.manual ? `<div class="kv"><div>Estado</div><div>${kycPill(u)}</div><div>Tipo</div><div>Aprovação manual (sem documentos)</div><div>Aprovado por</div><div>${esc(u.kyc.reviewedBy || '—')} · ${dt(u.kyc.reviewedAt)}</div></div>${can() ? `<button class="btn btn-gh btn-full" onclick="manualKyc('${u.id}','remove')">${ico('i-x')}Remover verificação manual</button>` : ''}`
      : u.kyc ? `<div class="kv"><div>Estado</div><div>${kycPill(u)}</div><div>Nome legal</div><div>${esc(u.kyc.personal.firstName)} ${esc(u.kyc.personal.lastName)}</div><div>Idade</div><div>${esc(u.kyc.personal.age)} anos</div></div><button class="btn btn-o btn-full" onclick="openKyc('${u.id}')">${ico('i-shield')}Abrir verificação</button>` : '<div class="dim">Ainda não submeteu verificação.</div>'}
    ${can() && (!u.kyc || u.kyc.status !== 'approved') ? `<button class="btn btn-g btn-full" onclick="manualKyc('${u.id}','approve')">${ico('i-check')}Verificar manualmente</button>` : ''}
    <div class="sec">Depósitos</div>${deps.length ? deps.map(p => `<div class="feed-i"><div class="ft"><b>${cur(p.amount, p.currency)}</b><span>${dt(p.createdAt)}</span></div>${stPill(p.status)}</div>`).join('') : '<div class="dim">Sem depósitos.</div>'}
    <div class="sec">Levantamentos</div>${wds.length ? wds.map(w => `<div class="feed-i"><div class="ft"><b>${usd(w.amount)} · ${esc(w.method)}</b><span class="mono">${esc(w.destination)}</span></div>${stPill(w.status)}</div>`).join('') : '<div class="dim">Sem levantamentos.</div>'}
    <div class="sec">Últimas operações</div>${trades.length ? trades.map(t => `<div class="feed-i"><div class="ft"><b>${esc(t.symbol)} · ${t.direction === 'CALL' ? 'Subir' : 'Descer'} · ${usd(t.amount)}</b><span>${dt(t.closedAt)} · ${t.accountType === 'real' ? 'Real' : 'Demo'}</span></div><span class="fv ${t.result === 'WIN' ? 'up' : t.result === 'LOSS' ? 'down' : ''}">${usd(t.payoutReturn - t.amount)}</span></div>`).join('') : '<div class="dim">Sem operações.</div>'}
    ${can() ? `<div class="sec">Password</div><button class="btn btn-gh btn-full" onclick="resetLink('${u.id}')">${ico('i-key')}Link para nova password</button>` : ''}
    ${can() ? `<div class="sec">Acesso</div>
    <button class="btn ${u.blocked ? 'btn-g' : 'btn-r'} btn-full" onclick="toggleBlock('${u.id}', ${!u.blocked})">${ico(u.blocked ? 'i-check' : 'i-ban')}${u.blocked ? 'Desbloquear conta' : 'Bloquear conta'}</button>` : ''}`);
  if (!can()) document.querySelectorAll('#edReal,#edDemo').forEach(i => i.disabled = true);
}
async function setProComp(id, comp) {
  closeMenus();
  if (!confirm(comp ? 'Oferecer Max Pro a esta conta? Fica com o selo sem pagar.' : 'Retirar o Max Pro oferecido?')) return;
  try { await api(`/api/admin/user/${id}/pro`, { method: 'POST', body: { comp } }); toast(comp ? 'Max Pro oferecido' : 'Max Pro retirado'); await refresh(); openUser(id); } catch (e) { toast(e.message, 'bad'); }
}
async function saveAllowance(id) {
  const v = parseFloat(($('edAllow').value || '0').replace(',', '.'));
  try { if (!(v >= 0)) throw new Error('Valor inválido'); await api(`/api/admin/user/${id}/allowance`, { method: 'POST', body: { amount: v } }); toast('Orçamento guardado'); await refresh(); openUser(id); }
  catch (e) { toast(e.message, 'bad'); }
}
async function manualKyc(id, action) {
  closeMenus();
  const u = userById(id);
  const msg = action === 'remove' ? 'Remover a verificação manual desta conta? Os levantamentos voltam a ficar bloqueados.'
    : `Verificar ${u ? u.email : 'esta conta'} sem documentos?\n\nOs levantamentos ficam desbloqueados. Fica registado no histórico com o seu nome. Use apenas em contas de teste ou de clientes que verificou por outra via.`;
  if (!confirm(msg)) return;
  try { await api(`/api/admin/kyc/${id}/manual`, { method: 'POST', body: { action } }); toast(action === 'remove' ? 'Verificação removida' : 'Conta verificada'); await refresh(); if ($('drawer').classList.contains('on')) openUser(id); }
  catch (e) { toast(e.message, 'bad'); }
}
async function saveBalances(id) {
  const real = parseFloat($('edReal').value.replace(',', '.')), demoRaw = $('edDemo').value.trim();
  try {
    if (!(real >= 0)) throw new Error('Saldo real inválido');
    await api('/api/admin/user-balance', { method: 'POST', body: { userId: id, walletType: 'real', amount: real } });
    if (demoRaw !== '') await api('/api/admin/user-balance', { method: 'POST', body: { userId: id, walletType: 'demo', amount: parseFloat(demoRaw.replace(',', '.')) } });
    toast('Saldos atualizados'); await refresh(); openUser(id);
  } catch (e) { toast(e.message, 'bad'); }
}
async function toggleBlock(id, blocked) {
  closeMenus();
  if (!confirm(blocked ? 'Bloquear esta conta? O utilizador perde o acesso de imediato.' : 'Desbloquear esta conta?')) return;
  try { await api(`/api/admin/user/${id}/block`, { method: 'POST', body: { blocked } }); toast(blocked ? 'Conta bloqueada' : 'Conta desbloqueada'); await refresh(); if ($('drawer').classList.contains('on')) openUser(id); } catch (e) { toast(e.message, 'bad'); }
}

/* ================= KYC ================= */
function kycFlags(u) {
  const p = u.kyc.personal || {}, d = u.kyc.document || {}, f = [];
  if (p.age < 18) f.push(['r', 'Menor de 18 anos']);
  if (d.expiry && new Date(d.expiry) < new Date()) f.push(['r', 'Documento expirado']);
  const legal = `${p.firstName || ''} ${p.lastName || ''}`.toLowerCase().trim(), acc = String(u.name || '').toLowerCase();
  if (legal && acc && !legal.split(/\s+/).filter(x => x.length > 2).some(x => acc.includes(x))) f.push(['a', 'Nome legal diferente do nome da conta']);
  if (d.number && D.users.some(x => x.id !== u.id && x.kyc && x.kyc.document && String(x.kyc.document.number).replace(/\s/g, '').toUpperCase() === String(d.number).replace(/\s/g, '').toUpperCase())) f.push(['r', 'Documento já usado noutra conta']);
  if (legal && D.users.some(x => x.id !== u.id && x.kyc && x.kyc.personal && `${x.kyc.personal.firstName} ${x.kyc.personal.lastName}`.toLowerCase().trim() === legal && x.kyc.personal.dob === p.dob)) f.push(['r', 'Mesma pessoa noutra conta']);
  if (u.kyc.flagged) f.push(['a', 'Sinalizado pela equipa']);
  return f;
}
let kycQ = '';
function vKyc() {
  const tab = sub.kyc || 'pending', all = D.users.filter(u => u.kyc && !u.kyc.manual).sort((a, b) => new Date(b.kyc.submittedAt) - new Date(a.kyc.submittedAt));
  const q = kycQ.trim().toLowerCase();
  const list = (tab === 'all' ? all : tab === 'flagged' ? all.filter(u => kycFlags(u).length) : all.filter(u => u.kyc.status === tab)).filter(u => !q || `${u.name} ${u.email} ${u.username} ${(u.kyc.personal || {}).firstName} ${(u.kyc.personal || {}).lastName} ${(u.kyc.document || {}).number}`.toLowerCase().includes(q)), n = s => all.filter(u => u.kyc.status === s).length;
  return `<div class="page">${crumbs('Painel', 'Verificações')}
  <div class="ph"><div><h1>Verificações de identidade</h1><p>Rever documentos, confirmar maioridade e libertar levantamentos</p></div></div>
  <div class="stats">${statCard('i-clock', 'Em análise', n('pending'), 'À espera de decisão')}${statCard('i-check', 'Aprovadas', n('approved'), 'Podem levantar')}${statCard('i-x', 'Rejeitadas', n('rejected'), 'Podem reenviar')}${statCard('i-ban', 'Com alertas', all.filter(u => kycFlags(u).length).length, 'Rever com atenção')}</div>
  <div class="tabs">${[['pending', 'Em análise'], ['flagged', 'Com alertas'], ['approved', 'Aprovadas'], ['rejected', 'Rejeitadas'], ['all', 'Todas']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" onclick="go('kyc','${k}')">${l}<span class="n">${k === 'all' ? all.length : k === 'flagged' ? all.filter(u => kycFlags(u).length).length : n(k)}</span></button>`).join('')}</div>
  <div class="fbar"><div class="fsearch">${ico('i-search')}<input class="inp" placeholder="Procurar nome, email ou n.º de documento…" value="${esc(kycQ)}" oninput="kycQ=this.value; clearTimeout(window._kq); window._kq=setTimeout(()=>{render(); const i=document.querySelector('.fsearch input'); i.focus(); i.setSelectionRange(i.value.length,i.value.length);},300)"></div></div>
  <div class="tbl"><table><thead><tr><th>Utilizador</th><th>Nome legal</th><th>Idade</th><th>Documento</th><th>Residência</th><th>Submetido</th><th>Estado</th><th style="text-align:right">Ações</th></tr></thead><tbody>
  ${list.length ? list.map(u => { const p = u.kyc.personal, d = u.kyc.document; return `<tr><td>${uCell(u)}</td><td>${esc(p.firstName)} ${esc(p.lastName)}</td><td class="${p.age < 18 ? 'down' : ''}">${esc(p.age)}</td><td>${DOC[d.type] || esc(d.type)}<br><span class="dim mono" style="font-size:11px">${esc(d.number)}</span></td><td class="muted">${esc(region(p.country))}</td><td class="muted">${dt(u.kyc.submittedAt)}</td><td>${kycPill(u)}${(() => { const f = kycFlags(u); return f.length ? ` <span class="pill ${f.some(x => x[0] === 'r') ? 'r' : 'a'}" title="${esc(f.map(x => x[1]).join(' · '))}">${emo('warn', 12)} ${f.length}</span>` : ''; })()}</td><td><div class="ra"><button class="btn btn-gh" onclick="openKyc('${u.id}')">${ico('i-eye')}Rever</button></div></td></tr>`; }).join('') : `<tr><td colspan="8"><div class="empty">Nada por aqui</div></td></tr>`}
  </tbody></table></div></div>`;
}
async function loadDoc(uid, w) { const k = uid + '/' + w; if (imgCache[k]) return imgCache[k]; const r = await api(`/api/admin/kyc/${uid}/file/${w}`); return imgCache[k] = URL.createObjectURL(await r.blob()); }
function openKyc(id) {
  const u = userById(id); if (!u || !u.kyc) return;
  const p = u.kyc.personal, d = u.kyc.document, pend = u.kyc.status === 'pending', expired = new Date(d.expiry) < new Date();
  const files = ['front', 'back', 'selfie'].filter(w => d.type !== 'passport' || w !== 'back'), names = { front: 'Frente', back: 'Verso', selfie: 'Selfie' };
  openDrawer('Verificação de identidade', `
    <div class="u" style="margin-bottom:12px">${av(u, 40)}<div><b>${esc(u.name)}</b><span>${esc(u.email)}</span></div><div style="margin-left:auto">${kycPill(u)}</div></div>
    ${p.age < 18 ? '<span class="pill r" style="margin-bottom:8px">Menor de 18 anos</span> ' : ''}${expired ? '<span class="pill r">Documento expirado</span>' : ''}
    <div class="sec">Documentos</div><div class="docs">${files.map(w => `<div class="doc" id="doc-${w}" onclick="zoomDoc('${w}')"><span>${names[w]}</span>A carregar…</div>`).join('')}</div>
    <div class="sec">Dados pessoais</div>
    <div class="kv"><div>Nome</div><div>${esc(p.firstName)} ${esc(p.lastName)}</div><div>Nascimento</div><div>${esc(p.dob)} · <b class="${p.age >= 18 ? 'up' : 'down'}">${esc(p.age)} anos</b></div><div>Nacionalidade</div><div>${esc(region(p.nationality))}</div><div>Residência</div><div>${esc(region(p.country))}</div><div>Morada</div><div>${esc(p.address)}, ${esc(p.postalCode)} ${esc(p.city)}</div><div>Telefone</div><div>${esc(p.phone || '—')}</div></div>
    <div class="sec">Documento</div>
    <div class="kv"><div>Tipo</div><div>${DOC[d.type] || esc(d.type)}</div><div>Número</div><div class="mono">${esc(d.number)}</div><div>Validade</div><div class="${expired ? 'down' : ''}">${esc(d.expiry)}</div><div>País emissor</div><div>${esc(region(d.issuingCountry))}</div><div>Submetido</div><div>${dt(u.kyc.submittedAt)}</div>${u.kyc.reviewedAt ? `<div>Revisto</div><div>${dt(u.kyc.reviewedAt)}${u.kyc.reviewedBy ? ' · ' + esc(u.kyc.reviewedBy) : ''}</div>` : ''}${u.kyc.rejectionReason ? `<div>Motivo</div><div class="down">${esc(u.kyc.rejectionReason)}</div>` : ''}</div>
    <div class="sec">Verificações automáticas</div>
    <div class="chk">${(() => { const f = kycFlags(u); return f.length ? f.map(([c, l]) => `<div class="bad">${emo('warn', 16)}<span>${esc(l)}</span></div>`).join('') : `<div class="ok">${emo('check', 16)}<span>Sem alertas: maior de idade, documento válido e único</span></div>`; })()}</div>
    ${u.kyc.status !== 'pending' ? `<div class="kv" style="margin-top:10px"><div>Decidido</div><div>${dt(u.kyc.reviewedAt)}${u.kyc.reviewedBy ? ' · @' + esc(u.kyc.reviewedBy) : ''}</div>${u.kyc.rejectionReason ? `<div>Motivo</div><div>${esc(u.kyc.rejectionReason)}</div>` : ''}</div>` : ''}
    <div class="sec">Notas internas</div>
    <div>${(u.kyc.notes || []).map(n => `<div class="note"><b>${esc(n.by)}</b><span>${dt(n.at)}</span><p>${esc(n.text)}</p></div>`).join('') || '<div class="dim" style="font-size:12.5px">Sem notas. Só a equipa vê isto.</div>'}</div>
    <form class="task-in" style="margin-top:8px" onsubmit="addKycNote(event, '${u.id}')"><input class="inp" id="kycNoteIn" maxlength="400" placeholder="Escrever nota para a equipa…"><button class="btn" type="submit">${ico('i-plus')}</button></form>
    ${pend ? `<div class="sec">Decisão</div>
      <div class="chips">${['A fotografia do documento está desfocada', 'O documento está expirado', 'A selfie não corresponde ao documento', 'Faltam fotografias (frente, verso ou selfie)', 'Os dados não coincidem com o documento', 'Tem de ter 18 anos ou mais'].map(x => `<button type="button" onclick="$('rejReason').value=this.textContent">${x}</button>`).join('')}</div>
      <input class="inp" id="rejReason" style="margin-top:8px" placeholder="Motivo da rejeição (o cliente vê esta mensagem)">
      <label class="chk-l" style="margin-top:10px"><input type="checkbox" id="kycMail" checked>Enviar email ao cliente com o resultado <a href="/api/email-preview-kyc/approved?lang=${esc(u.lang || 'pt')}" target="_blank">ver aprovado</a> · <a href="#" onclick="event.preventDefault(); window.open('/api/email-preview-kyc/rejected?lang=${esc(u.lang || 'pt')}&reason=' + encodeURIComponent($('rejReason').value || 'Motivo indicado pela equipa'))">ver rejeitado</a></label>
      <div class="dr-acts two"><button class="btn btn-r" onclick="decideKyc('${u.id}','rejected')">${ico('i-x')}Rejeitar</button><button class="btn btn-g" onclick="decideKyc('${u.id}','approved')">${ico('i-check')}Aprovar</button></div>`
    : can() ? `<div class="sec">Moderação</div><div class="mod-acts">
      <button class="btn btn-o" onclick="kycAct('${u.id}','reopen')">${ico('i-refresh')}Voltar a analisar</button>
      <button class="btn btn-o" onclick="kycAct('${u.id}','flag', ${!u.kyc.flagged})">${ico('i-ban')}${u.kyc.flagged ? 'Tirar sinal' : 'Sinalizar'}</button>
      <button class="btn ${u.blocked ? 'btn-o' : 'btn-r'}" onclick="kycAct('${u.id}','block', ${!u.blocked})">${ico('i-lock')}${u.blocked ? 'Desbloquear conta' : 'Bloquear conta'}</button>
      <button class="btn btn-gh" onclick="openUser('${u.id}')">${ico('i-user')}Ver cliente</button></div>` : ''}`);
  files.forEach(async w => { try { const url = await loadDoc(u.id, w), el = $('doc-' + w); if (el) { el.innerHTML = `<span>${names[w]}</span><img src="${url}" alt="">`; el.dataset.url = url; } } catch (_) { const el = $('doc-' + w); if (el) el.innerHTML = `<span>${names[w]}</span>Indisponível`; } });
}
function zoomDoc(w) { const el = $('doc-' + w), url = el && el.dataset.url; if (!url) return; const lb = document.createElement('div'); lb.className = 'lightbox'; lb.innerHTML = `<img src="${url}" alt="">`; lb.onclick = () => lb.remove(); document.body.appendChild(lb); }
async function decideKyc(id, status) {
  const reason = $('rejReason') ? $('rejReason').value.trim() : '';
  if (status === 'rejected' && !reason) { $('rejReason').focus(); return toast('Indique o motivo da rejeição', 'bad'); }
  const email = $('kycMail') ? $('kycMail').checked : true;
  try { const r = await (await api(`/api/admin/kyc/${id}`, { method: 'POST', body: { status, reason, email } })).json(); toast((status === 'approved' ? 'Verificação aprovada' : 'Verificação rejeitada') + (r.mailed ? ' · email enviado' : '')); closeDrawer(); await refresh(); } catch (e) { toast(e.message, 'bad'); }
}
async function addKycNote(e, id) {
  e.preventDefault(); const v = $('kycNoteIn').value.trim(); if (!v) return;
  try { const r = await (await api(`/api/admin/kyc/${id}/note`, { method: 'POST', body: { text: v } })).json(); const u = userById(id); if (u) u.kyc.notes = r.notes; openKyc(id); toast('Nota guardada'); } catch (er) { toast(er.message, 'bad'); }
}
async function kycAct(id, act, on) {
  const u = userById(id); if (!u) return;
  if (act === 'block' && on && !confirm(`Bloquear a conta de ${u.name}? A pessoa deixa de conseguir entrar.`)) return;
  try {
    if (act === 'reopen') await api(`/api/admin/kyc/${id}/reopen`, { method: 'POST' });
    if (act === 'flag') await api(`/api/admin/kyc/${id}/flag`, { method: 'POST', body: { flagged: on } });
    if (act === 'block') await api(`/api/admin/user/${id}/block`, { method: 'POST', body: { blocked: on } });
    toast({ reopen: 'Voltou para análise', flag: on ? 'Sinalizado' : 'Sinal retirado', block: on ? 'Conta bloqueada' : 'Conta desbloqueada' }[act]);
    await refresh(); openKyc(id);
  } catch (e) { toast(e.message, 'bad'); }
}

/* ================= DEPOSITS ================= */
const STAT_EMO = { 'i-in': 'cash', 'i-cal': 'calendar', 'i-clock': 'hourglass', 'i-wallet': 'gift', 'i-out': 'wallet', 'i-check': 'check', 'i-x': 'cross', 'i-shield': 'shield', 'i-activity': 'bolt', 'i-candles': 'candles', 'i-scale': 'bank', 'i-gauge': 'target', 'i-trend': 'coin', 'i-ban': 'warn', 'i-users': 'users', 'i-user': 'users', 'i-user-x': 'userx' };
const statCard = (icon, label, v, note) => `<div class="stat"><div class="st"><span class="si">${emo(STAT_EMO[icon] || 'star', 22)}</span>${label}</div><b>${v}</b><small>${note}</small></div>`;
/* ================= DEPOSITS ================= */
const PROV = { stripe: 'Stripe', skrill: 'Skrill', sumup: 'SumUp', manual: 'Manual' };
const depProv = p => PROV[p.provider] || 'SumUp';
const depUsd = p => p.creditedUsd ? p.creditedUsd - (p.bonusUsd || 0) : (p.amount || 0) * (p.rate || 1);
function vDeposits() {
  const tab = sub.deposits || 'all';
  const vis = D.payments.filter(p => !p.hidden);
  const list = (tab === 'archived' ? D.payments.filter(p => p.hidden) : vis.filter(p => tab === 'all' || p.status === tab)).slice().reverse();
  const paid = D.payments.filter(p => p.status === 'paid');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const prov = D.provider ? (PROV[D.provider] || D.provider) : null;
  return `<div class="page">${crumbs('Painel', 'Finanças', 'Depósitos')}
  <div class="ph"><div><h1>Depósitos</h1><p>Pagamentos recebidos · ${prov ? `<span class="up">${esc(prov)} ligado</span>` : '<span class="down">nenhum fornecedor ligado</span>'}</p></div></div>
  <div class="stats">${statCard('i-in', 'Total creditado', usd(paid.reduce((s, p) => s + (p.creditedUsd || 0), 0)), `${paid.length} pagamentos`)}${statCard('i-cal', 'Hoje', usd(paid.filter(p => new Date(p.paidAt) >= today).reduce((s, p) => s + (p.creditedUsd || 0), 0)), 'Creditado hoje')}${statCard('i-clock', 'Pendentes', vis.filter(p => p.status === 'pending').length, 'Checkouts por concluir')}${statCard('i-wallet', 'Bónus atribuído', usd(paid.reduce((s, p) => s + (p.bonusUsd || 0), 0)), 'Total em bónus')}</div>
  <div class="tabs">${[['all', 'Todos'], ['paid', 'Pagos'], ['pending', 'Pendentes'], ['failed', 'Falhados'], ['expired', 'Expirados'], ['archived', 'Removidos']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" onclick="go('deposits','${k}')">${l}</button>`).join('')}</div>
  <div class="tbl"><table><thead><tr><th>Utilizador</th><th>Pago</th><th>Creditado</th><th>Bónus</th><th>Via</th><th>Estado</th><th>Data</th><th style="text-align:right">Ações</th></tr></thead><tbody>
  ${list.length ? list.map(p => `<tr class="rowc" onclick="openDep('${p.id}')"><td>${uCell(userById(p.userId))}</td><td><b>${cur(p.amount, p.currency)}</b></td><td class="up">${p.creditedUsd ? usd(p.creditedUsd) : '—'}</td><td>${p.bonusUsd ? usd(p.bonusUsd) : '—'}</td><td class="muted">${p.manual ? '<span class="pill b">Manual</span>' : esc(depProv(p))}</td><td>${stPill(p.status)}</td><td class="muted">${dt(p.createdAt)}</td>
    <td onclick="event.stopPropagation()"><div class="ra">
      <button class="ib" title="Ver" onclick="openDep('${p.id}')">${ico('i-eye')}</button>
      ${can() && p.status !== 'paid' && !p.hidden ? `<button class="btn btn-g btn-s" onclick="approveDep('${p.id}')">${ico('i-check')}Aceitar</button>` : ''}
      ${can() ? (p.hidden ? `<button class="ib" title="Repor na lista" onclick="hideDep('${p.id}', false)">${ico('i-refresh')}</button>` : `<button class="ib danger" title="Remover da lista" onclick="hideDep('${p.id}', true)">${ico('i-trash')}</button>`) : ''}
    </div></td></tr>`).join('')
    : `<tr><td colspan="8"><div class="empty">${tab === 'archived' ? 'Nenhum depósito removido' : prov ? 'Ainda sem depósitos' : 'Ligue a Stripe, Skrill ou SumUp em Definições para receber depósitos'}</div></td></tr>`}
  </tbody></table></div></div>`;
}
function openDep(id) {
  const p = D.payments.find(x => x.id === id); if (!p) return;
  const u = userById(p.userId) || {};
  const all = D.payments.filter(x => x.userId === p.userId && x.status === 'paid');
  const isFirst = p.status === 'paid' && all.length && all.sort((a, b) => new Date(a.paidAt) - new Date(b.paidAt))[0].id === p.id;
  const steps = [
    ['Checkout criado', p.createdAt, true],
    [p.manual ? `Aceite manualmente por ${esc(p.approvedBy || '—')}` : 'Pagamento confirmado', p.paidAt, p.status === 'paid'],
    ['Saldo creditado ao cliente', p.paidAt, p.status === 'paid']
  ];
  openDrawer('Depósito', `
    <div class="dz-hero ${p.status}">
      <div class="dz-emo">${emo(p.status === 'paid' ? 'cash' : p.status === 'pending' ? 'hourglass' : p.status === 'failed' ? 'warn' : 'clock', 30)}</div>
      <div><span>${esc(depProv(p))}${p.manual ? ' · Manual' : ''}</span><b>${cur(p.amount, p.currency)}</b>${stPill(p.status)}${p.hidden ? ' <span class="pill n">Removido da lista</span>' : ''}</div>
    </div>
    <div class="tl">${steps.map(([l, d, ok]) => `<div class="tl-i ${ok ? 'ok' : ''}"><i></i><div><b>${l}</b><span>${ok && d ? dt(d) : '—'}</span></div></div>`).join('')}</div>
    <div class="sec">Valores</div>
    <div class="kv"><div>Pago</div><div><b>${cur(p.amount, p.currency)}</b></div><div>Câmbio para USD</div><div class="mono">${p.rate ? Number(p.rate).toFixed(4) : '—'}</div><div>Depósito em USD</div><div>${usd(depUsd(p))}</div><div>Bónus</div><div>${p.bonusUsd ? `<span class="up">${usd(p.bonusUsd)}</span> · ${esc(p.promoCode || '')}` : p.applyBonus ? 'Pedido (só no 1.º depósito)' : 'Não'}</div><div>Creditado</div><div class="up"><b>${p.creditedUsd ? usd(p.creditedUsd) : '—'}</b></div><div>1.º depósito</div><div>${isFirst ? emo('check', 14) + ' Sim' : 'Não'}</div></div>
    <div class="sec">Cliente</div>
    <div class="u-card" onclick="openUser('${esc(p.userId)}')">${av(u, 40)}<div><b>${esc(u.name || '—')}</b><span>@${esc(u.username || '')} · ${esc(u.email || '')}</span></div>${u.id ? kycPill(u) : ''}</div>
    <div class="kv"><div>Saldo real</div><div>${usd((u.wallets || {}).real || 0)}</div><div>Depósitos pagos</div><div>${all.length} · ${usd(all.reduce((s, x) => s + (x.creditedUsd || 0), 0))}</div></div>
    <div class="sec">Referências</div>
    <div class="kv"><div>Referência</div><div class="mono cp" onclick="copyTxt('${esc(p.id)}')">${esc(p.id)} ${ico('i-copy', 'width:12px;height:12px')}</div>${p.checkoutId ? `<div>ID no fornecedor</div><div class="mono cp" onclick="copyTxt('${esc(p.checkoutId)}')">${esc(String(p.checkoutId).slice(0, 26))}… ${ico('i-copy', 'width:12px;height:12px')}</div>` : ''}${p.approvedNote ? `<div>Nota</div><div>${esc(p.approvedNote)}</div>` : ''}${p.prevStatus ? `<div>Estado antes</div><div>${stPill(p.prevStatus)}</div>` : ''}</div>
    ${can() ? `<div class="dr-acts">
      ${p.status === 'pending' && p.provider !== 'skrill' ? `<button class="btn btn-o btn-full" onclick="checkDep('${p.id}')">${ico('i-refresh')}Verificar no fornecedor</button>` : ''}
      ${p.status !== 'paid' ? `<button class="btn btn-g btn-full" onclick="approveDep('${p.id}')">${ico('i-check')}Aceitar manualmente</button>` : ''}
      <button class="btn btn-gh btn-full" onclick="hideDep('${p.id}', ${!p.hidden})">${ico(p.hidden ? 'i-refresh' : 'i-trash')}${p.hidden ? 'Repor na lista' : 'Remover da lista'}</button>
    </div>` : ''}`);
}
function approveDep(id) {
  const p = D.payments.find(x => x.id === id); if (!p) return;
  const u = userById(p.userId) || {};
  openModal(`<h3>Aceitar depósito manualmente</h3>
    <p class="muted" style="margin:6px 0 14px">Vai creditar <b style="color:var(--text)">${cur(p.amount, p.currency)}</b> a <b style="color:var(--text)">${esc(u.name || '')}</b>${p.applyBonus && !u.firstDepositAt ? ', mais o bónus do 1.º depósito' : ''}.</p>
    <div class="warn-box">${emo('warn', 16)} Faça isto só depois de confirmar na ${esc(depProv(p))} que o dinheiro entrou. Não dá para desfazer automaticamente.</div>
    <label class="dim" style="font-size:12px;display:block;margin:12px 0 5px">Nota (opcional)</label><input class="inp" id="depNote" maxlength="200" placeholder="Ex.: confirmado no painel da Stripe">
    <div class="m-acts"><button class="btn btn-o" onclick="closeModal()">Cancelar</button><button class="btn btn-g" id="depOk" onclick="doApproveDep('${p.id}')">${ico('i-check')}Creditar ao cliente</button></div>`);
}
async function doApproveDep(id) {
  const b = $('depOk'); b.disabled = true;
  try { await api(`/api/admin/payments/${id}/approve`, { method: 'POST', body: { note: $('depNote').value } }); closeModal(); closeDrawer(); toast('Depósito creditado ao cliente'); await refresh(); }
  catch (e) { toast(e.message, 'bad'); b.disabled = false; }
}
async function hideDep(id, hidden) {
  if (hidden && !confirm('Remover este depósito da lista? Fica guardado em "Removidos" e não mexe no saldo do cliente.')) return;
  try { await api(`/api/admin/payments/${id}/hide`, { method: 'POST', body: { hidden } }); closeDrawer(); toast(hidden ? 'Removido da lista' : 'Reposto na lista'); await refresh(); } catch (e) { toast(e.message, 'bad'); }
}
async function checkDep(id) {
  try { const r = await (await api(`/api/admin/payments/${id}/check`, { method: 'POST' })).json(); toast(r.status === 'paid' ? 'Confirmado e creditado' : 'Ainda ' + ((ST[r.status] || [])[1] || r.status).toLowerCase()); await refresh(); if (r.status !== 'pending') openDep(id); } catch (e) { toast(e.message, 'bad'); }
}

/* ================= WITHDRAWALS ================= */
const WD_EMO = { Skrill: 'wallet', 'MB WAY': 'phone', Bank: 'bank', Banco: 'bank', Crypto: 'crypto' };
const wdIco = (m, s = 16) => emo(WD_EMO[m] || 'card', s);
function userMoney(id) {
  const paid = D.payments.filter(p => p.userId === id && p.status === 'paid');
  const dep = paid.reduce((s, p) => s + depUsd(p), 0), bonus = paid.reduce((s, p) => s + (p.bonusUsd || 0), 0);
  const wds = D.withdrawals.filter(w => w.userId === id);
  const out = wds.filter(w => w.status === 'paid').reduce((s, w) => s + w.amount, 0), pend = wds.filter(w => w.status === 'pending').reduce((s, w) => s + w.amount, 0);
  const tr = D.trades.filter(t => t.userId === id && t.accountType === 'real' && !t.refunded);
  const pnl = tr.reduce((s, t) => s + (t.payoutReturn - t.amount), 0), wins = tr.filter(t => t.result === 'WIN').length;
  return { dep, bonus, out, pend, pnl, n: tr.length, wins, wr: pct(wins, tr.length), deps: paid.length, wds };
}
function vWithdrawals() {
  const tab = sub.withdrawals || 'pending', list = D.withdrawals.filter(w => tab === 'all' || w.status === tab).slice().reverse();
  const pend = D.withdrawals.filter(w => w.status === 'pending'), paidW = D.withdrawals.filter(w => w.status === 'paid');
  return `<div class="page">${crumbs('Painel', 'Finanças', 'Levantamentos')}
  <div class="ph"><div><h1>Levantamentos</h1><p>O valor fica retido até marcar como pago ou rejeitar (rejeitar devolve o saldo)</p></div></div>
  <div class="stats">${statCard('i-out', 'Por pagar', pend.length, usd(pend.reduce((s, w) => s + w.amount, 0)))}${statCard('i-check', 'Pagos', paidW.length, usd(paidW.reduce((s, w) => s + w.amount, 0)))}${statCard('i-x', 'Rejeitados', D.withdrawals.filter(w => w.status === 'rejected').length, 'Valor devolvido')}${statCard('i-shield', 'Clientes verificados', D.users.filter(u => kst(u) === 'approved').length, 'Podem levantar')}</div>
  <div class="tabs">${[['pending', 'Pendentes'], ['paid', 'Pagos'], ['rejected', 'Rejeitados'], ['all', 'Todos']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" onclick="go('withdrawals','${k}')">${l}</button>`).join('')}</div>
  <div class="tbl"><table><thead><tr><th>Utilizador</th><th>Valor</th><th>Método</th><th>Destino</th><th>Pedido</th><th>Risco</th><th>Estado</th><th style="text-align:right">Ações</th></tr></thead><tbody>
  ${list.length ? list.map(w => { const r = wdRisk(w); return `<tr class="rowc" onclick="openWd('${w.id}')"><td>${uCell(userById(w.userId))}</td><td><b>${usd(w.amount)}</b></td><td>${wdIco(w.method)} ${esc(w.method)}</td><td><span class="mono" style="font-size:11.5px">${esc(String(w.destination || '').slice(0, 26))}</span></td><td class="muted">${dt(w.createdAt)}</td><td>${r.warn ? `<span class="pill a">${emo('warn', 12)} ${r.warn}</span>` : `<span class="pill g">${emo('check', 12)} OK</span>`}</td><td>${stPill(w.status)}</td>
    <td onclick="event.stopPropagation()"><div class="ra"><button class="ib" title="Ver" onclick="openWd('${w.id}')">${ico('i-eye')}</button>${w.status === 'pending' && can() ? `<button class="btn btn-g btn-s" onclick="wdPay('${w.id}')">${ico('i-check')}Pago</button><button class="btn btn-o btn-s" onclick="wdReject('${w.id}')">${ico('i-x')}Rejeitar</button>` : w.status !== 'pending' ? `<span class="dim" style="font-size:11.5px">${w.reviewedBy ? esc(w.reviewedBy) : ''}</span>` : ''}</div></td></tr>`; }).join('')
    : `<tr><td colspan="8"><div class="empty">Nada por aqui</div></td></tr>`}
  </tbody></table></div></div>`;
}
function wdRisk(w) {
  const u = userById(w.userId) || {}, m = userMoney(w.userId);
  const checks = [];
  const age = u.createdAt ? (Date.now() - new Date(u.createdAt)) / 86400000 : 0;
  checks.push([kst(u) === 'approved', 'Identidade verificada (KYC)']);
  if (w.method === 'Bank' || w.method === 'Banco' || (w.details && w.details.iban)) {
    const holder = String((w.details && w.details.holder) || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const kname = String((u.kyc && u.kyc.personal && (u.kyc.personal.fullName || [u.kyc.personal.firstName, u.kyc.personal.lastName].filter(Boolean).join(' '))) || u.name || '').toLowerCase().trim();
    const same = holder && kname && kname.split(' ').filter(x => x.length > 2).some(x => holder.includes(x));
    checks.push([same, same ? 'Titular do IBAN coincide com o nome' : 'Titular do IBAN diferente do nome do cliente']);
  }
  checks.push([m.deps > 0, m.deps ? `Fez ${m.deps} depósito(s)` : 'Nunca depositou']);
  checks.push([w.amount <= m.dep + Math.max(0, m.pnl) + 0.01, w.amount > m.dep ? `Levanta mais do que depositou (+${usd(w.amount - m.dep)} de lucro)` : 'Valor abaixo do total depositado']);
  checks.push([age >= 3, age < 3 ? `Conta recente (${Math.max(0, Math.floor(age))} dia(s))` : `Conta com ${Math.floor(age)} dias`]);
  checks.push([!(m.n >= 10 && m.wr >= 80), m.n >= 10 && m.wr >= 80 ? `Acerto muito alto (${m.wr}% em ${m.n})` : `Acerto ${m.wr}% em ${m.n} operações`]);
  checks.push([!(u.wager && u.wager.required > (u.wager.done || 0)), u.wager && u.wager.required > (u.wager.done || 0) ? 'Volume do bónus por completar' : 'Sem volume de bónus por completar']);
  const bad = checks.filter(c => !c[0]).length;
  return { checks, warn: bad ? `${bad} alerta${bad > 1 ? 's' : ''}` : '' };
}
function openWd(id) {
  const w = D.withdrawals.find(x => x.id === id); if (!w) return;
  const u = userById(w.userId) || {}, m = userMoney(w.userId), r = wdRisk(w);
  const det = Object.assign({}, w.details || {});
  const LBL = { email: 'Email Skrill', phone: 'Telemóvel MB WAY', holder: 'Titular', iban: 'IBAN', bic: 'BIC / SWIFT', coin: 'Moeda', network: 'Rede', address: 'Endereço' };
  const fields = Object.keys(det).length ? Object.entries(det).filter(([, v]) => v) : [['destination', w.destination]];
  const prev = m.wds.filter(x => x.id !== w.id).slice(-6).reverse();
  openDrawer('Levantamento', `
    <div class="dz-hero ${w.status}">
      <div class="dz-emo">${wdIco(w.method, 30)}</div>
      <div><span>${esc(w.method)} · pedido há ${ago(w.createdAt)}</span><b>${usd(w.amount)}</b>${stPill(w.status)}${r.warn ? ` <span class="pill a">${emo('warn', 12)} ${r.warn}</span>` : ` <span class="pill g">${emo('check', 12)} Sem alertas</span>`}</div>
    </div>
    <div class="sec">Enviar para</div>
    <div class="dest">${fields.map(([k, v]) => `<div class="dest-i"><span>${LBL[k] || 'Destino'}</span><b class="mono">${esc(k === 'phone' ? '+351 ' + v : v)}</b><button class="ib" onclick="copyTxt(this.dataset.v)" data-v="${esc(v)}">${ico('i-copy')}</button></div>`).join('')}</div>
    <div class="sec">Verificações</div>
    <div class="chk">${r.checks.map(([ok, l]) => `<div class="${ok ? 'ok' : 'bad'}">${emo(ok ? 'check' : 'warn', 16)}<span>${esc(l)}</span></div>`).join('')}</div>
    <div class="sec">Cliente</div>
    <div class="u-card" onclick="openUser('${esc(w.userId)}')">${av(u, 40)}<div><b>${esc(u.name || '—')}</b><span>@${esc(u.username || '')} · ${esc(u.email || '')}</span></div>${u.id ? kycPill(u) : ''}</div>
    <div class="fin">
      <div><span>${emo('cash', 13)} Depositou</span><b>${usd(m.dep)}</b></div>
      <div><span>${emo('wallet', 13)} Já levantou</span><b>${usd(m.out)}</b></div>
      <div><span>${emo('chart', 13)} Resultado trading</span><b class="${m.pnl >= 0 ? 'up' : 'down'}">${m.pnl >= 0 ? '+' : ''}${usd(m.pnl)}</b></div>
      <div><span>${emo('coin', 13)} Saldo real</span><b>${usd((u.wallets || {}).real || 0)}</b></div>
      <div><span>${emo('target', 13)} Acerto</span><b>${m.wr}% <small>${m.n} op.</small></b></div>
      <div><span>${emo('gift', 13)} Bónus recebido</span><b>${usd(m.bonus)}</b></div>
    </div>
    <div class="kv"><div>Conta criada</div><div>${dt(u.createdAt)}</div><div>Último login</div><div>${dt(u.lastLoginAt)}</div><div>Pedido</div><div>${dt(w.createdAt)}</div>${w.reviewedAt ? `<div>Decidido</div><div>${dt(w.reviewedAt)} · ${esc(w.reviewedBy || '')}</div>` : ''}${w.txRef ? `<div>Ref. do pagamento</div><div class="mono">${esc(w.txRef)}</div>` : ''}${w.reason ? `<div>Motivo da rejeição</div><div>${esc(w.reason)}</div>` : ''}</div>
    ${prev.length ? `<div class="sec">Levantamentos anteriores</div>${prev.map(x => `<div class="mini-row"><span>${wdIco(x.method, 14)} ${usd(x.amount)} · ${esc(x.method)}</span><span class="dim">${dday(x.createdAt)}</span>${stPill(x.status)}</div>`).join('')}` : ''}
    <div class="sec">Notas internas</div>
    <div id="wdNotes">${(w.notes || []).map(n => `<div class="note"><b>${esc(n.by)}</b><span>${dt(n.at)}</span><p>${esc(n.text)}</p></div>`).join('') || '<div class="dim" style="font-size:12.5px">Sem notas. Só a equipa vê isto.</div>'}</div>
    <form class="task-in" style="margin-top:8px" onsubmit="addWdNote(event, '${w.id}')"><input class="inp" id="wdNoteIn" maxlength="400" placeholder="Escrever nota para a equipa…"><button class="btn" type="submit">${ico('i-plus')}</button></form>
    ${w.status === 'pending' && can() ? `<div class="dr-acts two"><button class="btn btn-o btn-full" onclick="wdReject('${w.id}')">${ico('i-x')}Rejeitar</button><button class="btn btn-g btn-full" onclick="wdPay('${w.id}')">${ico('i-check')}Marcar como pago</button></div>` : ''}`);
}
function wdPay(id) {
  const w = D.withdrawals.find(x => x.id === id); if (!w) return;
  openModal(`<h3>Marcar como pago</h3><p class="muted" style="margin:6px 0 14px">Confirma que já enviou <b style="color:var(--text)">${usd(w.amount)}</b> por ${esc(w.method)} para <span class="mono">${esc(String(w.destination || '').slice(0, 34))}</span>?</p>
    <label class="dim" style="font-size:12px;display:block;margin-bottom:5px">Referência da transferência (opcional)</label><input class="inp" id="wdTx" maxlength="120" placeholder="ID da transação, hash, referência SEPA…">
    <div class="m-acts"><button class="btn btn-o" onclick="closeModal()">Cancelar</button><button class="btn btn-g" onclick="decideWd('${id}','paid')">${ico('i-check')}Já paguei</button></div>`);
}
function wdReject(id) {
  const w = D.withdrawals.find(x => x.id === id); if (!w) return;
  openModal(`<h3>Rejeitar levantamento</h3><p class="muted" style="margin:6px 0 14px">${usd(w.amount)} volta para o saldo real do cliente.</p>
    <label class="dim" style="font-size:12px;display:block;margin-bottom:5px">Motivo (o cliente vê esta mensagem)</label>
    <div class="chips">${['Dados de pagamento inválidos', 'O titular da conta não coincide', 'Volume do bónus por completar', 'Precisamos de mais documentos'].map(x => `<button type="button" onclick="$('wdReason').value=this.textContent">${x}</button>`).join('')}</div>
    <textarea class="inp" id="wdReason" rows="3" maxlength="300" placeholder="Escreva o motivo…" style="margin-top:8px;resize:vertical"></textarea>
    <div class="m-acts"><button class="btn btn-o" onclick="closeModal()">Cancelar</button><button class="btn btn-r" onclick="decideWd('${id}','rejected')">${ico('i-x')}Rejeitar e devolver</button></div>`);
}
async function decideWd(id, status) {
  const body = { status };
  if (status === 'paid' && $('wdTx')) body.txRef = $('wdTx').value;
  if (status === 'rejected' && $('wdReason')) body.reason = $('wdReason').value;
  try { await api(`/api/admin/withdrawals/${id}`, { method: 'POST', body }); closeModal(); closeDrawer(); toast(status === 'paid' ? 'Marcado como pago' : 'Levantamento rejeitado e saldo devolvido'); await refresh(); } catch (e) { toast(e.message, 'bad'); }
}
async function addWdNote(e, id) {
  e.preventDefault(); const v = $('wdNoteIn').value.trim(); if (!v) return;
  try { const r = await (await api(`/api/admin/withdrawals/${id}/note`, { method: 'POST', body: { text: v } })).json(); const w = D.withdrawals.find(x => x.id === id); if (w) w.notes = r.notes; openWd(id); toast('Nota guardada'); } catch (er) { toast(er.message, 'bad'); }
}

/* ================= TRADES ================= */
const TF = { q: '', res: 'all', dir: 'all', per: 'all', min: '', show: 100 };
function tradeList() {
  const acc = sub.trades || 'real', q = TF.q.trim().toLowerCase(), days = { today: 1, week: 7, month: 30 }[TF.per] || 0, min = Number(TF.min) || 0;
  return D.trades.filter(t => {
    if (acc !== 'all' && t.accountType !== acc) return false;
    if (TF.res === 'refunded' ? !t.refunded : TF.res !== 'all' && (t.result !== TF.res || t.refunded)) return false;
    if (TF.dir !== 'all' && t.direction !== TF.dir) return false;
    if (days && Date.now() - new Date(t.closedAt) > days * 86400000) return false;
    if (min && t.amount < min) return false;
    if (q) { const u = userById(t.userId) || {}; if (!(`${t.symbol} ${u.name || ''} ${u.username || ''} ${u.email || ''}`.toLowerCase().includes(q))) return false; }
    return true;
  }).slice().reverse();
}
function vTrades() {
  const acc = sub.trades || 'real', closed = tradeList(), open = D.openTrades.filter(t => acc === 'all' || t.accountType === acc);
  const res = closed.reduce((s, t) => s + (t.amount - t.payoutReturn), 0), wins = closed.filter(t => t.result === 'WIN').length;
  const vol = closed.reduce((s, t) => s + t.amount, 0);
  const byM = {}; closed.forEach(t => { const m = byM[t.symbol] || (byM[t.symbol] = { v: 0, r: 0, n: 0 }); m.v += t.amount; m.r += t.amount - t.payoutReturn; m.n++; });
  const topM = Object.entries(byM).sort((a, b) => b[1].v - a[1].v).slice(0, 6), maxV = topM.length ? topM[0][1].v : 1;
  const byU = {}; closed.forEach(t => { const m = byU[t.userId] || (byU[t.userId] = { p: 0, n: 0 }); m.p += t.payoutReturn - t.amount; m.n++; });
  const topU = Object.entries(byU).sort((a, b) => b[1].p - a[1].p).slice(0, 5);
  const row = (t, isOpen) => `<tr class="rowc" onclick="openTrade('${t.id}', ${isOpen})"><td>${uCell(userById(t.userId))}</td><td><b>${esc(t.symbol)}</b></td><td><span class="pill ${t.direction === 'CALL' ? 'g' : 'r'}">${t.direction === 'CALL' ? '▲ Subir' : '▼ Descer'}</span></td><td>${usd(t.amount)}</td>
    <td class="muted mono">${t.entryPrice} → ${isOpen ? '…' : t.closePrice}</td>
    <td>${isOpen ? '<span class="pill b live-dot">Aberta</span>' : t.refunded ? '<span class="pill n">Reembolsada</span>' : `<span class="${t.result === 'WIN' ? 'up' : t.result === 'LOSS' ? 'down' : ''}">${t.result === 'WIN' ? '+' : ''}${usd(t.payoutReturn - t.amount)}</span>`}</td>
    <td><span class="pill ${t.accountType === 'real' ? 'g' : 'a'}">${t.accountType === 'real' ? 'Real' : 'Demo'}</span></td><td class="muted">${isOpen ? `<span class="cd" data-exp="${t.expiresAt}">${Math.max(0, Math.ceil((t.expiresAt - Date.now()) / 1000))}s</span>` : dt(t.closedAt)}</td>
    <td onclick="event.stopPropagation()"><div class="ra">${isOpen && can() ? `<button class="btn btn-o btn-s" onclick="refundTrade('${t.id}')">↩ Reembolsar</button>` : `<button class="ib" onclick="openTrade('${t.id}', ${isOpen})">${ico('i-eye')}</button>`}</div></td></tr>`;
  const sel = (k, opts) => `<select class="inp sel" onchange="TF.${k}=this.value; TF.show=100; render()">${opts.map(([v, l]) => `<option value="${v}" ${TF[k] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  return `<div class="page">${crumbs('Painel', 'Mercado', 'Operações')}
  <div class="ph"><div><h1>Operações</h1><p>Abertas em tempo real e histórico com filtros</p></div><div class="acts"><div class="tabs2">${[['real', 'Real'], ['demo', 'Demo'], ['all', 'Todas']].map(([k, l]) => `<button class="${acc === k ? 'on' : ''}" onclick="go('trades','${k}')">${l}</button>`).join('')}</div><button class="btn btn-o" onclick="exportTrades()">${ico('i-download')}CSV</button></div></div>
  <div class="stats">${statCard('i-activity', 'Abertas agora', open.length, usd(open.reduce((s, t) => s + t.amount, 0)) + ' em jogo')}${statCard('i-candles', 'Volume', usd(vol), closed.length + ' operações')}${statCard('i-scale', 'Resultado da casa', `<span class="${res >= 0 ? 'up' : 'down'}">${usd(res)}</span>`, 'Com os filtros atuais')}${statCard('i-gauge', 'Acerto dos clientes', pct(wins, closed.length) + '%', `${wins} ganhas`)}</div>
  <div class="row2" style="margin-bottom:14px">
    <div class="card"><div class="ch"><div><b>${emo('fire', 18)} Mercados mais negociados</b><span>Volume e resultado da casa</span></div></div>
      ${topM.length ? topM.map(([s, m]) => `<div class="hb"><span class="hb-l">${esc(s)}</span><div class="hb-b"><i style="width:${Math.max(4, m.v / maxV * 100)}%"></i></div><span class="hb-v">${usd(m.v, 0)}</span><span class="hb-r ${m.r >= 0 ? 'up' : 'down'}">${m.r >= 0 ? '+' : ''}${usd(m.r, 0)}</span></div>`).join('') : '<div class="empty">Sem dados</div>'}</div>
    <div class="card"><div class="ch"><div><b>${emo('trophy', 18)} Clientes com mais lucro</b><span>Com os filtros atuais</span></div></div>
      ${topU.length ? topU.map(([id, m], i) => `<div class="mini-row rowc" onclick="openUser('${id}')"><span>${i < 3 ? emo('medal' + (i + 1), 18) : '<span class="rk">' + (i + 1) + '</span>'} ${esc((userById(id) || {}).name || '—')}</span><span class="dim">${m.n} op.</span><b class="${m.p >= 0 ? 'up' : 'down'}">${m.p >= 0 ? '+' : ''}${usd(m.p)}</b></div>`).join('') : '<div class="empty">Sem dados</div>'}</div>
  </div>
  <div class="fbar">
    <div class="fsearch">${ico('i-search')}<input class="inp" placeholder="Procurar cliente ou mercado…" value="${esc(TF.q)}" oninput="TF.q=this.value; clearTimeout(window._tq); window._tq=setTimeout(()=>{TF.show=100; render(); const i=document.querySelector('.fsearch input'); i.focus(); i.setSelectionRange(i.value.length,i.value.length);},300)"></div>
    ${sel('res', [['all', 'Todos os resultados'], ['WIN', 'Ganhas pelo cliente'], ['LOSS', 'Perdidas pelo cliente'], ['DRAW', 'Empate'], ['refunded', 'Reembolsadas']])}
    ${sel('dir', [['all', 'Subir e descer'], ['CALL', '▲ Subir'], ['PUT', '▼ Descer']])}
    ${sel('per', [['all', 'Sempre'], ['today', 'Hoje'], ['week', '7 dias'], ['month', '30 dias']])}
    <input class="inp" style="width:120px" type="number" min="0" placeholder="Valor mín." value="${esc(TF.min)}" onchange="TF.min=this.value; render()">
    ${TF.q || TF.res !== 'all' || TF.dir !== 'all' || TF.per !== 'all' || TF.min ? `<button class="btn btn-gh" onclick="Object.assign(TF,{q:'',res:'all',dir:'all',per:'all',min:'',show:100}); render()">${ico('i-x')}Limpar</button>` : ''}
  </div>
  <div class="tbl"><table><thead><tr><th>Utilizador</th><th>Mercado</th><th>Direção</th><th>Valor</th><th>Entrada → Fecho</th><th>Resultado do cliente</th><th>Conta</th><th>Fecho</th><th style="text-align:right">Ações</th></tr></thead><tbody>
  ${open.map(t => row(t, true)).join('')}${closed.slice(0, TF.show).map(t => row(t, false)).join('')}
  ${!open.length && !closed.length ? '<tr><td colspan="9"><div class="empty">Sem operações com estes filtros</div></td></tr>' : ''}
  </tbody></table></div>
  ${closed.length > TF.show ? `<button class="btn btn-o btn-full" style="margin-top:10px" onclick="TF.show+=150; render()">Mostrar mais (${closed.length - TF.show} restantes)</button>` : ''}</div>`;
}
function openTrade(id, isOpen) {
  const t = (isOpen ? D.openTrades : D.trades).find(x => x.id === id); if (!t) return;
  const u = userById(t.userId) || {};
  const pl = isOpen ? null : t.payoutReturn - t.amount;
  const dur = t.durationSec || (t.expiresAt && t.openedAt ? Math.round((t.expiresAt - new Date(t.openedAt)) / 1000) : null);
  openDrawer('Operação', `
    <div class="dz-hero ${isOpen ? 'pending' : t.result === 'WIN' ? 'failed' : 'paid'}">
      <div class="dz-emo">${emo(isOpen ? 'clock' : t.refunded ? 'coin' : t.result === 'WIN' ? 'up' : t.result === 'LOSS' ? 'down' : 'target', 30)}</div>
      <div><span>${esc(t.symbol)} · ${t.direction === 'CALL' ? '▲ Subir' : '▼ Descer'} · ${t.accountType === 'real' ? 'Real' : 'Demo'}</span><b>${usd(t.amount)}</b>${isOpen ? '<span class="pill b">Aberta</span>' : t.refunded ? '<span class="pill n">Reembolsada</span>' : `<span class="pill ${t.result === 'WIN' ? 'g' : t.result === 'LOSS' ? 'r' : 'n'}">Cliente ${t.result === 'WIN' ? 'ganhou' : t.result === 'LOSS' ? 'perdeu' : 'empatou'} ${pl ? usd(Math.abs(pl)) : ''}</span>`}</div>
    </div>
    <div class="kv"><div>Preço de entrada</div><div class="mono">${t.entryPrice}</div><div>Preço de fecho</div><div class="mono">${isOpen ? (D.assets[t.symbol] ? D.assets[t.symbol].price + ' (agora)' : '…') : t.closePrice}</div><div>Payout</div><div>${t.payout || '—'}%</div><div>Taxa</div><div>${t.fee ? usd(t.fee) : '—'}</div><div>Retorno</div><div>${isOpen ? '—' : usd(t.payoutReturn)}</div><div>Resultado da casa</div><div class="${isOpen ? '' : (t.amount - t.payoutReturn) >= 0 ? 'up' : 'down'}">${isOpen ? '—' : usd(t.amount - t.payoutReturn)}</div><div>Duração</div><div>${dur ? dur + 's' : '—'}</div><div>Aberta</div><div>${dt(t.openedAt || t.createdAt)}</div><div>${isOpen ? 'Fecha' : 'Fechada'}</div><div>${isOpen ? dt(t.expiresAt) : dt(t.closedAt)}</div>${t.refundedBy ? `<div>Reembolsada por</div><div>${esc(t.refundedBy)}</div>` : ''}${t.copiedFrom ? `<div>Copiada de</div><div>@${esc((userById(t.copiedFrom) || {}).username || '?')}</div>` : ''}<div>ID</div><div class="mono" style="font-size:11px">${esc(t.id)}</div></div>
    <div class="sec">Cliente</div>
    <div class="u-card" onclick="openUser('${esc(t.userId)}')">${av(u, 40)}<div><b>${esc(u.name || '—')}</b><span>@${esc(u.username || '')}</span></div>${u.id ? kycPill(u) : ''}</div>
    ${isOpen && can() ? `<div class="dr-acts"><button class="btn btn-o btn-full" onclick="refundTrade('${t.id}')">↩ Cancelar e devolver ${usd(t.amount)}</button></div>` : ''}`);
}
async function refundTrade(id) {
  if (!confirm('Cancelar esta operação aberta e devolver o valor total ao cliente?')) return;
  try { await api(`/api/admin/trades/${id}/refund`, { method: 'POST' }); closeDrawer(); toast('Operação cancelada e valor devolvido'); await refresh(); } catch (e) { toast(e.message, 'bad'); }
}
function exportTrades() {
  const rows = [['Data', 'Cliente', 'Email', 'Mercado', 'Direção', 'Valor', 'Entrada', 'Fecho', 'Resultado', 'Retorno', 'Casa', 'Conta']].concat(tradeList().map(t => { const u = userById(t.userId) || {}; return [t.closedAt, u.name, u.email, t.symbol, t.direction, t.amount, t.entryPrice, t.closePrice, t.refunded ? 'REEMBOLSO' : t.result, t.payoutReturn, (t.amount - t.payoutReturn).toFixed(2), t.accountType]; }));
  const csv = rows.map(r => r.map(v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(';')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = `maxbroker-operacoes-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); toast('CSV criado');
}
setInterval(() => document.querySelectorAll('.cd[data-exp]').forEach(el => { el.textContent = Math.max(0, Math.ceil((Number(el.dataset.exp) - Date.now()) / 1000)) + 's'; }), 1000);

/* ================= MARKETS ================= */
const CAT = { crypto: 'Cripto', forex: 'Forex', stocks: 'Ações', commodities: 'Matérias-primas', indices: 'Índices' };
const MF = { q: '', cat: 'all', sort: 'vol', sel: new Set() };
function mStats() {
  const since = Date.now() - 86400000, st = {};
  D.trades.forEach(t => { if (t.accountType !== 'real' || t.refunded || new Date(t.closedAt) < since) return; const m = st[t.symbol] || (st[t.symbol] = { v: 0, n: 0, r: 0 }); m.v += t.amount; m.n++; m.r += t.amount - t.payoutReturn; });
  D.openTrades.forEach(t => { const m = st[t.symbol] || (st[t.symbol] = { v: 0, n: 0, r: 0 }); m.o = (m.o || 0) + t.amount; });
  return st;
}
function vMarkets() {
  const st = mStats(), cats = [...new Set(Object.values(D.assets).map(a => a.category))];
  const q = MF.q.trim().toLowerCase();
  let rows = Object.entries(D.assets).filter(([s, a]) => (MF.cat === 'all' || a.category === MF.cat) && (!q || (s + ' ' + a.name).toLowerCase().includes(q)));
  const k = s => st[s] || {};
  const chg = a => (a.price - a.dayOpen) / a.dayOpen * 100;
  rows.sort((a, b) => MF.sort === 'name' ? a[0].localeCompare(b[0]) : MF.sort === 'chg' ? chg(b[1]) - chg(a[1]) : MF.sort === 'res' ? (k(b[0]).r || 0) - (k(a[0]).r || 0) : MF.sort === 'pay' ? b[1].payout - a[1].payout : (k(b[0]).v || 0) - (k(a[0]).v || 0));
  const all = Object.values(D.assets), vol = Object.values(st).reduce((s, m) => s + m.v, 0), res = Object.values(st).reduce((s, m) => s + m.r, 0);
  const top = Object.entries(st).sort((a, b) => b[1].v - a[1].v)[0];
  const nSel = MF.sel.size;
  const th = (key, l) => `<th class="sort ${MF.sort === key ? 'on' : ''}" onclick="MF.sort='${key}'; render()">${l}${MF.sort === key ? ' ↓' : ''}</th>`;
  return `<div class="page">${crumbs('Painel', 'Mercado', 'Mercados')}
  <div class="ph"><div><h1>Mercados</h1><p>Payout, disponibilidade e desempenho de cada ativo (aplica-se em tempo real)</p></div><span class="pill n" id="feedPill">Coinbase…</span></div>
  <div class="stats">${statCard('i-trend', 'Mercados ativos', `${all.filter(a => a.active).length}<small style="font-size:13px;color:var(--text-3)"> / ${all.length}</small>`, `${all.filter(a => a.live).length} com preço real (LIVE)`)}${statCard('i-candles', 'Volume 24h', usd(vol, 0), 'Contas reais')}${statCard('i-scale', 'Resultado da casa 24h', `<span class="${res >= 0 ? 'up' : 'down'}">${usd(res, 0)}</span>`, 'Contas reais')}${statCard('i-activity', 'Mais negociado', top ? esc(top[0]) : '—', top ? usd(top[1].v, 0) + ' em 24h' : 'Sem operações')}</div>
  <div class="fbar">
    <div class="fsearch">${ico('i-search')}<input class="inp" placeholder="Procurar mercado…" value="${esc(MF.q)}" oninput="MF.q=this.value; clearTimeout(window._mq); window._mq=setTimeout(()=>{render(); const i=document.querySelector('.fsearch input'); i.focus(); i.setSelectionRange(i.value.length,i.value.length);},250)"></div>
    <div class="tabs2">${[['all', 'Todos'], ...cats.map(c => [c, CAT[c] || c])].map(([c, l]) => `<button class="${MF.cat === c ? 'on' : ''}" onclick="MF.cat='${c}'; render()">${l}</button>`).join('')}</div>
  </div>
  ${can() ? `<div class="bulk ${nSel ? 'on' : ''}"><b>${nSel} selecionado${nSel === 1 ? '' : 's'}</b>
    <span class="dim">Payout:</span>${[80, 85, 86, 90].map(v => `<button class="btn btn-o btn-s" onclick="bulkAssets({payout:${v}})">${v}%</button>`).join('')}<input class="num" id="bulkPay" type="number" min="10" max="98" placeholder="%"><button class="btn btn-o btn-s" onclick="const v=Number($('bulkPay').value); if(v) bulkAssets({payout:v})">Aplicar</button>
    <span class="bsep"></span><button class="btn btn-g btn-s" onclick="bulkAssets({active:true})">Ativar</button><button class="btn btn-o btn-s" onclick="bulkAssets({active:false})">Desativar</button><button class="btn btn-gh btn-s" onclick="MF.sel.clear(); render()">${ico('i-x')}</button></div>` : ''}
  <div class="tbl"><table><thead><tr>${can() ? `<th style="width:34px"><input type="checkbox" ${nSel && nSel === rows.length ? 'checked' : ''} onchange="${rows.length ? `[${rows.map(([s]) => `'${esc(s)}'`).join(',')}].forEach(s=>this.checked?MF.sel.add(s):MF.sel.delete(s)); render()` : ''}"></th>` : ''}${th('name', 'Ativo')}<th>Categoria</th><th>Preço</th>${th('chg', 'Hoje')}${th('vol', 'Volume 24h')}<th>Op. 24h</th>${th('res', 'Casa 24h')}<th>Em aberto</th>${th('pay', 'Payout %')}<th>Ativo</th><th style="text-align:right">Ações</th></tr></thead><tbody>
  ${rows.map(([s, a]) => { const c = chg(a), m = k(s); return `<tr class="${a.active ? '' : 'off'}">${can() ? `<td><input type="checkbox" ${MF.sel.has(s) ? 'checked' : ''} onchange="this.checked?MF.sel.add('${esc(s)}'):MF.sel.delete('${esc(s)}'); render()"></td>` : ''}<td><b>${esc(s)}</b><br><span class="dim" style="font-size:11.5px">${esc(a.name)}</span></td><td class="muted">${CAT[a.category] || esc(a.category)}</td><td class="mono">${a.price}${a.live ? ' <span class="pill g live-dot" style="font-size:10px;padding:2px 6px">LIVE</span>' : ''}</td><td class="${c >= 0 ? 'up' : 'down'}">${c >= 0 ? '▲' : '▼'} ${Math.abs(c).toFixed(2)}%</td><td>${m.v ? usd(m.v, 0) : '<span class="dim">—</span>'}</td><td class="muted">${m.n || 0}</td><td class="${(m.r || 0) >= 0 ? 'up' : 'down'}">${m.n ? usd(m.r, 0) : '<span class="dim">—</span>'}</td><td>${m.o ? `<span class="pill b">${usd(m.o, 0)}</span>` : '<span class="dim">—</span>'}</td><td><input class="num" id="pay-${esc(s)}" type="number" min="10" max="98" value="${a.payout}" ${can() ? `onchange="saveAsset('${esc(s)}')"` : 'disabled'}></td><td><button class="switch ${a.active ? 'on' : ''}" id="act-${esc(s)}" ${can() ? `onclick="this.classList.toggle('on'); saveAsset('${esc(s)}')"` : 'disabled'} aria-label="Ativo"></button></td><td><div class="ra"><button class="ib" title="Ver operações" onclick="TF.q='${esc(s)}'; go('trades','all')">${ico('i-eye')}</button></div></td></tr>`; }).join('') || `<tr><td colspan="12"><div class="empty">Nenhum mercado encontrado</div></td></tr>`}
  </tbody></table></div></div>`;
}
async function loadFeed() {
  try {
    const f = await (await api('/api/admin/feed')).json(), el = $('feedPill'); if (!el) return;
    el.className = 'pill ' + (f.connected && f.liveCount ? 'g live-dot' : 'n');
    el.textContent = f.connected && f.liveCount ? `Coinbase ao vivo · ${f.liveCount}/${f.cryptoCount} cripto` : f.connected ? 'Coinbase a ligar…' : 'Coinbase desligada (preços simulados)';
  } catch (_) {}
}
async function saveAsset(sym) {
  const payout = Number(document.getElementById('pay-' + sym).value), active = document.getElementById('act-' + sym).classList.contains('on');
  if (!(payout >= 10 && payout <= 98)) return toast('Payout entre 10 e 98', 'bad');
  try { await api('/api/admin/asset', { method: 'POST', body: { symbol: sym, payout, active } }); D.assets[sym].payout = payout; D.assets[sym].active = active; toast(`${sym} · ${payout}% · ${active ? 'ativo' : 'desativado'}`); } catch (e) { toast(e.message, 'bad'); }
}
async function bulkAssets(ch) {
  const symbols = [...MF.sel]; if (!symbols.length) return;
  if (ch.active === false && !confirm(`Desativar ${symbols.length} mercado(s)? Os clientes deixam de os ver.`)) return;
  try { const r = await (await api('/api/admin/assets/bulk', { method: 'POST', body: Object.assign({ symbols }, ch) })).json(); toast(`${r.count} mercados atualizados`); MF.sel.clear(); await refresh(); } catch (e) { toast(e.message, 'bad'); }
}


/* ================= NOTIFICATIONS ================= */
const PUSH_TPL = [
  { cat: 'Bónus', ic: 'gift', c: 'g', title: 'O teu bónus de 100% está à espera', body: 'Faz o primeiro depósito com o código MAX100 e duplica o teu saldo. Só no primeiro depósito.', aud: 'nodeposit' },
  { cat: 'Bónus', ic: 'party', c: 'p', title: 'Fim de semana com mercados abertos', body: 'Cripto e OTC abertos 24/7, também ao sábado e domingo. Entra e aproveita os movimentos de hoje.', aud: 'all' },
  { cat: 'Mercados', ic: 'fire', c: 'o', title: 'O Bitcoin está a mexer forte', body: 'Volatilidade alta no BTC neste momento. Abre a app e vê o gráfico ao vivo.', aud: 'all' },
  { cat: 'Mercados', ic: 'rocket', c: 'b', title: 'Novos mercados disponíveis', body: 'Acabámos de adicionar novos ativos. Descobre-os já no separador Mercados.', aud: 'all' },
  { cat: 'Mercados', ic: 'chart', c: 'b', title: 'Resumo do dia nos mercados', body: 'Vê os ativos que mais subiram e desceram hoje. Está tudo na página inicial.', aud: 'depositors' },
  { cat: 'Regresso', ic: 'bell', c: 'a', title: 'Sentimos a tua falta', body: 'Os mercados não param. Volta à MAX BROKER e pratica na conta demo, sem risco.', aud: 'inactive' },
  { cat: 'Regresso', ic: 'target', c: 'r', title: 'Treina a tua estratégia hoje', body: 'Tens $10.000 virtuais na conta demo. Experimenta uma nova estratégia sem arriscar nada.', aud: 'nodeposit' },
  { cat: 'Conta', ic: 'idcard', c: 'g', title: 'Verifica a tua identidade', body: 'Leva poucos minutos e desbloqueia os levantamentos. Perfil → Verificação.', aud: 'depositors' },
  { cat: 'Conta', ic: 'shield', c: 'g', title: 'A tua segurança em primeiro lugar', body: 'Nunca partilhes a tua palavra-passe. A equipa MAX BROKER nunca a vai pedir.', aud: 'all' },
  { cat: 'Social', ic: 'trophy', c: 'a', title: 'Novo top traders da semana', body: 'O ranking semanal foi atualizado. Vê quem está no topo e segue os melhores.', aud: 'all' },
  { cat: 'Social', ic: 'users', c: 'p', title: 'Convida amigos para a MAX BROKER', body: 'Partilha o teu link pessoal no Perfil e traz os teus amigos para a app.', aud: 'depositors' },
  { cat: 'Novidades', ic: 'spark', c: 'p', title: 'A app está ainda melhor', body: 'Nova página de depósito, gráficos com um ano de histórico e mais. Atualiza e experimenta.', aud: 'all' }
];
const PUSH_AUD = [['all', 'Todos com notificações ligadas'], ['depositors', 'Só quem já depositou'], ['nodeposit', 'Só quem ainda não depositou'], ['inactive', 'Sem entrar há 7 dias']];
let pushCat = 'Todas';
function vNotifications() {
  const cats = ['Todas', ...new Set(PUSH_TPL.map(t => t.cat))];
  return `<div class="page">${crumbs('Painel', 'Comunicação', 'Notificações')}
  <div class="ph"><div><h1>Notificações</h1><p>Envie avisos para o telemóvel de quem tem a app instalada com notificações ligadas</p></div><span id="bcPill" class="pill n">…</span></div>
  <div class="nt-grid">
    <div class="card">
      <div class="ch"><div><b>${emo('megaphone', 18)} Mensagens preparadas</b><span>Toque numa para a usar</span></div></div>
      <div class="tabs2" style="margin-bottom:10px;flex-wrap:wrap">${cats.map(c => `<button class="${pushCat === c ? 'on' : ''}" onclick="pushCat='${c}'; render()">${c}</button>`).join('')}</div>
      <div class="tpl-list">${PUSH_TPL.map((t, i) => ({ t, i })).filter(x => pushCat === 'Todas' || x.t.cat === pushCat).map(({ t, i }) => `<button class="tpl" onclick="usePush(${i})"><span class="tpl-ic pt-${t.c}">${emo(t.ic, 24)}</span><div><b>${esc(t.title)}</b><span>${esc(t.body)}</span><em>${esc(PUSH_AUD.find(a => a[0] === t.aud)[1])}</em></div></button>`).join('')}</div>
    </div>
    <div class="card">
      <div class="ch"><div><b>${emo('bell', 18)} Escrever notificação</b><span>Vai igual para todos, sem tradução automática</span></div></div>
      ${can() ? `<label class="lbl2">Título</label><input class="inp" id="bcTitle" maxlength="60" placeholder="Ex.: Novo mercado disponível" oninput="pushPrev()">
      <label class="lbl2">Mensagem</label><textarea class="inp" id="bcBody" rows="3" maxlength="180" placeholder="Até 180 caracteres" oninput="pushPrev()" style="resize:vertical;font-family:inherit"></textarea>
      <label class="lbl2">Para quem</label><select class="inp" id="bcAud" onchange="bcCount()">${PUSH_AUD.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
      <div class="phone-prev"><div class="pp-notch"></div><div class="pp-time" id="ppTime">09:41</div><div class="pp-note"><div class="pp-app"><img src="/assets/icon-192.png" alt="">MAX BROKER<span>agora</span></div><b id="ppT">Título da notificação</b><p id="ppB">A mensagem aparece aqui, tal como no telemóvel.</p></div></div>
      <button class="btn btn-g btn-full" id="bcBtn" style="margin-top:12px" onclick="sendBroadcast()">${ico('i-send')}Enviar notificação</button>
      <p class="muted" style="font-size:12px;margin-top:6px;line-height:1.5">No máximo um envio a cada 10 minutos. No iPhone só recebe quem adicionou a app ao ecrã principal.</p>` : '<div class="empty">Só administradores podem enviar notificações.</div>'}
    </div>
  </div>
  <div class="card" style="margin-top:14px"><div class="ch"><div><b>${emo('clock', 18)} Histórico de envios</b><span>Últimas notificações enviadas</span></div></div><div id="bcHist"><div class="empty">A carregar…</div></div></div>
  </div>`;
}
function usePush(i) { const t = PUSH_TPL[i]; $('bcTitle').value = t.title; $('bcBody').value = t.body; $('bcAud').value = t.aud; pushPrev(); bcCount(); $('bcTitle').focus(); toast('Mensagem preparada · reveja e envie'); }
function pushPrev() { if (!$('ppT')) return; $('ppT').textContent = $('bcTitle').value || 'Título da notificação'; $('ppB').textContent = $('bcBody').value || 'A mensagem aparece aqui, tal como no telemóvel.'; const d = new Date(); $('ppTime').textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }

/* ================= EMAILS ================= */
const MAIL_TPL = [
  { ic: 'gift', c: '#00E676', name: 'Bónus de 1.º depósito', seg: 'nodeposit', subject: '{nome}, o teu bónus de 100% está à espera', hello: 'Oferta de boas-vindas', title: 'Duplica o teu primeiro depósito', body: 'Olá {nome},\n\nAinda não fizeste o teu primeiro depósito na MAX BROKER. Usa o código MAX100 e recebe 100% de bónus sobre o valor depositado.\n\nO bónus é negociável e, depois de cumprires o volume indicado nos termos, os lucros podem ser levantados.', cta: 'Depositar com MAX100', note: 'Bónus válido apenas no primeiro depósito. Aplicam-se os termos e condições. Negociar envolve risco de perda.', banner: true },
  { ic: 'target', c: '#60A5FA', name: 'Conta demo de $10.000', seg: 'nodeposit', subject: 'Tens $10.000 para praticar, {nome}', hello: 'Conta demo', title: 'Pratica sem arriscar nada', body: 'Olá {nome},\n\nA tua conta demo tem $10.000 virtuais prontos a usar. É a melhor forma de conhecer os mercados e testar estratégias sem risco.\n\nQuando te sentires preparado, passa para a conta real em segundos.', cta: 'Abrir a conta demo', banner: false },
  { ic: 'bell', c: '#F59E0B', name: 'Sentimos a tua falta', seg: 'inactive', subject: 'Os mercados não pararam, {nome}', hello: 'Volta à MAX BROKER', title: 'Há novidades à tua espera', body: 'Olá {nome},\n\nJá passou algum tempo desde a tua última visita. Desde então melhorámos a app: nova página de depósito, gráficos com um ano de histórico e preços de cripto em tempo real.\n\nEntra e vê o que mudou.', cta: 'Voltar à app', banner: false },
  { ic: 'idcard', c: '#00E676', name: 'Verificar identidade', seg: 'unverified', subject: '{nome}, desbloqueia os teus levantamentos', hello: 'Verificação', title: 'Verifica a tua identidade em poucos minutos', body: 'Olá {nome},\n\nPara poderes levantar o teu dinheiro precisamos de confirmar a tua identidade uma única vez. Só precisas de um documento e de uma selfie.\n\nVai a Perfil → Verificação na app.', cta: 'Verificar agora', banner: false },
  { ic: 'rocket', c: '#A78BFA', name: 'Novidades da app', seg: 'all', subject: 'A MAX BROKER está ainda melhor', hello: 'Novidades', title: 'O que há de novo na app', body: 'Olá {nome},\n\nPreços de cripto em tempo real ligados à Coinbase.\n\nGráficos com 90 dias e 1 ano de histórico.\n\nNova página de depósito e levantamento, mais rápida e mais clara.', cta: 'Experimentar agora', banner: true },
  { ic: 'party', c: '#F97316', name: 'Fim de semana 24/7', seg: 'all', subject: 'Mercados abertos todo o fim de semana', hello: 'Fim de semana', title: 'Cripto e OTC abertos 24/7', body: 'Olá {nome},\n\nNa MAX BROKER os mercados não fecham ao fim de semana. Bitcoin, Ethereum e os pares OTC estão disponíveis a qualquer hora.\n\nAproveita os movimentos de sábado e domingo.', cta: 'Ver os mercados', banner: false },
  { ic: 'users', c: '#60A5FA', name: 'Convida amigos', seg: 'depositors', subject: 'Traz os teus amigos para a MAX BROKER', hello: 'Convites', title: 'Partilha a MAX BROKER', body: 'Olá {nome},\n\nNo teu Perfil tens um link pessoal para convidar amigos. Partilha-o e acompanha quem entrou através de ti.', cta: 'Ver o meu link', banner: false },
  { ic: 'shield', c: '#00E676', name: 'Dicas de segurança', seg: 'all', subject: 'Protege a tua conta MAX BROKER', hello: 'Segurança', title: '3 dicas para manter a conta segura', body: 'Olá {nome},\n\nUsa uma palavra-passe única que não uses noutros sites.\n\nNunca partilhes a tua palavra-passe: a nossa equipa nunca a vai pedir.\n\nDesconfia de mensagens que prometem lucros garantidos.', cta: 'Abrir a app', banner: false }
];
const MAIL_SEG = [['all', 'Todos'], ['depositors', 'Já depositaram'], ['nodeposit', 'Ainda não depositaram'], ['verified', 'Verificados'], ['unverified', 'Não verificados'], ['inactive', 'Sem entrar há 7 dias']];
let MAILD = { subject: '', hello: '', title: '', body: '', cta: '', ctaUrl: '', note: '', banner: false, color: '#00E676', seg: 'all', lang: 'all', ic: 'mail' }, mailAud = null, mailPrevT;
function vEmails() {
  if (!MAILD.subject && !MAILD.title && !MAILD.body) { const t = MAIL_TPL[0]; Object.assign(MAILD, { subject: t.subject, hello: t.hello, title: t.title, body: t.body, cta: t.cta, note: t.note || '', banner: !!t.banner, color: t.c, seg: t.seg, ic: t.ic }); }
  return `<div class="page">${crumbs('Painel', 'Comunicação', 'Emails')}
  <div class="ph"><div><h1>Emails</h1><p>Campanhas promocionais, emails automáticos e configuração do envio</p></div><span id="mailPill" class="pill n">…</span></div>
  <div class="card" style="margin-bottom:14px"><div class="ch"><div><b>${emo('mail', 18)} Campanhas preparadas</b><span>Escolha uma para abrir no editor</span></div></div>
    <div class="mtc-grid">${MAIL_TPL.map((t, i) => `<button class="mtc" onclick="useMailTpl(${i})" style="--mc:${t.c}"><span class="mtc-ic">${emo(t.ic, 26)}</span><b>${esc(t.name)}</b><span>${esc(t.subject.replace('{nome}', 'João'))}</span><em>${esc(MAIL_SEG.find(s => s[0] === t.seg)[1])}</em></button>`).join('')}</div></div>
  <div class="em-grid">
    <div class="card">
      <div class="ch"><div><b>${emo('spark', 18)} Editor</b><span>Use {nome} para pôr o primeiro nome de cada cliente</span></div></div>
      ${['subject:Assunto', 'hello:Etiqueta (pequena, em cima)', 'title:Título'].map(x => { const [k, l] = x.split(':'); return `<label class="lbl2">${l}</label><input class="inp" maxlength="${k === 'title' ? 140 : 120}" value="${esc(MAILD[k])}" oninput="MAILD.${k}=this.value; mailPrev()">`; }).join('')}
      <label class="lbl2">Texto (linha em branco = novo parágrafo)</label><textarea class="inp" rows="7" maxlength="4000" oninput="MAILD.body=this.value; mailPrev()" style="resize:vertical;font-family:inherit">${esc(MAILD.body)}</textarea>
      <div class="two"><div><label class="lbl2">Botão</label><input class="inp" maxlength="40" value="${esc(MAILD.cta)}" oninput="MAILD.cta=this.value; mailPrev()"></div><div><label class="lbl2">Link do botão (opcional)</label><input class="inp" placeholder="https://…" value="${esc(MAILD.ctaUrl)}" oninput="MAILD.ctaUrl=this.value; mailPrev()"></div></div>
      <label class="lbl2">Nota pequena no fim (opcional)</label><input class="inp" maxlength="300" value="${esc(MAILD.note)}" oninput="MAILD.note=this.value; mailPrev()">
      <div class="two"><label class="chk-l"><input type="checkbox" ${MAILD.banner ? 'checked' : ''} onchange="MAILD.banner=this.checked; mailPrev()">Imagem MAX BROKER no topo</label><div class="swatches">${['#00E676', '#60A5FA', '#F59E0B', '#A78BFA', '#F97316', '#F43F5E'].map(c => `<button style="background:${c}" class="${MAILD.color === c ? 'on' : ''}" onclick="MAILD.color='${c}'; render()"></button>`).join('')}</div></div>
      <div class="sec">Enviar</div>
      <div class="two"><div><label class="lbl2">Para quem</label><select class="inp" onchange="MAILD.seg=this.value; mailCount()">${MAIL_SEG.map(([k, l]) => `<option value="${k}" ${MAILD.seg === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div><label class="lbl2">Idioma da app</label><select class="inp" onchange="MAILD.lang=this.value; loadMailAud()">${[['all', 'Todos'], ['pt', 'Português'], ['en', 'Inglês'], ['es', 'Espanhol'], ['fr', 'Francês']].map(([k, l]) => `<option value="${k}" ${MAILD.lang === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
      ${can() ? `<div style="display:flex;gap:8px;margin-top:10px"><input class="inp" id="mcTest" type="email" placeholder="Enviar teste para…" style="flex:1" value="${esc(localStorage.getItem('mb_test_mail') || '')}"><button class="btn btn-o" onclick="sendCampaign(true)">${ico('i-send')}Teste</button></div>
      <label class="chk-l" style="margin-top:10px"><input type="checkbox" id="mcCopy" checked>Enviar também uma cópia para o email acima (para confirmares que chegou)</label>
      <button class="btn btn-g btn-full" id="mcBtn" style="margin-top:10px" onclick="sendCampaign(false)">${ico('i-mail')}Enviar campanha</button>
      <p class="muted" style="font-size:12px;margin-top:6px;line-height:1.5">Só recebe quem não cancelou a subscrição. Cada email leva o link para cancelar. O plano grátis da Brevo envia até 300 emails por dia.</p>` : ''}
    </div>
    <div class="card em-prev"><div class="ch"><div><b>${emo('eye', 18)} Pré-visualização</b><span>Como o cliente vai ver</span></div></div><iframe id="mailFrame" title="Pré-visualização"></iframe></div>
  </div>
  <div class="row2" style="margin-top:14px">
    <div class="card"><div class="ch"><div><b>${emo('report', 18)} Campanhas enviadas</b><span>Progresso e resultados</span></div><button class="btn btn-gh" onclick="loadCampaigns()">${ico('i-refresh')}</button></div><div id="mcHist"><div class="empty">A carregar…</div></div></div>
    <div class="card"><div class="ch"><div><b>${emo('check', 18)} Emails automáticos</b><span>Enviados sozinhos pela plataforma</span></div></div>
      ${[['Boas-vindas', 'Quando alguém cria conta', '/api/email-preview/welcome?lang=pt', 'party'], ['Recuperar palavra-passe', 'Quando alguém pede nova password', '/api/email-preview/reset?lang=pt', 'lock'], ['Verificação aprovada', 'Quando aprova um KYC', '/api/email-preview-kyc/approved?lang=pt', 'shield'], ['Verificação rejeitada', 'Quando rejeita um KYC (inclui o motivo)', '/api/email-preview-kyc/rejected?lang=pt', 'warn']].map(([n, d, u, ic]) => `<a class="auto-m" href="${u}" target="_blank">${emo(ic, 22)}<div><b>${n}</b><span>${d}</span></div>${ico('i-eye')}</a>`).join('')}
      <div class="sec">Configuração</div>
      <div id="mailInfo" class="muted" style="font-size:12.5px;line-height:1.6;margin-bottom:6px"></div>
      ${can() ? `<div style="display:flex;gap:8px"><input class="inp" id="mailTo" type="email" placeholder="Testar envio para…" style="flex:1"><button class="btn btn-o" id="mailBtn" onclick="testMail()">${ico('i-activity')}Testar</button></div>` : ''}
    </div>
  </div></div>`;
}
function useMailTpl(i) { const t = MAIL_TPL[i]; MAILD = Object.assign({}, MAILD, { subject: t.subject, hello: t.hello, title: t.title, body: t.body, cta: t.cta, ctaUrl: '', note: t.note || '', banner: !!t.banner, color: t.c, seg: t.seg, ic: t.ic }); render(); toast('Campanha aberta no editor'); }
function mailPrev() {
  clearTimeout(mailPrevT);
  mailPrevT = setTimeout(async () => {
    const f = $('mailFrame'); if (!f) return;
    try { const r = await (await api('/api/admin/mail/campaign/preview', { method: 'POST', body: MAILD })).json(); f.srcdoc = r.html; } catch (_) {}
  }, 250);
}
async function loadMailAud() { try { mailAud = await (await api('/api/admin/mail/audience?lang=' + MAILD.lang)).json(); } catch (_) { mailAud = null; } mailCount(); }
function mailCount() {
  const n = mailAud ? mailAud[MAILD.seg] || 0 : 0;
  if ($('mcBtn')) $('mcBtn').innerHTML = ico('i-mail') + `Enviar campanha · ${n} ${n === 1 ? 'pessoa' : 'pessoas'}`;
  if ($('mailPill') && mailAud) { $('mailPill').className = 'pill ' + (mailAud.ready ? 'g' : 'r'); $('mailPill').textContent = mailAud.ready ? `Envio ligado · ${mailAud.optedOut} cancelaram` : 'Envio por configurar'; }
}
async function sendCampaign(test) {
  if (!MAILD.subject || !MAILD.title || !MAILD.body) return toast('Preencha o assunto, o título e o texto', 'bad');
  const body = Object.assign({}, MAILD, { segment: MAILD.seg });
  if (test) { const to = $('mcTest').value.trim(); if (!to) return toast('Escreva o email de teste', 'bad'); localStorage.setItem('mb_test_mail', to); body.testTo = to; }
  else {
    const n = mailAud ? mailAud[MAILD.seg] || 0 : 0, copy = $('mcCopy') && $('mcCopy').checked ? $('mcTest').value.trim() : '';
    if (!n && !copy) return toast('Ninguém neste grupo', 'bad');
    const seg = (MAIL_SEG.find(x => x[0] === MAILD.seg) || [, ''])[1];
    if (!confirm(`Enviar "${MAILD.subject}" para ${n} cliente(s) do grupo "${seg}"${copy ? ` + cópia para ${copy}` : ''}?\n\nSó recebem clientes deste grupo que não cancelaram a subscrição. Não dá para cancelar depois de começar.`)) return;
    if (copy) { body.copyTo = copy; localStorage.setItem('mb_test_mail', copy); }
  }
  const b = $('mcBtn'); if (b && !test) b.disabled = true;
  try {
    const r = await (await api('/api/admin/mail/campaign', { method: 'POST', body })).json();
    if (r.test) toast('Email de teste enviado · vê a caixa de entrada e o spam');
    else { toast(`A enviar para ${r.total} pessoa(s)…`); watchCampaign(r.id); }
  } catch (e) { toast(e.message, 'bad'); openModal(`<h3>${emo('warn', 20)} O email não foi enviado</h3><p>${esc(e.message)}</p><div class="warn-box">Confirme no Render → Environment que <b>BREVO_API_KEY</b> e <b>MAIL_FROM</b> estão preenchidos e que o remetente está verificado na Brevo (Senders &amp; IP).</div><div class="m-acts"><button class="btn btn-o" onclick="closeModal()">Fechar</button></div>`); }
  if (b) b.disabled = false;
}
function watchCampaign(id) {
  const tick = async () => {
    try {
      const h = await (await api('/api/admin/mail/campaigns')).json(), c = h.find(x => x.id === id);
      if (view === 'emails') loadCampaigns();
      if (!c) return;
      if (c.status !== 'done') return setTimeout(tick, 3000);
      if (c.failed && !c.sent) openCampaign(id, h);
      else toast(`Campanha enviada: ${c.sent} entregue${c.sent === 1 ? '' : 's'}${c.failed ? ` · ${c.failed} falharam` : ''}`, c.failed ? 'bad' : 'ok');
    } catch (_) {}
  };
  setTimeout(tick, 2000);
}
async function openCampaign(id, list) {
  const h = list || await (await api('/api/admin/mail/campaigns')).json(), c = h.find(x => x.id === id); if (!c) return;
  const log = c.log || [];
  openModal(`<h3>${emo(c.failed && !c.sent ? 'warn' : 'mail', 20)} ${esc(c.subject)}</h3>
    <p>${esc((MAIL_SEG.find(x => x[0] === c.segment) || [, c.segment])[1])} · ${dt(c.at)} · @${esc(c.by)}</p>
    <div class="fin" style="grid-template-columns:repeat(3,1fr)"><div><span>Total</span><b>${c.total}</b></div><div><span>Entregues ao fornecedor</span><b class="up">${c.sent}</b></div><div><span>Falharam</span><b class="${c.failed ? 'down' : ''}">${c.failed}</b></div></div>
    ${c.stopped || c.lastError ? `<div class="warn-box" style="margin-bottom:10px"><b>Erro do fornecedor:</b> ${esc(c.stopped || c.lastError)}</div>` : ''}
    <div class="clog">${log.map(l => `<div class="${l.ok ? 'ok' : 'bad'}">${emo(l.ok ? 'check' : 'cross', 14)}<span>${esc(l.to)}</span>${l.err ? `<em>${esc(l.err)}</em>` : ''}</div>`).join('') || '<div class="dim">Sem registo de envios.</div>'}</div>
    <p class="muted" style="font-size:12px;margin-top:10px">"Entregue" quer dizer que a Brevo aceitou o email. Se não aparecer na caixa de entrada, veja a pasta de spam/promoções e o registo em Brevo → Transactional → Logs.</p>
    <div class="m-acts"><button class="btn btn-o" onclick="closeModal()">Fechar</button></div>`);
}
async function loadCampaigns() {
  try {
    const h = await (await api('/api/admin/mail/campaigns')).json(), el = $('mcHist'); if (!el) return;
    el.innerHTML = h.length ? h.slice(0, 8).map(c => `<div class="mc-row rowc" onclick="openCampaign('${c.id}')"><div><b>${esc(c.subject)}</b><span>${esc((MAIL_SEG.find(s => s[0] === c.segment) || [, c.segment])[1])} · ${dt(c.at)} · @${esc(c.by)}</span><div class="mc-bar"><i style="width:${Math.round((c.sent + c.failed) / c.total * 100)}%"></i></div></div><em class="${c.status === 'done' && !c.failed ? 'up' : ''}">${c.status === 'done' ? '' : emo('hourglass', 13) + ' '}${c.sent}/${c.total}${c.failed ? ` <span class="down">· ${c.failed} falharam</span>` : ''}</em></div>`).join('') : '<div class="empty">Ainda sem campanhas</div>';
    if (h.some(c => c.status === 'sending') && view === 'emails') setTimeout(loadCampaigns, 4000);
  } catch (_) {}
}

/* ================= LOGS & ACTIVITY ================= */
const LF = { tab: 'app', type: 'all', q: '', per: 'week' };
function actIco(a) {
  a = String(a || '');
  if (/^kyc_approved/.test(a)) return ['shield', 'g']; if (/^kyc_rejected/.test(a)) return ['cross', 'r']; if (/^kyc/.test(a)) return ['idcard', 'b'];
  if (/^deposit/.test(a)) return ['cash', 'g']; if (/^withdrawal_paid|withdraw.*paid/.test(a)) return ['check', 'g']; if (/^withdrawal_rej/.test(a)) return ['cross', 'r']; if (/^withdraw/.test(a)) return ['wallet', 'p'];
  if (/^trade/.test(a)) return ['coin', 'a']; if (/^market|^asset/.test(a)) return ['candles', 'b']; if (/^mail/.test(a)) return ['mail', 'b']; if (/^push/.test(a)) return ['bell', 'a'];
  if (/^login|password/.test(a)) return ['lock', 'a']; if (/^member|^team/.test(a)) return ['crown', 'a']; if (/block/.test(a)) return ['userx', 'r']; if (/^user|^balance|^pro/.test(a)) return ['users', 'p'];
  if (/^promo|^campaign/.test(a)) return ['target', 'r']; if (/^report/.test(a)) return ['report', 'b']; if (/hof/.test(a)) return ['trophy', 'a'];
  return ['gear', 'n'];
}
const EV = { reg: ['users', 'Registo', 'b'], login: ['online', 'Entrada na app', 'g'], dep: ['cash', 'Depósito', 'g'], deppend: ['hourglass', 'Depósito pendente', 'a'], wd: ['wallet', 'Levantamento', 'a'], kyc: ['idcard', 'Verificação', 'b'], trade: ['chart', 'Operação real', 'b'], transfer: ['gift', 'Banca enviada', 'p'] };
function appEvents() {
  const nm = id => esc((userById(id) || {}).name || '—'), ev = [];
  D.users.forEach(u => { ev.push({ t: 'reg', at: u.createdAt, uid: u.id, txt: `<b>${esc(u.name)}</b> criou conta${u.promoCode && u.promoCode !== 'MAX100' ? ` com o código <span class="mono">${esc(u.promoCode)}</span>` : ''}` }); if (u.lastLoginAt) ev.push({ t: 'login', at: u.lastLoginAt, uid: u.id, txt: `<b>${esc(u.name)}</b> entrou na app` }); if (u.kyc && u.kyc.submittedAt) ev.push({ t: 'kyc', at: u.kyc.submittedAt, uid: u.id, txt: `<b>${esc(u.name)}</b> enviou a verificação`, v: kycPill(u) }); });
  D.payments.forEach(p => ev.push({ t: p.status === 'paid' ? 'dep' : 'deppend', at: p.paidAt || p.createdAt, uid: p.userId, txt: `<b>${nm(p.userId)}</b> ${p.status === 'paid' ? 'depositou' : 'iniciou um depósito de'} ${cur(p.amount, p.currency)}${p.manual ? ' (manual)' : ''}`, v: stPill(p.status) }));
  D.withdrawals.forEach(w => ev.push({ t: 'wd', ic: w.status === 'paid' ? 'check' : w.status === 'rejected' ? 'cross' : 'wallet', at: w.createdAt, uid: w.userId, txt: `<b>${nm(w.userId)}</b> pediu ${usd(w.amount)} por ${esc(w.method)}`, v: stPill(w.status) }));
  D.trades.filter(t => t.accountType === 'real').forEach(t => ev.push({ t: 'trade', ic: t.direction === 'CALL' ? 'up' : 'down', at: t.closedAt, uid: t.userId, txt: `<b>${nm(t.userId)}</b> ${t.direction === 'CALL' ? 'subir' : 'descer'} em <b>${esc(t.symbol)}</b> · ${usd(t.amount)}`, v: t.refunded ? '<span class="pill n">Reembolsada</span>' : `<span class="${t.result === 'WIN' ? 'up' : t.result === 'LOSS' ? 'down' : 'dim'}">${t.result === 'WIN' ? '+' : ''}${usd(t.payoutReturn - t.amount)}</span>` }));
  (D.transfers || []).forEach(x => ev.push({ t: 'transfer', at: x.at || x.createdAt, uid: x.from, txt: `<b>${nm(x.from)}</b> enviou ${usd(x.amount)} de banca a <b>${nm(x.to)}</b>` }));
  return ev.filter(e => e.at);
}
function vLogs() {
  if (!TEAM) loadTeam();
  const days = { today: 1, week: 7, month: 30 }[LF.per] || 0, q = LF.q.trim().toLowerCase();
  const inP = d => !days || Date.now() - new Date(d) < days * 86400000;
  let rows;
  if (LF.tab === 'app') {
    rows = appEvents().filter(e => inP(e.at) && (LF.type === 'all' || e.t === LF.type) && (!q || e.txt.toLowerCase().includes(q))).sort((a, b) => new Date(b.at) - new Date(a.at));
  } else {
    rows = (TEAM ? TEAM.log : []).filter(l => inP(l.at) && (LF.type === 'all' || l.action === LF.type) && (!q || `${l.admin} ${l.action} ${l.details}`.toLowerCase().includes(q)));
  }
  const counts = {}; if (LF.tab === 'app') appEvents().filter(e => inP(e.at)).forEach(e => counts[e.t] = (counts[e.t] || 0) + 1);
  const types = LF.tab === 'app' ? Object.entries(EV).map(([k, v]) => [k, v[1]]) : [...new Set((TEAM ? TEAM.log : []).map(l => l.action))].map(a => [a, ACTIONS[a] || a]);
  return `<div class="page">${crumbs('Painel', 'Admin', 'Registos')}
  <div class="ph"><div><h1>Registos e ações</h1><p>Tudo o que acontece na app e tudo o que a equipa faz no painel</p></div><div class="tabs2">${[['app', 'Atividade da app'], ['team', 'Ações da equipa']].map(([k, l]) => `<button class="${LF.tab === k ? 'on' : ''}" onclick="LF.tab='${k}'; LF.type='all'; render()">${l}</button>`).join('')}</div></div>
  ${LF.tab === 'app' ? `<div class="ev-chips">${Object.entries(EV).map(([k, [ic, l, c]]) => `<button class="evc ${LF.type === k ? 'on' : ''}" onclick="LF.type=LF.type==='${k}'?'all':'${k}'; render()"><span class="tpl-ic pt-${c}">${emo(ic, 18)}</span><div><b>${counts[k] || 0}</b><span>${l}</span></div></button>`).join('')}</div>` : ''}
  <div class="fbar">
    <div class="fsearch">${ico('i-search')}<input class="inp" placeholder="Procurar…" value="${esc(LF.q)}" oninput="LF.q=this.value; clearTimeout(window._lq); window._lq=setTimeout(()=>{render(); const i=document.querySelector('.fsearch input'); i.focus(); i.setSelectionRange(i.value.length,i.value.length);},300)"></div>
    <select class="inp sel" onchange="LF.type=this.value; render()"><option value="all">Todos os tipos</option>${types.map(([k, l]) => `<option value="${esc(k)}" ${LF.type === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
    <select class="inp sel" onchange="LF.per=this.value; render()">${[['today', 'Hoje'], ['week', '7 dias'], ['month', '30 dias'], ['all', 'Sempre']].map(([k, l]) => `<option value="${k}" ${LF.per === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
  </div>
  <div class="card tl-card">
    ${LF.tab === 'app'
      ? (rows.length ? rows.slice(0, 300).map(e => `<div class="ev ${e.uid ? 'rowc' : ''}" ${e.uid ? `onclick="openUser('${esc(e.uid)}')"` : ''}><span class="tpl-ic pt-${EV[e.t][2]}">${emo(e.ic || EV[e.t][0], 22)}</span><div class="ev-t">${e.txt}<span>${EV[e.t][1]} · ${dt(e.at)}</span></div>${e.v || ''}</div>`).join('') : '<div class="empty">Sem atividade com estes filtros</div>')
      : (!TEAM ? '<div class="empty">A carregar…</div>' : rows.length ? rows.map(l => `<div class="ev">${(() => { const [ic, c] = actIco(l.action); return `<span class="ev-who pt-${c}">${emo(ic, 22)}<b>${esc(String(l.admin || 'S').slice(0, 2).toUpperCase())}</b></span>`; })()}<div class="ev-t"><b>@${esc(l.admin || 'sistema')}</b> ${esc(ACTIONS[l.action] || l.action)} <span class="dim">${esc(l.details || '')}</span><span>${dt(l.at)}${l.ip ? ' · ' + esc(l.ip) : ''}</span></div></div>`).join('') : '<div class="empty">Sem ações com estes filtros</div>')}
    ${LF.tab === 'app' && rows.length > 300 ? `<div class="dim" style="text-align:center;padding:10px;font-size:12px">A mostrar 300 de ${rows.length}. Use os filtros para afinar.</div>` : ''}
  </div></div>`;
}

/* ================= TEAM ================= */
function vTeam() {
  if (!TEAM) loadTeam();
  const rolePill = r => `<span class="pill ${r === 'owner' ? 'g' : r === 'admin' ? 'b' : 'n'}">${ROLE[r] || r}</span>`;
  const team = TEAM ? TEAM.team : [];
  const last = id => { const l = (TEAM ? TEAM.log : []).find(x => x.adminId === id || x.admin === (team.find(a => a.id === id) || {}).username); return l ? dt(l.at) : '—'; };
  return `<div class="page">${crumbs('Painel', 'Admin', 'Equipa')}
  <div class="ph"><div><h1>Equipa e administração</h1><p>Quem tem acesso ao painel e o que cada pessoa pode fazer</p></div>${isOwner() ? `<button class="btn btn-g" onclick="openMember()">${ico('i-plus')}Adicionar membro</button>` : ''}</div>
  <div class="roles">${[['crown', 'Proprietário', 'Acesso total, incluindo gerir a equipa', 'a'], ['shield', 'Administrador', 'Tudo exceto gerir a equipa', 'b'], ['users', 'Suporte', 'Consulta, verificações e notas', 'n']].map(([ic, n, d, c]) => `<div class="role pt-${c}"><span class="tpl-ic pt-${c}">${emo(ic, 24)}</span><div><b>${n}</b><span>${d}</span></div><em>${n === 'Proprietário' ? team.filter(a => a.role === 'owner').length + 1 : team.filter(a => a.role === (n === 'Administrador' ? 'admin' : 'support')).length}</em></div>`).join('')}</div>
  <div class="row2">
    <div class="card span2">
      <div class="ch"><div><b>${emo('users', 18)} Membros</b><span>Cada membro entra com o seu utilizador e palavra-passe</span></div></div>
      <div class="team-row"><div class="uav">AD</div><div class="tr-m"><b>Administrador principal</b><span>@admin · entra com a ADMIN_KEY do Render</span></div>${rolePill('owner')}</div>
      ${!TEAM ? '<div class="empty">A carregar…</div>' : team.map(a => `<div class="team-row"><div class="uav">${esc(initials(a))}</div><div class="tr-m"><b>${esc(a.name)}${a.id === ME.id ? ' <span class="dim">(tu)</span>' : ''}${a.disabled ? ' <span class="pill r">Desativado</span>' : ''}</b><span>@${esc(a.username)} · último acesso ${a.lastLoginAt ? dt(a.lastLoginAt) : 'nunca'}</span></div>${rolePill(a.role)}${isOwner() && a.id !== ME.id ? `<button class="ib" onclick='openMember(${JSON.stringify(a).replace(/'/g, '&#39;')})'>${ico('i-pen')}</button>` : ''}</div>`).join('')}
    </div>
    <div class="card">
      <div class="ch"><div><b>${emo('lock', 18)} A minha conta</b><span>${esc(ME.name)} · @${esc(ME.username)}</span></div>${rolePill(ME.role)}</div>
      ${ME.id === 'master' ? '<p class="muted" style="line-height:1.6">A conta principal entra com o utilizador <span class="mono">admin</span> e a <span class="mono">ADMIN_KEY</span>. Para mudar a palavra-passe, altere a variável no Render.</p>'
        : `<form onsubmit="changePass(event)"><label class="lbl2">Palavra-passe atual</label><input class="inp" id="pwCur" type="password" autocomplete="current-password" required>
          <label class="lbl2">Nova palavra-passe (8+ caracteres)</label><input class="inp" id="pwNew" type="password" autocomplete="new-password" minlength="8" required>
          <button class="btn btn-w btn-full" style="margin-top:10px" type="submit">${ico('i-key')}Mudar palavra-passe</button></form>`}
    </div>
    <div class="card">
      <div class="ch"><div><b>${emo('log', 18)} Últimas ações</b><span>O que a equipa fez no painel</span></div><button class="btn btn-gh" onclick="LF.tab='team'; go('logs')">Ver tudo${ico('i-chev')}</button></div>
      ${!TEAM ? '<div class="empty">A carregar…</div>' : TEAM.log.slice(0, 10).map(l => `<div class="log-i"><time>${dt(l.at)}</time><span><b>@${esc(l.admin || 'sistema')}</b> ${ACTIONS[l.action] || esc(l.action)}</span></div>`).join('') || '<div class="empty">Sem ações</div>'}
    </div>
  </div></div>`;
}

/* ================= ASSISTANT QUICK ACTIONS ================= */
async function quickReport(hours, label) {
  aiMsgs.push({ role: 'user', content: label });
  aiBusy = true; render();
  try {
    const r = await (await api('/api/admin/report?hours=' + hours)).json(), $u = v => usd(v);
    aiMsgs.push({ role: 'assistant', content: `**${label}** · gerado agora\n\n- Novos registos: **${r.newUsers}** (total ${r.totalUsers})\n- Utilizadores ativos: **${r.activeUsers}**\n- Depósitos: **${$u(r.deposits)}** em ${r.depositCount} pagamento(s), bónus ${$u(r.bonus)}\n- Pedidos de levantamento: **${$u(r.withdrawAmount)}** (${r.withdrawRequests})\n- Volume real: **${$u(r.volume)}** em ${r.trades} operações\n- Resultado da casa: **${$u(r.house)}** · acerto dos clientes ${r.clientWinRate}%\n- Por tratar: **${r.pendingKyc}** verificações e **${r.pendingWithdrawals}** levantamentos\n\n${r.topMarkets.length ? '```chart\n' + JSON.stringify({ type: 'bar', title: 'Mercados mais negociados', labels: r.topMarkets.map(m => m.symbol.replace('/USDC', '')), values: r.topMarkets.map(m => m.volume), color: '#00E676' }) + '\n```' : 'Sem operações reais neste período.'}` });
  } catch (e) { aiMsgs.push({ role: 'assistant', content: 'Não consegui gerar o relatório.' }); }
  aiBusy = false; if (view === 'assistant') render();
}
async function reportSettings() {
  let s = { on: false, to: '', hour: 9, mail: false }; try { s = await (await api('/api/admin/report/settings')).json(); } catch (_) {}
  openModal(`<h3>${emo('report', 20)} Relatório diário por email</h3><p>Todos os dias, à hora escolhida (hora de Lisboa), recebe um resumo das últimas 24 horas.</p>
    ${s.mail ? '' : '<div class="warn-box">O envio de emails ainda não está configurado (Brevo).</div>'}
    <label class="chk-l" style="margin-top:10px"><input type="checkbox" id="rpOn" ${s.on ? 'checked' : ''}>Ligar o relatório diário</label>
    <label>Enviar para</label><input class="inp" id="rpTo" type="email" value="${esc(s.to || '')}" placeholder="o.teu@email.com">
    <label>Hora</label><select class="inp" id="rpHour">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${h === (s.hour == null ? 9 : s.hour) ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('')}</select>
    <div class="m-acts"><button class="btn btn-o" onclick="sendReportNow()">${ico('i-send')}Enviar um agora</button><button class="btn btn-g" onclick="saveReport()">${ico('i-check')}Guardar</button></div>`);
}
async function saveReport() { try { await api('/api/admin/report/settings', { method: 'POST', body: { on: $('rpOn').checked, to: $('rpTo').value, hour: $('rpHour').value } }); closeModal(); toast($('rpOn').checked ? 'Relatório diário ligado' : 'Relatório diário desligado'); } catch (e) { toast(e.message, 'bad'); } }
async function sendReportNow() { try { await api('/api/admin/report/send', { method: 'POST', body: { to: $('rpTo').value } }); toast('Relatório enviado'); } catch (e) { toast(e.message, 'bad'); } }
function draftPromo(i) { useMailTpl(i); go('emails'); }
const QUICK = [
  ['report', 'Relatório de hoje', () => quickReport(24, 'Relatório das últimas 24 horas'), 'Registos, depósitos, volume e casa', 'b'],
  ['chart', 'Relatório da semana', () => quickReport(168, 'Relatório dos últimos 7 dias'), 'Os últimos 7 dias num resumo', 'g'],
  ['calendar', 'Relatório do mês', () => quickReport(720, 'Relatório dos últimos 30 dias'), 'Os últimos 30 dias com gráfico', 'p'],
  ['mail', 'Relatório diário', () => reportSettings(), 'Receber o resumo por email todos os dias', 'a'],
  ['gift', 'Email de bónus', () => draftPromo(0), 'Campanha MAX100 para quem não depositou', 'g'],
  ['bell', 'Email de regresso', () => draftPromo(2), 'Para clientes sem entrar há 7 dias', 'o'],
  ['megaphone', 'Notificação', () => go('notifications'), 'Avisar todos no telemóvel', 'r'],
  ['idcard', 'Verificações', () => go('kyc', 'pending'), 'Ver quem está à espera de aprovação', 'b']
];

/* ================= SETTINGS ================= */
let TEAM = null;
const ACTIONS = { login: 'entrou no painel', balance: 'alterou saldo', user_create: 'criou utilizador', user_block: 'bloqueou', user_unblock: 'desbloqueou', kyc_approved: 'aprovou verificação', kyc_rejected: 'rejeitou verificação', kyc_note: 'anotou verificação', kyc_flag: 'sinalizou verificação', kyc_unflag: 'tirou sinal da verificação', kyc_reopen: 'reabriu verificação', mail_campaign: 'enviou campanha de email', push_broadcast: 'enviou notificação', report_settings: 'alterou o relatório diário', mail_preview: 'enviou exemplos de email', promo_save: 'guardou código promocional', withdrawal_paid: 'pagou levantamento', withdrawal_rejected: 'rejeitou levantamento', market_update: 'alterou mercado', team_create: 'adicionou membro', team_update: 'editou membro', team_delete: 'removeu membro', password_change: 'mudou a palavra-passe', deposit_manual: 'aceitou depósito manualmente', deposit_hide: 'removeu depósito da lista', deposit_unhide: 'repôs depósito', withdrawal_note: 'anotou levantamento', trade_refund: 'reembolsou operação', market_bulk: 'alterou vários mercados' };
async function loadTeam() { try { TEAM = await (await api('/api/admin/team')).json(); } catch (_) { TEAM = { team: [], log: [] }; } if (['settings', 'team', 'logs'].includes(view)) render(); }
function vSettings() {
  const hook = location.origin + '/api/sumup/webhook', row = (k, v) => `<div>${k}</div><div>${v}</div>`;
  const rolePill = r => `<span class="pill ${r === 'owner' ? 'g' : r === 'admin' ? 'b' : 'n'}">${ROLE[r] || r}</span>`;
  const team = TEAM ? TEAM.team : [];
  return `<div class="page">${crumbs('Painel', 'Admin', 'Definições')}
  <div class="ph"><div><h1>Definições</h1><p>Pagamentos, Hall of Fame e integrações</p></div></div>
  <div class="row2">
    <div class="card"><div class="ch"><div><b>SumUp · Depósitos</b><span>Pagamentos com cartão</span></div>${D.sumup.enabled ? '<span class="pill g">Ligado</span>' : '<span class="pill r">Por configurar</span>'}</div>
      <div class="kv">${row('Moeda', esc(D.sumup.currency))}${row('Webhook', `<span class="mono" style="font-size:11px">${esc(hook)}</span>`)}</div>
      <p class="muted" style="line-height:1.7">Render → Environment:<br><span class="mono">SUMUP_API_KEY</span>, <span class="mono">SUMUP_MERCHANT_CODE</span>, <span class="mono">SUMUP_CURRENCY</span> (opcional)</p>
      ${can() ? `<button class="btn btn-w btn-full" id="sumupTestBtn" onclick="testSumup()">${ico('i-activity')}Testar ligação à SumUp</button>` : ''}
      <div id="sumupTest"></div></div>
    <div class="card"><div class="ch"><div><b>Stripe · Depósitos</b><span>Cartões, Apple Pay e Google Pay</span></div>${D.stripe && D.stripe.enabled ? `<span class="pill g">Ligado${D.stripe.live ? '' : ' · teste'}</span>` : '<span class="pill r">Por configurar</span>'}</div>
      <div class="kv">${row('Moeda', esc((D.stripe && D.stripe.currency) || 'EUR'))}${row('Webhook', `<span class="mono" style="font-size:11px">${esc(location.origin + '/api/stripe/webhook')}</span>`)}${row('Assinatura', D.stripe && D.stripe.webhook ? 'Configurada' : 'Por configurar')}</div>
      ${can() ? `<button class="btn btn-w btn-full" id="stripeTestBtn" onclick="testProvider('stripe')">${ico('i-activity')}Testar ligação à Stripe</button>` : ''}
      <div id="stripeTest"></div></div>
    <div class="card"><div class="ch"><div><b>Skrill · Depósitos</b><span>Cartões, Skrill e transferência instantânea</span></div>${D.skrill && D.skrill.enabled ? '<span class="pill g">Ligado</span>' : '<span class="pill r">Por configurar</span>'}</div>
      <div class="kv">${row('Conta', esc((D.skrill && D.skrill.email) || '—'))}${row('Moeda', esc((D.skrill && D.skrill.currency) || 'EUR'))}${row('Status URL', `<span class="mono" style="font-size:11px">${esc(location.origin + '/api/skrill/status')}</span>`)}${row('Em uso', esc(({ stripe: 'Stripe', skrill: 'Skrill', sumup: 'SumUp' })[D.provider] || '—'))}</div>
      ${can() ? `<button class="btn btn-w btn-full" id="skrillTestBtn" onclick="testSkrill()">${ico('i-activity')}Testar ligação à Skrill</button>` : ''}
      <div id="skrillTest"></div></div>
    <div class="card"><div class="ch"><div><b>Hall of Fame</b><span>Resultados da outra corretora da empresa</span></div><span id="hofPill" class="pill n">…</span></div>
      <p class="muted" style="line-height:1.7">Aparece na página Top traders, separado do ranking ao vivo e com o nome da corretora de origem. Cole uma linha por pessoa: <span class="mono">Nome — @utilizador — +$1,234.56</span></p>
      ${can() ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><input class="inp" id="hofSrc" placeholder="Corretora de origem"><input class="inp" id="hofPer" placeholder="Período (ex.: novembro 2026)"></div>
      <textarea class="inp" id="hofTxt" rows="7" style="width:100%;margin-top:8px;font-family:inherit;resize:vertical" placeholder="1. Nome — @utilizador — +$12,345.67"></textarea>
      <label style="display:flex;gap:8px;align-items:flex-start;margin:8px 0;font-size:12.5px;line-height:1.5"><input type="checkbox" id="hofOk" style="margin-top:3px">Confirmo que estes resultados são reais, que tenho os registos que os provam e a autorização de cada pessoa para mostrar o nome e o lucro.</label>
      <div style="display:flex;gap:8px"><button class="btn btn-w" style="flex:1" onclick="saveHof()">${ico('i-check')}Guardar</button><button class="btn btn-o" onclick="saveHof(true)">Remover tudo</button></div>` : ''}</div>
    <div class="card"><div class="ch"><div><b>Assistente IA</b><span>Análise dos dados com Claude</span></div>${aiStatus && aiStatus.enabled ? '<span class="pill g">Ligado</span>' : '<span class="pill n">Desligado</span>'}</div>
      <p class="muted" style="line-height:1.7">Render → Environment: <span class="mono">ANTHROPIC_API_KEY</span>. O assistente só lê os dados e não altera nada.</p>
      <div class="sec">Armazenamento</div><p class="muted" style="line-height:1.7">Persistent Disk em <span class="mono">/var/data</span> + <span class="mono">DATA_DIR=/var/data</span> para os dados não se apagarem.</p></div>
  </div></div>`;
}
async function testSumup() {
  const b = $('sumupTestBtn'); b.disabled = true; b.innerHTML = 'A testar…';
  try {
    const r = await (await api('/api/admin/sumup/test', { method: 'POST' })).json();
    let st = {}; try { st = await (await api('/api/admin/sumup/status')).json(); } catch (_) {}
    $('sumupTest').innerHTML = `<div class="sec">Resultado</div>` + r.steps.map(x => `<div class="feed-i"><span class="fi" style="color:${x.ok ? 'var(--green)' : 'var(--red)'}">${ico(x.ok ? 'i-check' : 'i-x')}</span><div class="ft"><b>${esc(x.name)}</b><span>${esc(x.info)}</span></div></div>`).join('')
      + (st.lastError ? `<div class="sec">Último erro registado</div><div class="kv"><div>Quando</div><div>${dt(st.lastError.at)}</div><div>Passo</div><div>${esc(st.lastError.step)}</div><div>Resposta</div><div class="mono" style="font-size:11.5px">${esc((st.lastError.status || '') + ' ' + st.lastError.message)}</div></div>` : '');
  } catch (e) { toast(e.message, 'bad'); }
  b.disabled = false; b.innerHTML = ico('i-activity') + 'Testar ligação à SumUp';
}
let newRole = 'support';
function openMember(a) {
  newRole = a ? a.role : 'support';
  const roles = [['support', 'Suporte', 'Consulta + KYC'], ['admin', 'Administrador', 'Tudo exceto equipa'], ['owner', 'Proprietário', 'Acesso total']];
  openModal(`<h3>${a ? 'Editar membro' : 'Adicionar membro da equipa'}</h3><p>${a ? '@' + esc(a.username) : 'Partilhe o utilizador e a palavra-passe com a pessoa por um canal seguro.'}</p>
    <form onsubmit="saveMember(event, ${a ? `'${a.id}'` : 'null'})">
      <label>Nome</label><input class="inp" id="tmName" required value="${a ? esc(a.name) : ''}">
      ${a ? '' : `<label>Utilizador</label><input class="inp" id="tmUser" required autocapitalize="off" placeholder="ex.: joana.silva" pattern="[a-zA-Z0-9_.]{3,24}">`}
      <label>${a ? 'Nova palavra-passe (opcional)' : 'Palavra-passe (8+ caracteres)'}</label><input class="inp" id="tmPass" type="text" ${a ? '' : 'required'} minlength="8" value="${a ? '' : Math.random().toString(36).slice(2, 8) + Math.random().toString(36).slice(2, 6).toUpperCase()}">
      <label>Função</label><div class="seg-role" id="tmRoles">${roles.map(([k, l, d]) => `<button type="button" class="${newRole === k ? 'on' : ''}" onclick="newRole='${k}'; document.querySelectorAll('#tmRoles button').forEach(b=>b.classList.toggle('on', b===this))">${l}<small>${d}</small></button>`).join('')}</div>
      <div class="acts"><button class="btn btn-gh" type="button" onclick="closeModal()">Cancelar</button><button class="btn btn-w" type="submit">${ico('i-check')}${a ? 'Guardar' : 'Criar conta'}</button></div>
    </form>`);
  setTimeout(() => $('tmName').focus(), 50);
}
async function saveMember(e, id) {
  e.preventDefault();
  try {
    if (id) await api(`/api/admin/team/${id}`, { method: 'POST', body: { name: $('tmName').value, role: newRole, password: $('tmPass').value || undefined } });
    else await api('/api/admin/team', { method: 'POST', body: { name: $('tmName').value, username: $('tmUser').value, password: $('tmPass').value, role: newRole } });
    closeModal(); toast(id ? 'Membro atualizado' : 'Conta criada'); loadTeam();
  } catch (err) { toast(err.message, 'bad'); }
}
function memberMenu(e, id) {
  e.stopPropagation(); closeMenus();
  const a = TEAM.team.find(x => x.id === id), m = document.createElement('div');
  m.className = 'menu'; m.dataset.float = '1';
  m.style.cssText = `position:fixed;top:${Math.min(e.clientY + 8, window.innerHeight - 170)}px;left:${Math.max(10, e.clientX - 200)}px;right:auto`;
  m.innerHTML = `<button class="mi" onclick="closeMenus(); openMember(TEAM.team.find(x=>x.id==='${id}'))">${ico('i-pen')}Editar / repor palavra-passe</button>
    <button class="mi" onclick="memberToggle('${id}', ${!a.disabled})">${ico(a.disabled ? 'i-check' : 'i-ban')}${a.disabled ? 'Reativar' : 'Desativar'}</button><hr>
    <button class="mi" style="color:#FB7185" onclick="memberDelete('${id}')">${ico('i-trash')}Remover</button>`;
  document.body.appendChild(m);
}
async function memberToggle(id, disabled) { closeMenus(); try { await api(`/api/admin/team/${id}`, { method: 'POST', body: { disabled } }); toast(disabled ? 'Conta desativada' : 'Conta reativada'); loadTeam(); } catch (e) { toast(e.message, 'bad'); } }
async function memberDelete(id) { closeMenus(); if (!confirm('Remover este membro? Perde o acesso de imediato.')) return; try { await api(`/api/admin/team/${id}`, { method: 'DELETE' }); toast('Membro removido'); loadTeam(); } catch (e) { toast(e.message, 'bad'); } }
async function changePass(e) {
  e.preventDefault();
  try { await api('/api/admin/me/password', { method: 'POST', body: { current: $('pwCur').value, next: $('pwNew').value } }); toast('Palavra-passe alterada'); $('pwCur').value = $('pwNew').value = ''; } catch (err) { toast(err.message, 'bad'); }
}

/* ================= COMMAND PALETTE ================= */
let palIdx = 0, palItems = [];
function openPalette() { closeMenus(); $('palBg').classList.add('on'); $('palIn').value = ''; palIdx = 0; renderPalette(); setTimeout(() => $('palIn').focus(), 30); }
function closePalette() { $('palBg').classList.remove('on'); }
function renderPalette() {
  const q = $('palIn').value.trim().toLowerCase(), pages = [];
  NAV.filter(n => n.id).forEach(n => { pages.push({ k: n.tag || 'Páginas', icon: n.icon, t: n.label, s: n.desc, run: () => go(n.id) }); (n.group || []).forEach(g => pages.push({ k: 'Páginas', icon: g.icon, t: g.label, s: g.desc, run: () => go(g.id, g.s) })); });
  const users = D ? D.users.map(u => ({ k: 'Utilizador', av: u.avatar, ini: initials(u), t: u.name, s: `@${u.username || ''} · ${u.email}`, run: () => { closePalette(); openUser(u.id); } })) : [];
  palItems = [...pages, ...(q ? users : users.slice(0, 3))].filter(i => !q || `${i.t} ${i.s}`.toLowerCase().includes(q)).slice(0, 30);
  palIdx = Math.min(palIdx, Math.max(0, palItems.length - 1));
  $('palList').innerHTML = palItems.length ? palItems.map((i, n) => `<button class="pal-i ${n === palIdx ? 'on' : ''}" data-n="${n}"><span class="pi" style="${i.av ? `background-image:url('${esc(i.av)}')` : ''}">${i.av ? '' : i.ini ? `<b style="font-size:10px">${esc(i.ini)}</b>` : ico(i.icon || 'i-file')}</span><span><b>${esc(i.t)}</b><span>${esc(i.s)}</span></span><small>${i.k}</small></button>`).join('') : '<div class="empty">Sem resultados</div>';
  $('palList').querySelectorAll('.pal-i').forEach(b => {
    b.onclick = () => palItems[Number(b.dataset.n)].run();
    b.onmouseenter = () => { palIdx = Number(b.dataset.n); $('palList').querySelectorAll('.pal-i').forEach(x => x.classList.toggle('on', x === b)); };
  });
}
function palKey(e) {
  if (e.key === 'ArrowDown') { palIdx = Math.min(palIdx + 1, palItems.length - 1); renderPalette(); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { palIdx = Math.max(palIdx - 1, 0); renderPalette(); e.preventDefault(); }
  else if (e.key === 'Enter' && palItems[palIdx]) { e.preventDefault(); palItems[palIdx].run(); }
  else if (e.key === 'Escape') closePalette();
}
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && D) { e.preventDefault(); openPalette(); }
  if (e.key === 'Escape') { closeDrawer(); closePalette(); closeModal(); closeMenus(); }
});

/* ================= BOOT ================= */
function start() {
  $('app').classList.remove('hidden');
  $('meAv').textContent = initials(ME);
  $('meName').textContent = ME.name.split(' ')[0];
  $('meRole').innerHTML = `${esc(ME.name)} · ${ROLE[ME.role] || ME.role}`;
  renderNav(); renderBell(); render();
  api('/api/admin/assistant/status').then(r => r.json()).then(st => { aiStatus = st; }).catch(() => {});
  setInterval(() => {
    const busy = $('drawer').classList.contains('on') || $('modalBg').classList.contains('on') || $('palBg').classList.contains('on') || (document.activeElement && document.activeElement.matches('input,select,textarea'));
    if (!busy) refresh();
  }, 20000);
}
(async function boot() {
  if (!TOKEN) { setTimeout(() => $('lgUser') && $('lgUser').focus(), 1600); return; }
  try {
    ME = (await (await api('/api/admin/me')).json()).admin;
    D = await (await api('/api/admin/data')).json(); lastFetch = Date.now();
    $('login').classList.add('hidden');
    start();
  } catch (_) {}
})();

let bcAudience = {};
async function loadBroadcast() {
  try {
    bcAudience = await (await api('/api/admin/push/audience')).json(); bcCount();
    const h = await (await api('/api/admin/push/history')).json();
    if ($('bcHist')) $('bcHist').innerHTML = h.length ? '<div class="sec">Últimos envios</div>' + h.slice(0, 5).map(x => `<div class="feed-i"><span class="fi">${ico('i-mail')}</span><div class="ft"><b>${esc(x.title)}</b><span>${esc(x.body)} · ${x.users} pessoas · ${dt(x.at)}</span></div></div>`).join('') : '';
  } catch (_) {}
}
function bcCount() {
  const k = $('bcAud') ? $('bcAud').value : 'all', n = bcAudience[k] || 0;
  if ($('bcPill')) { $('bcPill').className = 'pill ' + (bcAudience.all ? 'g' : 'n'); $('bcPill').textContent = (bcAudience.all || 0) + ' com notificações'; }
  if ($('bcBtn')) $('bcBtn').innerHTML = ico('i-mail') + `Enviar notificação · ${n} ${n === 1 ? 'pessoa' : 'pessoas'}`;
}
async function sendBroadcast() {
  const title = $('bcTitle').value.trim(), body = $('bcBody').value.trim(), audience = $('bcAud').value;
  if (!title || !body) return toast('Escreva o título e a mensagem.', 'bad');
  const n = bcAudience[audience] || 0;
  if (!n) return toast('Ninguém neste grupo tem as notificações ligadas.', 'bad');
  if (!confirm(`Enviar "${title}" para ${n} pessoa(s)?`)) return;
  const b = $('bcBtn'); b.disabled = true;
  try {
    const r = await (await api('/api/admin/push/broadcast', { method: 'POST', body: { title, body, audience } })).json();
    toast(`Enviada para ${r.users} pessoa(s)`); $('bcTitle').value = ''; $('bcBody').value = ''; loadBroadcast();
  } catch (e) { toast(e.message, 'bad'); }
  b.disabled = false;
}
async function loadHof() {
  try {
    const h = await (await api('/api/admin/hof')).json();
    $('hofPill').className = 'pill ' + (h.items.length ? 'g' : 'n'); $('hofPill').textContent = h.items.length ? h.items.length + ' pessoas' : 'Vazio';
    if ($('hofSrc')) { $('hofSrc').value = h.source || ''; $('hofPer').value = h.period || ''; $('hofTxt').value = h.items.map((x, i) => `${i + 1}. ${x.name} — @${x.username} — +$${x.profit.toLocaleString('en-US', { minimumFractionDigits: 2 })}`).join('\n'); }
  } catch (_) {}
}
function parseHof(txt) {
  return txt.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const parts = l.replace(/^\d+[.)]\s*/, '').split(/\s+[—–-]\s+/);
    const money = parts.find(x => /\$|\d[\d,.]*$/.test(x) && /\d/.test(x) && !x.startsWith('@')) || '';
    return { name: (parts[0] || '').trim(), username: ((parts.find(x => x.trim().startsWith('@')) || '').trim()), profit: Number(money.replace(/[^\d.]/g, '')) };
  });
}
async function saveHof(clear) {
  const items = clear ? [] : parseHof($('hofTxt').value);
  if (!clear && items.some(x => !x.name || !(x.profit > 0))) return toast('Há linhas sem nome ou sem lucro.', 'bad');
  try {
    await api('/api/admin/hof', { method: 'POST', body: { source: $('hofSrc').value, period: $('hofPer').value, items, confirm: $('hofOk').checked } });
    toast(clear ? 'Hall of Fame removido' : 'Hall of Fame guardado'); if (clear) $('hofTxt').value = ''; loadHof();
  } catch (e) { toast(e.message, 'bad'); }
}
async function loadMailStatus() {
  try {
    const st = await (await api('/api/admin/mail/status')).json();
    if (!$('mailPill')) return;
    $('mailPill').className = 'pill ' + (st.enabled ? 'g' : 'r'); $('mailPill').textContent = st.enabled ? 'Ligado' : 'Por configurar';
    $('mailInfo').innerHTML = st.enabled ? `Via ${esc(st.via)} · remetente ${esc(st.from || '—')}` + (st.lastError ? `<br><span class="down">Último erro: ${esc(st.lastError.message)}</span>` : '') : 'Sem email configurado: os clientes veem "contacte o suporte". Pode gerar o link à mão em Utilizadores → Ver → "Link para nova password".';
  } catch (_) {}
}
async function previewMail() {
  const b = $('mailPrevBtn'); b.disabled = true;
  try { await api('/api/admin/mail/preview', { method: 'POST', body: { to: $('mailTo').value, lang: 'pt' } }); toast('2 emails de exemplo enviados'); }
  catch (e) { toast(e.message, 'bad'); }
  b.disabled = false; loadMailStatus();
}
async function testMail() {
  const b = $('mailBtn'); b.disabled = true;
  try { await api('/api/admin/mail/test', { method: 'POST', body: { to: $('mailTo').value } }); toast('Email de teste enviado'); }
  catch (e) { toast(e.message, 'bad'); }
  b.disabled = false; loadMailStatus();
}
async function resetLink(id) {
  if (!confirm('Gerar um link para esta pessoa escolher uma nova password? É válido 30 minutos e só pode ser usado uma vez. Envie-o apenas ao dono da conta.')) return;
  try {
    const d = await (await api(`/api/admin/user/${id}/reset-link`, { method: 'POST' })).json();
    try { await navigator.clipboard.writeText(d.link); toast('Link copiado · válido 30 min'); } catch (_) { prompt('Copie o link:', d.link); }
  } catch (e) { toast(e.message, 'bad'); }
}
async function testSkrill() {
  const b = $('skrillTestBtn'); b.disabled = true; b.innerHTML = 'A testar…';
  try {
    const r = await (await api('/api/admin/skrill/test', { method: 'POST' })).json();
    $('skrillTest').innerHTML = `<div class="sec">Resultado</div>` + r.steps.map(x => `<div class="feed-i"><span class="fi" style="color:${x.ok ? 'var(--green)' : 'var(--red)'}">${ico(x.ok ? 'i-check' : 'i-x')}</span><div class="ft"><b>${esc(x.name)}</b><span>${esc(x.info)}</span></div></div>`).join('');
  } catch (e) { $('skrillTest').innerHTML = `<div class="feed-i"><div class="ft"><b>Erro</b><span>${esc(e.message)}</span></div></div>`; }
  b.disabled = false; b.innerHTML = ico('i-activity') + 'Testar ligação à Skrill';
}

async function testProvider(k) {
  const name = { stripe: 'Stripe', skrill: 'Skrill' }[k], b = $(k + 'TestBtn'); b.disabled = true; b.innerHTML = 'A testar…';
  try {
    const r = await (await api(`/api/admin/${k}/test`, { method: 'POST' })).json();
    $(k + 'Test').innerHTML = `<div class="sec">Resultado</div>` + r.steps.map(x => `<div class="feed-i"><span class="fi" style="color:${x.ok ? 'var(--green)' : 'var(--red)'}">${ico(x.ok ? 'i-check' : 'i-x')}</span><div class="ft"><b>${esc(x.name)}</b><span>${esc(x.info)}</span></div></div>`).join('');
  } catch (e) { $(k + 'Test').innerHTML = `<div class="feed-i"><div class="ft"><b>Erro</b><span>${esc(e.message)}</span></div></div>`; }
  b.disabled = false; b.innerHTML = ico('i-activity') + 'Testar ligação à ' + name;
}
