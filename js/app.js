/* Punto d'ingresso: filtri in alto, navigazione tra le schede, avvio.
   Ordine dei moduli: util → data → state → charts → combo, drawer → views → app. */
import { $, el, fDate, fInt, safeLink } from "./util.js";
import { AUTORE, AUTORE_LINK, REPOSITORY } from "./config.js";
import { AIUTI, RAW, YEARS } from "./data.js";
import { app, BEN_LABEL, compute, countBy, F, passFilters, S, shortReg, TAA } from "./state.js";
import { combo, syncCombos } from "./combo.js";
import { fileMonth, initViews, resetPages, VIEW_DRAW } from "./views.js";

/* ══ Controlli ═════════════════════════════════════════════ */
function initControls() {
  const cr = countBy(AIUTI, a => a.regione);
  combo({ id: "reg", key: "reg", placeholder: "Tutte le regioni",
    items: (() => {   // prima le regioni in ordine alfabetico, poi i gruppi fuori mappa
      const special = ["Più regioni", "Estero", "Non indicata"];
      const regs = [...cr.keys(), TAA].filter(v => !special.includes(v)).sort((a, b) => shortReg(a).localeCompare(shortReg(b), "it"));
      return [...regs, ...special.filter(v => cr.has(v))].map(v => ({ value: v, label: v === TAA ? "Trentino-Alto Adige" : shortReg(v),
        sub: v === TAA ? "Trento e Bolzano insieme" : v === "Più regioni" ? "beneficiari con sede in più regioni" : v === "Estero" ? "beneficiari con sede all’estero" : null }));
    })() });
  const cc = countBy(AIUTI, a => a.conc), withSpec = new Set(AIUTI.filter(a => a.spec).map(a => a.conc));
  combo({ id: "conc", key: "conc", placeholder: "Tutti i soggetti",
    items: [...cc.keys()].sort((a, b) => a.localeCompare(b, "it")).map(v => ({ value: v, label: v, sub: withSpec.has(v) ? null : "solo misure generali" })) });
  const seen = new Set(), bens = [];
  for (const a of AIUTI) { if (seen.has(a.benKey)) continue; seen.add(a.benKey); const lab = a.cf ? `${a.ben} — ${a.cf}` : a.ben; BEN_LABEL.set(lab, a.benKey);
    bens.push({ value: lab, label: a.ben, sub: [a.cf.startsWith("PF-") ? "persona fisica" : a.cf, a.regione].filter(Boolean).join(" · ") }); }
  bens.sort((x, y) => x.label.localeCompare(y.label, "it"));
  combo({ id: "ben", key: "ben", placeholder: "Tutti i beneficiari", items: bens, max: 80, free: true });

  $("scope").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; S.scope = b.dataset.v; render(); });
  document.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => go(b.dataset.go)));
  addEventListener("hashchange", () => setView(location.hash.slice(1)));
}
function syncControls() {
  document.querySelectorAll("#scope button").forEach(b => b.classList.toggle("on", b.dataset.v === S.scope));
  syncCombos();
}
function drawChips() {
  const box = $("chips"); box.replaceChildren();
  const items = [["y0", "Anni: " + (S.y0 === S.y1 ? S.y0 : S.y0 + "–" + S.y1)], ["reg", "Regione: " + S.reg], ["conc", S.conc], ["ben", "Beneficiario: " + S.ben]].filter(([k]) => S[k]);
  if (!items.length) { box.append(el("span", null, S.scope === "spec" ? "Sono escluse le misure generali (Covid, garanzie, sgravi…). Usa «Tutte le misure» per includerle." : "Sono incluse anche le misure generali, in grigio nei grafici.")); return; }
  box.append(el("span", null, "Filtri:"));
  items.forEach(([k, label]) => {
    const c = el("span", "chip"); c.append(el("span", null, label)); c.title = label;
    const x = el("button", null, "×"); x.setAttribute("aria-label", "Rimuovi filtro"); x.addEventListener("click", () => { S[k] = ""; if (k === "y0") S.y1 = ""; render(); });
    c.append(x); box.append(c);
  });
  const all = el("button", "link-btn", "Rimuovi tutti");
  all.addEventListener("click", () => { S.reg = S.conc = S.ben = S.y0 = S.y1 = ""; render(); }); box.append(all);
}

/* ══ Navigazione ═══════════════════════════════════════════ */
const VIEWS = Object.keys(VIEW_DRAW);
function go(v) { if (location.hash !== "#" + v) location.hash = v; else setView(v); scrollTo({ top: 0 }); }
function setView(v) {
  if (!VIEWS.includes(v)) v = "panoramica";
  S.view = v;
  VIEWS.forEach(x => $("v-" + x).hidden = x !== v);
  document.querySelectorAll("#tabs a").forEach(a => a.classList.toggle("on", a.dataset.v === v));
  drawView();
}
function drawNotice() {
  const box = $("notice"); box.replaceChildren(); box.hidden = true;
  if (F.length) return;
  const nGen = S.scope === "spec" ? AIUTI.filter(a => passFilters(a, null, "all")).length : 0;
  box.hidden = false;
  if (nGen) {
    box.append(el("p", null, `Con questi filtri non ci sono aiuti da misure per il cinema, ma ci sono ${fInt(nGen)} aiuti da misure generali (Covid, garanzie, aiuti generici alle imprese…).`));
    const b = el("button", "btn primary", "Includi tutte le misure"); b.addEventListener("click", () => { S.scope = "all"; render(); }); box.append(b);
  } else {
    box.append(el("p", null, "Nessun aiuto con questa combinazione di filtri."));
    const b = el("button", "btn", "Rimuovi i filtri"); b.addEventListener("click", () => { S.reg = S.conc = S.ben = S.y0 = S.y1 = ""; render(); }); box.append(b);
  }
}
function render() { syncControls(); compute(); drawChips(); drawNotice(); resetPages(); drawView(); }
function drawView() {
  VIEW_DRAW[S.view]();
}

/* ══ Avvio ═════════════════════════════════════════════════ */
$("src").textContent = `Registro Nazionale degli Aiuti · NACE J.59.1 · ${YEARS[0]}–${YEARS[YEARS.length - 1]}`;
{ // piè di pagina: fonte, licenza, data dei dati, autore, codice e avvertenze essenziali, visibili in ogni scheda
  const f = $("footer"), a = el("a", null, "Registro Nazionale degli Aiuti di Stato"); a.href = "https://www.incentivitalia.gov.it/open-data/aiuti"; a.rel = "noopener noreferrer";
  const last = RAW.files[RAW.files.length - 1];
  f.replaceChildren(el("p", null, ""), el("p", null, "Gli importi sono aiuti concessi, non pagamenti. La presenza di un’impresa non indica alcuna irregolarità. Le persone fisiche non sono identificabili. Metodo, limiti e licenze nella sezione «Metodo e fonti»."));
  f.firstChild.append("Fonte: elaborazione su open data del ", a, ` (Ministero delle Imprese e del Made in Italy), licenza CC BY 4.0. Ultimo file usato: ${fileMonth(last)}, che può essere incompleto${RAW.generato ? `; elaborazione del ${fDate(RAW.generato)}` : ""}.`);
  if (AUTORE) f.firstChild.append(" A cura di ", safeLink(AUTORE_LINK, AUTORE) || AUTORE, ".");
  if (REPOSITORY) f.firstChild.append(" Codice e metodo: ", safeLink(REPOSITORY, "repository su GitHub"), ".");
}
Object.assign(app, { render, drawView, go });
initControls(); initViews(); syncControls(); compute(); drawChips(); drawNotice(); setView(location.hash.slice(1));
let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(drawView, 150); });
