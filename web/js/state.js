/* Stato dei filtri e insiemi di aiuti filtrati, ricalcolati da compute() a ogni cambio.
   Le viste leggono F, BASE, FY e FR; cambiano i filtri scrivendo in S e chiamando app.render(). */
import { AIUTI } from "./data.js";

/* Funzioni dell'applicazione, registrate da app.js all'avvio: così grafici, viste e
   pannello possono ridisegnare la pagina o cambiare scheda senza importare app.js. */
export const app = { render() {}, drawView() {}, go() {} };

export const S = { scope: "spec", reg: "", conc: "", ben: "", y0: "", y1: "", view: "panoramica", aidQ: "" };
export const BEN_LABEL = new Map();
export let BASE = [];   // tutti i filtri tranne il concedente
export let F = [];      // tutti i filtri
export let FY = [];     // tutti i filtri tranne gli anni (per il grafico annuale)
export let FR = [];     // tutti i filtri tranne la regione (per la mappa)

function benMatcher() {
  if (!S.ben) return null;
  const exact = BEN_LABEL.get(S.ben);
  if (exact) return a => a.benKey === exact;
  const q = S.ben.toLowerCase();
  return a => a.ben.toLowerCase().includes(q) || a.cf.toLowerCase().includes(q);
}
export let passFilters = () => true;   // (aiuto, filtro da saltare, perimetro) -> bool
export function compute() {
  const bm = benMatcher();
  const pass = passFilters = (a, skip, scope = S.scope) => (scope === "all" || a.spec) && (!bm || bm(a))
    && (skip === "reg" || !S.reg || a.regione === S.reg || (REG_GROUP[S.reg] || []).includes(a.regione))
    && (skip === "year" || !S.y0 || (a.anno >= S.y0 && a.anno <= S.y1))
    && (skip === "conc" || !S.conc || a.conc === S.conc);
  BASE = AIUTI.filter(a => pass(a, "conc"));
  F = S.conc ? BASE.filter(a => a.conc === S.conc) : BASE;
  FY = AIUTI.filter(a => pass(a, "year"));
  FR = AIUTI.filter(a => pass(a, "reg"));
}

export function countBy(list, f) { const m = new Map(); for (const a of list) { const k = f(a); if (k) m.set(k, (m.get(k) || 0) + 1); } return m; }

/* Regioni. Nella mappa Trento e Bolzano sono un'unica regione: si sommano le due province autonome. */
export const TAA = "Trentino-Alto Adige/Südtirol";
const REG_GROUP = { [TAA]: ["Provincia Autonoma di Trento", "Provincia Autonoma di Bolzano/Bozen"] };
export const mapKey = r => REG_GROUP[TAA].includes(r) ? TAA : r;
export const shortReg = r => r.replace("/Vallée d'Aoste", "").replace("/Südtirol", "").replace("/Bozen", "");

export function aggBy(list, keyF) {
  const m = new Map();
  for (const a of list) { const k = keyF(a); let o = m.get(k); if (!o) m.set(k, o = { key: k, n: 0, el: 0, spec: 0, gen: 0, ben: new Set(), any: a }); o.n++; o.el += a.elemento; if (a.spec) o.spec += a.elemento; else o.gen += a.elemento; o.ben.add(a.benKey); }
  return [...m.values()];
}
