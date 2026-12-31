/*
 * Wandpanel für Home Assistant. Version 1.13
 * Findet Räume, Lichter, Kalender, Aufgaben, Wetter, Alarmanlage und Schloss selbst.
 * Einbau: Ressource (JavaScript-Modul), danach Karte "type: custom:wandpanel-card".
 */
const VERSION = '1.13';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const num = (v, digits) => Number(v).toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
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

/* Designs. Eigene Gestaltung, angelehnt an Stilrichtungen. Voreinstellung per Zeile design: cyber | matrix | sport | japandi. */
const DESIGNS = {
  cyber: { name: 'Cyberpunk', font: 'Chakra+Petch:wght@400;500;600', v: "--acc:#f4e04d;--fill:#f4e04d;--on:#0b1217;--bg:#06090c;--pan:#0b1217;--tile:#14212a;--btn:#1a2a32;--line:#27414b;--edge:#3d6470;--tx:#e9f4f6;--mut:#9fb8c0;--cy:#5fe3ea;--warn:#f4e04d;--red:#ff5d5d;--clk:#f4e04d;--we:#ff8a8a;--rad:0px;--rb:0px;--font:'Chakra Petch';--num:'Chakra Petch';--ibg:#000;--itx:#d9e6e9;--iacc:#f4e04d;--imut:#9fb8c0;--alarm:#3a0808" },
  matrix: { name: 'Punktmatrix', font: 'Doto:wght@700;900&family=Space+Grotesk:wght@400;500;600', v: "--acc:#fff;--fill:#fff;--on:#000;--bg:#000;--pan:#101010;--tile:#1c1c1c;--btn:#292929;--line:#101010;--edge:transparent;--tx:#fff;--mut:#a6a6a6;--cy:#fff;--warn:#ffc24d;--red:#ff5247;--clk:#fff;--we:#ff5247;--rad:24px;--rb:16px;--font:'Space Grotesk';--num:'Doto';--ibg:#000;--itx:#fff;--iacc:#fff;--imut:#a6a6a6;--alarm:#4a0500" },
  sport: { name: 'Sportwagen', font: 'Saira:ital,wght@0,400;0,500;0,600;1,500;1,600', v: "--acc:#ff6a5e;--fill:#d5001c;--on:#fff;--bg:#0c0d0f;--pan:#16181c;--tile:#212429;--btn:#2b2f35;--line:#2b2f35;--edge:transparent;--tx:#f5f5f3;--mut:#a9adb3;--cy:#8fd6ae;--warn:#ffb35c;--red:#ff6a5e;--clk:#f5f5f3;--we:#ff6a5e;--rad:6px;--rb:4px;--font:'Saira';--num:'Saira';--ibg:#000;--itx:#f5f5f3;--iacc:#f5f5f3;--imut:#a9adb3;--alarm:#4a0009" },
  japandi: { name: 'Japandi', font: 'Zen+Kaku+Gothic+New:wght@400;500;700&family=Shippori+Mincho:wght@500;600', v: "--acc:#7d4f33;--fill:#7d4f33;--on:#fff;--bg:#e9e1d5;--pan:#f8f4ec;--tile:#ece4d8;--btn:#e0d6c6;--line:#ddd2c2;--edge:transparent;--tx:#2e2a25;--mut:#665e53;--cy:#45633f;--warn:#97491f;--red:#ad2318;--clk:#2e2a25;--we:#a8412f;--rad:16px;--rb:12px;--font:'Zen Kaku Gothic New';--num:'Shippori Mincho';--ibg:#1f1b17;--itx:#e9dfd0;--iacc:#e6cfa8;--imut:#a99d8b;--alarm:#efb8ae" },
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
.facts{display:flex;align-items:center;gap:28px}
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
.tabs{display:flex;gap:4px;padding-right:14px}
.tabs button{padding:0 16px;font-weight:600}
.tabs .on{background:var(--tx)!important;color:var(--bg)!important}
.rooms{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:88px;gap:6px;padding:6px;border:2px solid var(--edge)}
.room{hyphens:auto;padding:9px 12px;display:flex;flex-direction:column;justify-content:space-between;text-align:left;background:var(--tile);min-height:0;min-width:0;overflow:hidden}
.room .row{min-width:0;width:100%;gap:6px}
.room .n{font-size:17px;font-weight:600;line-height:1.15;min-width:0;overflow-wrap:anywhere;hyphens:auto}
.room .t{font-size:21px;line-height:1.2;font-weight:600;font-variant-numeric:tabular-nums}
.room svg{flex:none}
.room.sel{box-shadow:inset 0 0 0 3px var(--cy)}
.room.lit{color:var(--acc);background:color-mix(in srgb,var(--acc) 16%,var(--pan));box-shadow:inset 0 0 0 1px var(--acc),inset 0 0 var(--gl) color-mix(in srgb,var(--acc) var(--gp),transparent)}
.room.lit.sel{box-shadow:inset 0 0 0 3px var(--acc),inset 0 0 var(--gl) color-mix(in srgb,var(--acc) var(--gp),transparent)}
.dim{padding:0 14px}
.dim input{width:100%;height:44px;margin:0;accent-color:var(--fill)}
.bar{height:12px;background:var(--btn)}
.bar i{display:block;height:12px;background:var(--cy)}
.pv,.carrow b,.room .t,.two b,.facts b{font-family:var(--num),var(--font),sans-serif}
.pv{font-size:34px;line-height:1;font-weight:600;font-variant-numeric:tabular-nums}
.carrow{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.carrow b{display:block;font-size:26px;font-weight:600;line-height:1.25;font-variant-numeric:tabular-nums}
.car .i{justify-content:space-between}
.car .btns button{min-height:56px;font-size:17px}
.car .btns button:disabled{opacity:.5}
.two{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.two b{display:block;font-size:20px;font-weight:600;font-variant-numeric:tabular-nums}
.two span{font-size:15px}
.sec{display:flex;flex-direction:column;gap:8px}
.state{font-size:24px;font-weight:600;line-height:1.2}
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
.pin{background:rgba(0,0,0,.8);align-items:center;justify-content:center;font-family:var(--font),-apple-system,'Helvetica Neue',sans-serif;color:var(--tx);font-size:18px}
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
/* Punktmatrix */
:host([data-design="matrix"]) .root{background-image:radial-gradient(#1f1f1f 1px,transparent 1.4px);background-size:14px 14px}
:host([data-design="matrix"]) :is(.clock,.pv,.idle .big,.carrow b,.room .t,.two b,.facts b),.sw[data-v="matrix"] .c{font-weight:900}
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
:host([data-design="sport"]) :is(.clock,.pv,.idle .big,.carrow b,.room .t),.sw[data-v="sport"] .c{font-style:italic;font-weight:500}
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
.leak b{font-size:clamp(56px,13vw,150px);line-height:.95;font-weight:600}
.leak button{background:#fff;color:#7d0f0f;font-size:22px;font-weight:600;padding:14px 32px;margin-top:16px}
.leak.small{inset:0 0 auto 0;flex-direction:row;gap:12px;padding:10px 16px;font-size:20px}
.leak.small b{font-size:22px}
.leak.small button{display:none}
@media (min-width:1000px) and (min-height:600px){
.full .root{position:fixed;inset:0;z-index:20;overflow:hidden;grid-template-rows:64px minmax(0,1fr) 60px;padding:max(16px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom))}
.full .menu{display:flex}
.full .leak.small{inset:16px auto auto 50%;transform:translateX(-50%);height:60px;padding:0 24px;max-width:38vw}
.root main{display:grid;grid-template-columns:256px minmax(0,1fr) 264px;gap:12px;min-height:0}
.full .col{display:grid;grid-template-rows:minmax(0,1fr) minmax(0,1fr);gap:12px;min-height:0}
.full .right{grid-template-rows:auto minmax(0,1fr) auto}
.full .mid{min-height:0;display:flex;flex-direction:column;gap:12px}
.full .mid.two-p .p:first-child{flex:0 1 auto}
.full .mid.two-p .rooms{flex:0 1 auto;min-height:200px}
.full .mid .p{flex:1 1 auto;min-height:0}
.full .mid .car{flex:1 0 auto}
.rooms{grid-template-columns:repeat(3,minmax(0,1fr));flex:1;overflow-y:auto;min-height:0}
.rooms.few{grid-template-columns:repeat(2,minmax(0,1fr))}
nav{grid-template-columns:repeat(6,minmax(0,1fr))}
}
main,.col,.mid{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}
@media (max-width:999px){.mid{order:-1}}
@media (max-width:600px){.month{padding-left:6px;padding-right:6px}.mhead h2{font-size:20px}.mhead button{padding:0 10px}.mdow,.mweek,#mgrid{gap:2px}.mcell{padding:2px 4px}.mcell small,.mbar span{display:none}.mbar{font-size:11px;padding:0 3px}.mbar.t{border-left-width:3px}.root{padding:12px}.facts{gap:20px;justify-content:space-between;width:100%}.facts b{font-size:20px}.clock{font-size:52px;line-height:52px}.facts .mut{font-size:14px}#tabs{flex-wrap:wrap}.tabs{padding-right:0;width:100%}.tabs button{flex:1;min-width:0;padding:0 4px;font-size:15px}.room{padding:9px 10px}.room .n{font-size:16px}}
`;

const BULB = '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 18h6M10 21h4M8.5 15a6 6 0 1 1 7 0z"/></svg>';
const PLUG = '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 3v5M15 3v5M6 8h12v4a6 6 0 0 1-12 0zM12 18v4"/></svg>';
const panel = (id, cls = '') => `<section class="p ${cls}"><div class="i" id="${id}"></div></section>`;

class WandpanelCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._html = {};
    this._day = 0;
    this._events = null;
    this._todos = null;
    this._tries = 0;
    this._menuOpen = false;
  }

  static getStubConfig() { return { idle_minutes: 3 }; }

  setConfig(config) {
    if (config.pin !== undefined && !/^\d{4,8}$/.test(String(config.pin))) {
      throw new Error('pin: bitte 4 bis 8 Ziffern in Anführungszeichen angeben');
    }
    this._config = { idle_minutes: 3, fullscreen: true, links: {}, ...config, links: config.links || {} };
    if (this._built) { this._applyDesign(this._savedDesign()); this._render(); }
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
    this._calTimer = setInterval(() => { this._loadEvents(); if (this._month) this._loadMonth(); }, 300000);
    this._resize = () => this._renderMonth();
    window.addEventListener('resize', this._resize);
    this._pullTimer = setInterval(() => this._pullCalendars(), 1800000);
    this._touch = () => { this._last = Date.now(); };
    ['pointerdown', 'keydown'].forEach((e) => window.addEventListener(e, this._touch, { passive: true }));
    this._last = Date.now();
    if (this._built) { this._subscribeTodo(true); this._loadEvents(); }
  }

  disconnectedCallback() {
    if (this._built) this._closeCams();
    clearInterval(this._timer);
    clearInterval(this._calTimer);
    clearInterval(this._pullTimer);
    window.removeEventListener('resize', this._resize);
    ['pointerdown', 'keydown'].forEach((e) => window.removeEventListener(e, this._touch));
    this._dropTodo();
  }

  $(id) { return this.shadowRoot.getElementById(id); }

  _build() {
    this._built = true;
    this._applyDesign(this._savedDesign());
    this.shadowRoot.innerHTML = `<style>${CSS}</style><div id="wrap">
      <div class="root">
        <header id="head"></header>
        <main>
          <div class="col">${panel('cal')}
            <section class="p"><div class="i"><div id="todohead" class="row"></div><div id="todo" class="scroll"></div>
            <form class="add" id="addform"><input id="addtext" aria-label="Neue Aufgabe" placeholder="Neue Aufgabe" autocomplete="off" maxlength="200"><button aria-label="Hinzufügen">+</button></form></div></section></div>
          <div class="mid"><section class="p"><div class="i">
            <div id="tabs" class="row"></div><div id="rooms" class="rooms"></div>
            <div id="heat" class="row" style="padding:4px 14px;min-height:44px"></div><div class="dim"><div id="dimlabel" class="row"></div><input id="dim" type="range" min="0" max="100" aria-label="Helligkeit"></div></div></section>${panel('car', 'car')}</div>
          <div class="col right">${panel('energy')}${panel('alarm')}${panel('lock')}</div>
        </main>
        <nav id="nav" aria-label="Szenen"></nav>
      </div>
      <div class="over month" id="month" role="dialog" aria-modal="true" aria-label="Monatsansicht"><div class="mhead" id="mhead"></div><div class="mlegend" id="mlegend"></div><div class="mdow">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d, i) => `<span class="${i > 4 ? 'we' : ''}">${d}</span>`).join('')}</div><div id="mgrid"></div><div class="mday" id="mday"></div></div>
      <div class="over cams" id="cams" role="dialog" aria-modal="true" aria-label="Kameras"><div class="mhead" id="camhead"></div><div class="cgrid" id="camgrid"></div><div class="clive" id="camlive" style="display:none"></div></div>
      <div class="over designs" id="designs" role="dialog" aria-modal="true" aria-label="Design wählen"></div>
      <div class="over idle" id="idle"></div>
      <div class="over pin" id="pin" role="dialog" aria-modal="true" aria-label="PIN eingeben"></div>
      <div class="leak" id="leak" role="alert"></div>
      <div class="toast" id="toast" role="status"></div></div>`;
    this.shadowRoot.addEventListener('click', (e) => this._click(e));
    this.$('addform').addEventListener('submit', (e) => { e.preventDefault(); this._addTodo(); });
    const dim = this.$('dim');
    dim.addEventListener('input', () => { this._dragging = true; this.$('dimlabel').lastElementChild.textContent = `Licht ${dim.value} %`; });
    dim.addEventListener('change', () => { this._dragging = false; this._setLevel(Number(dim.value)); });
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

  _openDesigns() {
    Object.keys(DESIGNS).forEach(loadFont);
    this._put('designs', `<div class="box"><h2>Design wählen</h2><div class="swl">${Object.entries(DESIGNS).map(([k, d]) => `<button class="sw ${k === this._design ? 'cur' : ''}" data-a="setdesign" data-v="${k}" aria-pressed="${k === this._design}"><span class="c">12:30</span><span class="g"><span></span><span></span></span><b>${d.name}</b></button>`).join('')}</div><div class="mut">Gilt nur für dieses Gerät.</div><button data-a="designoff" style="font-weight:600">Schließen</button></div>`);
    this.$('designs').classList.add('show');
  }

  _setDesign(d) {
    if (!DESIGNS[d]) return;
    try { localStorage.setItem('wandpanel-design', d); } catch (e) { this._toast('Das Gerät kann die Auswahl nicht speichern.'); }
    this._applyDesign(d);
    this.$('designs').classList.remove('show');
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
    /* Von eufy nur die Kameras: Alarmanlage, Bewegung und Licht im Panel bleiben bei Aqara und Hue. */
    return Object.keys(this._hass.states).filter((id) => id.startsWith(domain + '.') && !(reg[id] && (reg[id].hidden || reg[id].entity_category || (reg[id].platform === 'eufy_home_security' && domain !== 'camera'))));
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
    const c = { solar: 'sensor.senec_solar_generated_power', house: 'sensor.senec_house_power', charge: 'sensor.senec_battery_charge_power', discharge: 'sensor.senec_battery_discharge_power', percent: 'sensor.senec_battery_charge_percent', grid: 'sensor.senec_grid_state_power', ...(this._config.energy || {}) };
    const known = Object.values(c).some((id) => S[id]);
    this.$('energy').parentElement.style.display = known ? '' : 'none';
    if (!known) return;
    const kw = (w) => (w === null ? 'k. A.' : `${num(Math.abs(w) / 1000, 1)} kW`);
    const grid = this._watt(c.grid), ch = this._watt(c.charge) || 0, dis = this._watt(c.discharge) || 0;
    const pc = dead(S[c.percent]) || isNaN(S[c.percent].state) ? null : Math.max(0, Math.min(100, Number(S[c.percent].state)));
    const what = ch >= 50 ? `lädt ${kw(ch)}` : dis >= 50 ? `liefert ${kw(dis)}` : pc !== null && pc < 1 ? 'leer' : pc !== null && pc > 99 ? 'voll' : 'ruht';
    this._put('energy', `<h2>Energie</h2><div class="row" style="justify-content:flex-start;align-items:baseline;gap:10px"><span class="pv ok">${kw(this._watt(c.solar))}</span><span class="mut">vom Dach</span></div>
      <div class="two"><div><b>${kw(this._watt(c.house))}</b><span class="mut">Haus</span></div><div><b class="${grid !== null && grid <= -50 ? 'ok' : ''}">${kw(grid)}</b><span class="mut">${grid !== null && grid <= -50 ? 'Einspeisung' : 'aus dem Netz'}</span></div></div>
      ${pc === null ? '' : `<div><div class="row"><span class="cut">Speicher <span class="mut">${what}</span></span><b style="font-weight:600;white-space:nowrap">${num(pc, 0)} %</b></div><div class="bar" style="margin-top:6px"><i style="width:${pc}%"></i></div></div>`}`);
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
    this.$('car').parentElement.style.display = c ? '' : 'none';
    this.$('car').parentElement.parentElement.classList.toggle('two-p', !!c);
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
    const cells = [];
    if (c.soc) cells.push([soc === null ? 'k. A.' : `${num(soc, 0)} %`, 'Ladestand']);
    if (range !== null) cells.push([`${num(range, 0)} km`, 'Reichweite']);
    if (charging && left) {
      const u = S[c.left].attributes.unit_of_measurement, ms = left * ({ s: 1000, h: 3600000 }[u] || 60000);
      cells.push([hhmm(new Date(new Date(S[c.left].last_updated).getTime() + ms)), 'Fertig etwa']);
    } else if (watt !== null) cells.push([`${num(watt / 1000, 1)} kW`, 'Ladeleistung']);
    const names = { optimized: 'Überschuss', fast: 'Schnell', comfort: 'Komfort', locked: 'Stopp' };
    if (!c.mode && real) cells.push([names[real] === 'Stopp' ? 'Gesperrt' : names[real], 'Modus']);
    const opts = c.mode ? ['optimized', 'fast', 'comfort', 'locked'].filter((o) => (S[c.mode].attributes.options || []).includes(o)) : [];
    const seen = val(c.seen), d = seen && new Date(seen);
    this._put('car', `<div class="row"><h2>Auto</h2><span class="cut ${bad ? 'bad' : charging ? 'ok' : 'mut'}" style="font-weight:${bad || charging ? 600 : 400}">${esc(status)}</span></div>
      <div class="carrow">${cells.slice(0, 3).map((x) => `<div><b>${esc(x[0])}</b><span class="mut">${x[1]}</span></div>`).join('')}</div>
      ${soc === null ? '' : `<div><div class="bar"><i style="width:${Math.max(0, Math.min(100, soc))}%"></i></div>${d && !isNaN(d) ? `<div class="mut" style="font-size:14px;margin-top:4px">Stand ${dayKey(d) === dayKey(new Date()) ? '' : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' }) + ' '}${hhmm(d)} Uhr</div>` : ''}</div>`}
      ${opts.length ? `<div class="btns">${opts.map((o) => `<button data-a="charge" data-v="${o}" class="${o === mode ? 'on' : ''}" aria-pressed="${o === mode}" ${this._want || real === null ? 'disabled' : ''}>${names[o]}</button>`).join('')}</div>` : ''}`);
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
    }).slice(0, 4).map((id) => {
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
    this._put('nav', this._scenes(sel).map((s) => `<button data-a="scene" data-v="${esc(s.id)}"><span class="cut" style="display:block">${esc(s.name)}</span></button>`).join('')
      + '<button data-a="alloff">Alles aus</button><button data-a="idle">Ruhemodus</button>');
    const cals = (this._config.calendars || this._ids('calendar')).join();
    if (cals && cals !== this._calKey) { this._calKey = cals; this._loadEvents(); }
    this._subscribeTodo(false);
    this._renderCal();
    this._renderTodo();
    this._renderEnergy(S);
    this._renderCams();
    this._renderCar(S);
    this._renderLeak(S);
    this._renderAlarm(S);
    this._renderLock(S);
    this._tick();
  }

  _renderHead(rooms) {
    const S = this._hass.states;
    const now = new Date();
    const w = S[this._pick('weather', 'weather')];
    const lit = rooms.filter((r) => r.on && !r.zone).length;
    const facts = [];
    if (w && !dead(w)) {
      const t = w.attributes.temperature;
      facts.push([t === undefined ? '' : `${num(t, 0)} °C`, WEATHER[w.state] || w.state]);
    }
    facts.push([lit, lit === 1 ? 'Raum beleuchtet' : 'Räume beleuchtet']);
    if ((this._heat() || {}).fault) facts.push(['Störung', 'Heizung']);
    const doors = this._doors();
    if (doors.length) {
      const open = doors.filter((id) => S[id].state === 'on').length;
      facts.push([open ? `${open} offen` : 'Alles zu', 'Türen und Fenster']);
    }
    this._put('head', `<div class="when"><div class="clock">${hhmm(now)}</div><div><b>${now.toLocaleDateString('de-DE', { weekday: 'long' })}</b><span class="mut">${now.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}</span></div></div>
      <div class="facts">${facts.map((f) => `<div><b>${esc(f[0])}</b><span class="mut">${esc(f[1])}</span></div>`).join('')}
      <div class="tools"><button class="tool" data-a="design" aria-label="Design wählen"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg></button><button class="menu" data-a="menu" aria-label="Home Assistant Menü zeigen"><svg aria-hidden="true" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button></div></div>`);
  }

  _doors() {
    return this._ids('binary_sensor').filter((id) => ['door', 'window', 'opening', 'garage_door'].includes(this._hass.states[id].attributes.device_class) && this._platform(id) !== 'proxon_fwt' && !dead(this._hass.states[id]));
  }

  _renderCal() {
    const base = new Date(); base.setHours(0, 0, 0, 0);
    const days = [0, 1, 2, 3, 4].map((i) => { const d = new Date(base); d.setDate(d.getDate() + i); return d; });
    const cals = this._config.calendars || this._ids('calendar');
    let body;
    if (!cals.length) body = '<div class="mut">Noch kein Kalender verbunden. Integration „Remote-Kalender“ hinzufügen.</div>';
    else if (!this._events) body = `<div class="mut">${this._calError ? 'Kalender nicht erreichbar.' : 'Termine werden geladen.'}</div>`;
    else {
      const k = days[this._day], next = new Date(k); next.setDate(next.getDate() + 1);
      const list = this._events.filter((e) => e.start < next && (e.end > k || (+e.start === +e.end && e.start >= k)));
      body = list.map((e) => `<div class="ev"><b>${e.all || e.start < k ? 'Tag' : hhmm(e.start)}</b><i style="background:${e.color}"></i><div>${esc(e.title)}<br><small>${esc(e.cal)}</small></div></div>`).join('') || '<div class="mut">Keine Termine.</div>';
    }
    this._put('cal', `<div class="row"><h2>Kalender</h2>${cals.length ? '<button data-a="month" style="padding:0 14px;font-weight:600">Monat</button>' : ''}</div><div class="days">${days.map((d, i) => `<button data-a="day" data-v="${i}" class="${i === this._day ? 'on' : ''}" aria-pressed="${i === this._day}"><small>${d.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '')}</small><b>${d.getDate()}</b></button>`).join('')}</div><div class="scroll">${body}</div>`);
  }

  _renderTodo() {
    const id = this._pick('todo', 'todo');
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
    const area = this._area(id), a = area && (this._hass.areas || {})[area];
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

  _renderAlarm(S) {
    const id = this._pick('alarm', 'alarm_control_panel');
    const st = S[id];
    this._alarmId = id;
    this.$('wrap').classList.toggle('alarm', !!st && st.state === 'triggered');
    let html = '<h2>Alarmanlage</h2>';
    if (!st) html += `<div class="sec"><div class="mut">Noch nicht verbunden.</div>${this._link('alarm', 'App öffnen')}</div>`;
    else if (dead(st)) html += `<div class="sec"><div class="state bad">Nicht erreichbar</div>${this._link('alarm', 'App öffnen')}</div>`;
    else {
      const f = st.attributes.supported_features || 0;
      const cls = st.state === 'triggered' || st.state === 'pending' ? 'bad' : st.state === 'disarmed' ? 'warn' : 'ok';
      html += `<div class="state ${cls}">${ALARM[st.state] || esc(st.state)}</div>`;
      if (st.state === 'disarmed') {
        html += `<div class="btns">${[[1, 'home', 'Zuhause'], [4, 'night', 'Nacht'], [2, 'away', 'Weg']].filter((x) => f & x[0]).map((x) => `<button data-a="arm" data-v="${x[1]}">${x[2]}</button>`).join('')}</div>`;
      } else html += '<div class="btns"><button data-a="disarm">Unscharf schalten</button></div>';
    }
    const leaks = this._leaks();
    if (leaks.length) {
      html += `<div style="margin-top:8px">${leaks.map((i) => {
        const st2 = S[i], [c, t] = dead(st2) ? ['bad', 'Keine Verbindung'] : st2.state === 'on' ? ['bad', 'NASS'] : ['mut', 'Trocken'];
        return `<div class="row" style="padding:3px 0"><span class="cut">${esc(this._place(i))}</span><span class="${c}">${t}</span></div>`;
      }).join('')}</div>`;
    }
    const moves = this._ids('binary_sensor').filter((i) => ['motion', 'occupancy', 'presence'].includes(S[i].attributes.device_class) && !dead(S[i]))
      .sort((a, b) => (S[b].state === 'on') - (S[a].state === 'on') || new Date(S[b].last_changed) - new Date(S[a].last_changed));
    if (moves.length) {
      html += `<div class="scroll"><div class="mut" style="margin-bottom:4px">Bewegung</div>${moves.slice(0, 5).map((i) => {
        const name = this._place(i);
        return `<div class="row" style="padding:3px 0"><span class="cut">${esc(name)}</span><span class="${S[i].state === 'on' ? 'warn' : 'mut'}">${S[i].state === 'on' ? 'Jetzt' : hhmm(new Date(S[i].last_changed))}</span></div>`;
      }).join('')}</div>`;
    }
    this._put('alarm', html);
  }

  /* Zeile lock_view: true zeigt das Schloss nur an, ohne Knopf. */
  _renderLock(S) {
    const id = this._pick('lock', 'lock');
    const st = S[id];
    this._lockId = id;
    let html = '<h2>Haustür</h2>';
    if (!st) html += `<div class="sec"><div class="mut">Noch nicht verbunden.</div>${this._link('lock', 'App öffnen')}</div>`;
    else if (dead(st)) html += `<div class="sec"><div class="state bad">Nicht erreichbar</div>${this._link('lock', 'App öffnen')}</div>`;
    else {
      const cls = st.state === 'locked' ? 'ok' : st.state === 'jammed' ? 'bad' : 'warn';
      const busy = ['locking', 'unlocking', 'opening'].includes(st.state);
      if (this._config.lock_view) html += `<div class="state ${cls}">${LOCK[st.state] || esc(st.state)}</div><div class="sec mut">Nur Anzeige</div>`;
      else html += `<div class="state ${cls}">${LOCK[st.state] || esc(st.state)}</div><div class="btns">${busy ? '<button disabled>Bitte warten</button>' : st.state === 'locked' ? '<button data-a="unlock">Aufschließen</button>' : '<button data-a="lock">Abschließen</button>'}</div>`;
    }
    const cam = this._cams().length ? '<button data-a="cams" style="font-weight:600">Kameras öffnen</button>' : this._link('camera', 'Kameras öffnen');
    if (cam) html += `<div class="sec" style="margin-top:auto"><h2>Kameras</h2>${cam}</div>`;
    this._put('lock', html);
  }

  /* ---------- Kameras ---------- */

  _cams() {
    const hide = this._config.hide_cameras || [], S = this._hass.states;
    return (this._config.cameras || this._ids('camera')).filter((id) => S[id]).map((id) => {
      const d = (this._hass.devices || {})[((this._hass.entities || {})[id] || {}).device_id];
      return { id, name: (d && (d.name_by_user || d.name)) || S[id].attributes.friendly_name || id };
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
    const now = new Date();
    const minute = `${dayKey(now)} ${hhmm(now)}`;
    if (minute !== this._minute) {
      const newDay = this._minute && !this._minute.startsWith(dayKey(now));
      this._minute = minute;
      this._renderHead(this._all || this._rooms());
      if (newDay) { this._day = 0; this._loadEvents(); this._renderCal(); }
      if (this._idle) this._renderIdle();
    }
    const alarm = this._hass.states[this._alarmId];
    const loud = alarm && ['triggered', 'pending'].includes(alarm.state);
    if (loud && this._idle) this._setIdle(false);
    const min = Number(this._config.idle_minutes);
    if (!this._idle && !loud && !this._wet && !this._edit && !this._menuOpen && !this._pinDo && this.$('wrap').classList.contains('full')
      && window.innerWidth >= 1000 && min > 0 && Date.now() - this._last > min * 60000) this._setIdle(true);
  }

  _setIdle(on) {
    this._idle = on;
    this._last = Date.now();
    if (on) { this._closeMonth(); this._closeCams(); this.$('designs').classList.remove('show'); this._day = 0; this._renderCal(); this._renderIdle(); }
    this.$('idle').classList.toggle('show', on);
  }

  _renderIdle() {
    const S = this._hass.states, now = new Date();
    const w = S[this._pick('weather', 'weather')];
    const next = (this._events || []).find((e) => !e.all && e.start > now);
    const foot = [];
    if (next) foot.push([`${dayKey(next.start) === dayKey(now) ? 'Heute' : next.start.toLocaleDateString('de-DE', { weekday: 'long' })}, ${hhmm(next.start)}`, next.title]);
    if (S[this._lockId]) foot.push(['Haustür', LOCK[S[this._lockId].state] || 'Nicht erreichbar']);
    if (S[this._alarmId]) foot.push(['Alarmanlage', ALARM[S[this._alarmId].state] || 'Nicht erreichbar']);
    const bat = S[(this._config.energy || {}).percent || 'sensor.senec_battery_charge_percent'];
    if (!dead(bat)) foot.push(['Speicher', `${num(bat.state, 0)} %`]);
    this._put('idle', `<div class="row"><span>${now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</span><span>${w && !dead(w) ? `${num(w.attributes.temperature ?? 0, 0)} °C, ${esc(WEATHER[w.state] || w.state)}` : ''}</span></div>
      <div class="big">${hhmm(now)}</div><div class="foot">${foot.map((f) => `<div><small>${esc(f[0])}</small>${esc(f[1])}</div>`).join('')}</div>`);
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
    const to = new Date(from); to.setDate(to.getDate() + 5);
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
    const id = this._pick('todo', 'todo');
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
      case 'cam': this._startLive(v); break;
      case 'camback': this._stopLive(); this._renderCams(); break;
      case 'camclose': this._closeCams(); break;
      case 'mday': this._showDay(v); break;
      case 'mdayoff': this.$('mday').classList.remove('show'); break;
      case 'day': this._day = Number(v); this._renderCal(); break;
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
      case 'scene': this._call('scene', 'turn_on', { entity_id: v }); break;
      case 'alloff': {
        const ids = this._all.filter((r) => r.on).flatMap((r) => r.targets);
        if (ids.length) this._call('light', 'turn_off', { entity_id: ids });
        break;
      }
      case 'idle': this._setIdle(true); break;
      case 'menu': this._menuOpen = true; this._layout(); this._toast('Neu laden bringt das Vollbild zurück.'); break;
      case 'todo': {
        const t = this._todos.find((x) => x.uid === v);
        if (t) this._call('todo', 'update_item', { entity_id: this._todoId, item: t.uid, status: t.status === 'completed' ? 'needs_action' : 'completed' });
        break;
      }
      case 'leakok': this._seen = this._leaks().filter((i) => this._hass.states[i].state === 'on'); this._renderLeak(this._hass.states); break;
      case 'arm': if (!this._config.pin) { this._toast('Erst eine PIN in der Karte festlegen (Zeile pin). Sonst lässt sich der Alarm hier nicht ausschalten.'); break; }
        this._call('alarm_control_panel', `alarm_arm_${v}`, this._withCode(this._alarmId)); break;
      case 'lock': if (!this._config.lock_view) this._call('lock', 'lock', { entity_id: this._lockId }); break;
      case 'disarm': this._ask('Alarm unscharf schalten', this._alarmId, 'alarm_control_panel', 'alarm_disarm'); break;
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
