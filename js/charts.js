/* Grafici in SVG, senza librerie: colonne, grafico annuale speculare, mappa, barre
   orizzontali, curva di Lorenz, istogramma. Ogni funzione ridisegna da zero il suo contenitore. */
import { $, el, fAxis, fEur, fInt, fShort, nf, pct, sum, trim0 } from "./util.js";
import { RAW, YEARS } from "./data.js";
import { aggBy, app, FR, mapKey, S, shortReg } from "./state.js";

/* ══ Tooltip ══════════════════════════════════════════════ */
const tip = $("tip");
function showTip(ev, title, rows) {
  tip.replaceChildren(el("div", "t", title));
  rows.forEach(([k, v, color]) => { const r = el("div", "r"), a = el("span"); if (color) { const i = el("i"); i.style.background = color; a.append(i); } a.append(k); r.append(a, el("span", null, v)); tip.append(r); });
  tip.style.opacity = 1;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let x = ev.clientX + 16, y = ev.clientY - h - 14;
  if (x + w > innerWidth - 8) x = ev.clientX - w - 16;
  if (y < 8) y = ev.clientY + 18;
  tip.style.left = x + "px"; tip.style.top = y + "px";
}
const hideTip = () => tip.style.opacity = 0;

/* ══ Grafico a colonne impilate ════════════════════════════ */
const NS = "http://www.w3.org/2000/svg";
const svgEl = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
function niceTicks(max, n = 4) {
  if (max <= 0) return [0, 1];
  const raw = max / n, p = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= raw);
  const t = []; for (let v = 0; v <= max + step * 1e-3; v += step) t.push(v);
  if (t[t.length - 1] < max) t.push(t[t.length - 1] + step);
  return t;
}
/* series: [{key, label, color}] ; rows: [{key, <series.key>: value, ...}] */
export function columns(box, rows, series, opts) {
  box.replaceChildren();
  const W = box.clientWidth || 800, H = opts.height || 300, m = { t: 22, r: 0, b: 30, l: 64 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const total = r => sum(series, s => r[s.key]);
  const ticks = niceTicks(Math.max(0, ...rows.map(total))), top = ticks[ticks.length - 1] || 1;
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, height: H, role: "img", "aria-label": opts.label || "" });
  const g = svgEl("g", { transform: `translate(${m.l},${m.t})` }); svg.append(g);
  const hov = svgEl("g"), grid = svgEl("g", { class: "grid" }), axis = svgEl("g", { class: "axis" }), bars = svgEl("g"), labels = svgEl("g", { class: "axis" });
  g.append(hov, grid, axis, bars, labels);
  ticks.forEach(t => {
    const y = ih - t / top * ih;
    if (t > 0) grid.append(svgEl("line", { x1: 0, x2: iw, y1: y, y2: y }));
    const tx = svgEl("text", { x: -12, y: y + 4, "text-anchor": "end" }); tx.textContent = opts.fmtAxis(t); axis.append(tx);
  });
  const n = rows.length, band = iw / Math.max(n, 1), bw = Math.min(Math.max(band * .8, 2), 120), off = (band - bw) / 2;
  const maxRow = rows.reduce((b, r) => total(r) > total(b) ? r : b, rows[0]);
  rows.forEach((r, i) => {
    const x = i * band + off;
    const bg = svgEl("rect", { x: i * band, y: 0, width: band, height: ih, class: "col-hover", opacity: 0 });
    hov.append(bg);
    let y0 = ih;
    const parts = series.filter(s => r[s.key] > 0);
    parts.forEach((s, j) => {
      const h = r[s.key] / top * ih, y = y0 - h, last = j === parts.length - 1, rad = last ? Math.min(3, bw / 2, h) : 0;
      const d = `M${x},${y0}V${y + rad}` + (rad ? `Q${x},${y} ${x + rad},${y}H${x + bw - rad}Q${x + bw},${y} ${x + bw},${y + rad}` : `H${x + bw}`) + `V${y0}Z`;
      bars.append(svgEl("path", { d, fill: s.color }));
      if (!last) bars.append(svgEl("line", { x1: x, x2: x + bw, y1: y, y2: y, stroke: "#fff", "stroke-width": 1.5 }));
      y0 = y;
    });
    const tx = svgEl("text", { x: x + bw / 2, y: ih + 20, "text-anchor": "middle" }); tx.textContent = r.key; axis.append(tx);
    if (r === maxRow && total(r) > 0) {  // etichetta diretta solo sul massimo
      const lt = svgEl("text", { x: x + bw / 2, y: ih - total(r) / top * ih - 7, "text-anchor": "middle" }); lt.textContent = opts.fmtLabel(total(r)); labels.append(lt);
    }
    const hit = svgEl("rect", { x: i * band, y: 0, width: band, height: ih, class: "hit" });
    hit.addEventListener("mousemove", ev => { bg.setAttribute("opacity", 1); showTip(ev, opts.title(r), opts.tipRows(r)); });
    hit.addEventListener("mouseleave", () => { bg.setAttribute("opacity", 0); hideTip(); });
    g.append(hit);
  });
  g.append(svgEl("line", { x1: 0, x2: iw, y1: ih, y2: ih, class: "baseline" }));
  box.append(svg);
}
export function byYear(list) {
  const m = new Map(YEARS.map(y => [y, { key: y, spec: 0, gen: 0, nSpec: 0, nGen: 0 }]));
  for (const a of list) { const o = m.get(a.anno); if (a.spec) { o.spec += a.elemento; o.nSpec++; } else { o.gen += a.elemento; o.nGen++; } }
  return [...m.values()];
}
export const SER_EL = () => S.scope === "all"
  ? [{ key: "spec", label: "Misure per il cinema", color: "var(--accent)" }, { key: "gen", label: "Misure generali", color: "var(--general)" }]
  : [{ key: "spec", label: "Misure per il cinema", color: "var(--accent)" }];
const SER_N = () => S.scope === "all"
  ? [{ key: "nSpec", label: "Misure per il cinema", color: "var(--accent)" }, { key: "nGen", label: "Misure generali", color: "var(--general)" }]
  : [{ key: "nSpec", label: "Misure per il cinema", color: "var(--accent)" }];
export function yearTipRows(r, money) {
  const rows = money
    ? [["Elemento di aiuto", fEur(r.spec + r.gen)], ["Aiuti", fInt(r.nSpec + r.nGen)]]
    : [["Aiuti", fInt(r.nSpec + r.nGen)], ["Elemento di aiuto", fEur(r.spec + r.gen)]];
  if (S.scope === "all") rows.push(["per il cinema", fShort(r.spec), "var(--accent)"], ["generali", fShort(r.gen), "var(--general)"]);
  return rows;
}
export function drawLegend(box) {
  box.replaceChildren();
  if (S.scope !== "all") return;
  [["Misure per il cinema", "var(--accent)"], ["Misure generali", "var(--general)"]].forEach(([t, c]) => { const s = el("span"); const i = el("i"); i.style.background = c; s.append(i, t); box.append(s); });
}

/* ══ Grafico annuale speculare: valore sopra, numero sotto ══ */
let drag = null;   // indice dell'anno da cui è partito il trascinamento
export function mirrorYears(box, rows) {
  box.replaceChildren();
  const W = box.clientWidth || 800, m = { t: 26, l: 64, r: 0 }, hTop = 210, gap = 34, hBot = 120, H = m.t + hTop + gap + hBot + 26;
  const iw = W - m.l - m.r, serEl = SER_EL(), serN = SER_N();
  const totEl = r => sum(serEl, s => r[s.key]), totN = r => sum(serN, s => r[s.key]);
  const tTop = niceTicks(Math.max(0, ...rows.map(totEl)), 3), topMax = tTop[tTop.length - 1] || 1;
  const tBot = niceTicks(Math.max(0, ...rows.map(totN)), 2), botMax = tBot[tBot.length - 1] || 1;
  const y0Top = hTop, y0Bot = hTop + gap;   // linee di base dei due pannelli
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, height: H, role: "img", "aria-label": "Elemento di aiuto e numero di aiuti per anno" });
  const g = svgEl("g", { transform: `translate(${m.l},${m.t})` }); svg.append(g);
  const hov = svgEl("g"), grid = svgEl("g", { class: "grid" }), axis = svgEl("g", { class: "axis" }), bars = svgEl("g"), lab = svgEl("g", { class: "axis" }), hits = svgEl("g");
  g.append(hov, grid, axis, bars, lab, hits);
  const label = (x, y, t, cls) => { const e = svgEl("text", { x, y, class: cls || "" }); e.textContent = t; return e; };
  axis.append(label(-m.l, -12, "Elemento di aiuto", "panel-label"), label(-m.l, y0Bot + hBot + 22, "Numero di aiuti", "panel-label"));
  tTop.forEach(t => { const y = y0Top - t / topMax * hTop; if (t > 0) grid.append(svgEl("line", { x1: 0, x2: iw, y1: y, y2: y })); const e = svgEl("text", { x: -12, y: y + 4, "text-anchor": "end" }); e.textContent = fAxis(t); axis.append(e); });
  tBot.forEach(t => { const y = y0Bot + t / botMax * hBot; if (t > 0) grid.append(svgEl("line", { x1: 0, x2: iw, y1: y, y2: y })); if (t > 0) { const e = svgEl("text", { x: -12, y: y + 4, "text-anchor": "end" }); e.textContent = fInt(t); axis.append(e); } });
  const n = rows.length, band = iw / Math.max(n, 1), bw = Math.min(Math.max(band * .8, 2), 120), off = (band - bw) / 2;
  const sel = i => !S.y0 || (rows[i].key >= S.y0 && rows[i].key <= S.y1);
  const groups = [];
  rows.forEach((r, i) => {
    const x = i * band + off, grp = svgEl("g", { opacity: sel(i) ? 1 : .28 }); bars.append(grp); groups.push(grp);
    const bg = svgEl("rect", { x: i * band, y: -m.t + 4, width: band, height: hTop + gap + hBot + m.t, class: "col-hover", opacity: 0 }); hov.append(bg);
    // pannello superiore: barre verso l'alto
    let yy = y0Top;
    serEl.forEach((s, j) => { const h = r[s.key] / topMax * hTop; if (h <= 0) return; const top = j === serEl.length - 1 || !serEl.slice(j + 1).some(q => r[q.key] > 0); const rad = top ? Math.min(3, bw / 2, h) : 0; const y = yy - h;
      grp.append(svgEl("path", { fill: s.color, d: `M${x},${yy}V${y + rad}` + (rad ? `Q${x},${y} ${x + rad},${y}H${x + bw - rad}Q${x + bw},${y} ${x + bw},${y + rad}` : `H${x + bw}`) + `V${yy}Z` }));
      if (!top) grp.append(svgEl("line", { x1: x, x2: x + bw, y1: y, y2: y, stroke: "#fff", "stroke-width": 1.5 })); yy = y; });
    // pannello inferiore: barre verso il basso
    yy = y0Bot;
    serN.forEach((s, j) => { const h = r[s.key] / botMax * hBot; if (h <= 0) return; const last = j === serN.length - 1 || !serN.slice(j + 1).some(q => r[q.key] > 0); const rad = last ? Math.min(3, bw / 2, h) : 0; const y = yy + h;
      grp.append(svgEl("path", { fill: s.color, opacity: .75, d: `M${x},${yy}V${y - rad}` + (rad ? `Q${x},${y} ${x + rad},${y}H${x + bw - rad}Q${x + bw},${y} ${x + bw},${y - rad}` : `H${x + bw}`) + `V${yy}Z` }));
      if (!last) grp.append(svgEl("line", { x1: x, x2: x + bw, y1: y, y2: y, stroke: "#fff", "stroke-width": 1.5 })); yy = y; });
    const yt = svgEl("text", { x: x + bw / 2, y: y0Top + gap / 2 + 5, "text-anchor": "middle", class: "year" }); yt.textContent = r.key; lab.append(yt);
    const hit = svgEl("rect", { x: i * band, y: -m.t + 4, width: band, height: hTop + gap + hBot + m.t, class: "hit" });
    hit.addEventListener("pointerdown", e => { e.preventDefault(); drag = i; paint(i, i); });
    hit.addEventListener("pointerenter", () => { if (drag !== null) paint(Math.min(drag, i), Math.max(drag, i)); });
    hit.addEventListener("pointerup", () => { if (drag === null) return; const a = Math.min(drag, i), b = Math.max(drag, i); drag = null; hideTip();
      const k0 = rows[a].key, k1 = rows[b].key;
      if (a === b && S.y0 === k0 && S.y1 === k0) { S.y0 = S.y1 = ""; } else { S.y0 = k0; S.y1 = k1; }
      app.render(); });
    hit.addEventListener("mousemove", ev => { bg.setAttribute("opacity", 1); if (drag === null) showTip(ev, r.key, yearTipRows(r, true)); });
    hit.addEventListener("mouseleave", () => { bg.setAttribute("opacity", 0); hideTip(); });
    hits.append(hit);
  });
  function paint(a, b) { groups.forEach((grp, i) => grp.setAttribute("opacity", i >= a && i <= b ? 1 : .28)); }
  // etichette dirette sui massimi
  const iMaxEl = rows.reduce((b, r, i) => totEl(r) > totEl(rows[b]) ? i : b, 0), iMaxN = rows.reduce((b, r, i) => totN(r) > totN(rows[b]) ? i : b, 0);
  if (totEl(rows[iMaxEl]) > 0) { const e = svgEl("text", { x: iMaxEl * band + band / 2, y: y0Top - totEl(rows[iMaxEl]) / topMax * hTop - 7, "text-anchor": "middle" }); e.textContent = fShort(totEl(rows[iMaxEl])); lab.append(e); }
  if (totN(rows[iMaxN]) > 0) { const e = svgEl("text", { x: iMaxN * band + band / 2, y: y0Bot + totN(rows[iMaxN]) / botMax * hBot + 16, "text-anchor": "middle" }); e.textContent = fInt(totN(rows[iMaxN])) + " aiuti"; lab.append(e); }
  g.append(svgEl("line", { x1: 0, x2: iw, y1: y0Top, y2: y0Top, class: "baseline" }), svgEl("line", { x1: 0, x2: iw, y1: y0Bot, y2: y0Bot, class: "baseline" }));
  box.append(svg);
}
addEventListener("pointerup", () => { if (drag !== null) { drag = null; app.drawView(); } });

/* ══ Mappa delle regioni (confini openpolis/geojson-italy) ══ */
const RAMP = ["#fde3e3", "#f6a9ae", "#e8616d", "#c8102e", "#82061c"];   // sequenziale, un solo tono (cremisi)
function niceRound(v) { if (v <= 0) return 0; const p = Math.pow(10, Math.floor(Math.log10(v)) - 1); return Math.round(v / p) * p; }
export function drawMap() {
  const box = $("map-reg"); box.replaceChildren();
  if (!RAW.map) { box.append(el("p", "sub", "Confini regionali non disponibili: manca data/geo/limits_IT_regions.geojson.")); return; }
  const agg = new Map(aggBy(FR, a => mapKey(a.regione)).map(d => [d.key, d]));
  const names = RAW.map.regions.map(r => r.name);
  const vals = names.map(n => (agg.get(n) || { el: 0 }).el).filter(v => v > 0).sort((a, b) => a - b);
  const q = f => vals.length ? vals[Math.min(vals.length - 1, Math.floor(f * vals.length))] : 0;
  const breaks = [...new Set([.2, .4, .6, .8].map(f => niceRound(q(f))))].filter(v => v > 0);
  const cls = v => { let i = 0; while (i < breaks.length && v >= breaks[i]) i++; return Math.round(i * (RAMP.length - 1) / Math.max(breaks.length, 1)); };
  const selKey = S.reg ? mapKey(S.reg) : "";
  const svg = svgEl("svg", { viewBox: RAW.map.viewBox, role: "img", "aria-label": "Mappa dell'elemento di aiuto per regione" });
  const pick = key => { hideTip(); S.reg = selKey === key ? "" : key; app.render(); };
  RAW.map.regions.forEach(r => {
    const d = agg.get(r.name) || { el: 0, n: 0, ben: new Set() };
    const path = svgEl("path", { d: r.d, fill: d.el > 0 ? RAMP[cls(d.el)] : "var(--none)", class: selKey === r.name ? "sel" : selKey ? "dim" : "" });
    path.addEventListener("mousemove", ev => showTip(ev, shortReg(r.name), [["Elemento di aiuto", fEur(d.el)], ["Aiuti", fInt(d.n)], ["Beneficiari", fInt(d.ben.size)]]));
    path.addEventListener("mouseleave", hideTip);
    path.addEventListener("click", () => pick(r.name));
    svg.append(path);
  });
  svg.querySelectorAll("path.sel").forEach(p => svg.append(p));   // il bordo della regione scelta sopra le altre
  box.append(svg);
  // classifica testuale accanto alla mappa: i valori si leggono senza passare il mouse
  const list = $("reg-list"); list.replaceChildren();
  names.map(n => agg.get(n) || { key: n, el: 0 }).sort((a, b) => b.el - a.el).slice(0, 10).forEach(d => {
    const n = el("div", d.key === selKey ? "on" : "", shortReg(d.key)), v = el("div", "v" + (d.key === selKey ? " on" : ""), fShort(d.el));
    [n, v].forEach(x => x.addEventListener("click", () => pick(d.key))); list.append(n, v);
  });
  const lg = $("map-legend"); lg.replaceChildren(el("div", "eyebrow", "Elemento di aiuto"));
  const edges = [0, ...breaks];
  edges.forEach((b, i) => { const it = el("div", "it"), sw = el("i"); sw.style.background = RAMP[cls(b || 1)];
    it.append(sw, i === edges.length - 1 ? `oltre ${fShort(b)}` : i === 0 ? `fino a ${fShort(edges[1])}` : `${fShort(b)} – ${fShort(edges[i + 1])}`); lg.append(it); });
  const none = el("div", "it"), sw = el("i"); sw.style.background = "var(--none)"; none.append(sw, "nessun aiuto"); lg.append(none);
  const extra = ["Più regioni", "Estero", "Non indicata"].map(k => agg.get(k)).filter(Boolean);
  $("map-note").textContent = (extra.length ? "Non in mappa: " + extra.map(d => `${d.key.toLowerCase()} ${fShort(d.el)} (${fInt(d.n)} aiuti)`).join(" · ") + ". " : "")
    + "Trentino-Alto Adige somma le province autonome di Trento e Bolzano. Confini: openpolis/geojson-italy (CC BY 4.0).";
}

/* ══ Barre orizzontali ═════════════════════════════════════ */
export function hbars(box, items, total, opts = {}) {
  box.replaceChildren();
  if (!items.length) { box.append(el("div", "sub", "Nessun dato con i filtri scelti.")); return; }
  const max = Math.max(1, ...items.map(d => d.el));
  items.forEach(d => {
    const row = el("div", "hbar" + (opts.onClick ? " click" : ""));
    const name = el("div", "name", opts.label ? opts.label(d) : d.key);
    const val = el("div", "val", fShort(d.el)); if (total) val.append(el("span", "share", pct(d.el / total)));
    const track = el("div", "track");
    const s = el("div", "seg-s"); s.style.width = (d.spec / max * 100) + "%";
    const g = el("div", "seg-g"); g.style.width = (d.gen / max * 100) + "%";
    track.append(s, g); row.append(name, val, track);
    [name, val, track].forEach(x => {
      x.addEventListener("mousemove", ev => showTip(ev, opts.label ? opts.label(d) : d.key, [["Elemento di aiuto", fEur(d.el)], ["Aiuti", fInt(d.n)], ...(opts.noBen ? [] : [["Beneficiari", fInt(d.ben.size)]])]));
      x.addEventListener("mouseleave", hideTip);
      if (opts.onClick) x.addEventListener("click", () => { hideTip(); opts.onClick(d); });
    });
    box.append(row);
  });
}

/* ══ Disuguaglianza: indice di Gini e curva di Lorenz ══════ */
export function gini(values) {   // valori >= 0; 0 = tutti uguali, 1 = tutto a uno solo
  const v = values.map(x => Math.max(0, x)).sort((a, b) => a - b), n = v.length, tot = sum(v, x => x);
  if (n < 2 || tot <= 0) return null;
  let acc = 0; v.forEach((x, i) => acc += (i + 1) * x);
  return (2 * acc) / (n * tot) - (n + 1) / n;
}

export function drawLorenz(box, values, marks = []) {   // marks: [numero, quota di beneficiari sull'asse x]
  box.replaceChildren();
  const v = values.map(x => Math.max(0, x)).sort((a, b) => a - b), n = v.length, tot = sum(v, x => x);
  if (n < 2 || tot <= 0) { box.append(el("p", "sub", "Dati insufficienti per la curva.")); return; }
  const W = Math.min(box.clientWidth || 170, 170), m = { t: 6, r: 6, b: 20, l: 34 }, size = W - m.l - m.r, H = size + m.t + m.b;
  // punti della curva: al massimo ~400, sempre inclusi gli estremi
  const pts = [[0, 0]], step = Math.max(1, Math.floor(n / 400)); let acc = 0;
  v.forEach((x, i) => { acc += x; if ((i + 1) % step === 0 || i === n - 1) pts.push([(i + 1) / n, acc / tot]); });
  const X = f => f * size, Y = f => size - f * size;
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, height: H, class: "lorenz", role: "img", "aria-label": "Curva di Lorenz" });
  const g = svgEl("g", { transform: `translate(${m.l},${m.t})` }); svg.append(g);
  const grid = svgEl("g", { class: "grid" }), axis = svgEl("g", { class: "axis" }); g.append(grid, axis);
  [0, .5, 1].forEach(t => {
    grid.append(svgEl("line", { x1: X(t), x2: X(t), y1: 0, y2: size }), svgEl("line", { x1: 0, x2: size, y1: Y(t), y2: Y(t) }));
    const tx = svgEl("text", { x: X(t), y: size + 14, "text-anchor": t === 0 ? "start" : t === 1 ? "end" : "middle", "font-size": 10 }); tx.textContent = pct(t); axis.append(tx);
    const ty = svgEl("text", { x: -5, y: Y(t) + 3, "text-anchor": "end", "font-size": 10 }); ty.textContent = pct(t); axis.append(ty);
  });
  const line = pts.map(([a, b]) => `${X(a).toFixed(1)},${Y(b).toFixed(1)}`).join("L");
  g.append(svgEl("path", { class: "area", d: `M${line}L${X(1)},${Y(1)}Z` }));
  g.append(svgEl("line", { class: "eq", x1: X(0), y1: Y(0), x2: X(1), y2: Y(1) }));
  g.append(svgEl("path", { class: "curve", d: "M" + line }));
  const cross = svgEl("g", { opacity: 0 }), vl = svgEl("line", { class: "cross", y1: 0, y2: size }), dot = svgEl("circle", { class: "dot", r: 4 });
  cross.append(vl, dot); g.append(cross);
  const hit = svgEl("rect", { x: 0, y: 0, width: size, height: size, fill: "transparent" }); g.append(hit);
  hit.addEventListener("mousemove", ev => {
    const r = hit.getBoundingClientRect(), fx = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
    const p = pts.reduce((b, q) => Math.abs(q[0] - fx) < Math.abs(b[0] - fx) ? q : b, pts[0]);
    vl.setAttribute("x1", X(p[0])); vl.setAttribute("x2", X(p[0])); dot.setAttribute("cx", X(p[0])); dot.setAttribute("cy", Y(p[1])); cross.setAttribute("opacity", 1);
    showTip(ev, `Il ${pct(p[0])} dei beneficiari con gli importi più bassi`, [["ha", pct(p[1]) + " del totale"], ["il restante " + pct(1 - p[0]), pct(1 - p[1])]]);
  });
  hit.addEventListener("mouseleave", () => { cross.setAttribute("opacity", 0); hideTip(); });
  // segnaposti numerati che rimandano ai commenti accanto al grafico
  marks.forEach(([num, fx]) => {
    const p = pts.reduce((b, q) => Math.abs(q[0] - fx) < Math.abs(b[0] - fx) ? q : b, pts[0]);
    g.append(svgEl("line", { x1: X(p[0]), x2: X(p[0]), y1: Y(p[1]), y2: size, stroke: "var(--ink)", "stroke-width": 1, "stroke-dasharray": "2 3" }));
    const mk = svgEl("g", { class: "mk", transform: `translate(${X(p[0])},${Math.max(9, Y(p[1]) - 12)})` });
    mk.append(svgEl("circle", { r: 8 })); const t = svgEl("text", { "text-anchor": "middle", y: 3.5, "font-size": 10 }); t.textContent = num; mk.append(t);
    g.insertBefore(mk, hit);
  });
  box.append(svg);
}

/* ══ Istogramma dell'elemento di aiuto, scala logaritmica ═══ */
// Due fasce per decade, 1 – 3,2 – 10: 3.200 è circa √10, quindi le fasce hanno quasi la stessa
// ampiezza in scala logaritmica (0,505 e 0,495) e si disegnano tutte larghe uguali.
const HIST_EDGES = [0, 1e3, 3.2e3, 1e4, 3.2e4, 1e5, 3.2e5, 1e6, 3.2e6, 1e7, 3.2e7, 1e8, Infinity];
export function drawAidHist(rows) {
  const box = $("ch-aid-hist"); box.replaceChildren();
  const v = rows.map(a => Math.max(0, a.elemento)).sort((a, b) => a - b), n = v.length, tot = sum(v, x => x);
  $("aid-hist-sum").textContent = n ? `${fInt(n)} aiuti · ${fShort(tot)} di elemento di aiuto` : "";
  if (!n) { box.append(el("p", "sub", "Nessun aiuto con questi filtri.")); return; }
  const bins = HIST_EDGES.slice(0, -1).map((lo, i) => ({ lo, hi: HIST_EDGES[i + 1], n: 0, el: 0 }));
  const binOf = x => { let i = 0; while (i < bins.length - 1 && x >= bins[i].hi) i++; return i; };
  for (const x of v) { const b = bins[binOf(x)]; b.n++; b.el += x; }
  let i0 = bins.findIndex(b => b.n), i1 = bins.length - 1 - [...bins].reverse().findIndex(b => b.n);
  const shown = bins.slice(i0, i1 + 1);
  const q = f => { const i = (n - 1) * f, lo = Math.floor(i); return v[lo] + (v[Math.min(lo + 1, n - 1)] - v[lo]) * (i - lo); };
  const med = q(.5), mean = tot / n;
  const W = box.clientWidth || 900, m = { t: 34, r: 8, b: 26, l: 8 }, ih = 120, H = m.t + ih + m.b, iw = W - m.l - m.r;
  // fasce tutte larghe uguali; l'altezza è il numero di aiuti
  const band = iw / shown.length, maxN = Math.max(...shown.map(b => b.n));
  shown.forEach((b, i) => { b.x0 = i * band; b.x1 = (i + 1) * band; });
  // posizione di un valore (mediana, media): dentro la sua fascia in scala logaritmica
  // (lineare nella prima, che parte da 0; l'ultima, aperta, vale come una decade e mezza)
  const xOf = x => {
    const i = Math.max(0, Math.min(shown.length - 1, binOf(x) - i0)), b = shown[i];
    const hi = b.hi === Infinity ? b.lo * 3.2 : b.hi;
    const f = b.lo === 0 ? x / hi : Math.log(x / b.lo) / Math.log(hi / b.lo);
    return (i + Math.max(0, Math.min(1, f))) * band;
  };
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, height: H, class: "hist", role: "img", "aria-label": "Distribuzione degli aiuti per importo" });
  const g = svgEl("g", { transform: `translate(${m.l},${m.t})` }); svg.append(g);
  const axis = svgEl("g", { class: "axis" }); g.append(svgEl("line", { x1: 0, x2: iw, y1: ih, y2: ih, stroke: "var(--rule-2)" }), axis);
  const fEdge = x => x >= 1e6 ? trim0(nf(0).format(x / 1e6)) + " mln" : x >= 1e3 ? nf(0).format(x / 1e3) + " mila" : "0";
  shown.forEach(b => {
    const h = b.n / maxN * ih, x = b.x0 + 1, w = Math.max(1, b.x1 - b.x0 - 2);
    const bar = svgEl("rect", { class: "bar", x, y: ih - h, width: w, height: Math.max(h, b.n ? 1 : 0), rx: Math.min(2, w / 2) }); g.append(bar);
    // etichette solo sulle potenze di 10, per non affollare l'asse
    if ([1e3, 1e4, 1e5, 1e6, 1e7].includes(b.lo)) { const t = svgEl("text", { x: b.x0, y: ih + 17, "text-anchor": "middle" }); t.textContent = fEdge(b.lo); axis.append(t); }
    const hit = svgEl("rect", { x: b.x0, y: -m.t, width: b.x1 - b.x0, height: ih + m.t, fill: "transparent" });
    const range = b.lo === 0 ? `meno di ${fEur(b.hi)}` : b.hi === Infinity ? `oltre ${fEur(b.lo)}` : `da ${fEur(b.lo)} a ${fEur(b.hi)}`;
    hit.addEventListener("mousemove", ev => { bar.classList.add("hov"); showTip(ev, range, [["Aiuti", `${fInt(b.n)} (${pct(b.n / n)})`], ["Elemento di aiuto", `${fShort(b.el)} (${pct(b.el / (tot || 1))})`]]); });
    hit.addEventListener("mouseleave", () => { bar.classList.remove("hov"); hideTip(); });
    g.append(hit);
  });
  // mediana e media: linee verticali con etichetta; la media in alto, la mediana sotto, per non sovrapporsi
  [["med", med, "mediana", -20], ["mean", mean, "media", -6]].forEach(([cls, val, lab, ty]) => {
    const x = xOf(val), mk = svgEl("g", { class: "mark " + cls, "pointer-events": "none" });
    mk.append(svgEl("line", { x1: x, x2: x, y1: ty + 4, y2: ih }));
    const right = x > iw * .75, t = svgEl("text", { x: x + (right ? -5 : 5), y: ty, "text-anchor": right ? "end" : "start" });
    const tb = svgEl("tspan", { "font-weight": 600 }); tb.textContent = lab + " "; t.append(tb, document.createTextNode(fShort(val))); mk.append(t);
    g.append(mk);
  });
  box.append(svg);
}
