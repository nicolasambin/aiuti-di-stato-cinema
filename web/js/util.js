/* Formati dei numeri e delle date, piccoli aiuti per costruire il DOM. Nessuna dipendenza. */

export const nf = (d = 0) => new Intl.NumberFormat("it-IT", { maximumFractionDigits: d, minimumFractionDigits: d, useGrouping: "always" });
export const fInt = v => nf(0).format(v);
export const fEur = v => nf(0).format(v) + " €";
export const fEur2 = v => nf(2).format(v) + " €";
export const trim0 = t => t.replace(/,0$/, "");
export function fShort(v) {               // 1,2 mld € · 345,6 mln € · 12 mila €
  const a = Math.abs(v);
  if (a >= 1e9) return trim0(nf(1).format(v / 1e9)) + " mld €";
  if (a >= 1e6) return trim0(nf(1).format(v / 1e6)) + " mln €";
  if (a >= 1e4) return nf(0).format(v / 1e3) + " mila €";
  return fEur(v);
}
export function fWords(v) {               // per le frasi: "1,2 miliardi di euro"
  const a = Math.abs(v);
  if (a >= 1e9) return nf(1).format(v / 1e9) + " miliardi di euro";
  if (a >= 1e6) return nf(1).format(v / 1e6) + " milioni di euro";
  return fEur(v);
}
export function fAxis(v) {
  if (v >= 1e9) return nf(1).format(v / 1e9) + " mld";
  if (v >= 1e6) return nf(0).format(v / 1e6) + " mln";
  if (v >= 1e3) return nf(0).format(v / 1e3) + " mila";
  return fInt(v);
}
export const pct = v => nf(v < .1 ? 1 : 0).format(v * 100) + "%";
// articolo davanti a una percentuale: «l’82%», «l’1,2%», «l’11%», ma «il 94%»
const vowelPct = s => /^(8|1%|1,|11%|11,)/.test(s);
export const ilPct = v => { const s = pct(v); return (vowelPct(s) ? "l’" : "il ") + s; };
export const alPct = v => { const s = pct(v); return (vowelPct(s) ? "all’" : "al ") + s; };
export const fDate = d => d ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4) : "";
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
export const sum = (arr, f) => { let s = 0; for (const x of arr) s += f(x); return s; };
export const $ = id => document.getElementById(id);
// i codici fiscali di persone fisiche sono sostituiti in fase di build da PF-00001...
// Strumenti: etichette brevi e spiegazione di cosa rappresenta l'importo per ciascuno
const STRUM_SHORT = {
  "Agevolazione o esenzione fiscale": "agevolazione fiscale", "Sovvenzione o contributo in conto interessi": "contributo",
  "Garanzia": "garanzia", "Prestito o anticipo rimborsabile": "prestito", "Finanziamento del rischio": "finanziamento del rischio",
};
export const strumParts = s => (s || "").split(" | ").filter(Boolean);
export const strumShort = s => strumParts(s).map(x => STRUM_SHORT[x] || x.toLowerCase()).join(" + ") || "strumento non indicato";
export const isFiscal = s => strumParts(s).includes("Agevolazione o esenzione fiscale");
export const STRUM_NOTE = {
  "Agevolazione o esenzione fiscale": "Agevolazione fiscale, per esempio un credito d’imposta (tax credit): l’importo è il beneficio fiscale riconosciuto all’impresa, che lo usa per pagare meno imposte e contributi o, dove la legge lo consente, lo cede a un intermediario. Non è una somma versata dallo Stato.",
  "Sovvenzione o contributo in conto interessi": "Contributo: l’importo è la somma concessa. L’erogazione può avvenire più tardi, in più rate, o essere ridotta a consuntivo.",
  "Garanzia": "Garanzia: l’elemento di aiuto è solo il vantaggio rispetto a una garanzia a prezzo di mercato, molto più piccolo dell’importo garantito.",
  "Prestito o anticipo rimborsabile": "Prestito: l’elemento di aiuto è il risparmio rispetto a un prestito a condizioni di mercato, non la somma prestata, che va restituita.",
  "Finanziamento del rischio": "Finanziamento del rischio: l’elemento di aiuto è il vantaggio rispetto a un investimento a condizioni di mercato.",
};
export const NOMINALE_NOTE = "L’importo nominale è il valore registrato prima del calcolo dell’elemento di aiuto: per una garanzia l’importo garantito, per un prestito la somma prestata, in alcune misure il costo del progetto. Non va sommato né confrontato con l’elemento di aiuto.";
export const cfLabel = cf => !cf ? "—" : cf.startsWith("PF-") ? `persona fisica, codice omesso (${cf})` : cf;
export function safeLink(url, text) { if (!/^https?:\/\//i.test(url || "")) return null; const a = el("a", null, text || url); a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; return a; }

export function block(parent, title) { const b = el("div", "block"); b.append(el("h3", null, title)); parent.append(b); return b; }

export const two = (t, sub) => { const d = el("div"); d.append(el("span", "two", t)); if (sub) d.append(el("span", "sub", sub)); return d; };
