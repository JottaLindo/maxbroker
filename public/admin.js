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
let toastT;
function toast(msg, type = 'ok') { const t = $('toast'); t.innerHTML = ico(type === 'ok' ? 'i-check' : 'i-x') + esc(msg); t.className = 'toast on ' + type; clearTimeout(toastT); toastT = setTimeout(() => t.className = 'toast', 2600); }
function copyTxt(t) { if (navigator.clipboard) navigator.clipboard.writeText(t); toast('Copiado'); }

const PERIODS = { today: ['Hoje', 1], week: ['Esta semana', 7], month: ['Este mês', 30], year: ['Este ano', 365], all: ['Tudo', 0] };
let period = 'month';
const inPeriod = (date, days = PERIODS[period][1]) => !days || Date.now() - new Date(date) < days * 86400000;
const inPrev = (date, days = PERIODS[period][1]) => { if (!days) return false; const a = Date.now() - new Date(date); return a >= days * 86400000 && a < 2 * days * 86400000; };

/* ================= NAV ================= */
const NAV = [
  { sec: 'Principal' },
  { id: 'overview', label: 'Visão geral', icon: 'i-home', desc: 'Métricas principais e estado da plataforma' },
  { id: 'assistant', label: 'Assistente IA', icon: 'i-bot', desc: 'Pergunte sobre os dados da plataforma', tag: 'Ferramentas' },
  { id: 'users', label: 'Utilizadores', icon: 'i-users', desc: 'Gerir contas e acessos', group: [{ id: 'users', s: 'all', label: 'Todos', icon: 'i-user', desc: 'Todos os utilizadores' }, { id: 'users', s: 'blocked', label: 'Bloqueados', icon: 'i-user-x', desc: 'Contas bloqueadas' }] },
  { id: 'kyc', label: 'Verificações', icon: 'i-shield', desc: 'Rever documentos de identidade', count: () => D.users.filter(u => kst(u) === 'pending').length },
  { sec: 'Finanças' },
  { id: 'deposits', label: 'Depósitos', icon: 'i-in', desc: 'Pagamentos recebidos pela SumUp' },
  { id: 'withdrawals', label: 'Levantamentos', icon: 'i-out', desc: 'Pedidos de levantamento', count: () => D.withdrawals.filter(w => w.status === 'pending').length },
  { id: 'campaigns', label: 'Campanhas', icon: 'i-trend', desc: 'Origem dos clientes, códigos e links de anúncio' },
  { sec: 'Mercado' },
  { id: 'trades', label: 'Operações', icon: 'i-candles', desc: 'Operações abertas e histórico' },
  { id: 'markets', label: 'Mercados', icon: 'i-trend', desc: 'Payout e disponibilidade dos ativos' },
  { sec: 'Admin' },
  { id: 'settings', label: 'Definições', icon: 'i-gear', desc: 'Integrações e configuração' }
];
function renderNav() {
  $('navList').innerHTML = NAV.map(n => {
    if (n.sec) return `<div class="sb-sec">${n.sec}</div>`;
    const c = n.count ? n.count() : 0;
    if (n.group) {
      const open = openGroups[n.id];
      return `<button class="nv ${open ? 'open' : ''}" onclick="openGroups['${n.id}']=!openGroups['${n.id}']; renderNav()">${ico(n.icon)}${n.label}<svg class="i chev"><use href="#i-chev"/></svg></button>
        ${open ? `<div class="subnav">${n.group.map(g => `<button class="nv ${view === g.id && (sub[g.id] || 'all') === g.s ? 'on' : ''}" onclick="go('${g.id}','${g.s}')">${ico(g.icon)}${g.label}</button>`).join('')}</div>` : ''}`;
    }
    return `<button class="nv ${view === n.id ? 'on' : ''}" onclick="go('${n.id}')">${ico(n.icon)}${n.label}${c ? `<span class="cnt">${c}</span>` : ''}</button>`;
  }).join('');
}
function go(v, s) {
  view = v; if (s) sub[v] = s;
  if (v === 'settings') TEAM = null;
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
  const f = { overview: vOverview, assistant: vAssistant, users: vUsers, kyc: vKyc, deposits: vDeposits, withdrawals: vWithdrawals, trades: vTrades, markets: vMarkets, settings: vSettings, campaigns: vCampaigns }[view];
  $('content').innerHTML = f();
  $('foot').classList.toggle('hidden', view === 'assistant');
  if (view === 'users') applyUserFilters();
  if (view === 'overview') { tickClock(); renderTasks(); renderCal(); }
  if (view === 'assistant') afterAssistant();
  if (view === 'settings') { loadMailStatus(); loadHof(); loadBroadcast(); }
  if (view === 'campaigns') loadPromos();
  if (view === 'markets') loadFeed();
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

  return `<div class="page">
  ${crumbs('Painel')}
  <div class="ph"><div><h1>Visão geral</h1><p>Acompanhe as métricas principais e gira a plataforma</p></div>
    <div class="acts">
      <button class="btn btn-o" onclick="toggleMenu('period', event)">${ico('i-cal')}${PERIODS[period][0]}${ico('i-chev-d')}</button>
      <div class="menu hidden" id="m-period" style="top:40px;right:110px">${Object.entries(PERIODS).map(([k, [l]]) => `<button class="mi" onclick="period='${k}'; render()">${period === k ? ico('i-check') : '<span style="width:16px"></span>'}${l}</button>`).join('')}</div>
      <button class="btn btn-o" onclick="exportCsv()">${ico('i-download')}Exportar</button>
    </div></div>
  <div class="ov">
    <div class="col">
      <div class="card hero">
        <div class="hero-top">
          <div>
            <h2>${greet}, ${esc(ME.name.split(' ')[0])}</h2>
            <div class="sub">Pronto para mais um dia produtivo? ${ico('i-pen', 'width:13px;height:13px')}</div>
            <div class="clock" id="clock">--:--</div>
          </div>
          <div class="hero-viz"><span class="lbl">Depósitos · últimos 14 dias</span>${bars(dep14.map(d => d.label), dep14.map(d => d.v), '#3F3F46', 92, money0, true)}</div>
        </div>
        <div class="minis">
          <div class="mini"><div class="mt"><span class="mi2">${ico('i-users')}</span>Utilizadores</div><div class="mv"><b>${users.length.toLocaleString('pt-PT')}</b>${delta(newP)}</div></div>
          <div class="mini"><div class="mt"><span class="mi2">${ico('i-in')}</span>Depósitos</div><div class="mv"><b>${money0(depP)}</b>${delta(chg(depP, depPrev), '%')}</div></div>
          <div class="mini"><div class="mt"><span class="mi2">${ico('i-shield')}</span>Verificados</div><div class="mv"><b>${pct(verified, users.length)}%</b><span class="delta dim">${verified}/${users.length}</span></div></div>
          <div class="mini"><div class="mt"><span class="mi2">${ico('i-out')}</span>Levant. pendentes</div><div class="mv"><b>${wdPend.length}</b><span class="delta ${wdPend.length ? 'down' : 'dim'}">${money0(wdPend.reduce((s, w) => s + w.amount, 0))}</span></div></div>
        </div>
      </div>
      <div class="row2">
        <div class="card">
          <div class="ch"><div><b>Tarefas rápidas</b><span>As suas tarefas do dia</span></div></div>
          <div class="tabs2"><button id="tkA" onclick="taskTab='active'; renderTasks()">${ico('i-clock')}<span>Ativas (<span id="tkAn">0</span>)</span></button><button id="tkD" onclick="taskTab='done'; renderTasks()">${ico('i-check')}<span>Concluídas (<span id="tkDn">0</span>)</span></button></div>
          <form class="task-in" onsubmit="addTask(event)"><input class="inp" id="taskIn" placeholder="Adicionar tarefa rápida…" maxlength="120"><button class="btn" type="submit" aria-label="Adicionar">${ico('i-plus')}</button></form>
          <div class="tasks" id="tasks"></div>
        </div>
        <div class="card">
          <div class="ch"><div><b>Calendário</b><span>${new Date().toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span></div></div>
          <div id="cal"></div>
        </div>
      </div>
      <div class="card">
        <div class="ch"><div><b>Atividade recente</b><span>Registos, depósitos, verificações e levantamentos</span></div><button class="btn btn-gh" onclick="go('users','all')">Ver tudo${ico('i-chev')}</button></div>
        ${feedHtml(7)}
      </div>
    </div>
    <div class="col">
      <div class="card">
        <div class="ch"><div><b>Novos registos</b><span>Últimos 14 dias</span></div><button class="btn btn-gh" onclick="go('users','all')">Ver${ico('i-chev')}</button></div>
        ${line(reg14.map(d => d.label), reg14.map(d => d.v), '#60A5FA', 170, v => Math.round(v))}
        <div class="ins">
          <div class="ins-i"><span class="ii" style="color:var(--blue)">${ico('i-users')}</span><div><b>Registos</b><span>Últimos 14 dias</span></div><em>${reg14.reduce((x, d) => x + d.v, 0)}</em></div>
          <div class="ins-i"><span class="ii" style="color:var(--green)">${ico('i-activity')}</span><div><b>Ativos esta semana</b><span>Fizeram login nos últimos 7 dias</span></div><em>${active7}</em></div>
          <div class="ins-i"><span class="ii">${ico('i-scale')}</span><div><b>Resultado contas reais</b><span>Total acumulado</span></div><em class="${house >= 0 ? 'up' : 'down'}">${usd(house, 0)}</em></div>
        </div>
      </div>
      <div class="card">
        <div class="ch"><div><b>Análise de receita</b><span>Depósitos confirmados por semana</span></div>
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
    <div class="ai-top"><span class="model"><i style="${off ? 'background:var(--text-3)' : ''}"></i>${aiStatus && aiStatus.enabled ? 'Claude · ' + esc(aiStatus.model) : 'Assistente IA'}</span>
      <button class="ib" onclick="aiMsgs=[]; render()" title="Nova conversa">${ico('i-new')}</button></div>
    <div class="ai-body" id="aiBody">
      ${aiMsgs.length ? `<div class="msgs">${aiMsgs.map(mm => mm.role === 'user' ? `<div class="m-user">${esc(mm.content)}</div>` : `<div class="m-ai">${orb('sm')}<div class="txt">${md(mm.content)}</div></div>`).join('')}${aiBusy ? `<div class="m-ai">${orb('sm busy')}<div class="txt dim">A analisar os dados…</div></div>` : ''}</div>`
        : `<div class="ai-hello">${orb()}<h2>Que bom ver-te, ${esc(ME.name.split(' ')[0])}.</h2>
            ${off ? `<p class="muted" style="max-width:440px;line-height:1.6">Para ligar o assistente, adicione <span class="mono">ANTHROPIC_API_KEY</span> no Render → Environment. Ele lê os dados da plataforma e responde com resumos e gráficos.</p>` : `<div class="sugs">${sugs.map(s => `<button data-q="${esc(s)}" onclick="askAI(this.dataset.q)">${esc(s)}</button>`).join('')}</div>`}</div>`}
    </div>
    <form class="ai-in" onsubmit="event.preventDefault(); askAI()">
      <textarea id="aiIn" rows="1" placeholder="Pergunte qualquer coisa…" oninput="this.style.height='auto'; this.style.height=this.scrollHeight+'px'" onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault(); askAI()}"></textarea>
      <button class="send" type="submit" ${aiBusy ? 'disabled' : ''} aria-label="Enviar">${ico('i-send')}</button>
    </form>
    <div class="ai-foot">O assistente só lê dados. As alterações fazem-se nas páginas do painel.</div>
  </div>`;
}
async function afterAssistant() {
  const b = $('aiBody'); if (b) b.scrollTop = b.scrollHeight;
  if (!aiStatus) { try { aiStatus = await (await api('/api/admin/assistant/status')).json(); } catch (_) { aiStatus = { enabled: false }; } if (view === 'assistant') render(); }
}
async function askAI(q) {
  const text = (q || ($('aiIn') && $('aiIn').value) || '').trim();
  if (!text || aiBusy) return;
  if (aiStatus && !aiStatus.enabled) return toast('Adicione ANTHROPIC_API_KEY no Render', 'bad');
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
function vKyc() {
  const tab = sub.kyc || 'pending', all = D.users.filter(u => u.kyc && !u.kyc.manual).sort((a, b) => new Date(b.kyc.submittedAt) - new Date(a.kyc.submittedAt));
  const list = tab === 'all' ? all : all.filter(u => u.kyc.status === tab), n = s => all.filter(u => u.kyc.status === s).length;
  return `<div class="page">${crumbs('Painel', 'Verificações')}
  <div class="ph"><div><h1>Verificações de identidade</h1><p>Rever documentos, confirmar maioridade e libertar levantamentos</p></div></div>
  <div class="tabs">${[['pending', 'Em análise'], ['approved', 'Aprovadas'], ['rejected', 'Rejeitadas'], ['all', 'Todas']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" onclick="go('kyc','${k}')">${l}<span class="n">${k === 'all' ? all.length : n(k)}</span></button>`).join('')}</div>
  <div class="tbl"><table><thead><tr><th>Utilizador</th><th>Nome legal</th><th>Idade</th><th>Documento</th><th>Residência</th><th>Submetido</th><th>Estado</th><th style="text-align:right">Ações</th></tr></thead><tbody>
  ${list.length ? list.map(u => { const p = u.kyc.personal, d = u.kyc.document; return `<tr><td>${uCell(u)}</td><td>${esc(p.firstName)} ${esc(p.lastName)}</td><td class="${p.age < 18 ? 'down' : ''}">${esc(p.age)}</td><td>${DOC[d.type] || esc(d.type)}<br><span class="dim mono" style="font-size:11px">${esc(d.number)}</span></td><td class="muted">${esc(region(p.country))}</td><td class="muted">${dt(u.kyc.submittedAt)}</td><td>${kycPill(u)}</td><td><div class="ra"><button class="btn btn-gh" onclick="openKyc('${u.id}')">${ico('i-eye')}Rever</button></div></td></tr>`; }).join('') : `<tr><td colspan="8"><div class="empty">Nada por aqui</div></td></tr>`}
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
    ${pend ? `<div class="sec">Decisão</div><input class="inp" id="rejReason" placeholder="Motivo da rejeição (obrigatório para rejeitar)">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px"><button class="btn btn-r" style="padding:10px" onclick="decideKyc('${u.id}','rejected')">${ico('i-x')}Rejeitar</button><button class="btn btn-g" style="padding:10px" onclick="decideKyc('${u.id}','approved')">${ico('i-check')}Aprovar</button></div>` : ''}`);
  files.forEach(async w => { try { const url = await loadDoc(u.id, w), el = $('doc-' + w); if (el) { el.innerHTML = `<span>${names[w]}</span><img src="${url}" alt="">`; el.dataset.url = url; } } catch (_) { const el = $('doc-' + w); if (el) el.innerHTML = `<span>${names[w]}</span>Indisponível`; } });
}
function zoomDoc(w) { const el = $('doc-' + w), url = el && el.dataset.url; if (!url) return; const lb = document.createElement('div'); lb.className = 'lightbox'; lb.innerHTML = `<img src="${url}" alt="">`; lb.onclick = () => lb.remove(); document.body.appendChild(lb); }
async function decideKyc(id, status) {
  const reason = $('rejReason') ? $('rejReason').value.trim() : '';
  if (status === 'rejected' && !reason) { $('rejReason').focus(); return toast('Indique o motivo da rejeição', 'bad'); }
  try { await api(`/api/admin/kyc/${id}`, { method: 'POST', body: { status, reason } }); toast(status === 'approved' ? 'Verificação aprovada' : 'Verificação rejeitada'); closeDrawer(); await refresh(); } catch (e) { toast(e.message, 'bad'); }
}

/* ================= DEPOSITS ================= */
const statCard = (icon, label, v, note) => `<div class="stat"><div class="st"><span class="si">${ico(icon)}</span>${label}</div><b>${v}</b><small>${note}</small></div>`;
function vDeposits() {
  const tab = sub.deposits || 'all', list = D.payments.filter(p => tab === 'all' || p.status === tab).slice().reverse(), paid = D.payments.filter(p => p.status === 'paid');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return `<div class="page">${crumbs('Painel', 'Finanças', 'Depósitos')}
  <div class="ph"><div><h1>Depósitos</h1><p>Pagamentos pela SumUp · ${D.sumup.enabled ? `<span class="up">ligado (${esc(D.sumup.currency)})</span>` : '<span class="down">por configurar</span>'}</p></div></div>
  <div class="stats">${statCard('i-in', 'Total creditado', usd(paid.reduce((s, p) => s + (p.creditedUsd || 0), 0)), `${paid.length} pagamentos`)}${statCard('i-cal', 'Hoje', usd(paid.filter(p => new Date(p.paidAt) >= today).reduce((s, p) => s + (p.creditedUsd || 0), 0)), 'Creditado hoje')}${statCard('i-clock', 'Pendentes', D.payments.filter(p => p.status === 'pending').length, 'Checkouts por concluir')}${statCard('i-wallet', 'Bónus MAX100', usd(paid.reduce((s, p) => s + (p.bonusUsd || 0), 0)), 'Total atribuído')}</div>
  <div class="tabs">${[['all', 'Todos'], ['paid', 'Pagos'], ['pending', 'Pendentes'], ['failed', 'Falhados'], ['expired', 'Expirados']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" onclick="go('deposits','${k}')">${l}</button>`).join('')}</div>
  <div class="tbl"><table><thead><tr><th>Utilizador</th><th>Pago</th><th>Creditado</th><th>Bónus</th><th>Estado</th><th>Data</th><th>Referência</th></tr></thead><tbody>
  ${list.length ? list.map(p => `<tr><td>${uCell(userById(p.userId))}</td><td>${cur(p.amount, p.currency)}</td><td class="up">${p.creditedUsd ? usd(p.creditedUsd) : '—'}</td><td>${p.bonusUsd ? usd(p.bonusUsd) : '—'}</td><td>${stPill(p.status)}</td><td class="muted">${dt(p.createdAt)}</td><td class="mono dim" style="font-size:11px">${esc(p.id)}</td></tr>`).join('')
    : `<tr><td colspan="7"><div class="empty">${D.sumup.enabled ? 'Ainda sem depósitos' : 'Configure a SumUp em Definições para receber depósitos'}</div></td></tr>`}
  </tbody></table></div></div>`;
}

/* ================= WITHDRAWALS ================= */
function vWithdrawals() {
  const tab = sub.withdrawals || 'pending', list = D.withdrawals.filter(w => tab === 'all' || w.status === tab).slice().reverse();
  const pend = D.withdrawals.filter(w => w.status === 'pending'), paidW = D.withdrawals.filter(w => w.status === 'paid');
  return `<div class="page">${crumbs('Painel', 'Finanças', 'Levantamentos')}
  <div class="ph"><div><h1>Levantamentos</h1><p>O valor fica retido até marcar como pago ou rejeitar (rejeitar devolve o saldo)</p></div></div>
  <div class="stats">${statCard('i-out', 'Por pagar', pend.length, usd(pend.reduce((s, w) => s + w.amount, 0)))}${statCard('i-check', 'Pagos', paidW.length, usd(paidW.reduce((s, w) => s + w.amount, 0)))}${statCard('i-x', 'Rejeitados', D.withdrawals.filter(w => w.status === 'rejected').length, 'Valor devolvido')}${statCard('i-shield', 'Clientes verificados', D.users.filter(u => kst(u) === 'approved').length, 'Podem levantar')}</div>
  <div class="tabs">${[['pending', 'Pendentes'], ['paid', 'Pagos'], ['rejected', 'Rejeitados'], ['all', 'Todos']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" onclick="go('withdrawals','${k}')">${l}</button>`).join('')}</div>
  <div class="tbl"><table><thead><tr><th>Utilizador</th><th>Valor</th><th>Método</th><th>Destino</th><th>Pedido</th><th>Estado</th><th style="text-align:right">Ações</th></tr></thead><tbody>
  ${list.length ? list.map(w => `<tr><td>${uCell(userById(w.userId))}</td><td><b>${usd(w.amount)}</b></td><td>${esc(w.method)}</td><td><span class="mono" style="font-size:11.5px">${esc(w.destination)}</span><button class="ib" style="width:26px;height:26px;display:inline-grid;vertical-align:middle" data-v="${esc(w.destination)}" onclick="copyTxt(this.dataset.v)">${ico('i-copy')}</button></td><td class="muted">${dt(w.createdAt)}</td><td>${stPill(w.status)}</td>
    <td><div class="ra">${w.status === 'pending' && can() ? `<button class="btn btn-g" onclick="decideWd('${w.id}','paid')">${ico('i-check')}Pago</button><button class="btn btn-o" onclick="decideWd('${w.id}','rejected')">${ico('i-x')}Rejeitar</button>` : w.status === 'pending' ? '<span class="dim">Só administradores</span>' : `<span class="dim">${dt(w.reviewedAt)}${w.reviewedBy ? ' · ' + esc(w.reviewedBy) : ''}</span>`}</div></td></tr>`).join('')
    : `<tr><td colspan="7"><div class="empty">Nada por aqui</div></td></tr>`}
  </tbody></table></div></div>`;
}
async function decideWd(id, status) {
  if (!confirm(status === 'paid' ? 'Confirma que já enviou este pagamento ao cliente?' : 'Rejeitar e devolver o valor ao saldo do cliente?')) return;
  try { await api(`/api/admin/withdrawals/${id}`, { method: 'POST', body: { status } }); toast(status === 'paid' ? 'Marcado como pago' : 'Levantamento rejeitado'); await refresh(); } catch (e) { toast(e.message, 'bad'); }
}

/* ================= TRADES ================= */
function vTrades() {
  const acc = sub.trades || 'real', closed = D.trades.filter(t => acc === 'all' || t.accountType === acc).slice(-300).reverse(), open = D.openTrades.filter(t => acc === 'all' || t.accountType === acc);
  const res = closed.reduce((s, t) => s + (t.amount - t.payoutReturn), 0), wins = closed.filter(t => t.result === 'WIN').length;
  const row = (t, isOpen) => `<tr><td>${uCell(userById(t.userId))}</td><td><b>${esc(t.symbol)}</b></td><td><span class="pill ${t.direction === 'CALL' ? 'g' : 'r'}">${t.direction === 'CALL' ? 'Subir' : 'Descer'}</span></td><td>${usd(t.amount)}</td>
    <td class="muted mono">${t.entryPrice} → ${isOpen ? '…' : t.closePrice}</td>
    <td>${isOpen ? '<span class="pill b">Aberta</span>' : `<span class="${t.result === 'WIN' ? 'up' : t.result === 'LOSS' ? 'down' : ''}">${usd(t.payoutReturn - t.amount)}</span>`}</td>
    <td><span class="pill ${t.accountType === 'real' ? 'g' : 'a'}">${t.accountType === 'real' ? 'Real' : 'Demo'}</span></td><td class="muted">${isOpen ? Math.max(0, Math.ceil((t.expiresAt - Date.now()) / 1000)) + 's' : dt(t.closedAt)}</td></tr>`;
  return `<div class="page">${crumbs('Painel', 'Mercado', 'Operações')}
  <div class="ph"><div><h1>Operações</h1><p>Abertas em tempo real e histórico recente</p></div><div class="tabs2">${[['real', 'Real'], ['demo', 'Demo'], ['all', 'Todas']].map(([k, l]) => `<button class="${acc === k ? 'on' : ''}" onclick="go('trades','${k}')">${l}</button>`).join('')}</div></div>
  <div class="stats">${statCard('i-activity', 'Abertas agora', open.length, usd(open.reduce((s, t) => s + t.amount, 0)) + ' em jogo')}${statCard('i-candles', 'Volume', usd(closed.reduce((s, t) => s + t.amount, 0)), closed.length + ' operações')}${statCard('i-scale', 'Resultado da casa', `<span class="${res >= 0 ? 'up' : 'down'}">${usd(res)}</span>`, 'Nas operações listadas')}${statCard('i-gauge', 'Acerto dos clientes', pct(wins, closed.length) + '%', `${wins} ganhas`)}</div>
  <div class="tbl"><table><thead><tr><th>Utilizador</th><th>Mercado</th><th>Direção</th><th>Valor</th><th>Entrada → Fecho</th><th>Resultado</th><th>Conta</th><th>Fecho</th></tr></thead><tbody>
  ${open.map(t => row(t, true)).join('')}${closed.slice(0, 150).map(t => row(t, false)).join('')}
  ${!open.length && !closed.length ? '<tr><td colspan="8"><div class="empty">Sem operações</div></td></tr>' : ''}
  </tbody></table></div></div>`;
}

/* ================= MARKETS ================= */
const CAT = { crypto: 'Cripto', forex: 'Forex', commodities: 'Matérias-primas', indices: 'Índices' };
function vMarkets() {
  return `<div class="page">${crumbs('Painel', 'Mercado', 'Mercados')}
  <div class="ph"><div><h1>Mercados</h1><p>Payout e disponibilidade de cada ativo (aplica-se em tempo real)</p></div><span class="pill n" id="feedPill">Coinbase…</span></div>
  <div class="tbl"><table><thead><tr><th>Ativo</th><th>Categoria</th><th>Preço</th><th>Hoje</th><th>Payout %</th><th>Ativo</th><th style="text-align:right">Ações</th></tr></thead><tbody>
  ${Object.entries(D.assets).map(([s, a]) => { const c = (a.price - a.dayOpen) / a.dayOpen * 100; return `<tr><td><b>${esc(s)}</b><br><span class="dim" style="font-size:11.5px">${esc(a.name)}</span></td><td class="muted">${CAT[a.category] || esc(a.category)}</td><td class="mono">${a.price}${a.live ? ' <span class="pill g" style="font-size:10px;padding:2px 6px">LIVE</span>' : ''}</td><td class="${c >= 0 ? 'up' : 'down'}">${c >= 0 ? '+' : ''}${c.toFixed(2)}%</td><td><input class="num" id="pay-${esc(s)}" type="number" min="10" max="98" value="${a.payout}"></td><td><button class="switch ${a.active ? 'on' : ''}" id="act-${esc(s)}" onclick="this.classList.toggle('on')" aria-label="Ativo"></button></td><td><div class="ra">${can() ? `<button class="btn btn-o" data-s="${esc(s)}" onclick="saveAsset(this.dataset.s)">Guardar</button>` : ''}</div></td></tr>`; }).join('')}
  </tbody></table></div></div>`;
}
async function loadFeed() {
  try {
    const f = await (await api('/api/admin/feed')).json(), el = $('feedPill'); if (!el) return;
    el.className = 'pill ' + (f.connected && f.liveCount ? 'g' : 'n');
    el.textContent = f.connected && f.liveCount ? `Coinbase ao vivo · ${f.liveCount}/${f.cryptoCount} cripto` : f.connected ? 'Coinbase a ligar…' : 'Coinbase desligada (preços simulados)';
  } catch (_) {}
}
async function saveAsset(sym) {
  const payout = Number(document.getElementById('pay-' + sym).value), active = document.getElementById('act-' + sym).classList.contains('on');
  if (!(payout >= 10 && payout <= 98)) return toast('Payout entre 10 e 98', 'bad');
  try { await api('/api/admin/asset', { method: 'POST', body: { symbol: sym, payout, active } }); toast(`${sym} atualizado`); await refresh(); } catch (e) { toast(e.message, 'bad'); }
}

/* ================= SETTINGS ================= */
let TEAM = null;
const ACTIONS = { login: 'entrou no painel', balance: 'alterou saldo', user_create: 'criou utilizador', user_block: 'bloqueou', user_unblock: 'desbloqueou', kyc_approved: 'aprovou verificação', kyc_rejected: 'rejeitou verificação', withdrawal_paid: 'pagou levantamento', withdrawal_rejected: 'rejeitou levantamento', market_update: 'alterou mercado', team_create: 'adicionou membro', team_update: 'editou membro', team_delete: 'removeu membro', password_change: 'mudou a palavra-passe' };
async function loadTeam() { try { TEAM = await (await api('/api/admin/team')).json(); } catch (_) { TEAM = { team: [], log: [] }; } if (view === 'settings') render(); }
function vSettings() {
  if (!TEAM) loadTeam();
  const hook = location.origin + '/api/sumup/webhook', row = (k, v) => `<div>${k}</div><div>${v}</div>`;
  const rolePill = r => `<span class="pill ${r === 'owner' ? 'g' : r === 'admin' ? 'b' : 'n'}">${ROLE[r] || r}</span>`;
  const team = TEAM ? TEAM.team : [];
  return `<div class="page">${crumbs('Painel', 'Admin', 'Definições')}
  <div class="ph"><div><h1>Definições</h1><p>Equipa, segurança e integrações</p></div></div>
  <div class="row2">
    <div class="card span2">
      <div class="ch"><div><b>Equipa</b><span>Cada membro entra com o seu utilizador e palavra-passe</span></div>${isOwner() ? `<button class="btn btn-w" onclick="openMember()">${ico('i-plus')}Adicionar membro</button>` : ''}</div>
      <div class="team-row"><div class="uav">AD</div><div class="tr-m"><b>Administrador principal</b><span>@admin · entra com a ADMIN_KEY do Render</span></div>${rolePill('owner')}</div>
      ${!TEAM ? '<div class="empty">A carregar…</div>' : team.map(a => `<div class="team-row"><div class="uav">${esc(initials(a))}</div><div class="tr-m"><b>${esc(a.name)}${a.id === ME.id ? ' <span class="dim">(tu)</span>' : ''}</b><span>@${esc(a.username)} · ${a.lastLoginAt ? 'último acesso há ' + ago(a.lastLoginAt) : 'ainda não entrou'}</span></div>${a.disabled ? '<span class="pill r">Desativado</span>' : ''}${rolePill(a.role)}${isOwner() ? `<button class="ib" data-id="${a.id}" onclick="memberMenu(event, this.dataset.id)">${ico('i-dots-v')}</button>` : ''}</div>`).join('')}
      <div class="dim" style="font-size:12px;margin-top:10px;line-height:1.6"><b style="color:var(--text-2)">Proprietário</b>: tudo, incluindo gerir a equipa · <b style="color:var(--text-2)">Administrador</b>: tudo exceto a equipa · <b style="color:var(--text-2)">Suporte</b>: consulta e verificações de identidade</div>
    </div>
    <div class="card">
      <div class="ch"><div><b>A minha conta</b><span>${esc(ME.name)} · @${esc(ME.username)}</span></div>${rolePill(ME.role)}</div>
      ${ME.id === 'master' ? '<p class="muted" style="line-height:1.6">A conta principal entra com o utilizador <span class="mono">admin</span> e a <span class="mono">ADMIN_KEY</span>. Para mudar a palavra-passe, altere a variável no Render.</p>'
        : `<form onsubmit="changePass(event)"><label class="dim" style="font-size:12px;display:block;margin-bottom:6px">Palavra-passe atual</label><input class="inp" id="pwCur" type="password" autocomplete="current-password" required>
          <label class="dim" style="font-size:12px;display:block;margin:10px 0 6px">Nova palavra-passe (8+ caracteres)</label><input class="inp" id="pwNew" type="password" autocomplete="new-password" minlength="8" required>
          <button class="btn btn-w btn-full" type="submit">${ico('i-key')}Mudar palavra-passe</button></form>`}
    </div>
    <div class="card">
      <div class="ch"><div><b>Registo de atividade</b><span>Últimas ações da equipa</span></div></div>
      ${!TEAM ? '<div class="empty">A carregar…</div>' : TEAM.log.length ? TEAM.log.slice(0, 25).map(l => `<div class="log-i"><time>${dt(l.at)}</time><span><b>@${esc(l.admin || 'sistema')}</b> ${ACTIONS[l.action] || esc(l.action)} <span class="dim">${esc(l.details)}</span></span></div>`).join('') : '<div class="empty">Sem registos</div>'}
    </div>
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
    <div class="card"><div class="ch"><div><b>Email · recuperar password</b><span>Envio dos links de nova password</span></div><span id="mailPill" class="pill n">…</span></div>
      <p class="muted" style="line-height:1.7">Render → Environment. Recomendado no plano grátis do Render: Brevo — <span class="mono">BREVO_API_KEY</span> + <span class="mono">MAIL_FROM</span> (email remetente verificado na Brevo). Gmail/SMTP (<span class="mono">SMTP_HOST</span>, <span class="mono">SMTP_USER</span>, <span class="mono">SMTP_PASS</span>) só funciona com o Render pago.</p>
      <div id="mailInfo" class="muted" style="font-size:12.5px;margin:6px 0"></div>
      ${can() ? `<div style="display:flex;gap:8px"><input class="inp" id="mailTo" type="email" placeholder="Enviar email de teste para…" style="flex:1"><button class="btn btn-w" id="mailBtn" onclick="testMail()">${ico('i-activity')}Testar</button></div>
      <button class="btn btn-o btn-full" id="mailPrevBtn" onclick="previewMail()" style="margin-top:8px">${ico('i-mail')}Enviar exemplos (boas-vindas + recuperação)</button>
      <div class="muted" style="font-size:12px;margin-top:6px">Ver no browser: <a href="/api/email-preview/welcome?lang=pt" target="_blank">boas-vindas</a> · <a href="/api/email-preview/reset?lang=pt" target="_blank">recuperação</a></div>` : ''}</div>
    <div class="card"><div class="ch"><div><b>Notificações</b><span>Enviar para o telemóvel dos utilizadores</span></div><span id="bcPill" class="pill n">…</span></div>
      ${can() ? `<input class="inp" id="bcTitle" maxlength="60" placeholder="Título (ex.: Novo mercado disponível 🚀)" style="width:100%">
      <textarea class="inp" id="bcBody" rows="3" maxlength="180" placeholder="Mensagem (até 180 caracteres)" style="width:100%;margin-top:8px;font-family:inherit;resize:vertical"></textarea>
      <select class="inp" id="bcAud" style="width:100%;margin-top:8px" onchange="bcCount()"><option value="all">Todos com notificações ligadas</option><option value="depositors">Só quem já depositou</option><option value="nodeposit">Só quem ainda não depositou</option><option value="inactive">Sem abrir a app há 7+ dias</option></select>
      <button class="btn btn-w btn-full" id="bcBtn" style="margin-top:8px" onclick="sendBroadcast()">${ico('i-mail')}Enviar notificação</button>
      <p class="muted" style="font-size:12px;margin-top:6px">Vai igual para todos, sem tradução automática. No máximo um envio a cada 10 minutos.</p>
      <div id="bcHist"></div>` : ''}</div>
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
