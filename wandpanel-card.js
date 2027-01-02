/*
 * Wandpanel für Home Assistant. Version 1.26
 * Findet Räume, Lichter, Kalender, Aufgaben, Wetter, Alarmanlage und Schloss selbst.
 * Einbau: Ressource (JavaScript-Modul), danach Karte "type: custom:wandpanel-card".
 */
const VERSION = '1.26.0';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const num = (v, digits) => (Number(Number(v).toFixed(digits)) || 0).toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const dead = (st) => !st || st.state === 'unavailable' || st.state === 'unknown';

const WEATHER = {
  'clear-night': 'Klare Nacht', cloudy: 'Bewölkt', exceptional: 'Unwetter', fog: 'Nebel', hail: 'Hagel',
  lightning: 'Gewitter', 'lightning-rainy': 'Gewitter mit Regen', partlycloudy: 'Leicht bewölkt', pouring: 'Starkregen',
  rainy: 'Regen', snowy: 'Schnee', 'snowy-rainy': 'Schneeregen', sunny: 'Sonnig', windy: 'Windig', 'windy-variant': 'Windig',
};
const ALARM = {
  disarmed: 'Unscharf', armed_home: 'Scharf, zu Hause', armed_away: 'Scharf, abwesend', armed_night: 'Scharf, Nacht',
  armed_vacation: 'Scharf, Urlaub', armed_custom_bypass: 'Scharf', arming: 'Wird scharf', pending: 'Eingang offen',
  disarming: 'Wird unscharf', triggered: 'ALARM',
};
const LOCK = {
  locked: 'Abgeschlossen', unlocked: 'Aufgeschlossen', locking: 'Schließt ab', unlocking: 'Schließt auf',
  open: 'Tür offen', opening: 'Öffnet', jammed: 'Klemmt',
};
/* Kalenderfarben nach Name. Eigene Werte: calendar_colors: { Name: '#rrggbb' }. Der Rest bekommt COLORS der Reihe nach. */
const CAL_COLORS = [
  [/urlaub/i, '#ff5d5d'], [/ferien|feiertag/i, '#a9d0ff'], [/famil/i, '#4f9bff'],
  [/dienst.*intern/i, '#5fdc86'], [/dienst.*extern/i, '#f4e04d'], [/^haus\b/i, '#a7b4ba'],
];
const COLORS = ['#5fe3ea', '#ff8a4c', '#c9b6ff', '#ff9bc4'];

/* Müllabfuhr erkennt das Panel am Titel des Termins. */
const WASTE = /^\s*(müll)?abfuhr\b|restmüll|biomüll|biotonne|gelber? (sack|tonne)|blaue tonne|papiertonne|altpapier|sperrmüll|grünschnitt|schadstoffmobil/i;
const SEVERITY = { Minor: 1, Moderate: 2, Severe: 3, Extreme: 4 };
const proper = (t) => String(t || 'Warnung').toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(Und|Mit|Vor|Von|In)\b/g, (m) => m.toLowerCase());
const load = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
const wmo = (c, day) => {
  if (c === 0) return day ? 'Sonnig' : 'Klar';
  if (c === 1) return day ? 'Meist sonnig' : 'Meist klar';
  return { 2: 'Wolkig', 3: 'Bedeckt', 45: 'Nebel', 48: 'Reifnebel', 51: 'Leichter Niesel', 53: 'Niesel', 55: 'Starker Niesel', 56: 'Eisniesel', 57: 'Eisniesel', 61: 'Leichter Regen', 63: 'Regen', 65: 'Starkregen', 66: 'Eisregen', 67: 'Eisregen', 71: 'Leichter Schnee', 73: 'Schnee', 75: 'Starker Schnee', 77: 'Schneegriesel', 80: 'Leichte Schauer', 81: 'Schauer', 82: 'Starke Schauer', 85: 'Schneeschauer', 86: 'Schneeschauer', 95: 'Gewitter', 96: 'Gewitter, Hagel', 99: 'Gewitter, Hagel' }[c] || 'Unklar';
};
const wxIcon = (c, day, size) => {
  const cloud = 'M7 17.5h10a4 4 0 0 0 .6-7.9A6 6 0 0 0 6.2 10 3.8 3.8 0 0 0 7 17.5z', up = 'M7 14.5h10a3.6 3.6 0 0 0 .6-7.1A5.6 5.6 0 0 0 6.8 7.9 3.4 3.4 0 0 0 7 14.5z';
  const sun = '<circle cx="12" cy="12" r="4.2"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>', moon = '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>';
  const p = c <= 1 ? (day ? sun : moon) : c === 2 ? `<path d="${day ? 'M8.5 7.6a3.6 3.6 0 0 1 6.3-1.6M9.6 2.6l.5 1.4M4.4 6l1.3.8M15.6 2.9l-.7 1.3' : 'M13.5 3.5a4.6 4.6 0 0 0 4.7 4.6'}"/><path d="M7 19h10a3.7 3.7 0 0 0 .6-7.3A5.6 5.6 0 0 0 6.8 12.2 3.4 3.4 0 0 0 7 19z"/>`
    : c === 3 ? `<path d="${cloud}"/>` : c < 50 ? '<path d="M4 8h16M6 12h14M4 16h13M8 20h9"/>'
      : c >= 95 ? `<path d="${up}"/><path d="M12.5 14.5L10 18.5h3.5L11 22.5"/>`
        : (c >= 71 && c <= 77) || c === 85 || c === 86 ? `<path d="${up}"/><path d="M8 18v.01M12 18v.01M16 18v.01M10 21.4v.01M14 21.4v.01" stroke-width="2.6" stroke-linecap="round"/>`
          : `<path d="${up}"/><path d="M8.5 17.5l-1 3M12.5 17.5l-1 3${[51, 53, 61, 80].includes(c) ? '' : 'M16.5 17.5l-1 3'}"/>`;
  return `<svg class="wi" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">${p}</svg>`;
};
const line = (p) => p.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
const bar = (x, y, w, h) => { const q = Math.min(3, w / 2, h); return `M${x.toFixed(1)} ${(y + h).toFixed(1)}v${(q - h).toFixed(1)}q0 ${-q} ${q} ${-q}h${(w - 2 * q).toFixed(1)}q${q} 0 ${q} ${q}v${(h - q).toFixed(1)}z`; };
/* Orte zur Orientierung auf der Radarkarte. */
const CITIES = [['Stuttgart', 48.78, 9.18], ['Ulm', 48.4, 9.99], ['Augsburg', 48.37, 10.9], ['München', 48.14, 11.58], ['Memmingen', 47.98, 10.18], ['Ravensburg', 47.78, 9.61], ['Konstanz', 47.66, 9.18], ['Freiburg', 48, 7.85], ['Karlsruhe', 49.01, 8.4], ['Heilbronn', 49.14, 9.22], ['Aalen', 48.84, 10.09], ['Reutlingen', 48.49, 9.21], ['Kempten', 47.73, 10.32], ['Nürnberg', 49.45, 11.08], ['Würzburg', 49.79, 9.95], ['Frankfurt', 50.11, 8.68], ['Mannheim', 49.49, 8.47], ['Ingolstadt', 48.76, 11.42], ['Regensburg', 49.01, 12.1], ['Passau', 48.57, 13.46], ['Hof', 50.31, 11.91], ['Saarbrücken', 49.24, 6.99], ['Trier', 49.76, 6.64], ['Köln', 50.94, 6.96], ['Dortmund', 51.51, 7.47], ['Münster', 51.96, 7.63], ['Kassel', 51.31, 9.49], ['Erfurt', 50.98, 11.03], ['Leipzig', 51.34, 12.37], ['Dresden', 51.05, 13.74], ['Berlin', 52.52, 13.4], ['Magdeburg', 52.13, 11.63], ['Hannover', 52.37, 9.73], ['Bremen', 53.08, 8.8], ['Hamburg', 53.55, 9.99], ['Kiel', 54.32, 10.14], ['Rostock', 54.09, 12.1]];

/* Designs. Eigene Gestaltung, angelehnt an Stilrichtungen. Voreinstellung per Zeile design: cyber | matrix | sport | japandi. */
const DESIGNS = {
  cyber: { name: 'Cyberpunk', font: 'Chakra+Petch:wght@400;500;600', v: "--acc:#f4e04d;--fill:#f4e04d;--on:#0b1217;--bg:#06090c;--pan:#0b1217;--tile:#14212a;--btn:#1a2a32;--line:#27414b;--edge:#3d6470;--tx:#e9f4f6;--mut:#9fb8c0;--cy:#5fe3ea;--warn:#f4e04d;--red:#ff5d5d;--clk:#f4e04d;--we:#ff8a8a;--rad:0px;--rb:0px;--font:'Chakra Petch';--num:'Chakra Petch';--ibg:#000;--itx:#d9e6e9;--iacc:#f4e04d;--imut:#9fb8c0;--alarm:#3a0808;--c1:#c98500;--c2:#3987e5;--land:grayscale(1) invert(1) brightness(.75)" },
  matrix: { name: 'Punktmatrix', font: 'Doto:wght@700;900&family=Space+Grotesk:wght@400;500;600', v: "--acc:#fff;--fill:#fff;--on:#000;--bg:#000;--pan:#101010;--tile:#1c1c1c;--btn:#292929;--line:#101010;--edge:transparent;--tx:#fff;--mut:#a6a6a6;--cy:#fff;--warn:#ffc24d;--red:#ff5247;--clk:#fff;--we:#ff5247;--rad:24px;--rb:16px;--font:'Space Grotesk';--num:'Doto';--ibg:#000;--itx:#fff;--iacc:#fff;--imut:#a6a6a6;--alarm:#4a0500;--c1:#c98500;--c2:#3987e5;--land:grayscale(1) invert(1) brightness(.75)" },
  sport: { name: 'Sportwagen', font: 'Saira:ital,wght@0,400;0,500;0,600;1,500;1,600', v: "--acc:#ff6a5e;--fill:#d5001c;--on:#fff;--bg:#0c0d0f;--pan:#16181c;--tile:#212429;--btn:#2b2f35;--line:#2b2f35;--edge:transparent;--tx:#f5f5f3;--mut:#a9adb3;--cy:#8fd6ae;--warn:#ffb35c;--red:#ff6a5e;--clk:#f5f5f3;--we:#ff6a5e;--rad:6px;--rb:4px;--font:'Saira';--num:'Saira';--ibg:#000;--itx:#f5f5f3;--iacc:#f5f5f3;--imut:#a9adb3;--alarm:#4a0009;--c1:#c98500;--c2:#3987e5;--land:grayscale(1) invert(1) brightness(.75)" },
  japandi: { name: 'Japandi', font: 'Zen+Kaku+Gothic+New:wght@400;500;700&family=Shippori+Mincho:wght@500;600', v: "--acc:#7d4f33;--fill:#7d4f33;--on:#fff;--bg:#e9e1d5;--pan:#f8f4ec;--tile:#ece4d8;--btn:#e0d6c6;--line:#ddd2c2;--edge:transparent;--tx:#2e2a25;--mut:#665e53;--cy:#45633f;--warn:#97491f;--red:#ad2318;--clk:#2e2a25;--we:#a8412f;--rad:16px;--rb:12px;--font:'Zen Kaku Gothic New';--num:'Shippori Mincho';--ibg:#1f1b17;--itx:#e9dfd0;--iacc:#e6cfa8;--imut:#a99d8b;--alarm:#efb8ae;--c1:#b87400;--c2:#2a78d6;--land:grayscale(1) brightness(1.12)" },
};
const loadFont = (d) => {
  if (!DESIGNS[d] || document.getElementById(`wandpanel-font-${d}`)) return;
  const l = document.createElement('link');
  l.id = `wandpanel-font-${d}`; l.rel = 'stylesheet';
  l.href = `https://fonts.googleapis.com/css2?family=${DESIGNS[d].font}&display=swap`;
  document.head.appendChild(l);
};

const CSS = `
:host{display:block;${DESIGNS.cyber.v}}
${Object.entries(DESIGNS).map(([k, d]) => `:host([data-design="${k}"]),.sw[data-v="${k}"]{${d.v}}`).join('\n')}
*{box-sizing:border-box}
.root{background:var(--bg);background-image:linear-gradient(#0d161b 1px,transparent 1px),linear-gradient(90deg,#0d161b 1px,transparent 1px);background-size:48px 48px;color:var(--tx);font-family:var(--font),-apple-system,'Helvetica Neue',sans-serif;font-size:16px;line-height:1.35;padding:16px;display:grid;gap:12px;grid-template-columns:minmax(0,1fr);-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
button,input{font:inherit;color:inherit}
button{border:0;border-radius:var(--rb);margin:0;background:var(--btn);cursor:pointer;min-height:44px;touch-action:manipulation}
button:focus-visible,a:focus-visible,input:focus-visible{outline:2px solid var(--tx);outline-offset:-3px}
h2{margin:0;font-size:18px;font-weight:600}
.mut{color:var(--mut)}
.p{border-radius:var(--rad);background:var(--line);padding:1px;clip-path:polygon(0 0,calc(100% - 20px) 0,100% 20px,100% 100%,20px 100%,0 calc(100% - 20px));display:flex;min-width:0;min-height:0}
.i{border-radius:calc(var(--rad) - 1px);background:var(--pan);clip-path:polygon(0 0,calc(100% - 19.6px) 0,100% 19.6px,100% 100%,19.6px 100%,0 calc(100% - 19.6px));flex:1;min-width:0;min-height:0;padding:14px 16px;display:flex;flex-direction:column;gap:12px}
.scroll{overflow-y:auto;min-height:0;flex:1;scrollbar-width:none}
.scroll::-webkit-scrollbar{display:none}
.row{display:flex;justify-content:space-between;align-items:center;gap:12px}
.cut{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 32px}
.clock{font-size:66px;line-height:64px;font-weight:600;color:var(--clk);font-family:var(--num),var(--font),sans-serif;font-variant-numeric:tabular-nums}
.when{display:flex;align-items:center;gap:22px}
.when b{display:block;font-size:22px;font-weight:600;line-height:1.2}
.facts{display:flex;align-items:center;gap:20px}
.facts b{display:block;font-size:24px;font-weight:600;line-height:1.15}
.menu,.tool{width:48px;height:48px;display:none;align-items:center;justify-content:center;padding:0}
.tool{display:flex}
.tools{display:flex;gap:8px}
.days{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px}
.days button{padding:6px 0;background:var(--tile);text-align:center;line-height:1.25}
.days b{display:block;font-size:20px;font-weight:600}
.days small{font-size:14px}
.on{background:var(--fill)!important;color:var(--on)!important}
.ev{display:grid;grid-template-columns:52px 10px minmax(0,1fr);gap:10px;margin-bottom:12px;line-height:1.25}
.ev i{width:10px;height:10px;margin-top:6px}
.ev b{font-weight:600;font-variant-numeric:tabular-nums}
.ev small{font-size:14px;color:var(--mut)}
.task{width:100%;background:none;display:flex;align-items:center;gap:14px;text-align:left;padding:0;font-size:17px}
.task svg{flex:none}
.task.done{color:var(--mut);text-decoration:line-through}
.add{display:flex;gap:4px}
.add input{flex:1;min-width:0;height:44px;border:0;border-radius:var(--rb);background:var(--tile);padding:0 12px;font-size:16px;-webkit-user-select:text;user-select:text}
.add input::placeholder{color:var(--mut)}
.add button{width:48px;font-size:24px;padding:0}
.tabs{display:flex;gap:4px}
.tabs button{padding:0 16px;font-weight:600}
.tabs .on{background:var(--tx)!important;color:var(--bg)!important}
.rooms{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:88px;gap:8px}
.room{hyphens:auto;padding:9px 12px;display:flex;flex-direction:column;justify-content:space-between;text-align:left;background:var(--tile);min-height:0;min-width:0;overflow:hidden}
.room .row{min-width:0;width:100%;gap:6px}
.room .n{font-size:17px;font-weight:600;line-height:1.15;min-width:0;overflow-wrap:anywhere;hyphens:auto}
.room .t{font-size:21px;line-height:1.2;font-weight:600;font-variant-numeric:tabular-nums}
.room svg{flex:none}
.room.sel{box-shadow:inset 0 0 0 3px var(--cy)}
.room.lit{color:var(--acc);background:color-mix(in srgb,var(--acc) 16%,var(--pan));box-shadow:inset 0 0 0 1px var(--acc),inset 0 0 var(--gl) color-mix(in srgb,var(--acc) var(--gp),transparent)}
.room.lit.sel{box-shadow:inset 0 0 0 3px var(--acc),inset 0 0 var(--gl) color-mix(in srgb,var(--acc) var(--gp),transparent)}
.dim{padding:0}
.dim input{width:100%;height:44px;margin:0;accent-color:var(--fill)}
.bar{height:12px;background:var(--btn)}
.bar i{display:block;height:12px;background:var(--cy)}
.pv,.carrow b,.room .t,.two b,.facts b{font-family:var(--num),var(--font),sans-serif}
.pv{font-size:34px;line-height:1;font-weight:600;font-variant-numeric:tabular-nums}
.carrow{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.carrow b{display:block;font-size:26px;font-weight:600;line-height:1.25;font-variant-numeric:tabular-nums}
.car .btns{grid-auto-flow:row;grid-template-columns:1.45fr 1fr 1fr}
.car .btns.b2{grid-template-columns:1fr 1fr}
.car .btns.b4{grid-template-columns:1fr 1fr}
.car .btns button{font-size:14px;padding:0 2px}
.side h2{flex:none}
.evd{font-weight:600;color:var(--mut);margin:0 0 8px}
.evd+.evd,.ev+.evd,.none+.evd{margin-top:18px}
.none{color:var(--mut)}
.side .ev{grid-template-columns:10px minmax(0,1fr) auto;margin-bottom:9px;font-size:18px}
.side .ev i{margin-top:7px}
.side .ev b{font-size:17px}
.side .ev.long{font-size:16px;color:var(--mut);margin-bottom:5px}
.side .ev.long i{margin-top:6px}
.four{display:grid;grid-template-columns:1fr 1fr;gap:4px 14px}
.four b{display:block;font-size:24px;line-height:1.2;font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums;font-family:var(--num),var(--font),sans-serif}
.four span{font-size:14px}
.enp .i{justify-content:space-between}
#energy{display:flex;flex-direction:column;gap:6px}
#car{display:flex;flex-direction:column;gap:8px}
.carl{background:none;width:100%;padding:0;text-align:left;display:flex;flex-direction:column;gap:8px;justify-content:center}
.carl[aria-expanded="true"]{min-height:28px}
.carl .bar{width:100%}
.carl .row{width:100%}
.three{display:grid;grid-template-columns:repeat(3,auto);justify-content:space-between;gap:8px}
.three b{display:block;font-size:20px;line-height:1.25;font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums;font-family:var(--num),var(--font),sans-serif}
.three span{font-size:14px}
.camp .i{padding:10px;gap:8px}
.cpan{flex:1;min-height:220px;display:grid;gap:8px;grid-template-rows:minmax(0,1fr)}
.ctile.all{display:flex;align-items:center;justify-content:center;background:var(--btn);color:var(--tx);font-weight:600;font-size:15px;line-height:1.25;padding:0 6px}
.ctile{position:relative;overflow:hidden;padding:0;min-width:0;min-height:0;background:#000;color:#cfd8dc;font-size:14px;border-radius:var(--rb)}
.ctile img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ctile .no{padding:0 6px 18px;display:block}
.ctile .lab{position:absolute;left:0;right:0;bottom:0;padding:18px 9px 6px;display:flex;justify-content:space-between;gap:6px;color:#fff;background:linear-gradient(transparent,rgba(0,0,0,.8));text-align:left;line-height:1.2}
.ctile .lab b{font-weight:600;font-size:15px}
.car .btns button:disabled{opacity:.5}
.two{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.two b{display:block;font-size:20px;font-weight:600;font-variant-numeric:tabular-nums}
.two span{font-size:15px}
.sec{display:flex;flex-direction:column;gap:8px}
.state{font-size:24px;font-weight:600;line-height:1.2}
.sth{font-size:19px;font-weight:600;white-space:nowrap}
.ok{color:var(--cy)}.warn{color:var(--warn)}.bad{color:var(--red)}
.btns{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:4px}
.btns button{font-weight:600;padding:0 4px;font-size:15px}
.link{border-radius:var(--rb);display:flex;align-items:center;justify-content:center;min-height:44px;background:var(--btn);color:var(--tx);font-weight:600;text-decoration:none}
nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
nav button{border-radius:var(--rb);min-height:56px;font-size:18px;font-weight:600;padding:0 12px;clip-path:polygon(0 0,calc(100% - 12px) 0,100% 12px,100% 100%,12px 100%,0 calc(100% - 12px))}
.over{position:fixed;inset:0;z-index:30;display:none}
.over.show{display:flex}
.idle{background:var(--ibg);color:var(--itx);font-family:var(--font),-apple-system,'Helvetica Neue',sans-serif;flex-direction:column;justify-content:space-between;padding:5vmin;cursor:pointer;font-size:clamp(18px,2.3vw,30px);font-weight:500}
.idle .big{font-size:31vw;line-height:.85;font-weight:600;letter-spacing:-.03em;color:var(--iacc);font-family:var(--num),var(--font),sans-serif;font-variant-numeric:tabular-nums}
.idle .foot{display:flex;flex-wrap:wrap;gap:2vw 6vw}
.idle small{display:block;color:var(--imut);font-size:.75em}
.pin{z-index:36;background:rgba(0,0,0,.8);align-items:center;justify-content:center;font-family:var(--font),-apple-system,'Helvetica Neue',sans-serif;color:var(--tx);font-size:18px}
.box{border-radius:var(--rad);background:var(--pan);border:1px solid var(--line);padding:24px;width:320px;text-align:center}
.dots{height:44px;font-size:34px;letter-spacing:10px;color:var(--acc);line-height:44px}
.keys{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.keys button{padding:0}
.keys button{height:62px;font-size:24px;font-weight:600}
.keys .w{font-size:16px}
.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:40;border-radius:var(--rb);background:var(--tx);color:var(--bg);padding:12px 20px;font-weight:600;display:none;max-width:90vw}
.toast.show{display:block}
.month{background:var(--bg);color:var(--tx);font-family:var(--font),-apple-system,'Helvetica Neue',sans-serif;font-size:16px;flex-direction:column;gap:8px;padding:max(16px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));-webkit-user-select:none;user-select:none}
.mhead{display:flex;align-items:center;gap:8px}
.mhead h2{font-size:26px;flex:1;min-width:0}
.mhead button{padding:0 16px;font-weight:600;min-width:48px}
.cams{background:var(--bg);color:var(--tx);font-family:var(--font),-apple-system,'Helvetica Neue',sans-serif;font-size:16px;flex-direction:column;gap:12px;padding:max(16px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));-webkit-user-select:none;user-select:none}
.cams .link{padding:0 16px}
.cgrid{flex:1;min-height:0;overflow-y:auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));gap:12px;align-content:start}
.cam{overflow:hidden;padding:0;text-align:left;background:var(--pan);box-shadow:inset 0 0 0 1px var(--line);display:flex;flex-direction:column;min-width:0}
.cam .pic{aspect-ratio:16/9;width:100%;background:#000;display:flex;align-items:center;justify-content:center;color:var(--mut);overflow:hidden}
.cam img{width:100%;height:100%;object-fit:cover;display:block}
.cam .row{padding:10px 14px}
.cam b{font-weight:600;font-size:18px}
.clive{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;background:#000;overflow:hidden;position:relative}
.clive>*{width:min(100%,calc((100vh - 110px)*16/9));--ha-card-border-width:0;--ha-card-border-radius:0;--ha-card-background:#000;--ha-card-box-shadow:none}
.clive .mut{width:auto;position:absolute}
.mlegend{display:flex;flex-wrap:wrap;gap:4px 18px;font-size:14px;color:var(--mut)}
.mlegend i{display:inline-block;width:10px;height:10px;margin-right:6px}
.mdow,.mweek{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
.mdow{text-align:center;font-weight:600;color:var(--mut)}
.mdow .we,.mcell.we:not(.now) .d{color:var(--we)}
#mgrid{flex:1;min-height:0;display:flex;flex-direction:column;gap:4px}
.mweek{flex:1;min-height:0;position:relative}
.mcell{background:var(--pan);box-shadow:inset 0 0 0 1px var(--line);display:flex;align-items:flex-start;justify-content:space-between;padding:3px 6px;min-height:0;min-width:0;overflow:hidden;text-align:left;line-height:22px}
.mcell .d{font-weight:600;font-variant-numeric:tabular-nums}
.mcell.out .d{opacity:.55}
.mcell.now{box-shadow:inset 0 0 0 2px var(--acc)}
.mcell.now .d{opacity:1;border-radius:var(--rb);background:var(--fill);color:var(--on);padding:0 7px}
.mcell small{font-size:13px;color:var(--mut)}
.mbar{position:absolute;height:20px;line-height:20px;font-size:14px;font-weight:500;padding:0 6px;white-space:nowrap;overflow:hidden;pointer-events:none;color:#0b1217}
.mbar.t{background:var(--btn)!important;color:var(--tx);border-left:4px solid}
.mbar.more{background:none!important;color:var(--acc);font-weight:600}
.mday{position:fixed;inset:0;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.75)}
.mday.show{display:flex}
.mday .box{width:min(520px,100%);max-height:80vh;display:flex;flex-direction:column;gap:14px;text-align:left}
.mday .list{overflow-y:auto;min-height:0}
.mday .ev{grid-template-columns:128px 10px minmax(0,1fr);font-size:17px}
.alarm .root{background-image:none!important;background-color:var(--alarm)!important}
.designs{background:rgba(0,0,0,.8);align-items:center;justify-content:center;padding:16px;font-family:var(--font),-apple-system,sans-serif;color:var(--tx);font-size:16px}
.designs .box{width:min(860px,100%);max-height:92vh;overflow-y:auto;text-align:left;display:flex;flex-direction:column;gap:16px}
.swl{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}
.sw{padding:14px;text-align:left;border-radius:var(--rad);background:var(--bg);color:var(--tx);border:2px solid var(--btn);font-family:var(--font),sans-serif;display:flex;flex-direction:column;gap:10px}
.sw.cur{border-color:var(--fill)}
.sw .c{font-family:var(--num),var(--font),sans-serif;font-size:40px;line-height:1;font-weight:600;color:var(--clk)}
.sw .g{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.sw .g span{height:34px;border-radius:var(--rb);background:var(--pan)}
.sw .g span+span{background:var(--fill)}
.sw b{font-weight:600;font-size:18px}
/* Hinweise im Kopf */
.notes{flex:1 1 0;min-width:0;display:flex;justify-content:center;gap:8px}
.chip{display:flex;align-items:center;gap:10px;min-height:52px;padding:4px 14px;text-align:left;min-width:0;line-height:1.2;background:var(--btn)}
.chip b{display:block;font-size:20px;font-weight:600}
.chip span{min-width:0}
.chip svg{flex:none}
.chip.waste{background:var(--fill);color:var(--on)}
.chip.l1,.chip.l2{color:var(--warn);box-shadow:inset 0 0 0 2px var(--warn)}
.chip.l3,.chip.l4{background:#c21f1f;color:#fff}
.chip.l1 small,.chip.l2 small{color:var(--tx)}
.chip small{font-size:14px;display:block}
.wxb{display:flex;align-items:center;gap:10px;padding:2px 12px;text-align:left;min-height:52px}
.idle .note{font-size:5.4vw;line-height:1.1;font-weight:600;color:var(--itx)}
/* 3D Haus */
.house{background:#000;z-index:25}
.house iframe{border:0;width:100%;height:100%;display:block}
.house .hx{position:absolute;right:max(14px,env(safe-area-inset-right));top:max(14px,env(safe-area-inset-top));z-index:2;width:56px;height:56px;border-radius:50%;padding:0;background:rgba(40,43,46,.9);color:#fff;display:flex;align-items:center;justify-content:center}
.house .hm{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#cfd8dc;font-size:19px;padding:24px;text-align:center}
/* Vollbildseiten */
.sheet{background:var(--bg);color:var(--tx);font-family:var(--font),-apple-system,'Helvetica Neue',sans-serif;font-size:16px;line-height:1.35;flex-direction:column;gap:12px;padding:max(16px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));-webkit-user-select:none;user-select:none;overflow-y:auto}
.sheet .mhead svg{flex:none}
.small{font-size:14px}
.sheet svg text{fill:var(--mut);font-size:14px;font-family:inherit}
.sheet svg text.strong{fill:var(--tx);font-weight:600}
.sheet svg[data-chart]{display:block;touch-action:pan-y}
.grid{stroke:var(--btn);stroke-width:1;fill:none}
.grid.mid{stroke:var(--mut);opacity:.5}
.temp{fill:none;stroke:var(--c1);stroke-width:2;stroke-linejoin:round}
.dot.temp{fill:var(--c1);stroke:var(--pan);stroke-width:2}
.rain{fill:var(--c2)}
.xh{stroke:var(--tx);stroke-width:1;opacity:0;pointer-events:none}
.s1,.s2,.s3{fill:none;stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
.s1{stroke:var(--c1)}.s2{stroke:var(--c2)}.s3{stroke:var(--mut)}
.s1a{fill:var(--c1);opacity:.16}.s3a{fill:var(--mut);opacity:.16}
.s1.fc{stroke-dasharray:2 6}
.read{text-align:right;font-variant-numeric:tabular-nums}
.keys2{display:flex;gap:18px}
.keys2 i{display:inline-block;width:18px;height:0;border-top:3px solid var(--c1);vertical-align:middle;margin-right:8px}
.keys2 .k2{border-color:var(--c2)}.keys2 .k3{border-top-style:dotted}
.tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.tiles b{display:block;font-size:32px;line-height:1.15;font-weight:600;font-family:var(--num),var(--font),sans-serif}
.hint{font-size:20px;font-weight:600}
.card{background:var(--pan);border-radius:var(--rad);padding:14px 16px;min-width:0;display:flex;flex-direction:column;gap:12px}
.wxgrid{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.wxl{display:grid;gap:12px;align-content:start;min-width:0;grid-template-columns:minmax(0,1fr)}
.wdays{display:grid;gap:4px}
.wday{display:grid;grid-template-columns:56px 40px 38px 38px 1fr auto;white-space:nowrap;align-items:center;gap:8px;min-height:44px}
.wday b,.wday .hi{font-weight:600;font-size:18px}
.map{position:relative;width:100%;aspect-ratio:1;overflow:hidden;background:var(--tile);border-radius:var(--rb)}
.map img{position:absolute;inset:0;width:100%;height:100%;display:block}
.map .land{filter:var(--land)}
.map .fr{opacity:0}
.map span{position:absolute}
.city{font-size:14px;font-weight:600;transform:translate(-3px,-50%);white-space:nowrap;color:var(--tx);text-shadow:0 0 3px var(--pan),0 0 3px var(--pan),0 0 5px var(--pan)}
.city:before{content:'';display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--tx);margin-right:5px;vertical-align:middle;box-shadow:0 0 0 1px var(--pan)}
.home{left:50%;top:50%;width:18px;height:18px;margin:-9px;border-radius:50%;background:var(--red);border:3px solid #fff;box-shadow:0 0 0 1px #000}
.load{left:0;right:0;bottom:10px;text-align:center;font-weight:600;color:var(--tx)}
.radar .row b{font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;min-width:140px;text-align:right}
.radar input{flex:1;min-width:0;height:44px;margin:0;accent-color:var(--fill)}
.radar button{width:52px;padding:0;display:flex;align-items:center;justify-content:center}
.scale{display:flex;align-items:center;gap:10px;font-size:14px}
.scale i{flex:1;height:8px;background:linear-gradient(90deg,#3ff,#1a9c3a,#cde000,#ff9a00,#f00,#b000b0)}
.warnrow{background:var(--pan);border-left:6px solid var(--warn);padding:0 16px}
.warnrow.l3,.warnrow.l4{border-color:var(--red)}
.warnrow summary{display:flex;justify-content:space-between;gap:12px;align-items:center;min-height:48px;cursor:pointer;font-size:18px;list-style:none}
.warnrow summary::-webkit-details-marker{display:none}
.warnrow p{margin:0 0 12px}
#wxwarn{display:grid;gap:8px}
#wxwarn:empty{display:none}
.ptile .lab{display:block;padding-top:26px}
.ptile .lab .row{gap:8px}
.ptile .lab .ppc{flex:none;font-size:20px;font-variant-numeric:tabular-nums}
.ptile .bar{display:block;height:6px;margin:4px 0;background:rgba(255,255,255,.3)!important}
.ptile .bar i{height:6px;background:#fff!important}
.ptile .pinfo{display:block}
.net{font-variant-numeric:tabular-nums;white-space:nowrap}
/* Bewegung an einer Kamera */
.move{position:fixed;left:16px;bottom:calc(88px + env(safe-area-inset-bottom));z-index:33;display:none;flex-direction:column;width:min(440px,calc(100vw - 32px));padding:0;text-align:left;overflow:hidden;border-radius:var(--rad);background:var(--pan);color:var(--tx);border:2px solid var(--warn);font-family:var(--font),-apple-system,'Helvetica Neue',sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.6)}
.move.show{display:flex}
.move .mv{width:100%;aspect-ratio:16/9;background:#000;color:#cfd8dc;display:flex;align-items:center;justify-content:center;font-size:16px}
.move .mv img{width:100%;height:100%;object-fit:cover;display:block}
.move .mt{display:flex;align-items:baseline;justify-content:space-between;gap:12px;width:100%;padding:12px 16px}
.move b{font-size:24px;font-weight:600}
.move .mt span{font-size:18px;color:var(--mut);white-space:nowrap}
/* Türklingel */
.bell{z-index:34}
.bell .mhead h2{font-size:34px}
.bell .mhead button{min-height:60px;padding:0 28px;font-size:18px}
.bellpic{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;background:#000;color:#cfd8dc;border-radius:var(--rad);overflow:hidden}
.bellpic img{width:100%;height:100%;object-fit:contain;display:block}
/* Gute Nacht */
nav .nightb{background:#a3201c;color:#fff;display:flex;align-items:center;justify-content:center;gap:12px;text-align:left;line-height:1.15}
nav .nightb svg{flex:none}
nav .nightb small{display:block;font-size:14px;font-weight:500}
.night{background:rgba(0,0,0,.8);align-items:center;justify-content:center;padding:16px;font-family:var(--font),-apple-system,sans-serif;color:var(--tx);font-size:18px}
.night .box{width:min(560px,100%);text-align:left;display:flex;flex-direction:column;gap:18px}
.night h2{font-size:28px}
.nrow{display:grid;grid-template-columns:28px 90px minmax(0,1fr);gap:14px;align-items:center;font-size:20px}
.nrow b{font-weight:600;color:var(--tx)}
.night .btns button{min-height:60px;font-size:18px}
/* Design Automatik */
.seg{display:flex;flex-wrap:wrap;gap:8px}
.seg button{padding:0 16px;font-weight:600}
.sw .on2{font-size:14px;color:var(--mut)}
@media (max-width:999px){.notes{order:3;flex:1 1 100%;flex-wrap:wrap}.notes .chip{flex:1 1 auto}}
@media (max-width:600px){.tiles{grid-template-columns:1fr 1fr}.tiles b{font-size:26px}.wrap{flex-wrap:wrap}.read{text-align:left}#wxhours .row{flex-direction:column;align-items:flex-start;gap:2px}#wxhours .read,#sobody .read{min-height:44px}.hide-s{display:none}.wxb{padding:2px 10px}.facts{flex-wrap:wrap;gap:8px 16px}.ptile .pinfo{white-space:normal}}
/* Punktmatrix */
:host([data-design="matrix"]) .root{background-image:radial-gradient(#1f1f1f 1px,transparent 1.4px);background-size:14px 14px}
:host([data-design="matrix"]) :is(.clock,.pv,.idle .big,.three b,.room .t,.two b,.facts b),.sw[data-v="matrix"] .c{font-weight:900}
:host([data-design="matrix"]) .clock{font-size:72px}
:host([data-design="matrix"]) .room.lit,:host([data-design="matrix"]) .room.lit.sel{color:#000;background:#fff;box-shadow:none}
:host([data-design="matrix"]) .room.lit .mut{color:#555}
:host([data-design="matrix"]) .room.sel{box-shadow:inset 0 0 0 2px #fff}
:host([data-design="matrix"]) .room.lit.sel{box-shadow:inset 0 0 0 3px #ff3b30}
:host([data-design="matrix"]) .ev i,:host([data-design="matrix"]) .mlegend i{border-radius:50%}
:host([data-design="matrix"]) .bar{background:radial-gradient(circle,#3a3a3a 2.4px,transparent 3px) 0 50%/8px 8px repeat-x}
:host([data-design="matrix"]) .bar i{background:radial-gradient(circle,#fff 2.4px,transparent 3px) 0 50%/8px 8px repeat-x}
/* Sportwagen */
:host([data-design="sport"]) .root{background-image:linear-gradient(180deg,#1b1d21,#0c0d0f 45%);background-size:100% 100%}
:host([data-design="sport"]) .p{background:linear-gradient(180deg,#444a52,#22252a 40%)}
:host([data-design="sport"]) :is(.clock,.pv,.idle .big,.three b,.room .t),.sw[data-v="sport"] .c{font-style:italic;font-weight:500}
:host([data-design="sport"]) .room.lit,:host([data-design="sport"]) .room.lit.sel{color:var(--tx);background:linear-gradient(var(--fill),var(--fill)) 0 100%/var(--lv,100%) 5px no-repeat,#30343b;box-shadow:none}
:host([data-design="sport"]) .room.sel,:host([data-design="sport"]) .room.lit.sel{box-shadow:inset 0 0 0 1px #8b9097}
:host([data-design="sport"]) .bar i{background:repeating-linear-gradient(90deg,var(--tx) 0 6px,transparent 6px 9px)}
/* Japandi */
:host([data-design="japandi"]) .root{background-image:none}
:host([data-design="japandi"]) .room.lit,:host([data-design="japandi"]) .room.lit.sel{color:#2e2a25;background:#f4d99f;box-shadow:none}
:host([data-design="japandi"]) .room.sel,:host([data-design="japandi"]) .room.lit.sel{box-shadow:inset 0 0 0 2px #7d4f33}
:host([data-design="japandi"]) .bar,:host([data-design="japandi"]) .bar i{border-radius:6px}
:host([data-design="japandi"]) .mcell{border-radius:6px}
:host([data-design="japandi"]) .mbar{border-radius:4px}
:host([data-design="japandi"]) .cam .pic{background:#d6cbba;color:#4e473e}
/* Abgeschrägte Ecken nur im Cyberpunk Design */
:host(:not([data-design="cyber"])) :is(.p,.i,nav button){clip-path:none}
.leak{position:fixed;inset:0;z-index:35;display:none;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;background:#c21f1f;color:#fff;text-align:center;font-family:var(--font),-apple-system,'Helvetica Neue',sans-serif;font-size:clamp(20px,3vw,32px);font-weight:600}
.leak.show{display:flex}
.leak.fire{z-index:45;background:#c8141b}
.leak.fire span{font-size:clamp(34px,6vw,72px)}
.leak.fire.small span{font-size:22px}
.leak.fire .go{font-size:clamp(20px,3vw,34px)}
.leak.fire.small .go{display:none}
.leak b{font-size:clamp(56px,13vw,150px);line-height:.95;font-weight:600}
.leak button{background:#fff;color:#7d0f0f;font-size:22px;font-weight:600;padding:14px 32px;margin-top:16px}
.leak.small{inset:0 0 auto 0;flex-direction:row;gap:12px;padding:10px 16px;font-size:20px}
.leak.small b{font-size:22px}
.leak.small button{display:none}
@media (min-width:1000px) and (min-height:600px){
.full .root{position:fixed;inset:0;z-index:20;overflow:hidden;grid-template-rows:64px minmax(0,1fr) 60px;padding:max(16px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom))}
.full .menu{display:flex}
.full .leak.small{inset:16px auto auto 50%;transform:translateX(-50%);height:60px;padding:0 24px;max-width:38vw}
.root main{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:14px;min-height:0}
.left,.side{display:flex;flex-direction:column;gap:14px;min-height:0}
.full .roomp{flex:1.35 1 0}
.under{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:14px;min-height:0}
.under.solo{grid-template-columns:minmax(0,1fr)}
.full .under{flex:1 1 0}
.side .p{flex:none}
.full .side .calp,.full .side #todobox{flex:1 1 0;min-height:0}
.full .cpan{min-height:0}
.rooms{grid-template-columns:repeat(3,minmax(0,1fr));flex:1;overflow-y:auto;min-height:0;grid-auto-rows:minmax(84px,1fr)}
.rooms.tight{grid-auto-rows:minmax(64px,1fr)}
.rooms.tight .room{padding:7px 12px}
.rooms.few{grid-template-columns:repeat(2,minmax(0,1fr))}
nav{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr)}
.wxgrid{grid-template-columns:minmax(0,1fr) 440px;flex:1}
.wdays{grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
.wday{grid-template-columns:1fr;justify-items:center;gap:4px;font-size:15px;align-content:start}
}
main{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}
@media (max-width:999px){.left,.side,.under{display:flex;flex-direction:column;gap:12px}}
@media (max-width:600px){.month{padding-left:6px;padding-right:6px}.mhead h2{font-size:20px}.mhead button{padding:0 10px}.mdow,.mweek,#mgrid{gap:2px}.mcell{padding:2px 4px}.mcell small,.mbar span{display:none}.mbar{font-size:11px;padding:0 3px}.mbar.t{border-left-width:3px}.root{padding:12px}.facts{gap:20px;justify-content:space-between;width:100%}.facts b{font-size:20px}.clock{font-size:52px;line-height:52px}.facts .mut{font-size:14px}#tabs{flex-wrap:wrap}.tabs{padding-right:0;width:100%}.tabs button{flex:1;min-width:0;padding:0 4px;font-size:15px}.room{padding:9px 10px}.room .n{font-size:16px}}
`;

const BULB = '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 18h6M10 21h4M8.5 15a6 6 0 1 1 7 0z"/></svg>';
const PLUG = '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 3v5M15 3v5M6 8h12v4a6 6 0 0 1-12 0zM12 18v4"/></svg>';
const wavUrl = (pcm, rate) => {
  const h = new DataView(new ArrayBuffer(44)), w = (o, t) => [...t].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0))), size = pcm.byteLength;
  w(0, 'RIFF'); h.setUint32(4, 36 + size, true); w(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true); h.setUint32(24, rate, true); h.setUint32(28, rate * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); w(36, 'data'); h.setUint32(40, size, true);
  return URL.createObjectURL(new Blob([h, pcm], { type: 'audio/wav' }));
};
/* Sirene für den Rauchalarm: drei laute Töne, dann Pause. Läuft in Schleife. */
const sirenUrl = () => {
  const rate = 22050, len = rate * 4, pcm = new Int16Array(len);
  for (let i = 0; i < len; i++) { const t = i / rate, x = t % 1; if (t < 3 && x < 0.55) { const f = 2 * Math.PI * (x < 0.275 ? 1050 : 1400) * x, e = Math.min(1, x * 200, (0.55 - x) * 200); pcm[i] = Math.max(-1, Math.min(1, (Math.sin(f) + 0.5 * Math.sin(2 * f) + 0.35 * Math.sin(3 * f)) * 1.1)) * e * 32000; } }
  return wavUrl(pcm, rate);
};
/* Gong aus Tönen berechnet: Ding Dong, zweimal. Als WAV, damit er auch im Lautlosmodus des iPads läuft. */
const gongUrl = () => {
  const rate = 22050, len = Math.round(rate * 4.6), pcm = new Int16Array(len);
  const notes = [[0, 659.26], [0.62, 523.25], [2.3, 659.26], [2.92, 523.25]], parts = [[1, 1, 1.5], [2, 0.42, 2.6], [3, 0.2, 4], [4.2, 0.1, 7]];
  for (let i = 0; i < len; i++) {
    const t = i / rate; let v = 0;
    for (const [at, f] of notes) { const x = t - at; if (x >= 0) for (const [m, a, d] of parts) v += Math.sin(6.28319 * f * m * x) * a * Math.exp(-d * x) * Math.min(1, x * 250); }
    pcm[i] = Math.max(-1, Math.min(1, v * 0.42)) * Math.min(1, (len - i) / 2000) * 32000;
  }
  return wavUrl(pcm, rate);
};
const panel = (id, cls = '') => `<section class="p ${cls}"><div class="i" id="${id}"></div></section>`;

/* Eine Zehntelsekunde Stille. Damit wird der Ton freigeschaltet, ohne dass etwas zu hören ist. */
const quietUrl = () => wavUrl(new Int16Array(2205), 22050);

class WandpanelCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._html = {};
    this._events = null;
    this._todos = null;
    this._tries = 0;
    this._menuOpen = false;
    this._probes = {};
  }

  static getStubConfig() { return { idle_minutes: 3 }; }

  setConfig(config) {
    if (config.pin !== undefined && !/^\d{4,8}$/.test(String(config.pin))) {
      throw new Error('pin: bitte 4 bis 8 Ziffern in Anführungszeichen angeben');
    }
    this._config = { idle_minutes: 3, fullscreen: true, links: {}, ...config, links: config.links || {} };
    if (this._built) { this._applyDesign(this._wantDesign()); this._render(); }
  }

  getCardSize() { return 12; }

  set editMode(v) { this._edit = v; this._layout(); }
  set preview(v) { this._edit = v; this._layout(); }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    if (!this._built) { if (this.isConnected) this._build(); return; }
    if (old && old.states === hass.states && old.areas === hass.areas && old.entities === hass.entities) return;
    clearTimeout(this._soon);
    this._soon = setTimeout(() => this._render(), 60);
  }

  connectedCallback() {
    if (this._hass && !this._built) this._build();
    this._timer = setInterval(() => this._tick(), 1000);
    this._calTimer = setInterval(() => { this._loadEvents(); if (this._built) this._houseCheck(); if (this._month) this._loadMonth(); }, 300000);
    this._resize = () => { this._renderMonth(); if (this._built && this.$('weather').classList.contains('show')) this._renderWeather(); if (this._built && this.$('solar').classList.contains('show')) this._renderSolar(); };
    window.addEventListener('resize', this._resize);
    this._pullTimer = setInterval(() => this._pullCalendars(), 1800000);
    this._touch = () => { this._last = Date.now(); this._wakeSound(); };
    ['pointerdown', 'click', 'keydown'].forEach((e) => window.addEventListener(e, this._touch, { passive: true }));
    this._last = Date.now();
    if (this._built) { this._subscribeTodo(true); this._loadEvents(); }
  }

  disconnectedCallback() {
    if (this._built) { this._closeBell(); this._closeMove(); this._closeCams(); this._closeNight(); this._playRadar(false); this._houseClose(); this._houseDrop(); if (this._houseEar) window.removeEventListener('message', this._houseEar); this._houseEar = null; }
    clearInterval(this._timer);
    clearInterval(this._calTimer);
    clearInterval(this._pullTimer);
    window.removeEventListener('resize', this._resize);
    ['pointerdown', 'click', 'keydown'].forEach((e) => window.removeEventListener(e, this._touch));
    this._dropTodo();
  }

  $(id) { return this.shadowRoot.getElementById(id); }

  _build() {
    this._built = true;
    this._applyDesign(this._wantDesign());
    this.shadowRoot.innerHTML = `<style>${CSS}</style><div id="wrap">
      <div class="root">
        <header id="head"></header>
        <main>
          <div class="left"><section class="p roomp"><div class="i">
            <div id="tabs" class="row"></div><div id="rooms" class="rooms"></div>
            <div id="heat" class="row" style="min-height:44px"></div><div class="dim"><div id="dimlabel" class="row"></div><input id="dim" type="range" min="0" max="100" aria-label="Helligkeit"></div></div></section>
            <div class="under"><section class="p camp"><div class="i" id="campanel"></div></section><section class="p enp"><div class="i"><div id="energy"></div><div class="car" id="car"></div></div></section></div></div>
          <div class="side">${panel('cal', 'calp')}
            <section class="p" id="todobox"><div class="i"><div id="todohead" class="row"></div><div id="todo" class="scroll"></div>
            <form class="add" id="addform"><input id="addtext" aria-label="Neue Aufgabe" placeholder="Neue Aufgabe" autocomplete="off" maxlength="200"><button aria-label="Hinzufügen">+</button></form></div></section>
            ${panel('lock')}${panel('alarm')}</div>
        </main>
        <nav id="nav" aria-label="Szenen"></nav>
      </div>
      <div class="over month" id="month" role="dialog" aria-modal="true" aria-label="Monatsansicht"><div class="mhead" id="mhead"></div><div class="mlegend" id="mlegend"></div><div class="mdow">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d, i) => `<span class="${i > 4 ? 'we' : ''}">${d}</span>`).join('')}</div><div id="mgrid"></div><div class="mday" id="mday"></div></div>
      <div class="over cams" id="cams" role="dialog" aria-modal="true" aria-label="Kameras"><div class="mhead" id="camhead"></div><div class="cgrid" id="camgrid"></div><div class="clive" id="camlive" style="display:none"></div></div>
      <div class="over sheet" id="weather" role="dialog" aria-modal="true" aria-label="Wetter"><div class="mhead" id="wxhead"></div><div id="wxwarn"></div><div class="wxgrid"><div class="wxl"><section class="card" id="wxhours"></section><section class="card"><h2>Nächste Tage</h2><div class="wdays" id="wxdays"></div></section></div><section class="card radar" id="wxradar"></section></div><div class="mut small">Vorhersage: DWD ICON-D2 über Open-Meteo, ab dem dritten Tag ICON-EU und ICON. Radar und Warnungen: Deutscher Wetterdienst.</div></div>
      <div class="over house" id="house" role="dialog" aria-modal="true" aria-label="Haus in 3D"></div><input type="file" id="housefile" accept=".html,text/html" hidden aria-label="Hausmodell Datei">
      <div class="over sheet" id="solar" role="dialog" aria-modal="true" aria-label="Solar heute"><div class="mhead" id="sohead"></div><section class="card" id="sobody"></section></div>
      <div class="over night" id="night" role="dialog" aria-modal="true" aria-label="Gute Nacht"></div>
      <div class="over designs" id="designs" role="dialog" aria-modal="true" aria-label="Design wählen"></div>
      <div class="over idle" id="idle"></div>
      <div class="over pin" id="pin" role="dialog" aria-modal="true" aria-label="PIN eingeben"></div>
      <div class="over sheet bell" id="bell" role="alertdialog" aria-modal="true" aria-label="Türklingel"><div class="mhead" id="bellhead"></div><div class="bellpic" id="bellpic"></div></div>
      <div class="over sheet bell" id="print" role="dialog" aria-modal="true" aria-label="3D Druck"><div class="mhead" id="printhead"></div><div class="bellpic" id="printpic"></div></div>
      <button class="move" id="move" data-a="moved" aria-live="assertive"><span class="mv" id="movepic"></span><span class="mt"><b id="movename"></b><span id="movewhen"></span></span></button>
      <div class="leak" id="leak" role="alert"></div>
      <div class="leak fire" id="fire" role="alert"></div>
      <div class="toast" id="toast" role="status"></div></div>`;
    this.shadowRoot.addEventListener('click', (e) => this._click(e));
    this.$('housefile').addEventListener('change', async (e) => { const q = e.target.files[0]; e.target.value = ''; if (q) try { await this._houseStore(q); } catch (x) { this._toast('Hausmodell konnte nicht gespeichert werden.'); } });
    setTimeout(() => this._houseCheck(), 1500);
    ['pointermove', 'pointerdown'].forEach((e) => this.shadowRoot.addEventListener(e, (x) => this._probe(x), { passive: true }));
    this.$('addform').addEventListener('submit', (e) => { e.preventDefault(); this._addTodo(); });
    const dim = this.$('dim');
    dim.addEventListener('input', () => { this._dragging = true; this.$('dimlabel').lastElementChild.textContent = `Licht ${dim.value} %`; });
    dim.addEventListener('change', () => { this._dragging = false; this._setLevel(Number(dim.value)); });
    this.$('todobox').style.display = this._config.todo ? '' : 'none';
    this._layout();
    this._render();
    this._subscribeTodo(true);
    this._loadEvents();
    this._pullCalendars();
  }

  _layout() {
    if (!this._built) return;
    const full = this._config.fullscreen && !this._edit && !this._menuOpen;
    this.$('wrap').classList.toggle('full', !!full);
  }

  /* Das Design merkt sich jedes Gerät selbst. */
  _savedDesign() {
    let d; try { d = localStorage.getItem('wandpanel-design'); } catch (e) { /* kein Speicher, dann Voreinstellung */ }
    return DESIGNS[d] ? d : DESIGNS[this._config.design] ? this._config.design : 'cyber';
  }

  _applyDesign(d) {
    this._design = d;
    loadFont(d);
    this.setAttribute('data-design', d);
    const own = this._config.accent;
    for (const k of ['--acc', '--fill', '--clk', '--warn', '--iacc']) {
      if (d === 'cyber' && /^#[0-9a-f]{6}$/i.test(own)) this.style.setProperty(k, own); else this.style.removeProperty(k);
    }
  }

  /* Automatik: tagsüber helles, nach Sonnenuntergang dunkles Design. Jedes Gerät merkt sich das selbst. */
  _auto() {
    if (!this._autoSet) {
      let a = {}; try { a = JSON.parse(load('wandpanel-auto') || '{}') || {}; } catch (e) { /* unlesbar, dann Voreinstellung */ }
      const c = this._config.auto_design, own = this._savedDesign();
      this._autoSet = { on: a.on ?? (c !== false), day: DESIGNS[a.day] ? a.day : DESIGNS[(c || {}).day] ? c.day : 'japandi', night: DESIGNS[a.night] ? a.night : DESIGNS[(c || {}).night] ? c.night : own === 'japandi' ? 'cyber' : own };
    }
    return this._autoSet;
  }

  _phase() {
    const s = this._hass && this._hass.states['sun.sun'];
    if (s && !dead(s)) return s.state === 'above_horizon' ? 'day' : 'night';
    const h = new Date().getHours();
    return h >= 8 && h < 18 ? 'day' : 'night';
  }

  _wantDesign() { const a = this._auto(); return a.on ? a[this._phase()] : this._savedDesign(); }

  _openDesigns() {
    Object.keys(DESIGNS).forEach(loadFont);
    this._slot = this._phase();
    this._renderDesigns();
    this.$('designs').classList.add('show');
  }

  _renderDesigns() {
    const a = this._auto(), cur = a.on ? a[this._slot] : this._design;
    const seg = (k, t) => `<button data-a="dslot" data-v="${k}" class="${this._slot === k ? 'on' : ''}" aria-pressed="${this._slot === k}">${t}: ${DESIGNS[a[k]].name}</button>`;
    this._put('designs', `<div class="box"><div class="row"><h2>Design wählen</h2><button data-a="autodesign" class="${a.on ? 'on' : ''}" aria-pressed="${a.on}" style="padding:0 16px;font-weight:600">Automatik ${a.on ? 'an' : 'aus'}</button></div>
      ${a.on ? `<div class="seg">${seg('day', 'Tag')}${seg('night', 'Abend')}</div>` : ''}<div class="swl">${Object.entries(DESIGNS).map(([k, d]) => `<button class="sw ${k === cur ? 'cur' : ''}" data-a="setdesign" data-v="${k}" aria-pressed="${k === cur}"><span class="c">12:30</span><span class="g"><span></span><span></span></span><b>${d.name}</b></button>`).join('')}</div><div class="mut">${a.on ? 'Wechselt bei Sonnenaufgang und Sonnenuntergang. ' : ''}Gilt nur für dieses Gerät.</div>${this._hass.user && this._hass.user.is_admin ? `<button data-a="houseload">3D Haus: ${this._houseMeta ? 'neue Datei laden' : 'Datei laden'}</button>` : ''}<button data-a="designoff" style="font-weight:600">${a.on ? 'Fertig' : 'Abbrechen'}</button></div>`);
  }

  _setDesign(d) {
    if (!DESIGNS[d]) return;
    const a = this._auto();
    if (a.on) { a[this._slot] = d; this._saveAuto(); return; }
    if (!save('wandpanel-design', d)) this._toast('Das Gerät kann die Auswahl nicht speichern.');
    this._design = d; this._applyDesign(d);
    this.$('designs').classList.remove('show');
    this._renderMonth();
  }

  _saveAuto() {
    if (!save('wandpanel-auto', JSON.stringify(this._auto()))) this._toast('Das Gerät kann die Auswahl nicht speichern.');
    this._applyDesign(this._wantDesign());
    this._renderDesigns();
    this._renderMonth();
  }

  _put(id, html) {
    if (this._html[id] === html) return;
    this._html[id] = html;
    this.$(id).innerHTML = html;
  }

  /* ---------- Geräte finden ---------- */

  _ids(domain) {
    const reg = this._hass.entities || {};
    /* Von eufy nur die Kameras: Alarmanlage, Bewegung und Licht im Panel bleiben bei Aqara und Hue. Der 3D Drucker hat seine eigene Kachel. */
    return Object.keys(this._hass.states).filter((id) => id.startsWith(domain + '.') && !(reg[id] && (reg[id].hidden || reg[id].entity_category || reg[id].platform === 'bambu_lab' || (reg[id].platform === 'eufy_home_security' && domain !== 'camera'))));
  }

  _area(id) {
    const e = (this._hass.entities || {})[id];
    if (!e) return null;
    return e.area_id || ((this._hass.devices || {})[e.device_id] || {}).area_id || null;
  }

  _platform(id) { return ((this._hass.entities || {})[id] || {}).platform; }

  /* Heizung und Lüftung Proxon FWT: wird nur angezeigt, nie geschaltet. */
  _heat() {
    if (this._config.heating === false) return null;
    const S = this._hass.states, short = (id) => String(S[id].attributes.friendly_name || id).replace(/^Proxon\s+/i, '');
    const all = Object.keys(S).filter((id) => this._platform(id) === 'proxon_fwt');
    const get = (re) => { const id = all.find((x) => re.test(x)); return id && !dead(S[id]) ? S[id].state : null; };
    const rooms = all.filter((id) => id.startsWith('climate.')).map((id) => ({ id, name: short(id), area: this._area(id), dead: dead(S[id]), now: S[id].attributes.current_temperature, goal: S[id].attributes.temperature }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
    if (!rooms.length) return null;
    return {
      rooms, water: get(/^sensor\..*warmwasser_mitte$/), waterGoal: get(/^number\..*warmwasser_solltemperatur$/), mode: get(/^select\..*betriebsart$/),
      fan: get(/^sensor\..*lufterstufe_ist$/), filter: get(/^sensor\..*filter_restlaufzeit$/), fault: get(/^binary_sensor\..*_storung$/) === 'on',
    };
  }

  _heatTiles(h) {
    const deg = (v) => (v === null || v === undefined || isNaN(v) ? 'k. A.' : `${num(v, 1)}°`);
    const tile = (name, big, small, cls = '') => `<div class="room fixed ${cls}"><span class="n">${esc(name)}</span><span class="row" style="align-items:baseline"><span class="t">${esc(big)}</span><span class="mut">${esc(small)}</span></span></div>`;
    return h.rooms.map((r) => tile(r.name, r.dead ? 'k. A.' : deg(r.now), r.dead || r.goal === null || r.goal === undefined ? '' : `Soll ${num(r.goal, r.goal % 1 ? 1 : 0)}°`)).join('')
      + (h.water === null ? '' : tile('Warmwasser', deg(h.water), h.waterGoal === null ? '' : `Soll ${num(h.waterGoal, 0)}°`))
      + (h.mode === null ? '' : tile('Lüftung', h.mode, h.fan === null ? '' : `Stufe ${h.fan}`));
  }

  _pick(key, domain) {
    const c = this._config[key];
    if (c) return c;
    const ids = this._ids(domain);
    return ids.find((id) => !dead(this._hass.states[id])) || ids[0];
  }

  _rooms() {
    const S = this._hass.states;
    const areas = this._hass.areas || {};
    const map = new Map();
    const loose = [];
    const zones = [];
    for (const id of this._ids('light')) {
      const a = S[id].attributes;
      if (a.hue_type === 'zone') {
        zones.push({ id, name: a.friendly_name || id, floor: null, lights: [], group: id, zone: true });
        continue;
      }
      const area = this._area(id);
      if (area && areas[area]) {
        if (!map.has(area)) map.set(area, { id: area, name: areas[area].name, floor: areas[area].floor_id || null, lights: [], group: null });
        if (a.is_hue_group) map.get(area).group = id; else map.get(area).lights.push(id);
      } else loose.push(id);
    }
    const rooms = [...map.values()];
    const reg = this._hass.entities || {};
    const sirens = new Set(Object.keys(reg).filter((id) => id.startsWith('alarm_control_panel.')).map((id) => reg[id].device_id).filter(Boolean));
    for (const r of [...rooms]) {
      if (!r.group) continue;
      const inside = S[r.group].attributes.lights || [];
      for (const id of r.lights) {
        const name = S[id].attributes.friendly_name || id;
        if (this._platform(id) !== 'hue' && !inside.includes(name) && !sirens.has((reg[id] || {}).device_id)) rooms.push({ id, name, floor: r.floor, lights: [id], group: null });
      }
    }
    const groups = loose.filter((id) => S[id].attributes.is_hue_group);
    const covered = new Set(groups.flatMap((id) => S[id].attributes.lights || []));
    for (const id of loose) {
      const a = S[id].attributes;
      const name = a.friendly_name || id;
      if (!a.is_hue_group && covered.has(name)) continue;
      rooms.push({ id, name, floor: null, lights: a.is_hue_group ? [] : [id], group: a.is_hue_group ? id : null });
    }
    if (this._config.zones !== false) rooms.push(...zones);
    for (const r of rooms) {
      r.targets = r.group ? [r.group] : r.lights;
      const alive = r.targets.filter((id) => !dead(S[id]));
      const on = alive.filter((id) => S[id].state === 'on');
      r.dead = alive.length === 0;
      r.on = on.length > 0;
      r.level = r.on ? Math.max(1, Math.round(on.reduce((s, id) => s + (S[id].attributes.brightness ?? 255), 0) / on.length / 2.55)) : 0;
    }
    const heat = this._heat();
    for (const h of heat ? heat.rooms : []) {
      const r = rooms.find((x) => !x.zone && x.name === h.name) || rooms.find((x) => h.area && x.id === h.area && !heat.rooms.some((y) => y.name === x.name));
      if (r && r.temp === undefined && !h.dead && typeof h.now === 'number') r.temp = `${num(h.now, 1)}°`;
    }
    for (const id of this._ids('sensor')) {
      if (this._platform(id) === 'proxon_fwt') continue;
      if (S[id].attributes.device_class !== 'temperature' || dead(S[id]) || isNaN(S[id].state)) continue;
      const r = map.get(this._area(id));
      if (r && r.temp === undefined) r.temp = `${num(S[id].state, 1)}°`;
    }
    const hide = this._config.hide_rooms || [];
    return rooms.filter((r) => !hide.includes(r.name)).sort((a, b) => !!a.zone - !!b.zone || a.name.localeCompare(b.name, 'de'));
  }

  /* Nur echte Steckdosen. Schalter des Stromspeichers werden bewusst nie gezeigt. */
  _plugs() {
    const reg = this._hass.entities || {}, S = this._hass.states;
    const hide = this._config.hide_plugs || [];
    const ids = this._config.plugs || this._ids('switch').filter((id) => (reg[id] || {}).platform === 'meross_lan' || S[id].attributes.device_class === 'outlet');
    return ids.filter((id) => S[id] && (reg[id] || {}).platform !== 'senec' && !hide.includes(id)).map((id) => {
      const dev = (reg[id] || {}).device_id, d = (this._hass.devices || {})[dev];
      const w = dev && this._ids('sensor').find((x) => (reg[x] || {}).device_id === dev && S[x].attributes.device_class === 'power' && !dead(S[x]));
      return { id, st: S[id], name: (d && (d.name_by_user || d.name)) || S[id].attributes.friendly_name || id, own: S[id].attributes.friendly_name || id, dev, watt: w ? this._watt(w) : null };
    }).map((p, i, all) => ({ ...p, name: p.dev && all.filter((x) => x.dev === p.dev).length > 1 ? p.own : p.name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }

  /* Zeile lock_plugs: diese Steckdosen zeigt das Panel nur an. */
  _fixed(p) { return (this._config.lock_plugs || []).some((x) => x === p.id || x === p.name); }

  _plugTiles(plugs) {
    return plugs.map((p) => {
      const on = p.st.state === 'on';
      if (this._fixed(p)) {
        return `<div class="room fixed ${on ? 'lit' : ''}" style="--gl:50px;--gp:25%">
        <span class="row" style="align-items:flex-start"><span class="n">${esc(p.name)}</span>${PLUG}</span>
        <span class="mut">Nur Anzeige</span>
        <span class="row" style="align-items:baseline"><span class="t">${on && p.watt !== null ? `${num(p.watt, 0)} W` : ''}</span><span>${dead(p.st) ? 'Nicht erreichbar' : on ? 'An' : 'Aus'}</span></span></div>`;
      }
      return `<button class="room ${on ? 'lit' : ''}" data-a="plug" data-v="${esc(p.id)}" aria-pressed="${on}" style="--gl:50px;--gp:25%">
      <span class="row" style="align-items:flex-start"><span class="n">${esc(p.name)}</span>${PLUG}</span>
      <span class="row" style="align-items:baseline"><span class="t">${on && p.watt !== null ? `${num(p.watt, 0)} W` : ''}</span><span>${dead(p.st) ? 'Nicht erreichbar' : on ? 'An' : 'Aus'}</span></span></button>`;
    }).join('');
  }

  _watt(id) {
    const st = this._hass.states[id];
    if (dead(st) || isNaN(st.state)) return null;
    return Number(st.state) * ({ kW: 1000, MW: 1e6 }[st.attributes.unit_of_measurement] || 1);
  }

  _renderEnergy(S) {
    const c = this._energyIds();
    const known = Object.values(c).some((id) => S[id]);
    this.$('energy').style.display = known ? '' : 'none'; this._noEnergy = !known;
    if (!known) return;
    const kw = (w) => (w === null ? 'k. A.' : `${num(Math.abs(w) / 1000, 1)} kW`);
    const grid = this._watt(c.grid), ch = this._watt(c.charge) || 0, dis = this._watt(c.discharge) || 0;
    const pc = dead(S[c.percent]) || isNaN(S[c.percent].state) ? null : Math.max(0, Math.min(100, Number(S[c.percent].state)));
    const hint = this._solarHint();
    const what = ch >= 50 ? `lädt ${kw(ch)}` : dis >= 50 ? `liefert ${kw(dis)}` : pc !== null && pc < 1 ? 'leer' : pc !== null && pc > 99 ? 'voll' : 'ruht';
const cell = (v, t, cls = '') => `<div><b class="${cls}">${v}</b><span class="mut">${t}</span></div>`, out = grid !== null && grid <= -50;
    this._put('energy', `<div class="row"><h2>Energie</h2><button data-a="solar" style="padding:0 14px;font-weight:600;font-size:15px">Verlauf</button></div><div class="four">${cell(kw(this._watt(c.solar)), 'Dach', 'ok')}${cell(kw(this._watt(c.house)), 'Haus')}${cell(kw(grid), out ? 'ins Netz' : 'vom Netz', out ? 'ok' : '')}${pc === null ? '' : cell(`${num(pc, 0)} %`, `Speicher ${what}`)}</div>${hint && hint.now ? `<div class="small ok">${esc(hint.short)}</div>` : ''}`);
  }

  /* ---------- Müllabfuhr ---------- */

  /* Ab 15 Uhr die Abfuhr von morgen, bis 9 Uhr die von heute. */
  _waste() {
    if (this._config.waste === false) return null;
    const now = new Date(), h = now.getHours();
    if (h >= 9 && h < 15) return null;
    const day = new Date(now); day.setHours(0, 0, 0, 0);
    if (h >= 15) day.setDate(day.getDate() + 1);
    const next = new Date(day); next.setDate(next.getDate() + 1);
    const what = [...new Set((this._events || []).filter((e) => WASTE.test(e.title) && e.start >= day && e.start < next).map((e) => e.title.replace(/^\s*(müll)?abfuhr\s*:?\s*/i, '').replace(/\s+·.*$/, '').replace(/^.*\((blaue tonne)\)$/i, '$1') || e.title))];
    if (!what.length) return null;
    const key = `${dayKey(day)} ${what.join()}`;
    if (this._wasteOk === undefined) this._wasteOk = load('wandpanel-waste');
    return this._wasteOk === key ? null : { key, when: h >= 15 ? 'Morgen' : 'Heute', what: what.join(' und ') };
  }

  /* ---------- Wetter: ICON-D2 über Open-Meteo, Warnungen und Radar direkt vom DWD ---------- */

  _geo() {
    const c = this._config.location || this._hass.config || {}, la = Number(c.latitude), lo = Number(c.longitude);
    return isFinite(la) && isFinite(lo) && (la || lo) ? { la: Number(la.toFixed(2)), lo: Number(lo.toFixed(2)) } : null;
  }

  async _json(url) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 20000);
    try {
      const r = await fetch(url, { signal: stop.signal, credentials: 'omit' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } finally { clearTimeout(t); }
  }

  _meteo(extra) {
    const g = this._geo(), r = { tilt: 24, azimuth: 155, ...(this._config.roof || {}) };
    return `https://api.open-meteo.com/v1/forecast?latitude=${g.la}&longitude=${g.lo}&models=dwd_icon_seamless&timezone=${encodeURIComponent((this._hass.config || {}).time_zone || 'Europe/Berlin')}&timeformat=unixtime&tilt=${r.tilt}&azimuth=${r.azimuth - 180}&${extra}`;
  }

  async _loadWeather() {
    if (this._config.forecast === false || !this._hass || !this._geo()) return;
    this._wxTry = Date.now();
    const g = this._geo();
    const [w, a] = await Promise.allSettled([
      this._json(this._meteo('forecast_days=7&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_gusts_10m&hourly=temperature_2m,precipitation,precipitation_probability,weather_code,wind_gusts_10m,is_day,global_tilted_irradiance&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_gusts_10m_max,sunrise,sunset')),
      this._json(`https://maps.dwd.de/geoserver/dwd/ows?service=WFS&version=2.0.0&request=GetFeature&typeName=dwd:Warnungen_Gemeinden&count=20&outputFormat=application/json&propertyName=EVENT,SEVERITY,RESPONSETYPE,STATUS,ONSET,EXPIRES,HEADLINE,DESCRIPTION,INSTRUCTION&cql_filter=${encodeURIComponent(`INTERSECTS(THE_GEOM,POINT(${g.la} ${g.lo}))`)}`),
    ]);
    if (w.status === 'fulfilled' && w.value.hourly && w.value.daily) {
      const { hourly: h, daily: d, current: c } = w.value;
      this._wx = {
        at: Date.now(), cur: c && c.temperature_2m !== null ? { temp: c.temperature_2m, feel: c.apparent_temperature, code: c.weather_code, day: c.is_day, gust: c.wind_gusts_10m } : null,
        h: h.time.map((t, i) => ({ t: t * 1000, temp: h.temperature_2m[i], rain: h.precipitation[i], prob: h.precipitation_probability[i], code: h.weather_code[i], gust: h.wind_gusts_10m[i], day: h.is_day[i], gti: h.global_tilted_irradiance[i] })).filter((x) => x.temp !== null),
        d: d.time.map((t, i) => ({ t: t * 1000, code: d.weather_code[i], max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], rain: d.precipitation_sum[i], prob: d.precipitation_probability_max[i], gust: d.wind_gusts_10m_max[i] })).filter((x) => x.max !== null),
      };
    }
    if (a.status === 'fulfilled' && Array.isArray(a.value.features)) {
      const seen = new Set();
      this._alertsAt = Date.now();
      this._alertsAll = a.value.features.map((f) => f.properties)
        .filter((p) => p.STATUS === 'Actual' && p.RESPONSETYPE !== 'AllClear' && !seen.has(p.EVENT + p.ONSET + p.EXPIRES) && seen.add(p.EVENT + p.ONSET + p.EXPIRES))
        .map((p) => ({ name: proper(p.EVENT), level: SEVERITY[p.SEVERITY] || 1, from: new Date(p.ONSET), to: p.EXPIRES ? new Date(p.EXPIRES) : null, text: p.DESCRIPTION || p.HEADLINE || '', advice: p.INSTRUCTION || '' }));
    }
    this._render();
    if (this.$('weather').classList.contains('show')) this._renderWeather();
  }

  /* Gültige und in den nächsten 12 Stunden beginnende Warnungen. Ältere Abfragen als 2 Stunden zählen nicht mehr. */
  _alerts() {
    const now = Date.now();
    if (!this._alertsAt || now - this._alertsAt > 7200000) return [];
    return this._alertsAll.filter((a) => (!a.to || a.to > now) && a.from - now < 43200000).sort((a, b) => b.level - a.level || a.from - b.from);
  }

  _alertTime(a) {
    const now = new Date(), day = (d) => (dayKey(d) === dayKey(now) ? '' : `${d.toLocaleDateString('de-DE', { weekday: 'short' })} `);
    if (a.from > now) return `ab ${day(a.from)}${hhmm(a.from)}`;
    return a.to ? `bis ${day(a.to)}${hhmm(a.to)}` : '';
  }

  /* Aktueller Wert: ICON-D2, sonst die Wetterquelle von Home Assistant. */
  _now() {
    const wx = this._wx;
    if (wx && wx.cur && Date.now() - wx.at < 7200000) return { temp: wx.cur.temp, text: wmo(wx.cur.code, wx.cur.day), icon: wxIcon(wx.cur.code, wx.cur.day, 34) };
    const w = this._hass.states[this._pick('weather', 'weather')];
    return w && !dead(w) ? { temp: w.attributes.temperature, text: WEATHER[w.state] || w.state, icon: '' } : null;
  }

  _openWeather() {
    this._sheet('weather');
    this._renderWeather();
    this._startRadar();
    if (!this._wx || Date.now() - this._wx.at > 300000) this._loadWeather();
  }

  _renderWeather() {
    const wx = this._wx, n = this._now(), al = this._alerts();
    this._put('wxhead', `${n ? n.icon : ''}<h2>${n ? `${num(n.temp, 1)}° ${esc(n.text)}` : 'Wetter'}</h2>${wx ? `<span class="mut hide-s">Stand ${hhmm(new Date(wx.at))}</span>` : ''}<button data-a="sheetoff">Schließen</button>`);
    this._put('wxwarn', al.map((a) => `<details class="warnrow l${a.level}"${al.length === 1 && a.level > 2 ? ' open' : ''}><summary><b>${esc(a.name)}</b><span>${esc(this._alertTime(a))}</span></summary><p>${esc(a.text)} ${esc(a.advice)}</p></details>`).join(''));
    if (!wx) { this._put('wxhours', '<div class="mut" style="padding:24px 0">Wetterdaten werden geladen. Kommt nichts, ist gerade keine Verbindung zu Open-Meteo möglich.</div>'); this._put('wxdays', ''); return; }
    const today = dayKey(new Date());
    this._put('wxdays', wx.d.filter((d) => dayKey(new Date(d.t)) >= today).slice(0, 7).map((d) => `<div class="wday"><b>${dayKey(new Date(d.t)) === today ? 'Heute' : new Date(d.t).toLocaleDateString('de-DE', { weekday: 'short' })}</b>${wxIcon(d.code, 1, 34)}<span class="hi">${num(d.max, 0)}°</span><span class="mut">${num(d.min, 0)}°</span><span class="mut">${d.rain >= 0.1 ? `${num(d.rain, d.rain < 10 ? 1 : 0)} mm` : 'trocken'}</span><span class="${d.gust >= 60 ? 'warn' : 'mut'}">${d.gust >= 45 ? `Böen ${num(d.gust, 0)}` : ''}</span></div>`).join(''));
    this._chartHours();
  }

  /* 48 Stunden: oben Temperatur, darunter Regen. Zwei Diagramme mit gemeinsamer Zeitachse. */
  _chartHours() {
    const el = this.$('wxhours'), now = Date.now(), W = Math.max(280, el.clientWidth - 32), H = window.innerWidth >= 1000 ? Math.max(250, Math.min(400, window.innerHeight - 456 - 56 * this._alerts().length)) : 250, L = 34, R = 10;
    const pts = this._wx.h.filter((x) => x.t > now - 3600000 && x.t <= now + 48 * 3600000);
    if (pts.length < 3) return;
    const t0 = pts[0].t, t1 = pts[pts.length - 1].t, X = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R);
    const T = pts.map((p) => p.temp), step = [2, 5, 10].find((q) => (Math.max(...T) - Math.min(...T)) / q <= 4) || 20;
    const lo = Math.floor(Math.min(...T) / step) * step, hi = Math.max(lo + step, Math.ceil(Math.max(...T) / step) * step);
    const G = H - 24, F = G - 54, K = F - 30;
    const Y = (v) => K - ((v - lo) / (hi - lo)) * (K - 46), rm = [2, 5, 10, 20, 50].find((m) => m >= Math.max(...pts.map((p) => p.rain || 0))) || 100;
    const RY = (v) => G - (v / rm) * 54, bw = Math.max(2, ((W - L - R) / (pts.length - 1)) - 2), out = [];
    for (let v = lo; v <= hi; v += step) out.push(`<path class="grid" d="M${L} ${Y(v)}H${W - R}"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${v}°</text>`);
    out.push(`<path class="grid" d="M${L} ${G}H${W - R}M${L} ${F}H${W - R}"/><text x="${L - 6}" y="${G + 4}" text-anchor="end">0</text><text x="${L - 6}" y="${F + 4}" text-anchor="end">${rm}</text>`);
    const every = W > 520 ? 3 : 6;
    let first = true;
    for (const p of pts) {
      const d = new Date(p.t), h = d.getHours();
      if (h === 0) out.push(`<path class="grid mid" d="M${X(p.t)} 38V${G}"/>`);
      if (h % (W > 520 ? 6 : 12) === 0 && X(p.t) < W - 24) out.push(`<text x="${X(p.t)}" y="${H - 6}" text-anchor="middle" ${h === 0 ? 'class="strong"' : ''}>${h === 0 ? d.toLocaleDateString('de-DE', { weekday: 'short' }) : h}</text>`);
      if (h % every === 0 && X(p.t) > L + 10 && X(p.t) < W - 14) out.push(`<g transform="translate(${X(p.t) - 11} 4)">${wxIcon(p.code, p.day, 22)}</g>`);
      if (!first && p.rain > 0) { const y = Math.min(RY(p.rain), G - 2); out.push(`<path class="rain" d="${bar(X(p.t - 3600000) + 1, y, bw, G - y)}"/>`); }
      first = false;
    }
    out.push(`<path class="temp" d="${line(pts.map((p) => [X(p.t), Y(p.temp)]))}"/>`);
    const best = pts.slice(1, -1).reduce((a, p) => (p.temp > a.temp ? p : a), pts[1]);
    out.push(`<circle class="dot temp" cx="${X(best.t)}" cy="${Y(best.temp)}" r="4.5"/><text class="strong" x="${Math.min(W - 24, Math.max(L + 14, X(best.t)))}" y="${Y(best.temp) - 9}" text-anchor="middle">${num(best.temp, 0)}°</text>`);
    const say = (p) => `${new Date(p.t).toLocaleDateString('de-DE', { weekday: 'short' })} ${hhmm(new Date(p.t))}: ${num(p.temp, 1)}°, ${wmo(p.code, p.day)}, ${num(p.rain || 0, 1)} mm${p.prob === null || p.prob === undefined ? '' : ` (${num(p.prob, 0)} %)`}, Böen ${num(p.gust || 0, 0)} km/h`;
    this._probes.wxhours = { xs: pts.map((p) => X(p.t)), say: (i) => say(pts[i]), idle: 'Temperatur in °C, Regen in mm pro Stunde' };
    this._put('wxhours', `<div class="row"><h2>48 Stunden</h2><span class="read mut">${this._probes.wxhours.idle}</span></div><svg data-chart="wxhours" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Verlauf von Temperatur und Regen">${out.join('')}<path class="xh" d="M0 38V${G}"/></svg>`);
  }

  /* Regenradar des DWD: eine Stunde zurück, zwei Stunden Vorhersage. */
  _startRadar() {
    const g = this._geo();
    if (!g) { this.$('wxradar').style.display = 'none'; return; }
    const base = Math.floor((Date.now() - 300000) / 300000) * 300000;
    if (this._radarBase === base && this._html.wxradar) return;
    this._radarBase = base;
    const m = (la, lo) => [lo * 111319.49, Math.log(Math.tan(Math.PI / 4 + (la * Math.PI) / 360)) * 6378137];
    const [cx, cy] = m(g.la, g.lo), r = 110000 / Math.cos((g.la * Math.PI) / 180), box = [cx - r, cy - r, cx + r, cy + r].map(Math.round).join();
    const wms = (layer, time) => `https://maps.dwd.de/geoserver/dwd/wms?service=WMS&amp;version=1.1.1&amp;request=GetMap&amp;styles=&amp;format=image/png&amp;transparent=true&amp;srs=EPSG:3857&amp;width=600&amp;height=600&amp;bbox=${box}&amp;layers=dwd:${layer}${time ? `&amp;time=${new Date(time).toISOString().slice(0, 19)}.000Z` : ''}`;
    this._frames = []; for (let i = -4; i <= 8; i++) this._frames.push(base + i * 900000);
    const place = CITIES.map(([n, la, lo]) => { const [x, y] = m(la, lo); return [n, 50 + ((x - cx) / r) * 50, 50 - ((y - cy) / r) * 50]; })
      .filter(([, x, y]) => x > 3 && x < 88 && y > 4 && y < 96 && Math.hypot(x - 50, y - 50) > 7);
    this._put('wxradar', `<div class="map"><img class="land" alt="" src="${wms('Warngebiete_Kreise')}">${this._frames.map((t, i) => `<img class="fr" data-i="${i}" alt="" src="${wms('Radar_wn-product_1x1km_ger', t)}">`).join('')}
      ${place.map(([n, x, y]) => `<span class="city" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%">${n}</span>`).join('')}<span class="home" aria-label="Zuhause"></span><span class="load">Radar lädt</span></div>
      <div class="row"><button data-a="play" id="wxplay" aria-label="Radar abspielen"></button><input id="wxslide" type="range" min="0" max="${this._frames.length - 1}" value="4" aria-label="Zeitpunkt des Radarbilds"><b id="wxtime"></b></div>
      <div class="scale mut"><span>leicht</span><i></i><span>stark</span></div>`);
    const root = this.$('wxradar');
    this._bad = new Set();
    root.querySelectorAll('.fr').forEach((im) => {
      im.addEventListener('load', () => { im.dataset.ok = '1'; if (Number(im.dataset.i) === this._frame) this._showFrame(this._frame); });
      im.addEventListener('error', () => { this._bad.add(Number(im.dataset.i)); if (Number(im.dataset.i) === this._frame) this._showFrame(this._frame); });
    });
    root.querySelector('#wxslide').addEventListener('input', (e) => { this._playRadar(false); this._showFrame(Number(e.target.value)); });
    this._showFrame(4);
    this._playRadar(false);
  }

  _showFrame(i) {
    this._frame = i;
    const root = this.$('wxradar'), mine = root.querySelector(`.fr[data-i="${i}"]`);
    if (!mine) return;
    root.querySelectorAll('.fr').forEach((im) => { im.style.opacity = im === mine && im.dataset.ok ? 1 : 0; });
    const load = root.querySelector('.load');
    load.style.display = mine.dataset.ok ? 'none' : '';
    load.textContent = this._bad.has(i) ? 'Kein Radarbild für diese Zeit' : 'Radar lädt';
    this.$('wxslide').value = i;
    const min = Math.round((this._frames[i] - this._radarBase) / 60000);
    this.$('wxtime').textContent = `${hhmm(new Date(this._frames[i]))} ${min > 0 ? 'Vorhersage' : min ? 'gemessen' : 'aktuell'}`;
  }

  _playRadar(on) {
    clearTimeout(this._radarTimer);
    this._playing = on;
    const b = this.$('wxplay');
    if (b) b.innerHTML = `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="${on ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M7 4l13 8-13 8z'}"/></svg>`;
    if (!on) return;
    const next = () => {
      let i = (this._frame + 1) % this._frames.length;
      while (this._bad.has(i) && i) i = (i + 1) % this._frames.length;
      this._showFrame(i);
      this._radarTimer = setTimeout(next, i === this._frames.length - 1 ? 1600 : 450);
    };
    this._radarTimer = setTimeout(next, 200);
  }

  /* ---------- Solar: Tagesverlauf und Prognose ---------- */

  _energyIds() {
    return { solar: 'sensor.senec_solar_generated_power', house: 'sensor.senec_house_power', charge: 'sensor.senec_battery_charge_power', discharge: 'sensor.senec_battery_discharge_power', percent: 'sensor.senec_battery_charge_percent', grid: 'sensor.senec_grid_state_power', ...(this._config.energy || {}) };
  }

  _stats(ids, from, period) {
    return this._hass.callWS({ type: 'recorder/statistics_during_period', start_time: from.toISOString(), period, statistic_ids: ids, types: ['mean'], units: { power: 'kW' } });
  }

  /* Eicht die Prognose an den letzten 14 Tagen und bestimmt den üblichen Hausverbrauch je Stunde. */
  async _loadSolarBase() {
    const c = this._energyIds();
    if (!this._hass.states[c.solar] || !this._geo() || this._config.forecast === false) return;
    this._baseTry = Date.now();
    const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - 14);
    const [st, past] = await Promise.allSettled([this._stats([c.solar, c.house], from, 'hour'), this._json(this._meteo('past_days=14&forecast_days=1&hourly=global_tilted_irradiance'))]);
    if (st.status !== 'fulfilled') return;
    const made = new Map((st.value[c.solar] || []).map((x) => [Number(new Date(x.start)), x.mean]));
    const kwp = Number(this._config.solar_kwp) || 9.6;
    this._factor = { k: kwp * 0.85, own: false, kwp };
    if (past.status === 'fulfilled' && past.value.hourly) {
      let e = 0, sun = 0;
      past.value.hourly.time.forEach((t, i) => {
        const g = past.value.hourly.global_tilted_irradiance[i], m = made.get((t - 3600) * 1000);
        if (g > 20 && m !== undefined && m !== null && t * 1000 <= Date.now()) { e += m; sun += g / 1000; }
      });
      if (sun >= 0.4 && e > 0) this._factor = { k: Math.max(0.5, Math.min(30, e / sun)), own: true, kwp };
    }
    const week = Date.now() - 7 * 864e5, by = Array.from({ length: 24 }, () => []), all = [];
    for (const x of st.value[c.house] || []) { const d = new Date(x.start); if (x.mean !== null && Number(d) > week) { by[d.getHours()].push(x.mean); all.push(x.mean); } }
    const mid = (a) => (a.length ? [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)] : null);
    this._usual = by.map((a) => (a.length >= 3 ? mid(a) : mid(all) ?? 0.6));
    this._renderEnergy(this._hass.states);
    if (this.$('solar').classList.contains('show')) this._renderSolar();
  }

  /* Stundenwerte in kW. Open-Meteo nennt jeweils das Mittel der Stunde davor. */
  _forecast() {
    if (!this._wx || !this._factor || !this._usual) return [];
    return this._wx.h.filter((x) => x.gti !== null && x.gti !== undefined).map((x) => { const t = x.t - 3600000, d = new Date(t); const p = (x.gti / 1000) * this._factor.k; return { t, end: x.t, kw: p, over: p - this._usual[d.getHours()] }; });
  }

  _window(list) {
    let best = null, cur = null;
    for (const x of list) {
      if (x.over >= 1) { cur = cur && cur.end === x.t ? cur : { t: x.t, end: x.t, sum: 0, high: 0 }; cur.end = x.end; cur.sum += x.over; if (x.over >= 4.2) cur.high += 1; if (!best || cur.sum > best.sum) best = cur; } else cur = null;
    }
    return best;
  }

  _solarHint() {
    const c = this._energyIds(), now = Date.now(), f = this._forecast();
    const pv = this._watt(c.solar), house = this._watt(c.house), over = pv !== null && house !== null ? pv - house : 0;
    if (over >= 4200) return { now: true, short: 'Jetzt viel Überschuss', long: 'Jetzt viel Überschuss. Guter Moment für Waschmaschine und Auto.' };
    if (over >= 1000) return { now: true, short: 'Jetzt Überschuss', long: 'Jetzt Überschuss. Guter Moment für die Waschmaschine.' };
    if (!f.length) return null;
    const day = (n) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return Number(d); };
    const h = (t) => new Date(t).getHours() || 24;
    const tell = (w, name) => ({ short: `${name} ${w.t > now ? `${new Date(w.t).getHours()} ` : ''}bis ${h(w.end)} Uhr Überschuss`, long: `${name} ${w.t > now ? `von etwa ${new Date(w.t).getHours()} ` : ''}bis ${w.t > now ? '' : 'etwa '}${h(w.end)} Uhr Überschuss erwartet. Gut für die Waschmaschine${w.high >= 2 ? ' und zum Laden des Autos' : ''}.` });
    const a = this._window(f.filter((x) => x.end > now && x.t < day(1))), b = this._window(f.filter((x) => x.t >= day(1) && x.t < day(2)));
    if (a) return tell(a, 'Heute');
    if (b) return tell(b, 'Morgen');
    return { none: true, short: 'Heute und morgen kaum Überschuss', long: 'Heute und morgen kaum Überschuss erwartet. Warten lohnt sich nicht.' };
  }

  async _loadSolar() {
    const c = this._energyIds(), from = new Date(); from.setHours(0, 0, 0, 0);
    try {
      const st = await this._stats([c.solar, c.house, c.percent], from, '5minute');
      const list = (id) => (st[id] || []).filter((x) => x.mean !== null && x.mean !== undefined).map((x) => ({ t: Number(new Date(x.start)) + 150000, v: Math.max(0, x.mean) }));
      this._solar = { solar: list(c.solar), house: list(c.house), bat: list(c.percent), at: Date.now() };
      this._solarBad = false;
    } catch (e) { this._solarBad = true; }
    if (this.$('solar').classList.contains('show')) this._renderSolar();
  }

  _openSolar() { this._sheet('solar'); this._renderSolar(); this._loadSolar(); if (!this._baseTry || Date.now() - this._baseTry > 600000) this._loadSolarBase(); }

  _renderSolar() {
    const s = this._solar, f = this._forecast(), hint = this._solarHint();
    this._put('sohead', '<h2>Solar heute</h2><button data-a="sheetoff">Schließen</button>');
    if (!s) { this._put('sobody', `<div class="mut">${this._solarBad ? 'Der Verlauf ist gerade nicht abrufbar.' : 'Verlauf wird geladen.'}</div>`); return; }
    const d0 = new Date(); d0.setHours(0, 0, 0, 0); const d1 = new Date(d0); d1.setDate(d1.getDate() + 1); const d2 = new Date(d1); d2.setDate(d2.getDate() + 1);
    const now = Date.now(), kwh = (l) => l.reduce((a, x) => a + x.v / 12, 0), made = kwh(s.solar);
    const rest = f.filter((x) => x.end > now && x.t < d1).reduce((a, x) => a + x.kw * Math.min(1, (x.end - now) / 3600000), 0);
    const next = f.filter((x) => x.t >= d1 && x.t < d2).reduce((a, x) => a + x.kw, 0);
    const tile = (v, t) => `<div><b>${v}</b><span class="mut">${t}</span></div>`;
    const W = Math.max(280, this.$('sobody').clientWidth - 32), L = 34, R = 12, X = (t) => L + ((t - d0) / (d1 - d0)) * (W - L - R), H = window.innerWidth < 1000 ? 230 : Math.max(200, Math.min(420, window.innerHeight - 415)), B = H - 24;
    const fc = f.filter((x, i, l) => x.end > now && x.t < d1 && (x.kw > 0 || (l[i - 1] || {}).kw > 0 || (l[i + 1] || {}).kw > 0)).map((x) => [Math.max(now, x.t + 1800000), x.kw]);
    const top = [1, 2, 4, 6, 8, 10, 12, 16, 20, 30].find((m) => m >= Math.max(0.8, ...s.solar.map((x) => x.v), ...s.house.map((x) => x.v), ...fc.map((x) => x[1]))) || 40;
    const Y = (v) => B - (v / top) * (B - 12), Z = (v) => 86 - (v / 100) * 74;
    const hours = (y) => [0, 6, 12, 18, 24].map((h) => { const x = X(Number(d0) + h * 3600000); return `<text x="${x}" y="${y}" text-anchor="${h === 24 ? 'end' : 'middle'}">${h}</text>`; }).join('');
    const grid = [0, 0.5, 1].map((q) => `<path class="grid" d="M${L} ${Y(top * q)}H${W - R}"/><text x="${L - 6}" y="${Y(top * q) + 4}" text-anchor="end">${num(top * q, top === 1 && q === 0.5 ? 1 : 0)}</text>`).join('');
    const sp = s.solar.map((x) => [X(x.t), Y(x.v)]), hp = s.house.map((x) => [X(x.t), Y(x.v)]), bp = s.bat.map((x) => [X(x.t), Z(Math.min(100, x.v))]);
    const area = (p, y) => (p.length > 1 ? `${line(p)}L${p[p.length - 1][0].toFixed(1)} ${y}L${p[0][0].toFixed(1)} ${y}Z` : '');
    const near = (l, t) => { const x = l.reduce((a, y) => (!a || Math.abs(y.t - t) < Math.abs(a.t - t) ? y : a), null); return x && Math.abs(x.t - t) < 900000 ? x.v : null; };
    const ts = [...s.solar.map((x) => x.t), ...f.filter((x) => x.t > now && x.t < d1).map((x) => x.t + 1800000)];
    const say = (i) => { const t = ts[i]; if (t > now) { const x = f.find((y) => y.t <= t && y.end > t); return `${hhmm(new Date(t))}: etwa ${num(x ? x.kw : 0, 1)} kW erwartet`; } const h = near(s.house, t), b = near(s.bat, t); return `${hhmm(new Date(t))}: Dach ${num(near(s.solar, t) || 0, 1)} kW, Haus ${h === null ? 'k. A.' : `${num(h, 1)} kW`}, Speicher ${b === null ? 'k. A.' : `${num(b, 0)} %`}`; };
    this._probes.sobody = { xs: ts.map(X), say, idle: 'Leistung in kW' };
    this._put('sobody', `<div class="tiles">${tile(`${num(made, 1)} kWh`, 'Ertrag bisher')}${tile(`${num(kwh(s.house), 1)} kWh`, 'Verbrauch bisher')}${f.length ? tile(`${num(made + rest, 0)} kWh`, 'Ertrag heute erwartet') + tile(`${num(next, 0)} kWh`, 'Ertrag morgen erwartet') : ''}</div>
      ${hint ? `<div class="hint ${hint.none ? '' : 'ok'}">${esc(hint.long)}</div>` : ''}
      <div class="row wrap"><div class="keys2"><span><i class="k1"></i>Dach</span><span><i class="k2"></i>Haus</span>${fc.length > 1 ? '<span><i class="k3"></i>Prognose Dach</span>' : ''}</div><span class="read mut">Leistung in kW</span></div>
      <svg data-chart="sobody" width="${W}" height="${H + 100}" viewBox="0 0 ${W} ${H + 100}" role="img" aria-label="Tagesverlauf von Ertrag, Verbrauch und Speicher">${grid}${hours(H - 6)}
      <path class="s1a" d="${area(sp, B)}"/>${fc.length > 1 ? `<path class="s1 fc" d="${line(fc.map((x) => [X(x[0]), Y(x[1])]))}"/>` : ''}<path class="s2" d="${line(hp)}"/><path class="s1" d="${line(sp)}"/>
      <g transform="translate(0 ${H + 4})"><path class="grid" d="M${L} 12H${W - R}M${L} 86H${W - R}"/><text x="${L - 6}" y="16" text-anchor="end">100</text><text x="${L - 6}" y="90" text-anchor="end">0</text><text class="strong" x="${L + 6}" y="30">Speicher in %</text><path class="s3a" d="${area(bp, 86)}"/><path class="s3" d="${line(bp)}"/></g>
      <path class="xh" d="M0 12V${H + 90}"/></svg>
      ${f.length ? `<div class="mut small">Prognose ist eine Schätzung aus der Sonnenstrahlung von ICON-D2. ${this._factor.own ? 'Sie ist an deinen bisherigen Erträgen geeicht.' : `Bis genug Messwerte da sind, rechnet sie mit ${num(this._factor.kwp, 1)} kWp.`}</div>` : ''}`);
  }

  /* ---------- Alexa Routinen ---------- */

  /* Sucht den Knopf einer Alexa Routine nach ihrem Namen. Zeile routines: Tasten am Panel, night_routine: startet mit Gute Nacht. */
  _routine(name) {
    if (!name) return null;
    const S = this._hass.states, want = String(name).trim().toLowerCase();
    const all = Object.keys(S).filter((id) => id.startsWith('button.') && this._platform(id) === 'alexa_devices' && S[id].attributes.device_class !== 'restart' && S[id].state !== 'unavailable');
    const label = (id) => String(S[id].attributes.friendly_name || '').trim().toLowerCase();
    const id = all.find((x) => label(x) === want) || all.find((x) => label(x).endsWith(` ${want}`));
    return id ? { id, name } : null;
  }

  _routines() { return (this._config.routines || ['Licht an', 'Abendbeleuchtung']).map((n) => this._routine(n)).filter(Boolean).slice(0, 3); }

  /* So viele Sekunden nach dem Start schaltet die Alexa Routine den Alarm scharf. */
  _nightDelay() { const s = Number(this._config.night_delay ?? 60); return s >= 0 ? s : 60; }

  _nightRoutine() { return this._routine(this._config.night_routine === undefined ? 'Gute Nacht' : this._config.night_routine); }

  /* ---------- Gute Nacht ---------- */

  /* Erst die Haustür prüfen, dann Licht aus und Alarm auf Nacht. So löst der Weg zur Tür nichts aus. */
  _goodNight() {
    const lock = this._hass.states[this._lockId];
    this._night = { step: 'check' };
    if (!lock || lock.state === 'locked') this._runNight(); else this._renderNight();
    this.$('night').classList.add('show');
  }

  _armNight() {
    const al = this._hass.states[this._alarmId];
    if (al && al.state === 'disarmed') this._call('alarm_control_panel', 'alarm_arm_night', this._withCode(this._alarmId));
  }

  _runNight() {
    const rooms = (this._all || []).filter((r) => r.on), ids = [...new Set(rooms.flatMap((r) => r.targets))], al = this._hass.states[this._alarmId];
    this._night = { step: 'done', at: Date.now(), alarm: 'none' };
    const rt = this._nightRoutine();
    if (ids.length) this._call('light', 'turn_off', { entity_id: ids });
    if (al) {
      if (dead(al)) this._night.alarm = 'dead';
      else if (al.state !== 'disarmed') this._night.alarm = 'wait';
      else if (!((al.attributes.supported_features || 0) & 4)) this._night.alarm = 'no';
      else if (!this._config.pin) this._night.alarm = 'pin';
      else { this._night.alarm = 'wait'; if (!rt) this._armNight(); }
    }
    /* Erst das Licht vom Panel, kurz danach die Alexa Routine. Was sie wieder einschaltet, bleibt an. */
    const n = this._night;
    if (rt) { n.alexa = 'wait'; setTimeout(async () => { n.alexa = (await this._call('button', 'press', { entity_id: rt.id })) ? 'ok' : 'bad'; if (n.alexa === 'bad' && n.alarm === 'wait') this._armNight(); }, 1500); }
    this._renderNight();
    clearInterval(this._nightTimer);
    this._nightTimer = setInterval(() => {
      if (!this._night) { clearInterval(this._nightTimer); return; }
      const good = this._renderNight();
      if (good && Date.now() - this._night.at > 6000) { this._closeNight(); this._setIdle(true); }
    }, 1000);
  }

  _closeNight() { this._night = null; clearInterval(this._nightTimer); this.$('night').classList.remove('show'); }

  _renderNight() {
    const n = this._night;
    if (!n) return false;
    const S = this._hass.states, lock = S[this._lockId], al = S[this._alarmId], rows = [];
    const row = (ok, name, text) => { rows.push(ok); return `<div class="nrow ${ok === true ? 'ok' : ok === false ? 'bad' : 'mut'}"><svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="${ok === true ? 'M4 12.5l5.5 5.5L20 7' : ok === false ? 'M12 4v10M12 18v1.5' : 'M5 12h.5M12 12h.5M19 12h.5'}"/></svg><b>${esc(name)}</b><span>${esc(text)}</span></div>`; };
    const door = lock ? row(lock.state === 'locked' ? true : ['locking'].includes(lock.state) ? null : false, 'Haustür', dead(lock) ? 'Nicht erreichbar, bitte selbst prüfen' : LOCK[lock.state] || lock.state) : '';
    const open = this._doors().filter((id) => S[id].state === 'on' && this._platform(id) !== 'nuki_ng');
    const wins = open.length ? row(false, 'Offen', open.map((id) => this._place(id)).join(', ')) : '';
    let html;
    if (n.step === 'check') {
      const ok = lock && lock.state === 'locked';
      html = `<h2>${ok ? 'Haustür ist jetzt zu' : dead(lock) ? 'Haustür nicht erreichbar' : 'Haustür ist nicht abgeschlossen'}</h2>${door}${wins}<div class="mut">Licht und Alarm sind noch unverändert.</div><div class="btns"><button data-a="nightoff">Abbrechen</button>${!ok && !dead(lock) && !this._config.lock_view ? '<button data-a="lock">Abschließen</button>' : ''}<button class="on" data-a="nightgo">${ok ? 'Gute Nacht' : 'Trotzdem Gute Nacht'}</button></div>`;
    } else {
      const late = Date.now() - n.at > 15000, slow = Date.now() - n.at > (n.alexa === 'ok' ? (this._nightDelay() + 90) * 1000 : 15000), left = n.alexa === 'ok' ? Math.ceil(this._nightDelay() - (Date.now() - n.at) / 1000) : 0, lit = (this._all || []).filter((r) => r.on && !r.zone);
      const light = row(!lit.length || (n.alexa === 'ok' && Date.now() - n.at > 5000) ? true : late ? false : null, 'Licht', !lit.length ? 'Alles aus' : n.alexa === 'ok' && Date.now() - n.at > 5000 ? `An: ${lit.map((r) => r.name).join(', ')}` : late ? `Noch an: ${lit.map((r) => r.name).join(', ')}` : 'Geht aus');
      let alarm = '';
      if (n.alarm === 'dead') alarm = row(false, 'Alarm', 'Nicht erreichbar');
      else if (n.alarm === 'no') alarm = row(false, 'Alarm', 'Nachtmodus nicht verfügbar');
      else if (n.alarm === 'pin') alarm = row(false, 'Alarm', 'Erst eine PIN festlegen');
      else if (n.alarm === 'wait') { const armed = al && /^armed|^arming/.test(al.state); alarm = row(armed ? true : slow ? false : null, 'Alarm', armed ? ALARM[al.state] : slow ? 'Ist nicht scharf geworden' : left > 0 ? `Scharf in etwa ${left} Sekunden` : 'Wird scharf'); }
      const alexa = n.alexa ? row(n.alexa === 'ok' ? true : n.alexa === 'bad' ? false : null, 'Alexa', n.alexa === 'ok' ? 'Routine gestartet' : n.alexa === 'bad' ? 'Routine nicht gestartet' : 'Routine startet') : '';
      html = `<h2>Gute Nacht</h2>${light}${alexa}${alarm}${door}${wins}<div class="btns"><button data-a="nightoff">Schließen</button></div>`;
    }
    this._put('night', `<div class="box">${html}</div>`);
    return n.step === 'done' && rows.every((x) => x === true);
  }

  _canOpen() {
    const st = this._hass.states[this._lockId];
    return !this._config.lock_view && !dead(st) && !!((st.attributes.supported_features || 0) & 1);
  }

  /* ---------- Kamerafeld mit Vorschaubildern ---------- */

  _renderCamPanel() {
    const S = this._hass.states, bell = (this._bell() || {}).cam, every = this._cams(), want = this._config.home_cameras || ['Türklingel', 'Einfahrt'], box = this.$('campanel').parentElement;
    let list = every.filter((c) => want.includes(c.name) || want.includes(c.id)).sort((a, b) => (b.id === bell) - (a.id === bell));
    if (!list.length) list = every.slice(0, 2);
    const pr = this._print();
    box.style.display = list.length || pr ? '' : 'none';
    box.parentElement.classList.toggle('solo', !(list.length || pr));
    if (this._printOn) this._printHead();
    if (!list.length && !pr) return;
const rest = every.length - list.length, cols = [...list.map((c) => (c.id === bell ? (pr ? '.8fr' : '.62fr') : pr ? '1.1fr' : '1.3fr')), ...(pr ? ['1.1fr'] : []), ...(rest > 0 ? [pr ? '56px' : '88px'] : [])].map((x) => `minmax(0,${x})`).join(' ');
    this._put('campanel', `<div class="cpan" style="grid-template-columns:${cols}">${list.map((c) => `<button class="ctile" data-a="cam" data-v="${esc(c.id)}" aria-label="${esc(c.name)} öffnen"><span class="no"></span><img alt="" hidden><span class="lab"><b class="cut">${esc(c.name)}</b><span class="when"></span></span></button>`).join('')}${pr ? `<button class="ctile ptile" data-a="print" aria-label="3D Druck öffnen"><span class="no">3D Druck</span><img alt="" hidden><span class="lab"><span class="row"><b class="cut pname"></b><b class="ppc"></b></span><span class="bar"><i></i></span><span class="pinfo cut"></span></span></button>` : ''}${rest > 0 ? `<button class="ctile all" data-a="cams" aria-label="Alle Kameras zeigen">Alle ${every.length}${pr ? '' : ' Kameras'}</button>` : ''}</div>`);
    if (pr) this._printTile(pr);
    const tiles = [...this.$('campanel').querySelectorAll('.ctile[data-v]')];
    for (const c of list) {
      const el = tiles.find((x) => x.dataset.v === c.id), im = el.querySelector('img'), a = S[c.id].attributes, off = dead(S[c.id]), eufy = this._platform(c.id) === 'eufy_home_security', d = a.triggered_at && new Date(a.triggered_at);
      const url = off || !a.entity_picture || (eufy && !a.image_source) ? '' : c.id === bell ? `${a.entity_picture}&v=${Math.floor(Date.now() / 60000)}` : `${a.entity_picture}${a.image_updated ? `&v=${encodeURIComponent(a.image_updated)}` : ''}`;
      el.querySelector('.when').textContent = off ? 'offline' : d && !isNaN(d) ? (dayKey(d) === dayKey(new Date()) ? hhmm(d) : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })) : '';
      if (!url) { im.hidden = true; im.dataset.url = ''; el.querySelector('.no').textContent = off ? 'Nicht erreichbar' : 'Noch kein Bild'; continue; }
      if (im.dataset.url === url) continue;
      /* Erst laden, dann tauschen. So flackert nichts. */
      im.dataset.url = url;
      const next = new Image();
      next.onload = () => { if (im.dataset.url === url) { im.src = url; im.hidden = false; } };
      next.onerror = () => { if (im.hidden) el.querySelector('.no').textContent = 'Bild nicht verfügbar'; };
      next.src = url;
    }
  }

  /* ---------- 3D Drucker ---------- */

  /* Zeigt sich nur, solange gedruckt wird. Die Werte kommen aus dem Modul Bambu Lab. */
  _print() {
    if (this._config.printer === false) return null;
    const reg = this._hass.entities || {}, S = this._hass.states;
    const ids = Object.keys(reg).filter((id) => reg[id].platform === 'bambu_lab' && S[id]);
    const st = ids.find((id) => reg[id].translation_key === 'print_status' && ['running', 'pause', 'prepare', 'slicing', 'init'].includes(S[id].state));
    if (!st) return null;
    const get = (k) => { const id = ids.find((x) => reg[x].translation_key === k && reg[x].device_id === reg[st].device_id); return id && !dead(S[id]) ? S[id] : null; };
    const n = (k) => { const x = get(k); return x && x.state !== '' && !isNaN(x.state) ? Number(x.state) : null; };
    const left = get('remaining_time'), ms = left && !isNaN(left.state) ? left.state * ({ h: 3600000, min: 60000, s: 1000, d: 864e5 }[left.attributes.unit_of_measurement] || 60000) : 0;
    const end = ms > 0 ? new Date(Date.parse(left.last_updated) + ms) : null;
    const cam = ids.find((id) => id.startsWith('camera.') && !dead(S[id]) && S[id].attributes.entity_picture);
    return { state: S[st].state, name: String((get('subtask_name') || {}).state || 'Druck').replace(/_+/g, ' ').replace(/\.(3mf|gcode)+$/i, ''), pc: n('print_progress'), layer: n('current_layer'), layers: n('total_layers'), end, pic: cam ? S[cam].attributes.entity_picture : null };
  }

  _printText(p) {
    if (p.state === 'pause') return 'Pausiert';
    if (p.state !== 'running') return 'Wird vorbereitet';
    if (!p.end) return 'Druckt';
    const d = dayKey(p.end) === dayKey(new Date()) ? '' : `${p.end.toLocaleDateString('de-DE', { weekday: 'short' })} `;
    return `fertig etwa ${d}${hhmm(p.end)}`;
  }

  _printTile(p) {
    const el = this.$('campanel').querySelector('.ptile'), im = el.querySelector('img'), set = (c, t) => { const x = el.querySelector(c); if (x.textContent !== t) x.textContent = t; };
    set('.pname', p.name); set('.ppc', p.pc === null ? '' : `${num(p.pc, 0)} %`); set('.pinfo', this._printText(p));
    el.querySelector('.bar i').style.width = `${Math.max(0, Math.min(100, p.pc || 0))}%`;
    const key = p.pic ? Math.floor(Date.now() / 60000) : 0;
    if (!key || im.dataset.key === String(key)) return;
    im.dataset.key = key;
    const url = `${p.pic}&v=${key}`, next = new Image();
    next.onload = () => { if (im.dataset.key === String(key)) { im.src = url; im.hidden = false; } };
    next.src = url;
  }

  _openPrint() {
    if (!this._print()) return;
    this._printOn = { until: Date.now() + 120000 };
    this._last = Date.now();
    this._printHead();
    this.$('printpic').innerHTML = '<span>Bild wird geladen</span>';
    this.$('print').classList.add('show');
    this._printPic();
  }

  _printHead() {
    const p = this._print();
    if (!p) { this._closePrint(); return; }
    this._put('printhead', `<div style="flex:1;min-width:0"><h2 class="cut">${esc(p.name)}</h2><div class="mut">${esc([p.pc === null ? '' : `${num(p.pc, 0)} %`, this._printText(p), p.layers ? `Schicht ${num(p.layer || 0, 0)} von ${num(p.layers, 0)}` : ''].filter(Boolean).join(', '))}</div></div><button class="on" data-a="printoff">Schließen</button>`);
  }

  _printPic() {
    clearTimeout(this._printTimer);
    const on = this._printOn;
    if (!on) return;
    const p = this._print();
    if (!p || Date.now() > on.until) { this._closePrint(); return; }
    const again = (ms) => { if (this._printOn === on) { clearTimeout(this._printTimer); this._printTimer = setTimeout(() => this._printPic(), ms); } };
    if (!p.pic) { this.$('printpic').textContent = 'Kein Kamerabild vorhanden'; again(5000); return; }
    const im = new Image();
    im.alt = 'Kamerabild des 3D Druckers';
    im.onload = () => { if (this._printOn === on) this.$('printpic').replaceChildren(im); again(2000); };
    im.onerror = () => { const x = this.$('printpic'); if (this._printOn === on && !x.querySelector('img')) x.textContent = 'Bild kommt noch nicht. Neuer Versuch läuft.'; again(4000); };
    im.src = `${p.pic}&v=${Date.now()}`;
    this._printTimer = setTimeout(() => this._printPic(), 15000);
  }

  _closePrint() {
    this._printOn = null;
    clearTimeout(this._printTimer);
    this.$('print').classList.remove('show');
    this._last = Date.now();
  }

  /* ---------- Internet ---------- */

  /* Die FRITZ!Box meldet Status und Tempo über UPnP im Heimnetz. */
  _net() {
    if (this._config.internet === false) return null;
    const reg = this._hass.entities || {}, S = this._hass.states;
    const ids = Object.keys(reg).filter((id) => reg[id].platform === 'upnp' && S[id]);
    const st = ids.find((id) => id.startsWith('binary_sensor.'));
    if (!st || dead(S[st])) return null;
    const rate = (k) => { const id = ids.find((x) => reg[x].translation_key === k), x = id && S[id]; if (!x || isNaN(x.state)) return null; return x.state * ({ 'B/s': 8e-6, 'kB/s': 8e-3, 'KiB/s': 8.192e-3, 'MB/s': 8, 'MiB/s': 8.388608, 'kbit/s': 1e-3, 'Mbit/s': 1 }[x.attributes.unit_of_measurement] || 0); };
    return { on: S[st].state === 'on', down: rate('download_speed'), up: rate('upload_speed') };
  }

  /* ---------- Türklingel ---------- */

  /* Findet die Klingel selbst: Ereignis mit der Geräteklasse doorbell, dazu die Kamera desselben Geräts. */
  _bell() {
    if (this._config.doorbell === false) return null;
    const S = this._hass.states, reg = this._hass.entities || {};
    const id = this._config.doorbell || Object.keys(S).find((x) => x.startsWith('event.') && S[x].attributes.device_class === 'doorbell' && !(reg[x] || {}).hidden);
    if (!id || !S[id]) return null;
    const dev = (reg[id] || {}).device_id;
    return { id, cam: this._config.doorbell_camera || (dev && Object.keys(reg).find((x) => x.startsWith('camera.') && reg[x].device_id === dev && S[x])) || null };
  }

  /* Der Zustand ist die Uhrzeit des letzten Klingelns. Nur eine neue, frische Uhrzeit löst aus. */
  /* Meldungen der eufy Kameras, nur solange ihre HomeBase auf Abwesend steht. Zeile motion: false schaltet sie aus. */
  _watchMove(S) {
    if (this._config.motion === false) return;
    const reg = this._hass.entities || {}, dev = this._hass.devices || {}, seen = this._moves || (this._moves = {});
    for (const id of Object.keys(reg)) {
      if (!id.startsWith('event.') || reg[id].platform !== 'eufy_home_security' || reg[id].translation_key !== 'detection' || !S[id]) continue;
      const now = S[id].state, old = seen[id];
      seen[id] = now;
      if (old === undefined || old === now || dead(S[id]) || !(Math.abs(Date.now() - new Date(now)) < 90000)) continue;
      const d = dev[reg[id].device_id] || {}, mine = (x) => reg[x].platform === 'eufy_home_security' && S[x];
      const base = Object.keys(reg).find((x) => x.startsWith('alarm_control_panel.') && mine(x) && [d.via_device_id, d.id].includes(reg[x].device_id));
      if (!base || S[base].state !== 'armed_away') continue;
      const same = (k) => Object.keys(reg).find((x) => x.startsWith(k) && mine(x) && reg[x].device_id === reg[id].device_id);
      const what = { person: 'Person', identified_person: 'Bekannte Person', stranger: 'Unbekannte Person', pet: 'Tier', vehicle: 'Fahrzeug' }[S[id].attributes.event_type] || 'Bewegung';
      this._move = { at: +new Date(now), until: Date.now() + 90000, cam: same('camera.'), img: same('image.') };
      this.$('movename').textContent = `${what}, ${d.name_by_user || d.name || 'Kamera'}`;
      this.$('movewhen').textContent = hhmm(new Date(now));
      this.$('movepic').textContent = 'Bild kommt gleich';
      this.$('move').classList.add('show');
      this._last = Date.now();
    }
    this._movePic(S);
  }

  /* Das Bild zur Meldung liefert eufy erst nach etwa 30 Sekunden. Ältere Bilder werden nicht gezeigt. */
  _movePic(S) {
    const m = this._move;
    if (!m) return;
    clearTimeout(this._moveTimer);
    if (Date.now() > m.until) { this._closeMove(); return; }
    this._moveTimer = setTimeout(() => this._movePic(this._hass.states), m.until - Date.now() + 50);
    const a = m.img && S[m.img] ? S[m.img].attributes : {}, t = new Date(a.triggered_at || 0);
    if (m.done || !a.entity_picture || t < m.at - 20000) return;
    m.done = true;
    const im = new Image();
    im.alt = '';
    im.onload = () => { if (this._move === m) { this.$('movepic').replaceChildren(im); m.until = Date.now() + 30000; this._movePic(this._hass.states); } };
    im.onerror = () => { m.done = false; };
    im.src = `${a.entity_picture}&v=${encodeURIComponent(S[m.img].state)}`;
  }

  _closeMove() { this._move = null; clearTimeout(this._moveTimer); this.$('move').classList.remove('show'); }

  _watchBell(S) {
    const b = this._bell(), now = b ? S[b.id].state : null;
    const old = this._rang;
    if (b) this._rang = now;
    if (!b || old === undefined || old === now || S[b.id].attributes.event_type === 'long_press') return;
    if (Math.abs(Date.now() - new Date(now)) < 90000) this._openBell(true);
  }

  /* Browser erlauben Ton erst nach einer Berührung. Freigeschaltet wird mit einer leeren Datei, nie mit dem Gong. */
  _wakeSound() {
    if (this._soundOk || this._waking || this._sirenOn || ((this._config.gong === false || !this._bell()) && !this._smokes().length)) return;
    const a = this._gongEl();
    if (!a.paused) return;
    this._waking = true;
    this._load('quiet');
    a.play().then(() => { this._soundOk = true; }).catch(() => {}).then(() => { this._waking = false; });
  }

  /* Ein Tonelement für alles: Stille, Gong und Sirene. */
  _load(what) {
    const a = this._gongEl(), made = this._sounds || (this._sounds = {}), make = { quiet: quietUrl, gong: gongUrl, siren: sirenUrl }[what];
    if (!made[what]) made[what] = make();
    a.pause(); a.loop = what === 'siren'; a.muted = false; a.volume = 1; a.src = made[what];
    return a;
  }

  _gongEl() {
    if (!this._gongAudio) { this._gongAudio = new Audio(); this._gongAudio.preload = 'auto'; }
    return this._gongAudio;
  }

  /* Die Automation, die beim Klingeln den Gong auf dem Echo spielt. */
  _echoGong() {
    const S = this._hass.states, want = String(this._config.gong_automation || 'Türklingel auf dem Echo').toLowerCase();
    return Object.keys(S).find((id) => id.startsWith('automation.') && !dead(S[id]) && String(S[id].attributes.friendly_name || '').toLowerCase().startsWith(want)) || null;
  }

  _gong() {
    if (this._config.gong === false || this._sirenOn) return;
    this._load('gong').play().then(() => { this._soundOk = true; }).catch(() => this._toast('Ton ist noch gesperrt. Einmal auf das Panel tippen genügt.'));
  }

  _openBell(ring) {
    const b = this._bell();
    if (!b) return;
    if (!this._bellOn) this._bellIdle = this._idle;
    this._bellOn = { ring: ring ? new Date() : null, until: Date.now() + (ring ? 120000 : 60000), cam: b.cam };
    this._last = Date.now();
    if (ring) this._gong();
    this._put('bellhead', `<h2>${ring ? `Es klingelt <span class="mut">${hhmm(new Date())}</span>` : 'Haustür'}</h2>${this._canOpen() ? '<button class="on" data-a="open">Tür öffnen</button>' : ''}<button ${this._canOpen() ? '' : 'class="on"'} data-a="belloff">Schließen</button>${ring ? '' : '<button data-a="gong">Gong testen</button>'}`);
    this.$('bellpic').innerHTML = `<span>${b.cam ? 'Bild wird geladen' : 'Kein Kamerabild vorhanden'}</span>`;
    this.$('bell').classList.add('show');
    this._bellPic();
  }

  /* Holt ein Standbild nach dem anderen. Netatmo gibt kein fließendes Livebild frei. */
  _bellPic() {
    clearTimeout(this._bellTimer);
    const on = this._bellOn;
    if (!on) return;
    if (Date.now() > on.until) { this._closeBell(); return; }
    const st = on.cam && this._hass.states[on.cam];
    const again = (ms) => { if (this._bellOn === on) { clearTimeout(this._bellTimer); this._bellTimer = setTimeout(() => this._bellPic(), ms); } };
    if (!st || dead(st) || !st.attributes.entity_picture) { again(2000); return; }
    const im = new Image();
    im.alt = 'Bild der Türklingel';
    im.onload = () => { if (this._bellOn === on) this.$('bellpic').replaceChildren(im); again(1000); };
    im.onerror = () => { const p = this.$('bellpic'); if (this._bellOn === on && !p.querySelector('img')) p.textContent = 'Bild kommt noch nicht. Neuer Versuch läuft.'; again(2000); };
    im.src = `${st.attributes.entity_picture}&v=${Date.now()}`;
    this._bellTimer = setTimeout(() => this._bellPic(), 15000);
  }

  _closeBell() {
    const back = this._bellOn && this._bellIdle;
    this._bellOn = null;
    if (this._gongAudio && !this._sirenOn && !this._gongAudio.paused) this._gongAudio.pause();
    clearTimeout(this._bellTimer);
    this.$('bell').classList.remove('show');
    this._last = Date.now();
    if (back && this._idle) this._renderIdle();
  }

  /* ---------- Haus in 3D ----------
     Modell und Smart Home Schicht liegen im Speicher von Home Assistant, nur für angemeldete Geräte.
     haus3d: { n, at, name, size }, Teile haus3d_0 …, Schicht haus3d_heim. Das Modell läuft in einem abgeschotteten Rahmen. */
  _houseGet(key) { return this._hass.callWS({ type: 'frontend/get_system_data', key }).then((x) => x.value); }

  _houseSet(key, value) { return this._hass.callWS({ type: 'frontend/set_system_data', key, value }); }

  async _houseCheck() {
    try { const m = await this._houseGet('haus3d'); if (JSON.stringify(m) !== JSON.stringify(this._houseMeta || null)) { this._houseMeta = m; this._houseDoc = null; this._houseDrop(); this._render(); } } catch (e) { /* ältere HA Version ohne diesen Speicher */ }
  }

  /* Mit echt kommen die Fototexturen dazu. Sie liegen getrennt, damit das Modell sonst schnell startet. */
  async _houseLoad(echt) {
    const m = this._houseMeta = await this._houseGet('haus3d');
    if (!m) throw new Error('kein Modell');
    const [heim, ...parts] = await Promise.all([this._houseGet('haus3d_heim'), ...Array.from({ length: m.n }, (_, i) => this._houseGet(`haus3d_${i}`))]);
    const open = (p) => new Response(new Blob([Uint8Array.from(atob(p.join('')), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    let html = await open(parts);
    if (echt && m.tx) { const tx = await open(await Promise.all(Array.from({ length: m.tx }, (_, i) => this._houseGet(`haus3d_tx_${i}`)))); html = html.replace('<script>window.TX={}</script>', () => `<script>${tx}</script>`); }
    const shim = `<script>(()=>{const m=/*STAND*/,z=(k,v)=>parent.postMessage({haus3d:'merken',k,v},'*');Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>k in m?m[k]:null,setItem:(k,v)=>{m[k]=String(v);z(k,m[k])},removeItem:k=>{delete m[k];z(k,null)}}})})()</scr` + 'ipt>';
    html = /<head[^>]*>/.test(html) ? html.replace(/<head[^>]*>/, (x) => x + shim) : html.replace(/^(\s*<!doctype[^>]*>)?/i, (x) => x + shim);
    const i = html.lastIndexOf('</body>'), add = '<script>' + String(heim || '').replace(/<\/script/gi, '<\\/script') + '</scr' + 'ipt>';
    return i < 0 ? html + add : html.slice(0, i) + add + html.slice(i);
  }

  /* Eigene Änderungen am Modell, zum Beispiel Farben oder Planung, merkt sich dieses Gerät. */
  _houseMem() { try { return JSON.parse(localStorage.getItem('wandpanel-haus3d')) || {}; } catch (e) { return {}; } }

  _houseReal() { try { return !!(this._houseMeta && this._houseMeta.tx) && JSON.parse(this._houseMem().haus3d).echt === true; } catch (e) { return false; } }

  _houseState(echt, keep) {
    const m = this._houseMem(); let st = {};
    try { st = JSON.parse(m.haus3d) || {}; } catch (e) { /* noch nichts gemerkt */ }
    m.haus3d = JSON.stringify({ ...st, ver: 2, echt, ...(keep ? {} : { floor: 'eg', view: 'orbit', lot: false, licht: this._houseNight() ? 'nacht' : 'tag' }), tape: false });
    return JSON.stringify(m).replace(/</g, '\\u003c');
  }

  async _houseOpen(keep) {
    const box = this.$('house');
    clearTimeout(this._houseTimer);
    box.classList.add('show');
    this._houseOn = true; this._last = Date.now();
    if (this._houseFrame) { this._houseSent = ''; this._houseSend(); return; }
    box.innerHTML = '<div class="hm">Das Haus wird geladen</div><button class="hx" data-a="houseoff" aria-label="Haus schließen"><svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
    try {
      const echt = this._houseReal();
      if (!this._houseDoc || this._houseDocReal !== echt) { const q = await this._houseLoad(echt); this._houseDoc = q; this._houseDocReal = echt; }
      if (!this._houseOn || this._houseFrame) return;
      const fr = this._houseFrame = document.createElement('iframe');
      fr.setAttribute('sandbox', 'allow-scripts allow-downloads allow-modals'); fr.allow = 'clipboard-write; web-share'; fr.title = 'Haus in 3D'; fr.srcdoc = this._houseDoc.replace('/*STAND*/', () => this._houseState(echt, keep));
      if (!this._houseEar) { this._houseEar = (e) => this._houseHear(e); window.addEventListener('message', this._houseEar); }
      box.querySelector('.hm').after(fr);
    } catch (e) { const t = box.querySelector('.hm'); if (t) t.textContent = 'Das Hausmodell lässt sich gerade nicht laden.'; }
  }

  _houseHear(e) {
    if (!this._houseFrame || e.source !== this._houseFrame.contentWindow || !e.data) return;
    const d = e.data;
    if (d.haus3d === 'bereit') { const t = this.$('house').querySelector('.hm'); if (t) t.remove(); this._houseReady = true; this._houseSent = ''; this._houseSend(); }
    else if (d.haus3d === 'da') { this._last = Date.now(); }
    else if (d.haus3d === 'fehler') { const t = this.$('house').querySelector('.hm'); if (t) t.textContent = 'Dieses Gerät kann das Modell nicht darstellen.'; }
    /* Realistisch braucht die Texturen: merken und mit ihnen neu aufbauen, am gleichen Ort */
    else if (d.haus3d === 'echt') {
      if (!this._houseMeta || !this._houseMeta.tx) { this._toast('Dafür bitte das Hausmodell neu laden.'); return; }
      const m = this._houseMem(); let st = {}; try { st = JSON.parse(m.haus3d) || {}; } catch (x) { /* leer */ }
      st.echt = true; if (d.st) { st.floor = d.st.floor; st.lot = d.st.lot; st.view = d.st.view; st.licht = d.st.licht; st.hood = d.st.hood; }
      m.haus3d = JSON.stringify(st); m.echt_wahl = '1'; try { localStorage.setItem('wandpanel-haus3d', JSON.stringify(m)); } catch (x) { return; }
      this._last = Date.now(); this._houseDrop(); this._houseOpen(true);
    }
    else if (d.haus3d === 'merken' && typeof d.k === 'string') { try { const m = this._houseMem(); if (d.v === null) delete m[d.k]; else m[d.k] = String(d.v); localStorage.setItem('wandpanel-haus3d', JSON.stringify(m)); } catch (x) { /* Speicher voll oder gesperrt */ } }
    /* Aus dem Modell heraus geht nur eines: Licht schalten. */
    else if (d.haus3d === 'schalten') { this._last = Date.now(); const r = this._rooms().find((x) => x.name === d.raum); if (r && !r.dead) this._call('light', r.on ? 'turn_off' : 'turn_on', { entity_id: r.targets }); }
  }

  _houseNight() { const s = this._hass.states['sun.sun']; return !!s && s.state === 'below_horizon'; }

  _houseSend() {
    if (!this._houseOn || !this._houseReady || !this._houseFrame) return;
    const S = this._hass.states, c = { solar: 'sensor.senec_solar_generated_power', ...(this._config.energy || {}) }, car = this._car(), lk = S[this._lockId], heat = this._heat(), pv = this._watt(c.solar);
    const v = { licht: {}, temp: {}, night: this._houseNight(), lock: lk && !dead(lk) ? lk.state : null, pv: pv === null ? null : `${num(Math.abs(pv) / 1000, 1)} kW`, soc: car && car.soc && !dead(S[car.soc]) ? Math.round(Number(S[car.soc].state)) : null, laedt: !!(car && car.power && Number((S[car.power] || {}).state) >= 100) };
    for (const r of this._rooms()) v.licht[r.name] = { on: r.on, level: r.level, dead: r.dead };
    for (const r of heat ? heat.rooms : []) if (!r.dead && typeof r.now === 'number') v.temp[r.name] = num(r.now, 1);
    const j = JSON.stringify(v);
    if (j === this._houseSent) return;
    this._houseSent = j;
    this._houseFrame.contentWindow.postMessage({ haus3d: 'werte', v }, '*');
  }

  /* Nach zwei Minuten wird der Rahmen ganz entfernt, damit das iPad nicht weiter rechnet. */
  _houseClose() {
    if (!this._houseOn) return;
    this._houseOn = false; this._last = Date.now();
    this.$('house').classList.remove('show');
    clearTimeout(this._houseTimer);
    this._houseTimer = setTimeout(() => { if (!this._houseOn) this._houseDrop(); }, 120000);
  }

  _houseDrop() { if (this._houseFrame) this._houseFrame.remove(); this._houseFrame = null; this._houseReady = false; }

  /* Neues Modell einspielen: die Datei aus der App, unverändert. Die großen Fototexturen werden getrennt abgelegt. */
  async _houseStore(file) {
    let t = await file.text();
    if (!t.includes('window.PLAN') || !t.includes('window.__h')) { this._toast('Das ist keine Datei vom Hausmodell.'); return false; }
    this._toast('Hausmodell wird gespeichert');
    const a = t.indexOf('window.TX='), x = a < 0 ? -1 : t.lastIndexOf('<script', a), y = a < 0 ? -1 : t.indexOf('</script>', a);
    let tx = '';
    if (x >= 0 && y > a) { tx = t.slice(a, y); t = t.slice(0, x) + '<script>window.TX={}' + t.slice(y); }
    const size = 400000, put = async (key, text) => {
      const bin = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
      let s = ''; for (let i = 0; i < bin.length; i += 30000) s += String.fromCharCode(...bin.subarray(i, i + 30000));
      const b = btoa(s), n = Math.ceil(b.length / size);
      for (let i = 0; i < n; i++) await this._houseSet(`${key}_${i}`, b.slice(i * size, (i + 1) * size));
      return n;
    };
    const n = await put('haus3d', t), txn = tx ? await put('haus3d_tx', tx) : 0;
    await this._houseSet('haus3d', { n, tx: txn, at: new Date().toISOString(), name: file.name, size: t.length });
    this._houseDoc = null; this._houseDrop(); await this._houseCheck();
    this._toast('Hausmodell ist aktualisiert');
    return true;
  }

  /* ---------- Vollbildseiten Wetter und Solar ---------- */

  _sheet(id) { for (const x of ['weather', 'solar']) this.$(x).classList.toggle('show', x === id); if (id !== 'weather') this._playRadar(false); }

  /* Wert unter dem Finger oder der Maus anzeigen. */
  _probe(ev) {
    const svg = ev.composedPath().find((n) => n.dataset && n.dataset.chart), id = svg && svg.dataset.chart, p = id && this._probes[id];
    if (this._probeOn && this._probeOn !== id) { const old = this.$(this._probeOn); const r = old && old.querySelector('.read'), x = old && old.querySelector('.xh'); if (r) r.textContent = this._probes[this._probeOn].idle; if (x) x.style.opacity = 0; }
    this._probeOn = id || null;
    if (!p || !p.xs.length) return;
    const x = ev.clientX - svg.getBoundingClientRect().left;
    let i = 0; p.xs.forEach((v, k) => { if (Math.abs(v - x) < Math.abs(p.xs[i] - x)) i = k; });
    const xh = svg.querySelector('.xh');
    xh.setAttribute('transform', `translate(${p.xs[i].toFixed(1)} 0)`); xh.style.opacity = 1;
    this.$(id).querySelector('.read').textContent = p.say(i);
  }

  /* Auto und Wallbox: Werte aus SENEC (Wallbox) und VW Group EU Data Act oder Volkswagen Connect (Auto, nur lesend). */
  _car() {
    const reg = this._hass.entities || {}, S = this._hass.states, c = this._config.car || {};
    const find = (test) => Object.keys(reg).find((id) => S[id] && test(id, reg[id]));
    const wb = (key) => find((id, e) => e.platform === 'senec' && id.endsWith(`_wallbox_${c.wallbox || 1}_${key}`));
    const vw = (eu, web) => find((id, e) => e.platform === 'vwg_eu_data_act' && e.translation_key === eu) || find((id, e) => e.platform === 'volkswagen_connect' && e.translation_key === web);
    const ids = {
      mode: c.mode || wb('mode'), power: c.power || wb('power'), plugged: wb('ev_connected'), state: wb('state'), locked: wb('prohibit_usage'), smart: wb('smart_charge_active'),
      soc: c.soc || vw('battery_level', 'soc'), range: c.range || vw('range', 'electric_range'), left: vw('charging_time_remaining', 'charge_time_remaining'), seen: vw('last_seen', 'last_report'),
    };
    return ids.mode || ids.state || ids.soc ? ids : null;
  }

  _renderCar(S) {
    const c = this._config.car === false ? null : this._car();
    this.$('car').style.display = c ? '' : 'none';
    this.$('car').parentElement.parentElement.style.display = c || !this._noEnergy ? '' : 'none';
    if (!c) return;
    const val = (id) => (id && !dead(S[id]) ? S[id].state : null), yes = (v) => ['on', '1', '1.0', 'true', 'True'].includes(v);
    const n = (id) => { const v = val(id); return v === null || v === '' || isNaN(v) ? null : Number(v); };
    const watt = c.power ? this._watt(c.power) : null, charging = watt !== null && watt >= 100;
    const text = val(c.state) || '', bad = /fehler|error|verschwei/i.test(text);
    const real = c.mode ? val(c.mode) : c.locked && val(c.locked) !== null ? (yes(val(c.locked)) ? 'locked' : yes(val(c.smart)) ? 'optimized' : 'fast') : null;
    if (this._want && (this._want.mode === real || Date.now() - this._want.at > 60000)) this._want = null;
    const mode = this._want ? this._want.mode : real;
    const plugged = yes(val(c.plugged));
    const status = bad ? text : c.state && !text ? 'Wallbox nicht erreichbar' : charging ? `Lädt mit ${num(watt / 1000, 1)} kW` : !c.plugged ? '' : !plugged ? 'Nicht angesteckt' : mode === 'locked' ? 'Angesteckt, gestoppt' : mode === 'optimized' ? 'Angesteckt, wartet auf Überschuss' : 'Angesteckt, lädt nicht';
    const soc = n(c.soc), range = n(c.range), left = n(c.left);
    const extra = [];
    if (range !== null) extra.push(`${num(range, 0)} km`);
    if (charging && left) {
      const u = S[c.left].attributes.unit_of_measurement, ms = left * ({ s: 1000, h: 3600000 }[u] || 60000);
      extra.push(`fertig etwa ${hhmm(new Date(new Date(S[c.left].last_updated).getTime() + ms))}`);
    }
    const names = { optimized: 'Überschuss', fast: 'Schnell', comfort: 'Komfort', locked: 'Stopp' };
    const opts = c.mode ? ['optimized', 'fast', 'comfort', 'locked'].filter((o) => (S[c.mode].attributes.options || []).includes(o)) : [];
    const seen = val(c.seen), d = seen && new Date(seen);
    const old = d && !isNaN(d) && Date.now() - d > 864e5;
    if (old) extra.push(`Stand ${d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })}`);
/* Die Lademodi stehen nur da, wenn das Auto angesteckt ist. Sonst nach Antippen für eine Minute. */
    const more = plugged || !c.plugged || charging || !!this._want || (this._carUntil || 0) > Date.now();
    this._put('car', `<button class="carl" data-a="carmore" aria-expanded="${more}"><span class="row"><h2>Auto</h2>${more ? `<span class="small cut ${bad ? 'bad' : charging ? 'ok' : 'mut'}" style="flex:1">${esc([status, ...extra].filter(Boolean).join(', '))}</span>` : ''}${c.soc ? `<b style="font-size:20px;font-weight:600">${soc === null ? 'k. A.' : `${num(soc, 0)} %`}</b>` : ''}</span>${soc === null || more ? '' : `<span class="bar" style="display:block"><i style="width:${Math.max(0, Math.min(100, soc))}%"></i></span>`}</button>
      ${more && opts.length ? `<div class="btns b${opts.length}">${opts.map((o) => `<button data-a="charge" data-v="${o}" class="${o === mode ? 'on' : ''}" aria-pressed="${o === mode}" ${this._want || real === null ? 'disabled' : ''}>${names[o]}</button>`).join('')}</div>` : ''}${!more && (status || extra.length) ? `<div class="small ${bad ? 'bad' : charging ? 'ok' : 'mut'}">${esc([status, ...extra].filter(Boolean).join(', '))}</div>` : ''}`);
  }

  async _charge(v) {
    const c = this._car();
    if (!c || !c.mode || this._want || this._hass.states[c.mode].state === v) return;
    this._want = { mode: v, at: Date.now() };
    this._renderCar(this._hass.states);
    const ok = await this._call('select', 'select_option', { entity_id: c.mode, option: v });
    if (ok === false) { this._want = null; this._renderCar(this._hass.states); return; }
    setTimeout(() => {
      if (!this._want) return;
      const real = (this._hass.states[c.mode] || {}).state;
      if (real !== this._want.mode) this._toast('Die Wallbox hat den Wechsel nicht bestätigt.');
      this._want = null; this._renderCar(this._hass.states);
    }, 60000);
  }

  _floors(rooms) {
    const reg = this._hass.floors || {};
    const ids = [...new Set(rooms.map((r) => r.floor))];
    if (ids.filter(Boolean).length < 2 && ids.length < 2) return [];
    return ids.map((id) => ({ id, name: id && reg[id] ? reg[id].name : 'Weitere', level: id && reg[id] ? reg[id].level ?? 0 : 99 }))
      .sort((a, b) => a.level - b.level);
  }

  _scenes(room) {
    if (!room) return [];
    const S = this._hass.states;
    return this._ids('scene').filter((id) => {
      const a = S[id].attributes;
      return a.group_name ? a.group_name === room.name : this._area(id) === room.id;
    }).slice(0, 3).map((id) => {
      const a = S[id].attributes;
      let name = a.name || a.friendly_name || id;
      if (name.startsWith(room.name + ' ')) name = name.slice(room.name.length + 1);
      return { id, name };
    });
  }

  /* ---------- Anzeige ---------- */

  _render() {
    if (!this._built || !this._hass || !this._config) return;
    const S = this._hass.states;
    const rooms = this._rooms();
    const floors = this._floors(rooms);
    if (!floors.some((f) => f.id === this._floor)) this._floor = floors.length ? floors[0].id : undefined;
    const shown = floors.length ? rooms.filter((r) => r.floor === this._floor) : rooms;
    let sel = shown.find((r) => r.id === this._sel);
    if (!sel) { sel = shown.find((r) => r.on) || shown[0]; this._sel = sel && sel.id; }
    this._shown = shown; this._all = rooms;

    this._renderHead(rooms);
    const plugs = this._plugs();
    if (!plugs.length) this._plugView = false;
    const heat = this._heat();
    if (!heat) this._heatView = false;
    const hv = !!this._heatView, pv = !hv && !!this._plugView;
    const tabs = (floors.length ? floors : plugs.length || heat ? [{ id: undefined, name: 'Licht' }] : []).map((f) => [`data-a="floor" data-v="${esc(f.id ?? '')}"`, !pv && !hv && f.id === this._floor, f.name]);
    if (plugs.length) tabs.push(['data-a="plugs"', pv, 'Steckdosen']);
    if (heat) tabs.push(['data-a="heat"', hv, 'Heizung']);
    this._put('tabs', `<h2>${hv ? 'Heizung' : pv ? 'Steckdosen' : 'Räume'}</h2>${tabs.length ? `<div class="tabs">${tabs.map((t) => `<button ${t[0]} class="${t[1] ? 'on' : ''}" aria-pressed="${t[1]}">${esc(t[2])}</button>`).join('')}</div>` : ''}`);
    this._put('rooms', hv ? this._heatTiles(heat) : pv ? this._plugTiles(plugs) : shown.map((r) => `<button class="room ${r.on ? 'lit' : ''} ${r === sel ? 'sel' : ''}" data-a="room" data-v="${esc(r.id)}" aria-pressed="${r.on}" style="--lv:${r.level}%;--gl:${20 + r.level}px;--gp:${Math.round(15 + r.level * 0.35)}%">
      <span class="row" style="align-items:flex-start"><span class="n">${esc(r.name)}</span>${BULB}</span>
      <span class="row" style="align-items:baseline"><span class="t">${r.temp || ''}</span><span>${r.dead ? 'Nicht erreichbar' : r.on ? r.level + ' %' : 'Aus'}</span></span></button>`).join('')
      || '<div class="mut" style="padding:12px;grid-column:1/-1">Noch keine Lichter gefunden.</div>');
    this.$('rooms').classList.toggle('tight', hv);
    this.$('rooms').classList.toggle('few', !hv && (pv ? plugs : shown).length <= 4);
    this.$('dim').parentElement.style.display = pv || hv ? 'none' : '';
    this.$('heat').style.display = hv ? '' : 'none';
    if (hv) this._put('heat', `<span class="${heat.fault ? 'bad' : 'mut'}">${heat.fault ? 'Störung an der Anlage' : 'Keine Störung'}</span><span class="mut">${heat.filter === null ? '' : `Filter noch ${num(heat.filter, 0)} Tage`}</span>`);
    if (!this._dragging) {
      this._put('dimlabel', sel ? `<b style="font-weight:600">${esc(sel.name)}</b><span class="mut">Licht ${sel.level} %</span>` : '<span></span><span></span>');
      this.$('dimlabel').lastElementChild.textContent = sel ? `Licht ${sel.level} %` : '';
      this.$('dim').value = sel ? sel.level : 0;
      this.$('dim').disabled = !sel || sel.dead;
    }
    const routines = this._routines();
    const wait = this._nightRoutine() ? Math.round(this._nightDelay() / 60) : 0;
    this._put('nav', (routines.length ? [] : this._scenes(sel)).map((x) => `<button data-a="scene" data-v="${esc(x.id)}"><span class="cut" style="display:block">${esc(x.name)}</span></button>`).join('')
      + '<button data-a="alloff">Alles aus</button>'
      + routines.map((x) => `<button data-a="routine" data-v="${esc(x.id)}"><span class="cut" style="display:block">${esc(x.name)}</span></button>`).join('')
      + `<button data-a="night" class="nightb"><svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 2.5l8 3v6c0 5-3.4 8.4-8 10-4.6-1.6-8-5-8-10v-6z"/><path d="M14.8 13.6a4 4 0 0 1-5-5.2 4 4 0 1 0 5 5.2z" fill="currentColor" stroke="none"/></svg><span>Gute Nacht<small>${wait ? `Alarm nach ${wait} Min.` : 'Schaltet Alarm scharf'}</small></span></button>`);
    const cals = (this._config.calendars || this._ids('calendar')).join();
    if (cals && cals !== this._calKey) { this._calKey = cals; this._loadEvents(); }
    this._subscribeTodo(false);
    this._renderCal();
    this._renderTodo();
    this._renderEnergy(S);
    this._renderCams();
    this._renderCamPanel();
    this._houseSend();
    this._renderCar(S);
    this._renderLeak(S);
    this._renderFire(S);
    this._renderAlarm(S);
    this._renderLock(S);
    this._renderNight();
    this._watchBell(S);
    this._watchMove(S);
    this._tick();
  }

  _renderHead(rooms) {
    const S = this._hass.states;
    const now = new Date();
    const w = this._now(), waste = this._waste(), al = this._alerts();
    const facts = [];
    if ((this._heat() || {}).fault) facts.push(['Störung', 'Heizung']);
    const net = this._net();
    if (net && !net.on) facts.push(['Offline', 'Internet', 'net bad']);
    const doors = this._doors();
    if (doors.length) {
      const open = doors.filter((id) => S[id].state === 'on').length;
      if (open) facts.push([`${open} offen`, 'Türen und Fenster']);
    }
    this._put('head', `<div class="when" data-a="idle" role="button" aria-label="Ruhemodus starten" style="cursor:pointer"><div class="clock">${hhmm(now)}</div><div><b>${now.toLocaleDateString('de-DE', { weekday: 'long' })}</b><span class="mut">${now.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}</span></div></div>
      ${waste || al.length ? `<div class="notes">${waste ? `<button class="chip waste" data-a="wasteok" aria-label="${esc(`${waste.when}: ${waste.what}. Tippen zum Ausblenden`)}"><svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/></svg><span><b class="cut">${waste.when}: ${esc(waste.what)}</b></span></button>` : ''}${al.length ? `<button class="chip l${al[0].level}" data-a="weather"><svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3.5L22 20.5H2zM12 10v5M12 17.5v.5"/></svg><span><b class="cut">${esc(al[0].name)}</b><small class="cut">${esc(this._alertTime(al[0]))}${al.length > 1 ? `, ${al.length - 1} weitere` : ''}</small></span></button>` : ''}</div>` : ''}
      <div class="facts">${w ? `<button class="wxb" data-a="weather" aria-label="Wetter öffnen">${w.icon}<span><b>${w.temp === undefined ? '' : `${num(w.temp, 0)} °C`}</b><span class="mut">${esc(w.text)}</span></span></button>` : ''}${facts.map((f) => `<div class="${f[2] || ''}"><b>${esc(f[0])}</b><span class="mut">${esc(f[1])}</span></div>`).join('')}
      <div class="tools">${this._houseMeta ? `<button class="tool" data-a="house" aria-label="Haus in 3D"><svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/></svg></button>` : ''}<button class="tool" data-a="design" aria-label="Design wählen"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg></button><button class="menu" data-a="menu" aria-label="Home Assistant Menü zeigen"><svg aria-hidden="true" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button></div></div>`);
  }

  _doors() {
    return this._ids('binary_sensor').filter((id) => ['door', 'window', 'opening', 'garage_door'].includes(this._hass.states[id].attributes.device_class) && this._platform(id) !== 'proxon_fwt' && !dead(this._hass.states[id]));
  }

  /* Auf der Übersicht nur heute und morgen. Alles Weitere steht im Monat. */
  _renderCal() {
    const at = (n) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
    const cals = this._config.calendars || this._ids('calendar');
    let body;
    if (!cals.length) body = '<div class="mut">Noch kein Kalender verbunden. Integration „Remote-Kalender“ hinzufügen.</div>';
    else if (!this._events) body = `<div class="mut">${this._calError ? 'Kalender nicht erreichbar.' : 'Termine werden geladen.'}</div>`;
    else {
      const a = at(0), b = at(1), c = at(2), on = (e, x, y) => e.start < y && (e.end > x || (+e.start === +e.end && e.start >= x));
      const long = this._events.filter((e) => e.all && e.end - e.start > 1.5 * 864e5 && on(e, a, c));
      const name = (t) => String(t).replace(/^\s*(müll)?abfuhr\s*:\s*/i, '').replace(/\s+\d{4}( Baden-Württemberg)?$/, '');
      const row = (e, from) => `<div class="ev" title="${esc(e.cal)}"><i style="background:${e.color}"></i><div>${esc(name(e.title))}</div><b>${e.all || e.start < from ? '' : hhmm(e.start)}</b></div>`;
      const day = (t, x, y) => `<div class="evd">${t}</div>${this._events.filter((e) => !long.includes(e) && on(e, x, y)).sort((p, q) => q.all - p.all || p.start - q.start).map((e) => row(e, x)).join('') || '<div class="none">Nichts geplant</div>'}`;
      const end = (e) => { const d = new Date(e.end); d.setMinutes(d.getMinutes() - 1); return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' }); };
      body = day('Heute', a, b) + day('Morgen', b, c) + (long.length ? `<div class="evd">Läuft gerade</div>${long.map((e) => `<div class="ev long" title="${esc(e.cal)}"><i style="background:${e.color}"></i><div>${esc(name(e.title))}</div><span>bis ${end(e)}</span></div>`).join('')}` : '');
    }
    this._put('cal', `<div class="row"><h2>Termine</h2>${cals.length ? '<button data-a="month" style="padding:0 16px;font-weight:600">Monat</button>' : ''}</div><div class="scroll">${body}</div>`);
  }

  _renderTodo() {
    const id = this._config.todo;
    const st = this._hass.states[id];
    const items = this._todos || [];
    const open = items.filter((t) => t.status !== 'completed');
    this._put('todohead', `<h2 class="cut">${esc(this._config.todo_name || (st && st.attributes.friendly_name) || 'Aufgaben')}</h2><span class="mut" style="padding-right:10px">${open.length} offen</span>`);
    const show = [...open, ...items.filter((t) => t.status === 'completed').slice(0, 3)];
    this._put('todo', show.map((t) => {
      const d = t.status === 'completed', c = d ? 'var(--mut)' : 'var(--acc)';
      return `<button class="task ${d ? 'done' : ''}" data-a="todo" data-v="${esc(t.uid)}" aria-pressed="${d}"><svg aria-hidden="true" width="24" height="24" fill="none" stroke-width="2"><path d="M2 2h15l5 5v15H7l-5-5z" style="stroke:${c}"/>${d ? `<path d="M7 12l4 4 7-8" style="stroke:${c}"/>` : ''}</svg><span class="cut">${esc(t.summary)}</span></button>`;
    }).join('') || `<div class="mut">${id ? 'Alles erledigt.' : 'Keine Liste gefunden.'}</div>`);
    this.$('addform').style.display = id ? '' : 'none';
  }

  _link(key, label) {
    const url = this._config.links[key];
    return url && /^(https?|shortcuts|[a-z][a-z0-9+.-]*):/i.test(url) && !/^(javascript|data|vbscript):/i.test(url)
      ? `<a class="link" href="${esc(url)}" target="_blank" rel="noreferrer">${esc(label)}</a>` : '';
  }

  _place(id) {
    const area = this._area(id), a = area && (this._hass.areas || {})[area], bell = this._bell(), reg = this._hass.entities || {};
    if (bell && (reg[id] || {}).device_id && reg[id].device_id === (reg[bell.id] || {}).device_id) return 'Haustür';
    return a ? a.name : this._hass.states[id].attributes.friendly_name || id;
  }

  _leaks() { return this._ids('binary_sensor').filter((i) => this._hass.states[i].attributes.device_class === 'moisture'); }

  /* Wassermelder: füllt den Schirm, bis jemand "Verstanden" tippt. Danach bleibt ein Balken, bis es trocken ist. */
  _renderLeak(S) {
    const wet = this._leaks().filter((i) => S[i].state === 'on');
    this._wet = wet.length > 0;
    this._seen = (this._seen || []).filter((i) => wet.includes(i));
    if (this._wet && this._idle) this._setIdle(false);
    const el = this.$('leak');
    el.classList.toggle('show', this._wet);
    el.classList.toggle('small', wet.every((i) => this._seen.includes(i)));
    if (this._wet) this._put('leak', `<b>Wasser</b><span>${esc(wet.map((i) => this._place(i)).join(', '))}</span><button data-a="leakok">Verstanden</button>`);
  }

  _smokes() { return this._ids('binary_sensor').filter((i) => this._hass.states[i].attributes.device_class === 'smoke'); }

  /* Rauchalarm: füllt sofort den Schirm und heult, auch im Ruhemodus. Die Prüftaste meldet nur eine Sekunde,
     deshalb bleibt er mindestens eine Minute stehen. Zusätzlich zählt der Auslöser der Automation Rauchalarm. */
  _renderFire(S) {
    const all = this._smokes(), now = Date.now(), name = (i) => String(S[i].attributes.friendly_name || i).replace(/^Rauchmelder\s+/i, '').replace(/\s+Rauch$/i, '');
    const on = all.filter((i) => S[i].state === 'on'), auto = S['automation.rauchalarm'], at = auto && Date.parse(auto.attributes.last_triggered || '');
    const f = this._fire || (this._fire = { until: 0, names: [], ack: 0 });
    let fresh = on.map(name);
    if (!fresh.length && at && at !== f.at && now - at < 60000) fresh = all.slice().sort((a, b) => Date.parse(S[b].last_changed) - Date.parse(S[a].last_changed)).slice(0, 1).map(name);
    if (at) f.at = at;
    const neu = fresh.filter((n) => !f.names.includes(n));
    if (neu.length) { f.names = now < f.until || on.length ? [...f.names, ...neu] : neu; f.ack = false; f.until = now + 60000; }
    const show = on.length > 0 || now < f.until && !f.ack;
    if (!show) { if (f.names.length) { f.names = []; f.until = 0; this._siren(false); } this.$('fire').classList.remove('show'); return; }
    if (this._idle) this._setIdle(false);
    this._last = now;
    this.$('fire').classList.add('show');
    this.$('fire').classList.toggle('small', !!f.ack);
    this._put('fire', `<b>Rauchalarm</b><span>${esc(f.names.join(', '))}</span><div class="go">Haus verlassen. Notruf 112.</div><button data-a="fireok">Ton aus</button>`);
    this._siren(!f.ack);
  }

  /* Nutzt dasselbe Tonelement wie der Gong, weil das iPad nur dieses nach einer Berührung freigibt. */
  _siren(on) {
    if (on === !!this._sirenOn) { if (on && this._gongAudio.paused && Date.now() - this._sirenTry > 3000) { this._sirenTry = Date.now(); this._gongAudio.play().catch(() => {}); } return; }
    this._sirenOn = on;
    if (on) { this._sirenTry = Date.now(); this._load('siren').play().catch(() => {}); }
    else this._load('quiet');
  }

  _renderAlarm(S) {
    const id = this._pick('alarm', 'alarm_control_panel');
    const st = S[id];
    this._alarmId = id;
    this.$('wrap').classList.toggle('alarm', !!st && st.state === 'triggered');
    const water = this._leaks(), wet = water.some((i) => S[i].state === 'on'), lost = water.some((i) => dead(S[i])), smoke = this._smokes(), gone = smoke.filter((i) => dead(S[i])).length;
const note = wet ? 'Wasser: NASS' : lost ? 'Wassermelder weg' : gone ? `${gone} Rauchmelder weg` : '', al = st && !dead(st) ? st.state : '';
    let html = `<div class="row"><h2>Alarmanlage</h2>${al ? `<b class="sth ${al === 'triggered' || al === 'pending' ? 'bad' : al === 'disarmed' ? 'mut' : 'ok'}">${al === 'disarmed' ? 'Aus' : ALARM[al] || esc(al)}</b>` : ''}</div>${note ? `<div class="small ${wet ? 'bad' : 'warn'}">${note}</div>` : ''}`;
    if (!st) html += `<div class="sec"><div class="mut">Noch nicht verbunden.</div>${this._link('alarm', 'App öffnen')}</div>`;
    else if (dead(st)) html += `<div class="sec"><div class="state bad">Nicht erreichbar</div>${this._link('alarm', 'App öffnen')}</div>`;
    else {
      const f = st.attributes.supported_features || 0;
      if (st.state === 'disarmed') {
        html += `<div class="btns">${[[1, 'home', 'Zuhause'], [4, 'night', 'Nacht'], [2, 'away', 'Weg']].filter((x) => f & x[0]).map((x) => `<button data-a="arm" data-v="${x[1]}">${x[2]}</button>`).join('')}</div>`;
      } else html += '<div class="btns"><button data-a="disarm">Unscharf schalten</button></div>';
    }
    this._put('alarm', html);
  }

  /* Zeile lock_view: true zeigt das Schloss nur an, ohne Knopf. */
  _renderLock(S) {
    const id = this._pick('lock', 'lock');
    const st = S[id];
    this._lockId = id;
    const bell = this._bell(), rang = bell && new Date(S[bell.id].state), today = rang && !isNaN(rang) && dayKey(rang) === dayKey(new Date());
const lk = st && !dead(st) ? st.state : '';
    let html = `<div class="row"><h2>Haustür</h2>${lk ? `<b class="sth ${lk === 'locked' ? 'ok' : lk === 'jammed' ? 'bad' : 'warn'}">${LOCK[lk] || esc(lk)}</b>` : ''}</div>${today ? `<div class="small mut">Zuletzt geklingelt ${hhmm(rang)} Uhr</div>` : ''}`;
    if (!st) html += `<div class="sec"><div class="mut">Noch nicht verbunden.</div>${this._link('lock', 'App öffnen')}</div>`;
    else if (dead(st)) html += `<div class="sec"><div class="state bad">Nicht erreichbar</div>${this._link('lock', 'App öffnen')}</div>`;
    else {
      const busy = ['locking', 'unlocking', 'opening'].includes(st.state);
      if (!this._config.lock_view) html += `<div class="btns">${busy ? '<button disabled>Bitte warten</button>' : `${st.state === 'locked' ? '<button data-a="unlock">Aufschließen</button>' : '<button data-a="lock">Abschließen</button>'}${this._canOpen() ? '<button data-a="open">Tür öffnen</button>' : ''}`}</div>`;
    }
    const cam = this._cams().length ? '' : this._link('camera', 'Kameras öffnen');
    if (cam) html += `<div class="sec" style="margin-top:auto">${cam}</div>`;
    this._put('lock', html);
  }

  /* ---------- Kameras ---------- */

  _cams() {
    const hide = this._config.hide_cameras || [], S = this._hass.states, bell = (this._bell() || {}).cam;
    return (this._config.cameras || this._ids('camera').filter((id) => this._platform(id) !== 'bambu_lab')).filter((id) => S[id]).map((id) => {
      const d = (this._hass.devices || {})[((this._hass.entities || {})[id] || {}).device_id];
      return { id, name: id === bell ? 'Türklingel' : (d && (d.name_by_user || d.name)) || S[id].attributes.friendly_name || id };
    }).filter((c) => !hide.includes(c.id) && !hide.includes(c.name)).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }

  _openCams() { this._camOpen = true; this._renderCams(); this.$('cams').classList.add('show'); this._pullStills(); }

  /* Holt die letzte Aufnahme jeder eufy Kamera von der HomeBase. Weckt die Kameras nicht. */
  async _pullStills() {
    if (Date.now() - (this._stillsAt || 0) < 120000) return;
    this._stillsAt = Date.now();
    const reg = this._hass.entities || {}, S = this._hass.states;
    for (const c of this._cams()) {
      const dev = (reg[c.id] || {}).device_id;
      const btn = this._platform(c.id) === 'eufy_home_security' && dev && Object.keys(reg).find((id) => id.startsWith('button.') && reg[id].device_id === dev && reg[id].translation_key === 'refresh_image' && S[id] && S[id].state !== 'unavailable');
      if (!btn) continue;
      try { await this._hass.callService('button', 'press', { entity_id: btn }, undefined, false); } catch (e) { /* keine Aufnahme vorhanden, Bild bleibt wie es ist */ }
    }
  }

  _closeCams() { this._stopLive(); this._camOpen = false; this.$('cams').classList.remove('show'); this._html.camgrid = undefined; this.$('camgrid').innerHTML = ''; }

  _renderCams() {
    if (!this._camOpen) return;
    const S = this._hass.states, list = this._cams(), live = list.find((c) => c.id === this._live);
    if (this._live && !live) this._stopLive();
    this._put('camhead', `<h2>${live ? esc(live.name) : 'Kameras'}</h2>${live ? `<button data-a="cam" data-v="${esc(live.id)}">Neu starten</button><button data-a="camback">Alle Kameras</button>` : this._link('camera', 'eufy App')}<button data-a="camclose">Schließen</button>`);
    this.$('camgrid').style.display = live ? 'none' : '';
    this.$('camlive').style.display = live ? '' : 'none';
    if (live) { if (this._player) this._player.hass = this._hass; return; }
    this._put('camgrid', list.map((c) => {
      const a = S[c.id].attributes, off = dead(S[c.id]), eufy = this._platform(c.id) === 'eufy_home_security';
      const pic = !off && a.entity_picture && (!eufy || a.image_source);
      const d = a.triggered_at && new Date(a.triggered_at);
      const when = off ? 'Nicht erreichbar' : d && !isNaN(d) ? `${dayKey(d) === dayKey(new Date()) ? '' : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' }) + ' '}${hhmm(d)} Uhr` : '';
      return `<button class="cam" data-a="cam" data-v="${esc(c.id)}"><span class="pic">${pic ? `<img alt="" src="${esc(a.entity_picture)}${a.image_updated ? `&v=${encodeURIComponent(a.image_updated)}` : ''}">` : `<span>${off ? 'Kein Bild' : 'Noch kein Bild. Antippen für live.'}</span>`}</span><span class="row"><b class="cut">${esc(c.name)}</b><span class="mut" style="white-space:nowrap">${when}</span></span></button>`;
    }).join(''));
  }

  /* Livebild mit dem Player von Home Assistant. Endet nach 2 Minuten, damit Akkukameras nicht leer laufen. */
  async _startLive(id) {
    this._stopLive();
    if (dead(this._hass.states[id])) { this._toast('Diese Kamera ist gerade nicht erreichbar.'); return; }
    this._live = id;
    this.$('camlive').innerHTML = '<div class="mut">Livebild startet. Das kann einige Sekunden dauern.</div>';
    this._renderCams();
    const token = (this._liveToken = {});
    try {
      const helpers = await window.loadCardHelpers();
      const el = await helpers.createCardElement({ type: 'picture-entity', entity: id, camera_view: 'live', show_name: false, show_state: false, tap_action: { action: 'none' }, hold_action: { action: 'none' } });
      if (token !== this._liveToken) return;
      el.hass = this._hass;
      this._player = el;
      this.$('camlive').appendChild(el);
    } catch (e) {
      if (token !== this._liveToken) return;
      this._stopLive(); this._renderCams(); this._toast('Das Livebild konnte nicht gestartet werden.');
      return;
    }
    this._liveTimer = setTimeout(() => { this._stopLive(); this._renderCams(); this._toast('Livebild nach 2 Minuten beendet, das schont den Akku.'); }, 120000);
  }

  _stopLive() {
    clearTimeout(this._liveTimer);
    this._liveToken = null; this._live = null; this._player = null;
    this.$('camlive').innerHTML = '';
  }

  _tick() {
    if (!this._built || !this._hass) return;
    if (this._fire && this._fire.names.length) this._renderFire(this._hass.states);
    const now = new Date();
    const minute = `${dayKey(now)} ${hhmm(now)}`;
    if (minute !== this._minute) {
      const newDay = this._minute && !this._minute.startsWith(dayKey(now));
      this._minute = minute;
      if (this._wantDesign() !== this._design) { this._applyDesign(this._wantDesign()); this._renderMonth(); }
      const t = Date.now();
      if (!this._wxTry || t - this._wxTry > (this._wx && t - this._wx.at < 1500000 ? 890000 : 170000)) this._loadWeather();
      if (!this._baseTry || t - this._baseTry > 3500000) this._loadSolarBase();
      if (this.$('solar').classList.contains('show') && this._solar && t - this._solar.at > 290000) this._loadSolar();
      if (this.$('weather').classList.contains('show')) this._renderWeather();
      this._renderEnergy(this._hass.states);
      if (!this._idle && document.visibilityState === 'visible') { this._renderCamPanel(); if (t - (this._stillsAt || 0) > 900000) this._pullStills(); }
      this._renderHead(this._all || this._rooms());
      if (newDay) { this._loadEvents(); this._renderCal(); }
      if (this._idle) this._renderIdle();
    }
    const alarm = this._hass.states[this._alarmId];
    const loud = alarm && ['triggered', 'pending'].includes(alarm.state);
    if (loud && this._idle) this._setIdle(false);
    const min = Number(this._config.idle_minutes);
    if (!this._idle && !this._bellOn && !loud && !this._wet && !this._edit && !this._menuOpen && !this._pinDo && this.$('wrap').classList.contains('full')
      && window.innerWidth >= 1000 && min > 0 && Date.now() - this._last > min * 60000) this._setIdle(true);
  }

  _setIdle(on) {
    this._idle = on;
    this._last = Date.now();
    if (on) { this._closeMonth(); this._closeCams(); this._houseClose(); this.$('designs').classList.remove('show'); this._sheet(null); this._closeNight(); this._renderIdle(); }
    this.$('idle').classList.toggle('show', on);
  }

  _renderIdle() {
    const S = this._hass.states, now = new Date();
    const w = this._now(), waste = this._waste(), al = this._alerts();
    const next = (this._events || []).find((e) => !e.all && e.start > now);
    const foot = al.length ? [['Wetterwarnung', `${al[0].name} ${this._alertTime(al[0])}`]] : [];
    if (next) foot.push([`${dayKey(next.start) === dayKey(now) ? 'Heute' : next.start.toLocaleDateString('de-DE', { weekday: 'long' })}, ${hhmm(next.start)}`, next.title]);
    if (S[this._lockId]) foot.push(['Haustür', LOCK[S[this._lockId].state] || 'Nicht erreichbar']);
    if (S[this._alarmId]) foot.push(['Alarmanlage', ALARM[S[this._alarmId].state] || 'Nicht erreichbar']);
    const bat = S[(this._config.energy || {}).percent || 'sensor.senec_battery_charge_percent'];
    if (!dead(bat)) foot.push(['Speicher', `${num(bat.state, 0)} %`]);
    this._put('idle', `<div class="row"><span>${now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</span><span>${w ? `${num(w.temp ?? 0, 0)}° ${esc(w.text)}` : ''}</span></div>
      <div><div class="big">${hhmm(now)}</div>${waste ? `<div class="note" style="margin-top:3vmin">${waste.when}: ${esc(waste.what)}</div>` : ''}</div><div class="foot">${foot.map((f) => `<div><small>${esc(f[0])}</small>${esc(f[1])}</div>`).join('')}</div>`);
  }

  /* ---------- Daten laden ---------- */

  _calName(id) { return (this._hass.states[id] || { attributes: {} }).attributes.friendly_name || id; }

  _calColor(id, i) {
    const own = this._config.calendar_colors || {}, name = this._calName(id), hex = own[name] || own[id];
    if (/^#[0-9a-f]{6}$/i.test(hex)) return hex;
    const hit = CAL_COLORS.find(([re]) => re.test(name));
    return hit ? hit[1] : COLORS[i % COLORS.length];
  }

  async _fetchEvents(cals, from, to) {
    const q = `?start=${encodeURIComponent(from.toISOString())}&end=${encodeURIComponent(to.toISOString())}`;
    const parse = (v) => (v.dateTime ? new Date(v.dateTime) : new Date(`${v.date}T00:00:00`));
    const name = (id) => this._calName(id);
    const parts = await Promise.allSettled(cals.map(async (id, i) => {
      const res = await this._hass.callApi('GET', `calendars/${id}${q}`);
      return res.map((e) => ({ start: parse(e.start), end: parse(e.end), all: !e.start.dateTime, title: (e.summary || 'Ohne Titel').replace(/ \d{4} Baden-Württemberg$/, ''), cal: name(id), color: this._calColor(id, i) }));
    }));
    return {
      events: parts.filter((p) => p.status === 'fulfilled').flatMap((p) => p.value).sort((a, b) => (b.all - a.all) || a.start - b.start),
      failed: cals.filter((_, i) => parts[i].status !== 'fulfilled').map(name),
    };
  }

  /* ---------- Monatsansicht ---------- */

  _openMonth(step) {
    const now = new Date();
    this._month = step === undefined || !this._month ? new Date(now.getFullYear(), now.getMonth(), 1) : new Date(this._month.getFullYear(), this._month.getMonth() + step, 1);
    this.$('month').classList.add('show');
    this.$('mday').classList.remove('show');
    this._loadMonth();
  }

  _closeMonth() { this._month = null; this.$('month').classList.remove('show'); this.$('mday').classList.remove('show'); }

  /* Erster Montag bis letzter Sonntag, die der Monat berührt. */
  _span() {
    const m = this._month, from = new Date(m), last = new Date(m.getFullYear(), m.getMonth() + 1, 0);
    from.setDate(1 - ((m.getDay() + 6) % 7));
    const to = new Date(last); to.setDate(last.getDate() + 7 - ((last.getDay() + 6) % 7));
    return { from, to, weeks: Math.round((to - from) / 604800000) };
  }

  async _loadMonth() {
    const m = this._month, key = dayKey(m), cals = this._config.calendars || this._ids('calendar');
    this._cache = this._cache || {};
    this._renderMonth();
    const { from, to } = this._span();
    const got = await this._fetchEvents(cals, from, to);
    const old = this._cache[key];
    if (got.failed.length < cals.length || !old) this._cache[key] = got; else old.failed = got.failed;
    if (this._month && dayKey(this._month) === key) this._renderMonth();
  }

  _covers(e, day) {
    const next = new Date(day); next.setDate(next.getDate() + 1);
    return e.start < next && (e.end > day || (+e.start === +e.end && e.start >= day));
  }

  _renderMonth() {
    if (!this._month) return;
    const m = this._month, got = (this._cache || {})[dayKey(m)], { from, weeks } = this._span();
    const cals = this._config.calendars || this._ids('calendar');
    this._put('mhead', `<h2>${m.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })}</h2><button data-a="mstep" data-v="-1" aria-label="Voriger Monat">‹</button><button data-a="mnow">Heute</button><button data-a="mstep" data-v="1" aria-label="Nächster Monat">›</button><button data-a="mclose">Schließen</button>`);
    this._put('mlegend', cals.map((id, i) => `<span><i style="background:${this._calColor(id, i)}"></i>${esc(this._calName(id))}</span>`).join('')
      + (!got ? '<span>Termine werden geladen.</span>' : got.failed.length ? `<span class="bad">Nicht erreichbar: ${esc(got.failed.join(', '))}</span>` : ''));
    const today = dayKey(new Date()), room = this.$('mgrid').clientHeight / weeks - 4;
    const lanes = Math.max(1, Math.floor((room - 28) / 22));
    let html = '';
    for (let w = 0; w < weeks; w++) {
      const days = [0, 1, 2, 3, 4, 5, 6].map((i) => { const d = new Date(from); d.setDate(d.getDate() + w * 7 + i); return d; });
      const items = (got ? got.events : []).map((e) => {
        const hit = days.map((d) => this._covers(e, d));
        return { e, a: hit.indexOf(true), b: hit.lastIndexOf(true) };
      }).filter((x) => x.a >= 0);
      const wide = (x) => x.e.all || x.b > x.a || x.e.start < days[0];
      items.sort((x, y) => (y.b - y.a) - (x.b - x.a) || wide(y) - wide(x) || x.e.start - y.e.start);
      const used = [];
      for (const x of items) {
        let l = 0;
        while ((used[l] || []).some((u) => u.a <= x.b && u.b >= x.a)) l++;
        (used[l] = used[l] || []).push(x); x.l = l;
      }
      /* Passt an einem Tag nicht alles, macht die letzte Zeile Platz für "+3". */
      const full = days.map((_, i) => items.some((x) => x.l >= lanes && x.a <= i && x.b >= i));
      const show = (x) => x.l < lanes - 1 || (x.l === lanes - 1 && !full.slice(x.a, x.b + 1).some(Boolean));
      const box = (a, b, l) => `left:calc(${(a * 100) / 7}% + ${a ? 2 : 1}px);width:calc(${((b - a + 1) * 100) / 7}% - 4px);top:${28 + l * 22}px`;
      const kw = this._week(days[0]);
      html += `<div class="mweek">${days.map((d, i) => `<button class="mcell ${d.getMonth() === m.getMonth() ? '' : 'out'} ${i > 4 ? 'we' : ''} ${dayKey(d) === today ? 'now' : ''}" data-a="mday" data-v="${+d}" aria-label="${d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}, ${items.filter((x) => x.a <= i && x.b >= i).length} Termine"><span class="d">${d.getDate()}</span>${i ? '' : `<small>KW ${kw}</small>`}</button>`).join('')}
        ${items.filter(show).map((x) => (wide(x) ? `<div class="mbar" style="${box(x.a, x.b, x.l)};background:${x.e.color}">${esc(x.e.title)}</div>` : `<div class="mbar t" style="${box(x.a, x.b, x.l)};border-color:${x.e.color}"><span>${hhmm(x.e.start)} </span>${esc(x.e.title)}</div>`)).join('')}
        ${days.map((_, i) => { const n = items.filter((x) => !show(x) && x.a <= i && x.b >= i).length; return n ? `<div class="mbar more" style="${box(i, i, lanes - 1)}">+${n}</div>` : ''; }).join('')}</div>`;
    }
    this._put('mgrid', html);
  }

  _week(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
    return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  }

  _showDay(ms) {
    const d = new Date(Number(ms)), next = new Date(d); next.setDate(next.getDate() + 1);
    const got = (this._cache || {})[dayKey(this._month)], list = (got ? got.events : []).filter((e) => this._covers(e, d));
    const when = (e) => (e.all || (e.start < d && e.end >= next) ? 'Ganztägig' : e.start < d ? `bis ${hhmm(e.end)}` : e.end >= next || +e.start === +e.end ? `ab ${hhmm(e.start)}` : `${hhmm(e.start)} bis ${hhmm(e.end)}`);
    this._put('mday', `<div class="box"><h2>${d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</h2><div class="list">${list.map((e) => `<div class="ev"><b>${when(e)}</b><i style="background:${e.color}"></i><div>${esc(e.title)}<br><small>${esc(e.cal)}</small></div></div>`).join('') || '<div class="mut">Keine Termine.</div>'}</div><button data-a="mdayoff" style="font-weight:600">Schließen</button></div>`);
    this.$('mday').classList.add('show');
  }

  async _loadEvents() {
    if (!this._hass) return;
    const cals = this._config.calendars || this._ids('calendar');
    if (!cals.length) return;
    const from = new Date(); from.setHours(0, 0, 0, 0);
    const to = new Date(from); to.setDate(to.getDate() + 14);
    const got = await this._fetchEvents(cals, from, to);
    this._calError = got.failed.length === cals.length;
    if (!this._calError) this._events = got.events;
    this._calKey = cals.join();
    this._renderCal();
  }

  /* Verlinkte Kalender holt Home Assistant sonst nur einmal am Tag. */
  async _pullCalendars() {
    if (!this._hass) return;
    const reg = this._hass.entities || {};
    const ids = (this._config.calendars || this._ids('calendar')).filter((id) => reg[id] && reg[id].platform === 'remote_calendar');
    if (!ids.length) return;
    try { await this._hass.callService('homeassistant', 'update_entity', { entity_id: ids }, undefined, false); } catch (e) { return; }
    await this._loadEvents();
  }

  async _subscribeTodo(force) {
    const id = this._config.todo;
    if (!id || (!force && id === this._todoId)) return;
    this._dropTodo();
    this._todoId = id;
    const token = (this._todoToken = {});
    try {
      const un = await this._hass.connection.subscribeMessage((m) => { if (token === this._todoToken) { this._todos = m.items; this._renderTodo(); } }, { type: 'todo/item/subscribe', entity_id: id });
      if (token === this._todoToken) this._unTodo = un; else un();
    } catch (e) { this._toast('Aufgaben konnten nicht geladen werden.'); }
  }

  _dropTodo() {
    this._todoToken = null;
    if (this._unTodo) { this._unTodo(); this._unTodo = null; }
  }

  /* ---------- Bedienung ---------- */

  async _call(domain, service, data) {
    try { await this._hass.callService(domain, service, data); return true; } catch (e) {
      this._toast('Das hat nicht geklappt. Bitte noch einmal versuchen.');
      return false;
    }
  }

  _toast(text) {
    const t = this.$('toast');
    t.textContent = text; t.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => t.classList.remove('show'), 4000);
  }

  _setLevel(v) {
    const r = (this._shown || []).find((x) => x.id === this._sel);
    if (!r) return;
    if (v === 0) this._call('light', 'turn_off', { entity_id: r.targets });
    else this._call('light', 'turn_on', { entity_id: r.targets, brightness_pct: v });
  }

  _withCode(entity_id) {
    const st = this._hass.states[entity_id];
    return st && st.attributes.code_format && this._config.device_code
      ? { entity_id, code: String(this._config.device_code) } : { entity_id };
  }

  async _addTodo() {
    const input = this.$('addtext');
    const text = input.value.trim();
    if (!text) return;
    if (await this._call('todo', 'add_item', { entity_id: this._todoId, item: text })) input.value = '';
  }

  _click(ev) {
    if (ev.composedPath().some((n) => n.id === 'idle')) { this._setIdle(false); return; }
    const b = ev.composedPath().find((n) => n.dataset && n.dataset.a);
    if (!b) return;
    const v = b.dataset.v;
    switch (b.dataset.a) {
      case 'month': this._openMonth(); break;
      case 'mstep': this._openMonth(Number(v)); break;
      case 'mnow': this._openMonth(); break;
      case 'mclose': this._closeMonth(); break;
      case 'cams': this._openCams(); break;
      case 'design': this._openDesigns(); break;
      case 'setdesign': this._setDesign(v); break;
      case 'designoff': this.$('designs').classList.remove('show'); break;
      case 'cam': if ((this._bell() || {}).cam === v) { this._openBell(false); break; }
        if (!this._camOpen) this._openCams();
        this._startLive(v); break;
      case 'belloff': this._closeBell(); break;
      case 'moved': { const c = this._move && this._move.cam; this._closeMove(); this._setIdle(false); if (c) { this._openCams(); this._startLive(c); } break; }
      case 'print': this._openPrint(); break;
      case 'printoff': this._closePrint(); break;
      case 'gong': this._gong(); if (this._echoGong()) this._call('automation', 'trigger', { entity_id: this._echoGong(), skip_condition: true }).then((ok) => { if (ok) this._toast('Gong am Panel und auf dem Echo'); }); break;
      case 'camback': this._stopLive(); this._renderCams(); break;
      case 'camclose': this._closeCams(); break;
      case 'mday': this._showDay(v); break;
      case 'mdayoff': this.$('mday').classList.remove('show'); break;
      case 'floor': this._plugView = this._heatView = false; this._floor = v || (this._floor === undefined ? undefined : null); this._sel = undefined; this._render(); break;
      case 'room': {
        const r = this._shown.find((x) => x.id === v);
        this._sel = v; this._render();
        if (r && !r.dead) this._call('light', r.on ? 'turn_off' : 'turn_on', { entity_id: r.targets });
        break;
      }
      case 'heat': this._heatView = true; this._render(); break;
      case 'plugs': this._plugView = true; this._heatView = false; this._render(); break;
      case 'plug': {
        const st = this._hass.states[v];
        const plug = this._plugs().find((x) => x.id === v);
        if (plug && !this._fixed(plug) && !dead(st)) this._call('switch', st.state === 'on' ? 'turn_off' : 'turn_on', { entity_id: v });
        break;
      }
      case 'charge': this._charge(v); break;
      case 'carmore': this._carUntil = (this._carUntil || 0) > Date.now() ? 0 : Date.now() + 60000; this._renderCar(this._hass.states); clearTimeout(this._carTimer); this._carTimer = setTimeout(() => this._renderCar(this._hass.states), 60500); break;
      case 'scene': this._call('scene', 'turn_on', { entity_id: v }); break;
      case 'alloff': {
        const ids = this._all.filter((r) => r.on).flatMap((r) => r.targets);
        if (ids.length) this._call('light', 'turn_off', { entity_id: ids });
        break;
      }
      case 'idle': this._setIdle(true); break;
      case 'night': this._goodNight(); break;
      case 'routine': this._call('button', 'press', { entity_id: v }).then((ok) => { if (ok) this._toast('Alexa Routine gestartet'); }); break;
      case 'nightgo': this._runNight(); break;
      case 'nightoff': this._closeNight(); break;
      case 'weather': this._openWeather(); break;
      case 'solar': this._openSolar(); break;
      case 'house': this._houseOpen(); break;
      case 'houseoff': this._houseClose(); break;
      case 'houseload': this.$('housefile').click(); break;
      case 'sheetoff': this._sheet(null); break;
      case 'play': this._playRadar(!this._playing); break;
      case 'autodesign': { const x = this._auto(); x.on = !x.on; this._saveAuto(); break; }
      case 'dslot': this._slot = v; this._renderDesigns(); break;
      case 'wasteok': { const x = this._waste(); if (x) { this._wasteOk = x.key; save('wandpanel-waste', x.key); } this._renderHead(this._all || this._rooms()); this._toast('Ausgeblendet'); break; }
      case 'menu': this._menuOpen = true; this._layout(); this._toast('Neu laden bringt das Vollbild zurück.'); break;
      case 'todo': {
        const t = this._todos.find((x) => x.uid === v);
        if (t) this._call('todo', 'update_item', { entity_id: this._todoId, item: t.uid, status: t.status === 'completed' ? 'needs_action' : 'completed' });
        break;
      }
      case 'fireok': this._fire.ack = true; this._renderFire(this._hass.states); break;
      case 'leakok': this._seen = this._leaks().filter((i) => this._hass.states[i].state === 'on'); this._renderLeak(this._hass.states); break;
      case 'arm': if (!this._config.pin) { this._toast('Erst eine PIN in der Karte festlegen (Zeile pin). Sonst lässt sich der Alarm hier nicht ausschalten.'); break; }
        this._call('alarm_control_panel', `alarm_arm_${v}`, this._withCode(this._alarmId)); break;
      case 'lock': if (!this._config.lock_view) this._call('lock', 'lock', { entity_id: this._lockId }); break;
      case 'disarm': this._ask('Alarm unscharf schalten', this._alarmId, 'alarm_control_panel', 'alarm_disarm'); break;
      case 'open': if (this._canOpen()) this._ask('Haustür öffnen', this._lockId, 'lock', 'open'); break;
      case 'unlock': if (!this._config.lock_view) this._ask('Haustür aufschließen', this._lockId, 'lock', 'unlock'); break;
      case 'key': this._key(v); break;
      default:
    }
  }

  /* PIN: schützt vor versehentlichem Tippen und Kinderhänden. Ersetzt keine Benutzerrechte. */
  _ask(title, entity_id, domain, service) {
    if (!this._config.pin) { this._toast('Erst eine PIN in der Karte festlegen (Zeile pin).'); return; }
    this._pinDo = { title, entity_id, domain, service };
    this._pinText = '';
    this._renderPin();
    this.$('pin').classList.add('show');
    clearTimeout(this._pinTimer);
    this._pinTimer = setTimeout(() => this._closePin(), 30000);
  }

  _closePin() { this._pinDo = null; this._pinText = ''; this.$('pin').classList.remove('show'); }

  _renderPin(msg) {
    this._put('pin', `<div class="box"><b style="font-weight:600">${esc(msg || this._pinDo.title)}</b><div class="dots" aria-label="${this._pinText.length} Ziffern">${'•'.repeat(this._pinText.length)}</div>
      <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-a="key" data-v="${n}">${n}</button>`).join('')}<button class="w" data-a="key" data-v="x">Abbrechen</button><button data-a="key" data-v="0">0</button><button class="w" data-a="key" data-v="c">Löschen</button></div></div>`);
  }

  _key(k) {
    if (!this._pinDo) return;
    if (k === 'x') { this._closePin(); return; }
    if (this._lockedUntil > Date.now()) { this._renderPin('Kurz gesperrt. Bitte eine Minute warten.'); return; }
    if (k === 'c') this._pinText = ''; else this._pinText += k;
    const pin = String(this._config.pin);
    if (this._pinText.length < pin.length) { this._renderPin(); return; }
    if (this._pinText === pin) {
      const d = this._pinDo;
      this._tries = 0;
      this._closePin();
      this._call(d.domain, d.service, this._withCode(d.entity_id));
      return;
    }
    this._pinText = '';
    this._tries += 1;
    if (this._tries >= 5) { this._tries = 0; this._lockedUntil = Date.now() + 60000; }
    this._renderPin('Falsche PIN');
  }
}

if (!customElements.get('wandpanel-card')) customElements.define('wandpanel-card', WandpanelCard);
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === 'wandpanel-card')) window.customCards.push({ type: 'wandpanel-card', name: 'Wandpanel', description: 'Dashboard für das iPad an der Wand' });
console.info(`Wandpanel ${VERSION}`);
