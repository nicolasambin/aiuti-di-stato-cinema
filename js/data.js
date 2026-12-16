/* Caricamento di data.json, generato da build_dashboard.py accanto alla pagina, e
   ricostruzione di un oggetto per aiuto. Il formato è descritto in README_TECNICO.md
   («Il formato di data.json»); SCHEMA deve coincidere con SCHEMA_VERSION nello script.
   La pagina va servita via http: aperta come file locale, il browser blocca la lettura. */
const SCHEMA = 2;

function fail(message) {
  const box = document.getElementById("loading");
  box.classList.add("error");
  box.textContent = message;
  throw new Error(message);
}

export const RAW = await fetch("data.json")
  .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
  .catch(e => fail(location.protocol === "file:"
    ? "Questa pagina va aperta tramite un server web, non come file locale: nella cartella del sito esegui «python3 -m http.server» e apri http://localhost:8000."
    : `Impossibile caricare i dati (data.json): ${e.message}.`));
if (RAW.schema !== SCHEMA)
  fail(`data.json è nel formato ${RAW.schema ?? "1"}, la pagina si aspetta il ${SCHEMA}: rigenera il sito con «python3 build_dashboard.py».`);
document.getElementById("loading").remove();

// le righe sono liste: la posizione di ogni campo si legge dai nomi delle colonne
const index = names => Object.fromEntries(names.map((c, i) => [c, i]));
const C = index(RAW.cols), M = index(RAW.misureCols), B = index(RAW.beneficiariCols), LABELS = RAW.labels;

export const AIUTI = RAW.rows.map(r => {
  const m = RAW.misure[r[C.misura]], b = RAW.beneficiari[r[C.ben]];
  const a = {
    cor: r[C.cor], data: r[C.data], anno: r[C.data].slice(0, 4),
    car: m[M.car], misura: m[M.titolo], codCe: m[M.codice_ce], baseGiur: m[M.base_giuridica], tipoMisura: m[M.tipo], linkMisura: m[M.link],
    conc: RAW.concedenti[r[C.conc]],
    ben: b[B.nome], cf: b[B.cf], tipo: b[B.tipo], regione: b[B.regione], benKey: b[B.cf] || b[B.nome],
    proc: LABELS[r[C.proc]], obiettivo: LABELS[r[C.obiettivo]], strumento: LABELS[r[C.strumento]],
    nominale: r[C.nominale], elemento: r[C.elemento],
    titolo: r[C.titolo], descrizione: r[C.descrizione], cup: r[C.cup],
    linkTrasp: r[C.link_trasp], linkAtto: r[C.link_atto], multi: r[C.multi] === 1, spec: r[C.spec] === 1,
  };
  a.hay = (a.titolo + " " + a.misura + " " + a.cor + " " + a.cup + " " + a.ben).toLowerCase();
  return a;
});
export const YEARS = [...new Set(AIUTI.map(a => a.anno))].sort();
