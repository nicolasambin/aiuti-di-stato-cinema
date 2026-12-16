/* Campo di ricerca con elenco (combobox ARIA), uguale per i tre filtri.
   cfg: { id, key (campo di S), placeholder, items: [{value, label, sub}], max, free (testo libero ammesso) } */
import { $, el, fInt } from "./util.js";
import { app, S } from "./state.js";
const COMBOS = [];   // funzioni che riallineano ogni campo allo stato
export function syncCombos() { COMBOS.forEach(sync => sync()); }
const fold = t => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function combo(cfg) {
  const root = $("c-" + cfg.id), listId = `c-${cfg.id}-list`;
  const input = el("input"); Object.assign(input, { id: "f-" + cfg.id, type: "text", placeholder: cfg.placeholder, autocomplete: "off", spellcheck: false });
  Object.entries({ role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": listId }).forEach(([k, v]) => input.setAttribute(k, v));
  const clear = el("button", "clear", "×"); Object.assign(clear, { type: "button", hidden: true }); clear.setAttribute("aria-label", "Rimuovi il filtro");
  const caret = el("span", "caret", "▾"), list = el("ul"); list.id = listId; list.setAttribute("role", "listbox"); list.hidden = true;
  root.append(input, caret, clear, list);
  const items = cfg.items.map(it => ({ ...it, hay: fold(it.label + " " + (it.sub || "")) }));
  const byValue = new Map(items.map(it => [it.value, it]));
  let shown = [], active = -1;
  const close = () => { list.hidden = true; active = -1; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
  const apply = v => { close(); S[cfg.key] = v; if (document.activeElement === input) input.blur(); app.render(); };
  function draw(useQuery) {
    const q = useQuery ? fold(input.value.trim()) : "";
    const all = q ? items.filter(it => it.hay.includes(q)) : items;
    shown = all.slice(0, cfg.max || 300);
    list.replaceChildren(...shown.map((it, i) => {
      const li = el("li", (i === active ? "on" : "") + (it.value === S[cfg.key] ? " sel" : "")); li.id = `${listId}-${i}`; li.setAttribute("role", "option");
      li.setAttribute("aria-selected", String(it.value === S[cfg.key]));
      li.append(el("span", "l", it.label)); if (it.sub) li.append(el("span", "s", it.sub));
      li.addEventListener("mousedown", e => { e.preventDefault(); apply(it.value); });
      return li;
    }));
    if (!all.length) list.append(el("li", "note", cfg.free ? "Nessun nome corrisponde. Premi Invio per cercare comunque questo testo." : "Nessun risultato"));
    else if (all.length > shown.length) list.append(el("li", "note", `Altri ${fInt(all.length - shown.length)} risultati: scrivi per restringere la ricerca`));
    list.hidden = false; input.setAttribute("aria-expanded", "true");
    if (active >= 0) { input.setAttribute("aria-activedescendant", `${listId}-${active}`); $(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" }); }
  }
  function sync() { const v = S[cfg.key]; input.value = v ? (byValue.get(v)?.label ?? v) : ""; clear.hidden = !v; caret.hidden = !!v; }
  input.addEventListener("focus", () => { input.select(); active = -1; draw(false); });
  input.addEventListener("click", () => { if (list.hidden) draw(false); });
  input.addEventListener("input", () => { active = input.value.trim() ? 0 : -1; draw(true); });
  input.addEventListener("blur", () => { close(); sync(); });
  input.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); if (list.hidden) { draw(false); return; }
      active = Math.max(0, Math.min(shown.length - 1, active + (e.key === "ArrowDown" ? 1 : -1))); draw(input.value !== (byValue.get(S[cfg.key])?.label ?? S[cfg.key]));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (!list.hidden && shown[active]) apply(shown[active].value);
      else if (cfg.free && input.value.trim()) apply(input.value.trim());
    } else if (e.key === "Escape") { close(); sync(); input.blur(); }
  });
  clear.addEventListener("click", () => apply(""));
  COMBOS.push(sync);
}
