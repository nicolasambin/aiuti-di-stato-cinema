/* Le cinque schede della pagina. Ogni draw…() legge lo stato (S, F…) e ridisegna la sua sezione. */
import { $, block, el, fAxis, fDate, fEur, fInt, fShort, fWords, ilPct, alPct, isFiscal, NOMINALE_NOTE, nf, pct, STRUM_NOTE, strumParts, strumShort, sum, two } from "./util.js";
import { REPOSITORY, SEGNALAZIONI } from "./config.js";
import { AIUTI, RAW } from "./data.js";
import { aggBy, app, BASE, F, FY, S } from "./state.js";
import { byYear, columns, drawAidHist, drawLegend, drawLorenz, drawMap, gini, hbars, mirrorYears, SER_EL, yearTipRows } from "./charts.js";
import { openAid, openBen } from "./drawer.js";

/* ══ Vista: Panoramica ═════════════════════════════════════ */
function drawPanoramica() {
  const tot = sum(F, a => a.elemento), bens = aggBy(F, a => a.benKey).sort((a, b) => b.el - a.el);
  const concs = aggBy(F, a => a.conc).sort((a, b) => b.el - a.el);
  const yrs = F.map(a => a.anno); const y0 = yrs.length ? yrs.reduce((a, b) => a < b ? a : b) : "", y1 = yrs.length ? yrs.reduce((a, b) => a > b ? a : b) : "";
  const top10 = sum(bens.slice(0, 10), d => d.el);

  // frase d'apertura
  const lead = $("lead"); lead.replaceChildren();
  if (!F.length) lead.textContent = "Nessun aiuto con i filtri scelti.";
  else {
    const b = t => el("b", null, t);
    // «concessi», non «ricevuti»: il registro riporta le concessioni, non i pagamenti
    lead.append(`Tra il ${y0} e il ${y1} ${S.ben ? "a questo beneficiario sono stati concessi" : "alle imprese del cinema e dell’audiovisivo sono stati concessi"} `, b(fInt(F.length) + " aiuti"),
      ` per un elemento di aiuto di `, b(fWords(tot)), S.scope === "spec" ? ", con misure dedicate al settore. " : ", comprese le misure generali. ");
    const fisc = sum(F.filter(a => isFiscal(a.strumento)), a => a.elemento) / (tot || 1);
    const others = new Set(F.filter(a => !isFiscal(a.strumento)).flatMap(a => strumParts(a.strumento)));
    const rest = [...others].every(x => x === "Sovvenzione o contributo in conto interessi") ? "contributi" : "contributi e altre forme (garanzie, prestiti…)";
    const fiscWhat = S.scope === "spec" ? "agevolazioni fiscali, quasi tutte crediti d’imposta (tax credit)" : "agevolazioni fiscali (crediti d’imposta, sgravi)";
    if (fisc > .995) lead.append(`Sono tutti ${fiscWhat}. `);
    else if (fisc >= .005) { const s = ilPct(fisc); lead.append(`${s[0].toUpperCase()}${s.slice(1)} sono ${fiscWhat}, il resto ${rest}. `); }
    if (concs.length > 1) lead.append("Il primo soggetto concedente è ", b(concs[0].key), `, con ${ilPct(concs[0].el / tot)} del totale.`);
    else if (concs.length === 1) lead.append(`Tutti concessi da ${concs[0].key}${concs[0].key.endsWith(".") ? "" : "."}`);
  }
  const k = (label, v, note) => { const d = el("div", "kpi"); d.append(el("div", "eyebrow", label), el("div", "v", v)); if (note) d.append(el("div", "note", note)); return d; };
  $("kpis").replaceChildren(
    k("Elemento di aiuto", fShort(tot), "aiuti concessi, non somme pagate"),
    k("Aiuti concessi", fInt(F.length), `${y0}–${y1}`),
    k("Beneficiari", fInt(bens.length), "imprese distinte (codice fiscale)"),
    k("Primi 10 beneficiari", tot ? pct(top10 / tot) : "—", "quota sull’elemento di aiuto"),
  );
  drawLegend($("legend-year"));
  mirrorYears($("ch-year"), byYear(FY));
  $("year-sel").textContent = S.y0 ? `Selezionati: ${S.y0 === S.y1 ? S.y0 : S.y0 + "–" + S.y1}. Clicca di nuovo l’anno, o la × nel filtro in alto, per tornare a tutti gli anni.` : "";

  hbars($("hb-conc"), aggBy(BASE, a => a.conc).sort((a, b) => b.el - a.el).slice(0, 8), sum(BASE, a => a.elemento), { onClick: d => { selConc = d.key; app.go("concedenti"); } });
  hbars($("hb-ben"), bens.slice(0, 8), tot, { label: d => d.any.ben, onClick: d => openBen(d.key) });
  drawMap();
  hbars($("hb-strum"), aggBy(F, a => a.strumento).sort((a, b) => b.el - a.el).slice(0, 8), tot, { noBen: true });
}

/* ══ Vista: Concedenti ═════════════════════════════════════ */
let concAgg = [], selConc = "";   // selezione locale della vista; il filtro globale resta S.conc
function drawConcedenti() {
  concAgg = aggBy(BASE, a => a.conc).sort((a, b) => b.el - a.el);
  if (S.conc) selConc = S.conc;
  else if (!selConc || !concAgg.some(d => d.key === selConc)) selConc = concAgg.length ? concAgg[0].key : "";
  drawConcList(); drawConcProfile();
}
function drawConcList() {
  const q = $("conc-search").value.trim().toLowerCase(), box = $("conc-list"); box.replaceChildren();
  const items = concAgg.filter(d => !q || d.key.toLowerCase().includes(q));
  $("conc-count").textContent = `${fInt(items.length)} soggetti, per elemento di aiuto`;
  items.slice(0, 300).forEach(d => {
    const it = el("div", "pitem" + (d.key === selConc ? " on" : ""));
    it.append(el("div", "n", d.key), el("div", "v", fShort(d.el)), el("div", "meta", `${fInt(d.n)} aiuti · ${fInt(d.ben.size)} beneficiari`));
    it.addEventListener("click", () => { selConc = d.key; if (S.conc) { S.conc = d.key; app.render(); } else { drawConcList(); drawConcProfile(); } });
    box.append(it);
  });
}

function drawConcProfile() {
  const box = $("conc-profile"); box.replaceChildren();
  const F = BASE.filter(a => a.conc === selConc);
  if (!selConc || !F.length) { box.append(el("p", "sub", "Nessun soggetto con i filtri scelti.")); return; }
  const tot = sum(F, a => a.elemento), dates = F.map(a => a.data).sort(), bens = aggBy(F, a => a.benKey).sort((a, b) => b.el - a.el);
  box.append(el("div", "eyebrow", "Soggetto concedente"), el("h2", null, selConc));
  const mini = el("div", "mini");
  [["Elemento di aiuto", fShort(tot)], ["Aiuti", fInt(F.length)], ["Beneficiari", fInt(bens.length)], ["Periodo", dates[0].slice(0, 4) + "–" + dates[dates.length - 1].slice(0, 4)]]
    .forEach(([k, v]) => { const d = el("div"); d.append(el("div", "eyebrow", k), el("div", "v", v)); mini.append(d); });
  box.append(mini);
  const b1 = block(box, "Elemento di aiuto per anno"), ch = el("div", "chart"); b1.append(ch);
  columns(ch, byYear(F), SER_EL(), { height: 220, fmtAxis: fAxis, fmtLabel: fShort, title: r => r.key, tipRows: r => yearTipRows(r, true) });
  const b2 = block(box, "Misure principali"), hb2 = el("div", "hbars"); b2.append(hb2);
  hbars(hb2, aggBy(F, a => a.car).sort((a, b) => b.el - a.el).slice(0, 6), tot, { label: d => d.any.misura + (d.any.codCe ? ` · ${d.any.codCe}` : ""), noBen: false });
  const b3 = block(box, "Beneficiari principali"), hb3 = el("div", "hbars"); b3.append(hb3);
  hbars(hb3, bens.slice(0, 6), tot, { label: d => d.any.ben, onClick: d => openBen(d.key) });
  const go2 = el("button", "btn primary", `Vedi i ${fInt(F.length)} aiuti →`); go2.addEventListener("click", () => { S.conc = selConc; app.render(); app.go("aiuti"); });
  const acts = el("div", "actions"); acts.append(go2);
  // stessi dati della panoramica (dove, in che forma, chi riceve), limitati a questo soggetto
  const pan = el("button", "btn", "Panoramica di questo soggetto →"); pan.addEventListener("click", () => { S.conc = selConc; app.render(); app.go("panoramica"); }); acts.append(pan);
  box.append(acts);
}

/* ══ Tabelle e paginazione ═════════════════════════════════ */
// colonne con mobile: false nascoste sui telefoni (classe nomob): restano nella scheda che si apre dalla riga
function table(tbl, cols, rows, st, redraw, onRow) {
  tbl.replaceChildren();
  const tr = el("tr");
  cols.forEach(c => {
    const th = el("th", (c.r ? "r " : "") + (c.sort === false ? "nosort " : "") + (c.mobile === false ? "nomob " : "") + (st.key === c.key ? "sorted" + (st.asc ? " asc" : "") : ""), c.label);
    if (c.sort !== false) {
      const sortBy = () => { if (st.key === c.key) st.asc = !st.asc; else { st.key = c.key; st.asc = !c.r; } redraw(); };
      th.tabIndex = 0;
      th.setAttribute("aria-sort", st.key === c.key ? (st.asc ? "ascending" : "descending") : "none");
      th.addEventListener("click", sortBy);
      th.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sortBy(); } });
    }
    tr.append(th);
  });
  const thead = el("thead"); thead.append(tr);
  const tb = el("tbody");
  rows.forEach(r => {
    const row = el("tr");
    cols.forEach(c => { const td = el("td", (c.cls || (c.r ? "r" : "")) + (c.mobile === false ? " nomob" : "")); const v = c.render(r); if (v instanceof Node) td.append(v); else td.textContent = v ?? ""; row.append(td); });
    row.addEventListener("click", () => onRow(r)); tb.append(row);
  });
  if (!rows.length) { const row = el("tr"), td = el("td", "muted", "Nessun risultato con i filtri scelti."); td.colSpan = cols.length; row.append(td); tb.append(row); }
  tbl.append(thead, tb);
}
const sorter = st => (a, b) => { const x = a[st.key], y = b[st.key]; const c = typeof x === "number" ? x - y : String(x ?? "").localeCompare(String(y ?? ""), "it"); return st.asc ? c : -c; };
function pager(box, page, total, size, goTo) {
  box.replaceChildren();
  const pages = Math.max(1, Math.ceil(total / size));
  box.append(el("span", null, total ? `${fInt(page * size + 1)}–${fInt(Math.min(total, (page + 1) * size))} di ${fInt(total)}` : ""));
  const btns = el("div", "btns");
  const b = (t, p) => { const x = el("button", "btn", t); x.disabled = p < 0 || p >= pages; x.addEventListener("click", () => { goTo(p); scrollTo({ top: 0 }); }); return x; };
  btns.append(b("← Precedente", page - 1), el("span", null, `Pagina ${page + 1} di ${fInt(pages)}`), b("Successiva →", page + 1));
  box.append(btns);
}

/* ══ Vista: Beneficiari ═══════════════════════════════════ */
function drawInequality() {
  const perBen = aggBy(F, a => a.benKey).map(d => Math.max(0, d.el));
  const g = gini(perBen), desc = [...perBen].sort((a, b) => b - a), n = desc.length, tot = sum(desc, x => x);
  const box = $("lorenz-notes"); box.replaceChildren();
  if (n < 2 || tot <= 0) { $("ch-lorenz").replaceChildren(el("p", "sub", "Servono almeno due beneficiari con aiuti per misurare la concentrazione.")); return; }
  const kTop = Math.max(1, Math.round(n * .1)), topSh = sum(desc.slice(0, kTop), x => x) / tot;
  const half = desc.slice(Math.ceil(n / 2)), lowSh = sum(half, x => x) / tot;
  const note = (num, parts) => { const d = el("div", "lnote"), p = el("p"); p.append(...parts); d.append(el("span", "n", String(num)), p); box.append(d); };
  note(1, ["Alla metà dei beneficiari con gli importi più bassi va ", el("b", null, ilPct(lowSh)), " dell’elemento di aiuto."]);
  note(2, [`Al 10% con gli importi più alti (${fInt(kTop)} ${kTop === 1 ? "beneficiario" : "beneficiari"}) va `, el("b", null, ilPct(topSh)), "."]);
  box.append(el("p", "foot", `Indice di Gini ${nf(2).format(g)} su ${fInt(n)} beneficiari (0 = a tutti lo stesso importo, 1 = tutto a uno solo). Il grafico è la curva di Lorenz: più si allontana dalla diagonale, più gli aiuti sono concentrati.`));
  drawLorenz($("ch-lorenz"), perBen, [[1, .5], [2, 1 - kTop / n]]);
}

let benPage = 0; const benSort = { key: "el", asc: false }, BEN_PAGE = 50;
function drawBeneficiari() {
  drawInequality();
  const tot = sum(F, a => a.elemento);
  const rows = aggBy(F, a => a.benKey).map(d => ({ key: d.key, ben: d.any.ben, cf: d.any.cf, regione: d.any.regione, tipo: d.any.tipo, n: d.n, el: d.el, share: tot ? d.el / tot : 0, nConc: new Set() }));
  const byKey = new Map(rows.map(r => [r.key, r])); for (const a of F) byKey.get(a.benKey).nConc.add(a.conc);
  rows.forEach(r => r.conc = r.nConc.size);
  rows.sort(sorter(benSort));
  $("ben-count").textContent = `${fInt(rows.length)} beneficiari`;
  const rank = new Map([...rows].sort((a, b) => b.el - a.el).map((r, i) => [r.key, i + 1]));
  table($("t-ben"), [
    { key: "rank", label: "#", cls: "muted", sort: false, mobile: false, render: r => rank.get(r.key) },
    { key: "ben", label: "Beneficiario", render: r => two(r.ben, `${r.cf} · ${r.tipo}`) },
    { key: "regione", label: "Regione", cls: "muted", mobile: false, render: r => r.regione },
    { key: "n", label: "Aiuti", r: true, render: r => fInt(r.n) },
    { key: "conc", label: "Concedenti", r: true, mobile: false, render: r => fInt(r.conc) },
    { key: "el", label: "Elemento di aiuto", r: true, render: r => fEur(r.el) },
    { key: "share", label: "Quota", r: true, mobile: false, render: r => pct(r.share) },
  ], rows.slice(benPage * BEN_PAGE, (benPage + 1) * BEN_PAGE), benSort, () => { benPage = 0; drawBeneficiari(); }, r => openBen(r.key));
  pager($("p-ben"), benPage, rows.length, BEN_PAGE, p => { benPage = p; drawBeneficiari(); });
}

/* ══ Vista: Aiuti ═════════════════════════════════════════ */
let aidPage = 0, aidRows = []; const aidSort = { key: "elemento", asc: false }, AID_PAGE = 50;

function drawAiuti() {
  aidRows = (S.aidQ ? F.filter(a => a.hay.includes(S.aidQ)) : F).slice().sort(sorter(aidSort));
  $("aid-count").textContent = `${fInt(aidRows.length)} aiuti`;
  drawAidHist(aidRows);
  table($("t-aiuti"), [
    { key: "data", label: "Data", cls: "muted", mobile: false, render: a => fDate(a.data) },
    { key: "ben", label: "Beneficiario", render: a => two(a.ben, a.regione) },
    { key: "titolo", label: "Progetto", render: a => { const d = two(a.titolo || "—"); if (!a.spec) d.firstChild.append(el("span", "badge", "generale")); return d; } },
    { key: "misura", label: "Misura e concedente", mobile: false, render: a => two(a.misura, a.conc) },
    { key: "elemento", label: "Elemento di aiuto", r: true, render: a => two(fEur(a.elemento), strumShort(a.strumento)) },
  ], aidRows.slice(aidPage * AID_PAGE, (aidPage + 1) * AID_PAGE), aidSort, () => { aidPage = 0; drawAiuti(); }, a => openAid(a));
  pager($("p-aiuti"), aidPage, aidRows.length, AID_PAGE, p => { aidPage = p; drawAiuti(); });
}
function exportCsv() {   // gli aiuti dell'elenco, con tutti i campi
  const cols = [["cor", "COR"], ["data", "data_concessione"], ["ben", "beneficiario"], ["cf", "codice_fiscale"], ["tipo", "tipo_beneficiario"], ["regione", "regione"],
    ["titolo", "progetto"], ["descrizione", "descrizione"], ["cup", "CUP"], ["misura", "misura"], ["car", "CAR"], ["codCe", "codice_CE"], ["baseGiur", "base_giuridica"],
    ["conc", "soggetto_concedente"], ["proc", "procedimento"], ["obiettivo", "obiettivo"], ["strumento", "strumento"], ["elemento", "elemento_di_aiuto"], ["nominale", "importo_nominale"],
    ["spec", "misura_specifica_cinema"], ["multi", "settore_multiplo"], ["linkTrasp", "link_trasparenza"], ["linkAtto", "link_atto"], ["linkMisura", "link_misura"]];
  const q = v => {
    let s = typeof v === "number" ? String(v).replace(".", ",") : typeof v === "boolean" ? (v ? "1" : "0") : String(v ?? "");
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;   // Excel non deve leggerlo come formula
    return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = [cols.map(c => c[1]).join(";"), ...aidRows.map(a => cols.map(([k]) => q(a[k])).join(";"))];
  const url = URL.createObjectURL(new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" })), l = document.createElement("a");
  l.href = url; l.download = "aiuti_cinema.csv"; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ══ Vista: Metodo e fonti ════════════════════════════════ */
const RNA_URL = "https://www.incentivitalia.gov.it/open-data/aiuti";
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
// "OpenData_Aiuti_2026_11" -> "novembre 2026"
export function fileMonth(f) { const m = /(\d{4})_(\d{2})/.exec(f || ""); return m ? `${MESI[+m[2] - 1]} ${m[1]}` : f; }
export function contactNode() {   // link a SEGNALAZIONI (URL o email), se compilato
  if (!SEGNALAZIONI) return null;
  const a = el("a", null, SEGNALAZIONI.replace(/^mailto:/, ""));
  a.href = SEGNALAZIONI.includes("@") && !SEGNALAZIONI.startsWith("http") ? "mailto:" + SEGNALAZIONI.replace(/^mailto:/, "") : SEGNALAZIONI;
  a.rel = "noopener noreferrer"; return a;
}
function drawMetodo() {
  const box = $("v-metodo"); if (box.childElementCount) return;
  const nSpec = AIUTI.filter(a => a.spec).length, elSpec = sum(AIUTI.filter(a => a.spec), a => a.elemento), elAll = sum(AIUTI, a => a.elemento);
  const P = (...parts) => { const p = el("p"); p.append(...parts); return p; }, H = t => el("h2", null, t);
  const ul = items => { const u = el("ul"); items.forEach(t => { const li = el("li"); li.append(...[].concat(t)); u.append(li); }); return u; };
  const link = (text, href) => { const a = el("a", null, text); a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer"; return a; };
  const b = t => el("b", null, t);
  const first = RAW.files[0], last = RAW.files[RAW.files.length - 1];
  const contact = contactNode();
  box.append(
    H("Fonte e licenza"),
    P("I dati sono gli open data «Aiuti» del Registro Nazionale degli Aiuti di Stato (RNA), pubblicati dal Ministero delle Imprese e del Made in Italy – Direzione generale per gli incentivi alle imprese su ",
      link("incentivitalia.gov.it/open-data/aiuti", RNA_URL), `, con licenza `, link("Creative Commons Attribuzione 4.0 (CC BY 4.0)", "https://creativecommons.org/licenses/by/4.0/deed.it"),
      `. Sono usati ${RAW.files.length} file mensili, da ${fileMonth(first)} a ${fileMonth(last)}${RAW.generato ? `, elaborati il ${fDate(RAW.generato)}` : ""}. L’ultimo mese può essere incompleto: il registro pubblica il file del mese in corso e lo aggiorna ogni settimana.`),
    P("I dati sono riportati come li hanno registrati le amministrazioni che concedono gli aiuti, che ne sono responsabili. Questa dashboard non è una fonte ufficiale e non li verifica uno per uno: per ogni aiuto fanno fede l’atto di concessione e il registro, raggiungibili dai link nella scheda dell’aiuto."),
    P("Rispetto ai dati originali, questa elaborazione:"),
    ul(["tiene solo le componenti di aiuto nel settore NACE J.59.1 e somma i loro importi per aiuto;",
      `tiene solo gli aiuti concessi dal ${fDate(RAW.period.from)}${RAW.minNominale && RAW.minNominale.value > 0 ? ` e con importo nominale di almeno ${fEur(RAW.minNominale.value)}` : ""};`,
      "unifica i nomi dei soggetti concedenti che differiscono solo per maiuscole e spazi;",
      "classifica le misure in «per il cinema» e «generali» (vedi sotto);",
      "riduce regioni e strumenti a categorie standard e accorcia le descrizioni dei progetti a 400 caratteri;",
      "rende non identificabili le persone fisiche (vedi «Dati personali»)."]),

    H("Come leggere gli importi"),
    ul([[b("Aiuto. "), "Una concessione registrata nel RNA, identificata dal codice COR. La stessa opera può avere più aiuti: per esempio un credito d’imposta e un contributo, o crediti in più tranche."],
      [b("Concesso, non erogato. "), "Il registro riporta la data e l’importo della concessione. Le somme effettivamente pagate o i crediti effettivamente usati possono essere inferiori, arrivare più tardi o, in caso di revoca, non arrivare: eventuali revoche o riduzioni successive possono non essere riflesse in questi dati."],
      [b("Elemento di aiuto. "), "Il valore economico dell’aiuto per l’impresa, calcolato da chi lo concede secondo le regole europee. È la misura usata in tutta la dashboard, perché è confrontabile tra strumenti diversi."],
      [b("Importo nominale. "), NOMINALE_NOTE + " Compare solo nella scheda del singolo aiuto."],
      [b("Strumento. "), "La forma dell’aiuto, secondo le categorie del registro:"]]),
    ul(Object.values(STRUM_NOTE)),
    P(`Tra gli aiuti delle misure per il cinema, ${ilPct(sum(AIUTI.filter(a => a.spec && isFiscal(a.strumento)), a => a.elemento) / (elSpec || 1))} dell’elemento di aiuto è in forma di agevolazione fiscale, soprattutto il tax credit della legge 220/2016; il resto sono contributi.`),

    H("Quali aiuti sono inclusi"),
    P("Ogni aiuto registrato nel RNA può avere più componenti, ciascuna con un settore di attività. Sono inclusi gli aiuti con almeno una componente nel settore NACE J.59.1 (attività di produzione, post-produzione e distribuzione cinematografica, di video e di programmi televisivi). Gli importi sommano solo le componenti in questo settore."),
    P("In alcuni aiuti il settore indicato è un elenco di molti codici, tra cui J.59.1: nell’elenco degli aiuti sono segnalati come «multisettore»."),
    ...(RAW.minNominale && RAW.minNominale.value > 0 ? [P(`Sono esclusi gli aiuti con importo nominale inferiore a ${fEur(RAW.minNominale.value)}: ${fInt(RAW.minNominale.excluded)} aiuti, per ${fShort(RAW.minNominale.excluded_el)} di elemento di aiuto. Sotto questa soglia ci sono valori di comodo (0 o 0,01 €) e agevolazioni automatiche di poche centinaia di euro, che peserebbero nei conteggi come un finanziamento a un film senza incidere sugli importi.`)] : []),

    H("Misure per il cinema e misure generali"),
    P("Molte imprese del settore hanno ottenuto anche aiuti destinati a tutte le imprese (misure Covid, Fondo di garanzia PMI, garanzie SACE, sgravi contributivi, bandi di ricerca). Per non confonderli con la politica per il cinema, ogni misura è classificata così:"),
    ul(["per il cinema, se il soggetto concedente prevalente è il Ministero della Cultura, oppure se titolo, base giuridica, obiettivo o soggetto concedente fanno riferimento a cinema, audiovisivo, film o alla legge 220/2016;",
      "generale, in tutti gli altri casi."]),
    P(`Risultato: ${fInt(nSpec)} aiuti delle misure per il cinema su ${fInt(AIUTI.length)}, pari ${alPct(elSpec / elAll)} dell’elemento di aiuto. La classificazione è automatica e può sbagliare su singole misure. L’esito, misura per misura e con il motivo, è nel file `, link("classificazione_misure.csv", "classificazione_misure.csv"), "."),

    H("Dati personali"),
    P("Il RNA pubblica i dati sugli aiuti per obbligo di trasparenza (art. 52 della legge 234/2012). Questa dashboard li riusa per finalità di informazione e ricerca, limitandoli a quanto serve:"),
    ul(["le persone fisiche che ricevono aiuti come ditte individuali o professionisti non sono identificabili: codice fiscale e nome sono sostituiti da un codice (PF-00001…), che vale solo dentro questa dashboard e può cambiare da un aggiornamento all’altro. Il loro nome è tolto anche dai titoli e dalle descrizioni dei loro progetti;",
      "i codici fiscali di persone fisiche scritti nei testi liberi sono omessi;",
      "restano, come li pubblica il RNA, i nomi e i codici fiscali delle imprese costituite come società o altri enti;",
      "la pagina non usa cookie né strumenti di statistica e non carica risorse da altri siti."]),

    H("Avvertenze"),
    ul(["La presenza di un’impresa in questi dati indica solo che le è stato concesso un aiuto. Non indica alcuna irregolarità, né un giudizio sull’impresa o sull’opera.",
      `Sono inclusi solo gli aiuti concessi dal ${fDate(RAW.period.from)}. Negli anni precedenti la copertura del registro per il settore è bassa: le misure del Ministero della Cultura, che oggi valgono gran parte degli importi, vi compaiono solo da fine luglio 2021.${RAW.period.excluded ? ` Restano esclusi ${fInt(RAW.period.excluded)} aiuti precedenti, per ${fShort(RAW.period.excluded_el)} di elemento di aiuto.` : " Per questo si scaricano solo i file mensili da gennaio 2022: nessun file precedente contiene aiuti concessi dal 2022."}`,
      "Il settore di attività è dichiarato da chi registra l’aiuto e può essere impreciso: possono mancare imprese del cinema registrate con un altro settore, ed essere presenti imprese che fanno anche altro.",
      "La regione è la sede del beneficiario registrata nel RNA, non il luogo in cui è stato realizzato il progetto.",
      "I beneficiari sono contati per codice fiscale: le società di uno stesso gruppo restano distinte.",
      "I nomi dei soggetti concedenti sono riportati come registrati; sono state unificate solo le varianti di maiuscole e spazi."]),

    H("Licenze"),
    ul([["Dati RNA: ", link("CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/deed.it"), ", Ministero delle Imprese e del Made in Italy. I dati elaborati di questa dashboard sono rilasciati con la stessa licenza: chi li riusa deve citare sia il RNA sia questa elaborazione."],
      ["Confini regionali: ", link("openpolis/geojson-italy", "https://github.com/openpolis/geojson-italy"), ", CC BY 4.0, semplificati per la mappa."],
      ["Codice della dashboard: licenza MIT", ...(REPOSITORY ? [", su ", link("GitHub", REPOSITORY), ", insieme al metodo completo e agli script che scaricano ed elaborano i dati"] : []), "."]]),

    H("Segnalazioni e rettifiche"),
    P("Chi trova un errore, o ritiene che un dato che lo riguarda sia sbagliato o trattato in modo non corretto, può chiederne la correzione o la rimozione",
      ...(contact ? [": ", contact, "."] : ["."]),
      " Gli errori nei dati di origine vanno segnalati anche all’amministrazione che ha concesso l’aiuto, che è responsabile della registrazione."),
  );
}

/* ══ Avvio delle viste ═════════════════════════════════════ */
// a ogni cambio di filtro le tabelle tornano alla prima pagina
export function resetPages() { benPage = 0; aidPage = 0; }
export function initViews() {
  let t; $("aid-q").addEventListener("input", e => { clearTimeout(t); t = setTimeout(() => { S.aidQ = e.target.value.trim().toLowerCase(); aidPage = 0; drawAiuti(); }, 200); });
  $("conc-search").addEventListener("input", drawConcList);
  $("export").addEventListener("click", exportCsv);
}
export const VIEW_DRAW = { panoramica: drawPanoramica, concedenti: drawConcedenti, beneficiari: drawBeneficiari, aiuti: drawAiuti, metodo: drawMetodo };
