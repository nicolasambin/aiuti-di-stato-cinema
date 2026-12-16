/* Pannello laterale con la scheda di un aiuto o di un beneficiario. Le schede si impilano:
   «Indietro» torna alla precedente. */
import { $, block, cfLabel, el, fAxis, fDate, fEur2, fInt, fShort, NOMINALE_NOTE, safeLink, STRUM_NOTE, strumParts, sum, two } from "./util.js";
import { AIUTI } from "./data.js";
import { aggBy, app, S } from "./state.js";
import { byYear, columns, hbars, SER_EL, yearTipRows } from "./charts.js";

const drawer = $("drawer"), backdrop = $("backdrop");
let drawerStack = [];
function openDrawer(fn, push = true) { if (push) drawerStack.push(fn); drawer.hidden = backdrop.hidden = false; $("dr-body").scrollTop = 0; fn(); $("dr-close").focus(); }
function closeDrawer() { drawer.hidden = backdrop.hidden = true; drawerStack = []; }
$("dr-close").addEventListener("click", closeDrawer); backdrop.addEventListener("click", closeDrawer);
addEventListener("keydown", e => { if (e.key === "Escape" && !drawer.hidden) closeDrawer(); });
function drawerHead(kicker, title) {
  const h = $("dr-head"); h.replaceChildren();
  if (drawerStack.length > 1) { const b = el("button", "back", "← Indietro"); b.addEventListener("click", () => { drawerStack.pop(); openDrawer(drawerStack[drawerStack.length - 1], false); }); h.append(b); }
  h.append(el("div", "eyebrow", kicker), el("h2", null, title));
}
function facts(parent, pairs) {
  const dl = el("dl", "facts");
  pairs.forEach(([k, v]) => { if (v == null || v === "") return; dl.append(el("dt", null, k)); const dd = el("dd"); if (v instanceof Node) dd.append(v); else dd.textContent = v; dl.append(dd); });
  parent.append(dl);
}
export function openAid(a) {
  openDrawer(() => {
    drawerHead(`Aiuto · ${fDate(a.data)}`, a.titolo || a.misura);
    const body = $("dr-body"); body.replaceChildren();
    const big = el("div", "big-amount");
    [["Elemento di aiuto", fEur2(a.elemento)], ["Importo nominale", fEur2(a.nominale)]].forEach(([k, v]) => { const d = el("div"); d.append(el("div", "eyebrow", k), el("div", "v", v)); big.append(d); });
    body.append(big);
    // cosa rappresenta l'importo, secondo lo strumento; poi cosa è l'importo nominale
    const notes = strumParts(a.strumento).map(s => STRUM_NOTE[s]).filter(Boolean);
    [...notes, NOMINALE_NOTE].forEach(t => body.append(el("p", "amount-note", t)));
    if (a.descrizione) body.append(el("p", "desc", a.descrizione));
    const benLink = el("a", null, a.ben); benLink.href = "#"; benLink.addEventListener("click", e => { e.preventDefault(); openBen(a.benKey); });
    facts(body, [
      ["Beneficiario", benLink], ["Codice fiscale", cfLabel(a.cf)], ["Tipo · regione", `${a.tipo} · ${a.regione}`],
      ["Soggetto concedente", a.conc], ["Misura", a.misura], ["Classificazione", a.spec ? "Misura specifica per il cinema" : "Misura generale"],
      ["Codice CE", a.codCe], ["CAR", a.car], ["Base giuridica", a.baseGiur], ["Tipo di misura", a.tipoMisura],
      ["Procedimento", a.proc], ["Obiettivo", a.obiettivo], ["Strumento", a.strumento || "non indicato"],
      ["COR", a.cor], ["CUP", a.cup], ["Settore", a.multi ? "Multisettore (J.59.1 tra più codici)" : "J.59.1"],
      ["Trasparenza", safeLink(a.linkTrasp)], ["Atto di concessione", safeLink(a.linkAtto)], ["Testo della misura", safeLink(a.linkMisura)],
    ]);
  });
}
export function openBen(key) {
  openDrawer(() => {
    const list = AIUTI.filter(a => a.benKey === key && (S.scope === "all" || a.spec)).sort((a, b) => b.data.localeCompare(a.data));
    const first = list[0] || AIUTI.find(a => a.benKey === key);
    drawerHead("Beneficiario", first.ben);
    const body = $("dr-body"); body.replaceChildren();
    const tot = sum(list, a => a.elemento);
    const big = el("div", "big-amount");
    [["Elemento di aiuto", fShort(tot)], ["Aiuti", fInt(list.length)]].forEach(([k, v]) => { const d = el("div"); d.append(el("div", "eyebrow", k), el("div", "v", v)); big.append(d); });
    body.append(big);
    facts(body, [["Codice fiscale", cfLabel(first.cf)], ["Tipo", first.tipo], ["Regione", first.regione]]);
    if (S.scope === "spec") body.append(el("p", "desc", "Sono mostrate solo le misure per il cinema. Passa a «Tutte le misure» per vedere anche quelle generali."));
    const b1 = block(body, "Elemento di aiuto per anno"), ch = el("div", "chart"); b1.append(ch);
    columns(ch, byYear(list), SER_EL(), { height: 180, fmtAxis: fAxis, fmtLabel: fShort, title: r => r.key, tipRows: r => yearTipRows(r, true) });
    const b2 = block(body, "Da chi"), hb = el("div", "hbars"); b2.append(hb);
    hbars(hb, aggBy(list, a => a.conc).sort((a, b) => b.el - a.el).slice(0, 5), tot, { noBen: true });
    const b3 = block(body, `Aiuti concessi (${fInt(list.length)})`), al = el("div", "aid-list"); b3.append(al);
    list.slice(0, 200).forEach(a => {
      const r = el("div", "row"); r.append(el("span", "d", fDate(a.data)), two(a.titolo || a.misura, a.conc), el("span", "a", fShort(a.elemento)));
      r.addEventListener("click", () => openAid(a)); al.append(r);
    });
    if (list.length > 200) b3.append(el("p", "sub", "Mostrati i 200 più recenti. «Tutti i suoi aiuti» apre l’elenco completo."));
    const label = first.cf ? `${first.ben} — ${first.cf}` : first.ben;
    const acts = el("div", "actions");
    const all = el("button", "btn primary", "Tutti i suoi aiuti →"); all.addEventListener("click", () => { S.ben = label; closeDrawer(); app.render(); app.go("aiuti"); });
    const pan = el("button", "btn", "Panoramica di questo beneficiario →"); pan.addEventListener("click", () => { S.ben = label; closeDrawer(); app.render(); app.go("panoramica"); });
    acts.append(all, pan); body.append(acts);
  });
}
