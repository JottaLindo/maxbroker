// Asset icons shared with the landing page (copied from the trade room).
const FX_FLAGS = {
  USD: '<rect width="40" height="40" fill="#F3F4F6"/><g fill="#C8102E"><rect y="0" width="40" height="4.4"/><rect y="8.8" width="40" height="4.4"/><rect y="17.6" width="40" height="4.4"/><rect y="26.4" width="40" height="4.4"/><rect y="35.2" width="40" height="4.8"/></g><rect width="20" height="22" fill="#1D3A8A"/><g fill="#FFF"><circle cx="5" cy="5" r="1.2"/><circle cx="11" cy="5" r="1.2"/><circle cx="17" cy="5" r="1.2"/><circle cx="8" cy="10" r="1.2"/><circle cx="14" cy="10" r="1.2"/><circle cx="5" cy="15" r="1.2"/><circle cx="11" cy="15" r="1.2"/><circle cx="17" cy="15" r="1.2"/></g>',
  EUR: '<rect width="40" height="40" fill="#1E3FAF"/><g fill="#FFD23F">' + Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return `<circle cx="${(20 + Math.cos(a) * 10).toFixed(2)}" cy="${(20 + Math.sin(a) * 10).toFixed(2)}" r="1.7"/>`; }).join('') + '</g>',
  GBP: '<rect width="40" height="40" fill="#1A2F7A"/><path d="M0 0L40 40M40 0L0 40" stroke="#FFF" stroke-width="7"/><path d="M0 0L40 40M40 0L0 40" stroke="#C8102E" stroke-width="2.5"/><path d="M20 0V40M0 20H40" stroke="#FFF" stroke-width="11"/><path d="M20 0V40M0 20H40" stroke="#C8102E" stroke-width="6"/>',
  JPY: '<rect width="40" height="40" fill="#F5F5F5"/><circle cx="20" cy="20" r="9" fill="#C8102E"/>',
  AUD: '<rect width="40" height="40" fill="#1A2F7A"/><path d="M0 0L18 18M18 0L0 18" stroke="#FFF" stroke-width="3"/><path d="M9 0V18M0 9H18" stroke="#FFF" stroke-width="5"/><path d="M9 0V18M0 9H18" stroke="#C8102E" stroke-width="2.5"/><g fill="#FFF"><circle cx="30" cy="12" r="1.8"/><circle cx="33" cy="22" r="1.8"/><circle cx="27" cy="28" r="1.8"/><circle cx="12" cy="30" r="2.6"/></g>',
  CAD: '<rect width="40" height="40" fill="#FFF"/><rect width="10" height="40" fill="#D52B1E"/><rect x="30" width="10" height="40" fill="#D52B1E"/><path d="M20 10l2 4 3-1-1 6 3-1-1 3 2 1-6 4v4h-2v-4l-6-4 2-1-1-3 3 1-1-6 3 1z" fill="#D52B1E"/>',
  CHF: '<rect width="40" height="40" fill="#D52B1E"/><path d="M17 9h6v8h8v6h-8v8h-6v-8H9v-6h8z" fill="#FFF"/>',
  NZD: '<rect width="40" height="40" fill="#1A2F7A"/><path d="M0 0L18 18M18 0L0 18" stroke="#FFF" stroke-width="3"/><path d="M9 0V18M0 9H18" stroke="#FFF" stroke-width="5"/><path d="M9 0V18M0 9H18" stroke="#C8102E" stroke-width="2.5"/><g fill="#C8102E" stroke="#FFF" stroke-width=".8"><circle cx="30" cy="11" r="2"/><circle cx="34" cy="20" r="2"/><circle cx="26" cy="21" r="2"/><circle cx="30" cy="31" r="2.2"/></g>',
  MXN: '<rect width="40" height="40" fill="#FFF"/><rect width="13.4" height="40" fill="#006847"/><rect x="26.6" width="13.4" height="40" fill="#CE1126"/><circle cx="20" cy="20" r="4" fill="#8B5A2B"/>',
  BRL: '<rect width="40" height="40" fill="#009C3B"/><path d="M20 6L36 20 20 34 4 20z" fill="#FFDF00"/><circle cx="20" cy="20" r="7.5" fill="#002776"/><path d="M12.8 18.5c4.5-1.3 9.8-.6 14.2 2" stroke="#FFF" stroke-width="1.4" fill="none"/>',
  ZAR: '<rect width="40" height="40" fill="#FFF"/><rect width="40" height="14" fill="#E03C31"/><rect y="26" width="40" height="14" fill="#001489"/><path d="M0 0L20 20 0 40z" fill="#FFB81C"/><path d="M0 4L16 20 0 36z" fill="#000"/><path d="M14 13H40V27H14L20 20z" fill="#007749"/>',
  TRY: '<rect width="40" height="40" fill="#E30A17"/><circle cx="17" cy="20" r="9" fill="#FFF"/><circle cx="19.3" cy="20" r="7.2" fill="#E30A17"/><path d="M27.5 20l-4.6 1.5 2.8-3.9v4.8l-2.8-3.9z" fill="#FFF"/>',
  FR: '<rect width="13.4" height="40" fill="#002395"/><rect x="13.3" width="13.4" height="40" fill="#FFF"/><rect x="26.6" width="13.4" height="40" fill="#ED2939"/>',
  DE: '<rect width="40" height="13.4" fill="#111"/><rect y="13.3" width="40" height="13.4" fill="#DD0000"/><rect y="26.6" width="40" height="13.4" fill="#FFCE00"/>'
};

let iconSeq = 0;
function flagCircle(code, cx, cy, r) {
  const id = 'fc' + (iconSeq++);
  return `<clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>
    <g clip-path="url(#${id})"><g transform="translate(${cx - r} ${cy - r}) scale(${(r * 2) / 40})">${FX_FLAGS[code]}</g></g>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#06090F" stroke-width="1.6"/>`;
}

function coin(bg, inner, bg2) {
  const id = 'cg' + (iconSeq++);
  return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="${bg2 || bg}"/></linearGradient></defs>
    <circle cx="20" cy="20" r="20" fill="url(#${id})"/>${inner}`;
}

const ICONS = {
  'BTC/USDC': () => coin('#F7931A', '<path d="M15.5 11.5h6.2c2.6 0 4.3 1.4 4.3 3.6 0 1.5-.8 2.5-2 3 1.7.4 2.8 1.6 2.8 3.4 0 2.6-2 4.2-4.9 4.2h-6.4zM18.6 14.2v3.6h2.6c1.2 0 1.9-.7 1.9-1.8s-.7-1.8-1.9-1.8zm0 6.1v3.9h3c1.3 0 2.1-.7 2.1-1.95s-.8-1.95-2.1-1.95z" fill="#FFF"/><path d="M19 9v3M22.5 9v3M19 25.5v3M22.5 25.5v3" stroke="#FFF" stroke-width="1.8" stroke-linecap="round"/>', '#E07B0C'),
  'ETH/USDC': () => coin('#7B8FF0', '<path d="M20 7l-7.5 12.6L20 24l7.5-4.4z" fill="#FFF"/><path d="M20 7v17l7.5-4.4z" fill="#C9D2FF"/><path d="M20 25.6l-7.5-4.4L20 33l7.5-11.8z" fill="#FFF"/><path d="M20 25.6V33l7.5-11.8z" fill="#C9D2FF"/>', '#4F63D6'),
  'SOL/USDC': () => { const g = 'sg' + (iconSeq++); return `<defs><linearGradient id="${g}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#9945FF"/><stop offset="1" stop-color="#14F195"/></linearGradient></defs><circle cx="20" cy="20" r="20" fill="#0B0F1A"/><g fill="url(#${g})"><path d="M13 12.5h15.5l-2.5 3H10.5z"/><path d="M10.5 18.5H26l2.5 3H13z"/><path d="M13 24.5h15.5l-2.5 3H10.5z"/></g>`; },
  'XRP/USDC': () => coin('#2A313B', '<path d="M11.5 12.5l5.2 5c1.8 1.7 4.8 1.7 6.6 0l5.2-5M11.5 27.5l5.2-5c1.8-1.7 4.8-1.7 6.6 0l5.2 5" stroke="#FFF" stroke-width="2.6" fill="none" stroke-linecap="round"/>', '#14181E'),
  'BNB/USDC': () => coin('#F3BA2F', '<g fill="#1A1203"><path d="M20 15.5l4.5 4.5-4.5 4.5-4.5-4.5z"/><path d="M20 8.5l7 7-2.2 2.2L20 12.9l-4.8 4.8-2.2-2.2z"/><path d="M20 31.5l-7-7 2.2-2.2 4.8 4.8 4.8-4.8 2.2 2.2z"/><path d="M9 20l2.2-2.2 2.2 2.2-2.2 2.2zM26.6 20l2.2-2.2L31 20l-2.2 2.2z"/></g>', '#E2A713'),
  'ADA/USDC': () => coin('#1F4FE0', '<g fill="#FFF"><circle cx="20" cy="20" r="3.2"/>' + Array.from({ length: 6 }, (_, i) => { const a = i / 6 * Math.PI * 2; return `<circle cx="${(20 + Math.cos(a) * 7.5).toFixed(2)}" cy="${(20 + Math.sin(a) * 7.5).toFixed(2)}" r="2"/>`; }).join('') + Array.from({ length: 6 }, (_, i) => { const a = (i + .5) / 6 * Math.PI * 2; return `<circle cx="${(20 + Math.cos(a) * 12.5).toFixed(2)}" cy="${(20 + Math.sin(a) * 12.5).toFixed(2)}" r="1.2"/>`; }).join('') + '</g>', '#0B2E9E'),
  'DOGE/USDC': () => coin('#D9B648', '<path d="M14.5 11.5h5.8c5 0 8.2 3.3 8.2 8.5s-3.2 8.5-8.2 8.5h-5.8zm3.5 3.2v10.6h2.2c3 0 4.7-2 4.7-5.3s-1.7-5.3-4.7-5.3z" fill="#FFF"/><path d="M12 20h9" stroke="#FFF" stroke-width="2.2" stroke-linecap="round"/>', '#B8952C'),
  'LTC/USDC': () => coin('#5B7FC4', '<path d="M17.2 10.5h3.6l-2.4 10 4.2-1.6-.7 2.6-4.2 1.6-1.1 4.4h11l-.9 3.5H11.8l1.7-6.6-3 1.1.7-2.6 3-1.1z" fill="#FFF"/>', '#2F548F'),
  'XAU/USD': () => { const g = 'gg' + (iconSeq++); return `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE38A"/><stop offset="1" stop-color="#C98E12"/></linearGradient></defs><circle cx="20" cy="20" r="20" fill="#2A2210"/><path d="M8.5 27l3.6-8h15.8l3.6 8z" fill="url(#${g})"/><path d="M12.1 19l3-6.5h9.8l3 6.5z" fill="url(#${g})" opacity=".85"/><path d="M15.1 12.5h9.8" stroke="#FFF4C4" stroke-width="1.2" stroke-linecap="round"/>`; },
  'XAG/USD': () => { const g = 'ag' + (iconSeq++); return `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F4F6FA"/><stop offset="1" stop-color="#8E99AE"/></linearGradient></defs><circle cx="20" cy="20" r="20" fill="#1B202B"/><path d="M8.5 27l3.6-8h15.8l3.6 8z" fill="url(#${g})"/><path d="M12.1 19l3-6.5h9.8l3 6.5z" fill="url(#${g})" opacity=".85"/><path d="M15.1 12.5h9.8" stroke="#FFF" stroke-width="1.2" stroke-linecap="round"/>`; },
  'WTI/USD': () => { const g = 'og' + (iconSeq++); return `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3A3F4B"/><stop offset="1" stop-color="#0A0C10"/></linearGradient></defs><circle cx="20" cy="20" r="20" fill="#2B1D0C"/><path d="M20 8.5c4.5 6 7.5 10 7.5 14a7.5 7.5 0 0 1-15 0c0-4 3-8 7.5-14z" fill="url(#${g})" stroke="#FFB020" stroke-width="1.4"/><path d="M16.5 23.5a3.5 3.5 0 0 0 3 3" stroke="#FFB020" stroke-width="1.6" stroke-linecap="round" fill="none"/>`; },
  'US500': () => `<circle cx="20" cy="20" r="20" fill="#13203F"/><path d="M8 26l6-5 4 3 6-7 8 5" stroke="#38BDF8" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><text x="20" y="15" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="700" fill="#FFF">500</text>${flagCircle('USD', 31, 31, 7)}`,
  'US100': () => `<circle cx="20" cy="20" r="20" fill="#1A1440"/><path d="M8 27l5-3 5 1 5-7 4 2 5-6" stroke="#A78BFA" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><text x="19" y="14.5" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="700" fill="#FFF">100</text>${flagCircle('USD', 31, 31, 7)}`,
  'DE40': () => `<circle cx="20" cy="20" r="20" fill="#2A1414"/><path d="M8 25l6-2 5 2 5-6 8 1" stroke="#FFCE00" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><text x="19" y="14.5" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="9" font-weight="700" fill="#FFF">40</text>${flagCircle('DE', 31, 31, 7)}`
};

// Generic coin: brand-like colours with the ticker (no third-party logos).
function tick(bg, bg2, label, fg = '#FFF', size) {
  const fs = size || (label.length <= 2 ? 14 : label.length === 3 ? 11.5 : label.length === 4 ? 9.5 : 8);
  return coin(bg, `<text x="20" y="${20 + fs * .36}" text-anchor="middle" font-family="Inter, sans-serif" font-weight="800" font-size="${fs}" fill="${fg}" letter-spacing="-.3">${label}</text>`, bg2);
}
const idxIcon = (bg, stroke, label, flag) => `<circle cx="20" cy="20" r="20" fill="${bg}"/><path d="M8 26l6-4 5 2 5-7 8 4" stroke="${stroke}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><text x="19" y="14.5" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="${label.length > 3 ? 7.5 : 8.5}" font-weight="700" fill="#FFF">${label}</text>${flagCircle(flag, 31, 31, 7)}`;
Object.assign(ICONS, {
  'AVAX/USDC': () => coin('#E84142', '<path d="M20 10l9 16h-5.6L20 19.8 16.6 26H11z" fill="#FFF"/>', '#B92B2C'),
  'DOT/USDC': () => coin('#E6007A', '<g fill="#FFF"><ellipse cx="20" cy="11.5" rx="4.6" ry="2.6"/><ellipse cx="20" cy="28.5" rx="4.6" ry="2.6"/><ellipse cx="12.6" cy="15.8" rx="4.6" ry="2.6" transform="rotate(-60 12.6 15.8)"/><ellipse cx="27.4" cy="15.8" rx="4.6" ry="2.6" transform="rotate(60 27.4 15.8)"/><ellipse cx="12.6" cy="24.2" rx="4.6" ry="2.6" transform="rotate(60 12.6 24.2)"/><ellipse cx="27.4" cy="24.2" rx="4.6" ry="2.6" transform="rotate(-60 27.4 24.2)"/></g>', '#A30057'),
  'LINK/USDC': () => coin('#2A5ADA', '<path d="M20 9l9.5 5.5v11L20 31l-9.5-5.5v-11z" fill="none" stroke="#FFF" stroke-width="3"/>', '#1A3FA8'),
  'SHIB/USDC': () => tick('#F7A21B', '#D9480F', 'SHIB'),
  'UNI/USDC': () => tick('#FF007A', '#C2005D', 'UNI'),
  'ATOM/USDC': () => coin('#2E3148', '<g fill="none" stroke="#FFF" stroke-width="1.5"><ellipse cx="20" cy="20" rx="11" ry="4.2"/><ellipse cx="20" cy="20" rx="11" ry="4.2" transform="rotate(60 20 20)"/><ellipse cx="20" cy="20" rx="11" ry="4.2" transform="rotate(-60 20 20)"/></g><circle cx="20" cy="20" r="2.2" fill="#FFF"/>', '#16182A'),
  'NEAR/USDC': () => coin('#111418', '<path d="M13 28V12l14 16V12" stroke="#FFF" stroke-width="3.2" fill="none" stroke-linejoin="round" stroke-linecap="round"/>', '#000'),
  'APT/USDC': () => coin('#0E1A1F', '<g fill="#FFF"><rect x="11" y="13" width="18" height="2.6" rx="1.3"/><rect x="11" y="18.7" width="18" height="2.6" rx="1.3"/><rect x="11" y="24.4" width="18" height="2.6" rx="1.3"/></g>', '#000'),
  'ARB/USDC': () => coin('#213147', '<path d="M20 9l9.5 5.5v11L20 31l-9.5-5.5v-11z" fill="none" stroke="#28A0F0" stroke-width="2.4"/><path d="M17 26l5-12M21.5 26l3.5-8" stroke="#FFF" stroke-width="2.6" stroke-linecap="round"/>', '#121C2B'),
  'OP/USDC': () => tick('#FF0420', '#C20015', 'OP'),
  'PEPE/USDC': () => tick('#3B9C36', '#22691F', 'PEPE'),
  'SUI/USDC': () => coin('#4DA2FF', '<path d="M20 9.5c4.8 5.5 7.5 9.5 7.5 13a7.5 7.5 0 0 1-15 0c0-3.5 2.7-7.5 7.5-13z" fill="#FFF"/><path d="M15.5 23.5c2.8 1.6 6.2 1.6 9 0" stroke="#4DA2FF" stroke-width="1.8" fill="none" stroke-linecap="round"/>', '#2B7FE0'),
  'BCH/USDC': () => coin('#0AC18E', '<text x="20" y="26" text-anchor="middle" font-family="Inter" font-weight="900" font-size="17" fill="#FFF" transform="rotate(-14 20 20)">B</text>', '#078A65'),
  'XLM/USDC': () => coin('#14161B', '<circle cx="20" cy="20" r="9" fill="none" stroke="#FFF" stroke-width="2"/><path d="M9 24.5l22-9M9 20.5l22-9" stroke="#FFF" stroke-width="2" stroke-linecap="round"/>', '#000'),
  'HBAR/USDC': () => coin('#222', '<path d="M14.5 11v18M25.5 11v18M14.5 17h11M14.5 23h11" stroke="#FFF" stroke-width="2.6" stroke-linecap="round"/>', '#000'),
  'AAVE/USDC': () => coin('#B6509E', '<path d="M12.5 28l7.5-17 7.5 17M15.5 22h9" stroke="#FFF" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>', '#2EBAC6'),
  'ETC/USDC': () => coin('#3AB83A', '<path d="M20 7l-7.5 12.6L20 24l7.5-4.4z" fill="#FFF"/><path d="M20 25.6l-7.5-4.4L20 33l7.5-11.8z" fill="#E1F7E1"/>', '#207A20'),
  'FIL/USDC': () => tick('#0090FF', '#0060B0', 'FIL'),
  'BRENT/USD': () => { const g = 'bg' + (iconSeq++); return `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3A3F4B"/><stop offset="1" stop-color="#0A0C10"/></linearGradient></defs><circle cx="20" cy="20" r="20" fill="#0C1A2B"/><rect x="12" y="10" width="16" height="21" rx="3" fill="url(#${g})" stroke="#38BDF8" stroke-width="1.4"/><path d="M12 15h16M12 26h16" stroke="#38BDF8" stroke-width="1.4"/>`; },
  'XPT/USD': () => { const g = 'pg' + (iconSeq++); return `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E6ECF5"/><stop offset="1" stop-color="#6F7E96"/></linearGradient></defs><circle cx="20" cy="20" r="20" fill="#172031"/><path d="M8.5 27l3.6-8h15.8l3.6 8z" fill="url(#${g})"/><text x="20" y="16.5" text-anchor="middle" font-family="Inter" font-weight="800" font-size="7" fill="#C9D3E3">Pt</text>`; },
  'NGAS/USD': () => `<circle cx="20" cy="20" r="20" fill="#0D1B33"/><path d="M20 8.5c2 4 6.5 6.5 6.5 12.5a6.5 6.5 0 0 1-13 0c0-3 1.5-5 3-6.5.3 2.5 1.5 3.5 2.5 3.5 0-3.5-.5-6 1-9.5z" fill="#3B82F6"/><path d="M20 19c1.2 2 3 3 3 5.3a3 3 0 0 1-6 0c0-1.6 1.6-3 3-5.3z" fill="#93C5FD"/>`,
  'COPPER/USD': () => { const g = 'cu' + (iconSeq++); return `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6B08A"/><stop offset="1" stop-color="#A4501F"/></linearGradient></defs><circle cx="20" cy="20" r="20" fill="#2A160C"/><path d="M8.5 27l3.6-8h15.8l3.6 8z" fill="url(#${g})"/><text x="20" y="16.5" text-anchor="middle" font-family="Inter" font-weight="800" font-size="7" fill="#F6B08A">Cu</text>`; },
  'UK100': () => idxIcon('#14183A', '#F87171', '100', 'GBP'),
  'JP225': () => idxIcon('#2A1418', '#FB7185', '225', 'JPY'),
  'FR40': () => idxIcon('#121C3A', '#60A5FA', '40', 'FR'),
  'EU50': () => idxIcon('#101C44', '#FFD23F', '50', 'EUR'),
  'US30': () => idxIcon('#13203F', '#34D399', '30', 'USD'),
  'AAPL': () => tick('#3A3F47', '#16181C', 'AAPL'),
  'TSLA': () => tick('#E31937', '#9E0F25', 'TSLA'),
  'NVDA': () => tick('#76B900', '#4E7A00', 'NVDA'),
  'AMZN': () => tick('#FF9900', '#C26F00', 'AMZN', '#111'),
  'MSFT': () => tick('#0078D4', '#00509A', 'MSFT'),
  'GOOGL': () => tick('#4285F4', '#2A5DC8', 'GOOGL'),
  'META': () => tick('#0866FF', '#0447B8', 'META'),
  'NFLX': () => tick('#E50914', '#990009', 'NFLX'),
  'AMD': () => tick('#1C1C1C', '#000', 'AMD'),
  'COIN': () => tick('#0052FF', '#0039B3', 'COIN'),
  'JPM': () => tick('#5B4A3A', '#2E241B', 'JPM'),
  'KO': () => tick('#E41E2B', '#A3121C', 'KO')
});

const LANGS_I = { en: 0, pt: 1, es: 2, fr: 3 };
const CUR_NAMES = {"USD": ["US Dollar", "Dólar americano", "Dólar estadounidense", "Dollar américain"], "EUR": ["Euro", "Euro", "Euro", "Euro"], "GBP": ["British Pound", "Libra esterlina", "Libra esterlina", "Livre sterling"], "JPY": ["Japanese Yen", "Iene japonês", "Yen japonés", "Yen japonais"], "CHF": ["Swiss Franc", "Franco suíço", "Franco suizo", "Franc suisse"], "CAD": ["Canadian Dollar", "Dólar canadiano", "Dólar canadiense", "Dollar canadien"], "AUD": ["Australian Dollar", "Dólar australiano", "Dólar australiano", "Dollar australien"], "NZD": ["New Zealand Dollar", "Dólar neozelandês", "Dólar neozelandés", "Dollar néo-zélandais"], "MXN": ["Mexican Peso", "Peso mexicano", "Peso mexicano", "Peso mexicain"], "BRL": ["Brazilian Real", "Real brasileiro", "Real brasileño", "Réal brésilien"], "ZAR": ["South African Rand", "Rand sul-africano", "Rand sudafricano", "Rand sud-africain"], "TRY": ["Turkish Lira", "Lira turca", "Lira turca", "Livre turque"]};
const MKT_NAMES = {"XAU/USD": ["Gold", "Ouro", "Oro", "Or"], "XAG/USD": ["Silver", "Prata", "Plata", "Argent"], "WTI/USD": ["Crude Oil WTI", "Petróleo WTI", "Petróleo WTI", "Pétrole WTI"], "BRENT/USD": ["Brent Crude Oil", "Petróleo Brent", "Petróleo Brent", "Pétrole Brent"], "XPT/USD": ["Platinum", "Platina", "Platino", "Platine"], "NGAS/USD": ["Natural Gas", "Gás natural", "Gas natural", "Gaz naturel"], "COPPER/USD": ["Copper", "Cobre", "Cobre", "Cuivre"], "US500": ["US 500", "EUA 500", "EE. UU. 500", "États-Unis 500"], "US100": ["US Tech 100", "EUA Tecnologia 100", "EE. UU. Tecnología 100", "États-Unis Tech 100"], "DE40": ["Germany 40", "Alemanha 40", "Alemania 40", "Allemagne 40"], "UK100": ["UK 100", "Reino Unido 100", "Reino Unido 100", "Royaume-Uni 100"], "JP225": ["Japan 225", "Japão 225", "Japón 225", "Japon 225"], "FR40": ["France 40", "França 40", "Francia 40", "France 40"], "EU50": ["Euro Stoxx 50", "Euro Stoxx 50", "Euro Stoxx 50", "Euro Stoxx 50"], "US30": ["Wall Street 30", "Wall Street 30", "Wall Street 30", "Wall Street 30"]};
function aName(sym) {
  const a = assets[sym]; if (!a) return sym;
  const li = LANGS_I[lang] || 0;
  if (MKT_NAMES[sym]) return MKT_NAMES[sym][li];
  if (a.category === 'forex') { const [b, q] = sym.split('/'); if (CUR_NAMES[b] && CUR_NAMES[q]) return `${CUR_NAMES[b][li]} / ${CUR_NAMES[q][li]}`; }
  return a.name;
}
function assetIcon(sym, cls = 'aico') {
  let inner;
  if (ICONS[sym]) inner = ICONS[sym]();
  else if (sym.includes('/')) {
    const [b, q] = sym.split('/');
    if (FX_FLAGS[b] && FX_FLAGS[q]) inner = flagCircle(b, 15, 15, 13.5) + flagCircle(q, 26, 26, 12.5);
  }
  if (!inner) inner = `<circle cx="20" cy="20" r="20" fill="#1E2536"/><text x="20" y="24.5" text-anchor="middle" font-family="Inter" font-weight="800" font-size="12" fill="#FFF">${sym.slice(0, 3)}</text>`;
  return `<svg class="${cls}" viewBox="0 0 40 40">${inner}</svg>`;
}
