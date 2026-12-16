#!/usr/bin/env -S uv run
"""
Legge output/cinema_aiuti.csv (una riga per aiuto, prodotto da rna_cinema.py) e genera il sito
della dashboard in site/: la pagina (copiata da web/) e i dati (data.json).
Per vederlo:  make mostra  ->  http://localhost:8000

Ogni misura (CAR) è classificata come "specifica" per il cinema/audiovisivo o
"generale" (Covid, garanzie, sgravi, R&S...): vedi classify_measure().
L'esito, misura per misura, è scritto in output/classificazione_misure.csv per il
controllo. Per correggere una misura, aggiungila a misure_classificazione_manuale.csv
(colonne: car;classe;nota, con classe = specifica | generale).

Le persone fisiche (ditte individuali, professionisti) non sono identificabili nella
dashboard: codice fiscale e nome sono sostituiti da un codice anonimo (PF-00001...) e il
loro nome è tolto anche da titoli e descrizioni dei progetti.

Uso:
    uv run build_dashboard.py                  # aiuti dal 2022-01-01
    uv run build_dashboard.py --dal 2024-01-01 # un periodo più breve
    uv run build_dashboard.py --min-nominale 0 # senza soglia sull'importo
"""
import argparse
import csv
import json
import math
import re
import shutil
import sys
import urllib.request
from collections import Counter
from datetime import date
from pathlib import Path

# ── Percorsi ──────────────────────────────────────────────────────────────────
ROOT = Path(__file__).resolve().parent
OUT_DIR = ROOT / "output"
AIUTI_CSV = OUT_DIR / "cinema_aiuti.csv"           # prodotto da rna_cinema.py
WEB = ROOT / "web"                                # la pagina: HTML, CSS e JS, senza dati
SITE = ROOT / "site"                              # sito generato, pronto da pubblicare
REVIEW = OUT_DIR / "classificazione_misure.csv"   # esito della classificazione, per il controllo
OVERRIDES = ROOT / "misure_classificazione_manuale.csv"
GEO = ROOT / "data" / "geo" / "limits_IT_regions.geojson"
GEO_URL = ("https://raw.githubusercontent.com/openpolis/geojson-italy/master/"
           "geojson/limits_IT_regions.geojson")   # openpolis/geojson-italy, CC BY 4.0

# ── Scelte di merito (documentate nel tab «Metodo e fonti» e nei README) ────────
# Periodo analizzato di default: prima del 2022 la copertura del registro per il
# settore è bassa (le misure del Ministero della Cultura compaiono da fine luglio 2021).
DATE_FROM = "2022-01-01"

# Soglia sull'importo nominale: sotto 1.000 € ci sono valori di comodo (0, 0,01 €) e
# agevolazioni automatiche minuscole che gonfiano i conteggi senza pesare sugli importi.
MIN_NOMINALE = 1000.0

# Una misura è specifica per il cinema se il concedente prevalente è il Ministero della
# Cultura, oppure se titolo, base giuridica, obiettivo o concedente contengono queste parole
SPECIFIC_GRANTOR = "ministero della cultura"
SPECIFIC_RX = re.compile(
    r"cinem|audiovis|\bfilm|opere\s+(cinematograf|audiovis)|disciplina del cinema"
    r"|l(egge|\.)\s*n?\.?\s*220", re.I)

DESC_MAX = 400  # caratteri di descrizione del progetto conservati

# Codice fiscale di persona fisica: 16 caratteri (le società hanno 11 cifre)
CF_PATTERN = r"[A-Z]{6}[0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]"
PERSON_CF_RE = re.compile(rf"^{CF_PATTERN}$", re.I)       # il campo è un codice fiscale
CF_IN_TEXT_RE = re.compile(rf"\b{CF_PATTERN}\b", re.I)    # un codice fiscale dentro un testo

ITALIAN_REGIONS = {
    "Abruzzo", "Basilicata", "Calabria", "Campania", "Emilia-Romagna", "Friuli-Venezia Giulia",
    "Lazio", "Liguria", "Lombardia", "Marche", "Molise", "Piemonte", "Puglia", "Sardegna",
    "Sicilia", "Toscana", "Umbria", "Valle d'Aosta/Vallée d'Aoste", "Veneto",
    "Provincia Autonoma di Bolzano/Bozen", "Provincia Autonoma di Trento",
}

# Strumento: il registro ha 6 categorie ufficiali; queste sono le etichette brevi
CATEGORIA_RE = re.compile(r"\(Categoria:\s*(.+)\)\s*$", re.S)
STRUMENTO_LABEL = {
    "agevolazione fiscale o esenzione fiscale": "Agevolazione o esenzione fiscale",
    "sovvenzione/contributo in conto interessi": "Sovvenzione o contributo in conto interessi",
    "prestito/anticipo rimborsabile": "Prestito o anticipo rimborsabile",
    "misura per il finanziamento del rischio": "Finanziamento del rischio",
}

# ── Formato di data.json (descritto in README_TECNICO.md) ─────────────────────
# Va aumentato a ogni cambio incompatibile, insieme a SCHEMA in web/js/data.js.
SCHEMA_VERSION = 2
AIUTO_COLS = ["cor", "data", "misura", "conc", "ben", "proc", "obiettivo", "strumento",
              "nominale", "elemento", "titolo", "descrizione", "cup",
              "link_trasp", "link_atto", "multi", "spec"]
MISURA_COLS = ["car", "titolo", "codice_ce", "base_giuridica", "tipo", "link"]
BENEFICIARIO_COLS = ["nome", "cf", "tipo", "regione"]


# ── Normalizzazione dei campi ─────────────────────────────────────────────────
def norm_space(s):
    return re.sub(r"\s+", " ", s or "").strip()


def amount(row, field):
    """Importo in euro da una riga del CSV (vuoto = 0)."""
    return float(row[field] or 0)


def safe_link(url):
    """Tiene solo i link http(s): niente javascript: o altri schemi nella pagina."""
    url = norm_space(url)
    return url if url.lower().startswith(("http://", "https://")) else ""


def norm_region(s):
    """Una regione italiana resta com'è; più regioni -> 'Più regioni'; il resto -> 'Estero'."""
    parts = [p.strip() for p in (s or "").split(",") if p.strip()]
    if not parts:
        return "Non indicata"
    if len(parts) == 1:
        return parts[0] if parts[0] in ITALIAN_REGIONS else "Estero"
    return "Più regioni" if all(p in ITALIAN_REGIONS for p in parts) else "Estero"


def sorted_parts(s):
    """'Esenzione | De Minimis' e 'De Minimis | Esenzione' diventano lo stesso valore."""
    return " | ".join(sorted(p for p in (s or "").split(" | ") if p))


def strumento_categoria(s):
    """Il campo è testo libero con la categoria ufficiale tra parentesi
    ('contributo a fondo perduto (Categoria: Sovvenzione/...)'): si tiene solo la categoria."""
    cats = set()
    for p in (s or "").split(" | "):
        p = norm_space(p)
        if not p:
            continue
        m = CATEGORIA_RE.search(p)
        c = norm_space(m.group(1)) if m else p
        if c.lower().startswith("garanzia"):
            c = "Garanzia"
        cats.add(STRUMENTO_LABEL.get(c.lower(), c))
    return " | ".join(sorted(cats))


def canonical_names(rows, field):
    """Unifica varianti che differiscono solo per maiuscole/spazi (es. 'inps' / 'INPS'),
    scegliendo la grafia più frequente. Restituisce {forma casefold: grafia scelta}."""
    variants = {}
    for r in rows:
        v = norm_space(r[field])
        variants.setdefault(v.casefold(), Counter())[v] += 1
    # a parità di frequenza, preferisce una grafia non tutta minuscola ('INPS' su 'inps')
    names = {k: max(c, key=lambda v: (v != v.lower(), c[v])) for k, c in variants.items()}
    if "" in names:
        names[""] = "Non indicato"
    return names


# ── Dati personali ────────────────────────────────────────────────────────────
def scrub_cf(text):
    """Toglie i codici fiscali di persone fisiche scritti nei testi liberi."""
    return CF_IN_TEXT_RE.sub("[codice fiscale omesso]", text)


class Pseudonyms:
    """Sostituisce i codici fiscali di persone fisiche con PF-00001, PF-00002...
    in ordine di prima comparsa: stabile dentro una build, non reversibile.
    I codici delle società (11 cifre) restano come sono."""

    def __init__(self):
        self.map = {}

    def __call__(self, cf):
        cf = (cf or "").strip().upper()
        if not PERSON_CF_RE.match(cf):
            return cf
        if cf not in self.map:
            self.map[cf] = f"PF-{len(self.map) + 1:05d}"
        return self.map[cf]


def is_person(cf):
    """cf è il codice già pseudonimizzato: PF-… per le persone fisiche."""
    return cf.startswith("PF-")


def beneficiary_name(name, cf):
    """Il nome da pubblicare. Per le persone fisiche (ditte individuali, professionisti)
    il nome registrato contiene di solito nome e cognome del titolare ('CINEMA X DI
    MARIO ROSSI'), quindi è sostituito per intero da 'Persona fisica (PF-…)'.
    Per le imprese resta il nome registrato, senza eventuali codici fiscali."""
    if is_person(cf):
        return f"Persona fisica ({cf})"
    name = norm_space(name)
    return "Persona fisica" if PERSON_CF_RE.match(name) else scrub_cf(name)


def person_names(name):
    """Le forme in cui il nome di una ditta individuale può comparire in un testo:
    il nome registrato e, se c'è, la parte dopo l'ultimo ' DI ' (il titolare)."""
    name = norm_space(name)
    forms = {name}
    if " DI " in name.upper():
        forms.add(name[name.upper().rindex(" DI ") + 4:].strip())
    return [f for f in forms if len(f) >= 5 and not PERSON_CF_RE.match(f)]


def scrub_names(text, names):
    """Toglie da un testo i nomi indicati (senza distinguere maiuscole e minuscole)."""
    for n in sorted(names, key=len, reverse=True):
        text = re.sub(re.escape(n), "[nome omesso]", text, flags=re.I)
    return text


# ── Lettura e filtri ──────────────────────────────────────────────────────────
def load_rows():
    rows = {}
    if AIUTI_CSV.exists():
        with open(AIUTI_CSV, newline="", encoding="utf-8") as f:
            for r in csv.DictReader(f):
                rows[r["cor"]] = r  # COR unico; in caso di ripetizione vale l'ultima riga
    return list(rows.values())


def select_rows(all_rows, date_from, min_nominale):
    """Restituisce (aiuti tenuti, esclusi perché precedenti, esclusi per la soglia)."""
    in_period = [r for r in all_rows if r["data_concessione"] >= date_from]
    before = [r for r in all_rows if r["data_concessione"] < date_from]
    kept = [r for r in in_period if amount(r, "importo_nominale") >= min_nominale]
    small = [r for r in in_period if amount(r, "importo_nominale") < min_nominale]
    return kept, before, small


# ── Classificazione delle misure ──────────────────────────────────────────────
def load_overrides():
    """Correzioni manuali: {car: 'specifica' | 'generale'}."""
    if not OVERRIDES.exists():
        return {}
    out = {}
    with open(OVERRIDES, newline="", encoding="utf-8") as f:
        for n, r in enumerate(csv.DictReader(f, delimiter=";"), 2):
            car, classe = (r.get("car") or "").strip(), (r.get("classe") or "").strip().lower()
            if not car:
                continue
            if classe not in ("specifica", "generale"):
                print(f"{OVERRIDES.name}, riga {n}: classe '{classe}' non valida "
                      "(usa specifica o generale), ignorata", file=sys.stderr)
                continue
            out[car] = classe
    return out


def classify_measure(texts, grantor, override=None):
    """(classe, motivo) di una misura, dati i suoi testi (titoli, basi giuridiche,
    obiettivi) e il soggetto concedente prevalente."""
    if override:
        return override, "correzione manuale"
    if SPECIFIC_GRANTOR in grantor.lower():
        return "specifica", "concedente: Ministero della Cultura"
    m = SPECIFIC_RX.search(" ".join([*texts, grantor]))
    if m:
        return "specifica", f"parola chiave: {m.group(0).lower()}"
    return "generale", "nessun riferimento a cinema/audiovisivo"


def classify_measures(rows, conc_name):
    """Una voce per misura (CAR): {classe, motivo, concedente, titolo, n, elemento}."""
    by_car = {}
    for r in rows:
        by_car.setdefault(r["car"], []).append(r)
    overrides, result = load_overrides(), {}
    for car, rs in by_car.items():
        grantor = Counter(conc_name[norm_space(r["soggetto_concedente"]).casefold()]
                          for r in rs).most_common(1)[0][0]
        texts = {r[f] for r in rs for f in ("titolo_misura", "base_giuridica", "obiettivo")}
        classe, motivo = classify_measure(sorted(texts), grantor, overrides.get(car))
        result[car] = {"classe": classe, "motivo": motivo, "concedente": grantor,
                       "titolo": norm_space(rs[0]["titolo_misura"]), "n": len(rs),
                       "elemento": sum(amount(r, "elemento_di_aiuto") for r in rs)}
    return result


def write_review(measures):
    """output/classificazione_misure.csv: una riga per misura, dalla più grande."""
    with open(REVIEW, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(["car", "classe", "motivo", "titolo_misura", "concedente_prevalente", "n_aiuti", "elemento_di_aiuto"])
        for car, m in sorted(measures.items(), key=lambda kv: -kv[1]["elemento"]):
            w.writerow([car, m["classe"], m["motivo"], m["titolo"], m["concedente"], m["n"],
                        f"{m['elemento']:.2f}".replace(".", ",")])


# ── Mappa ─────────────────────────────────────────────────────────────────────
def simplify(points, tol):
    """Douglas-Peucker iterativo su una lista di (x, y)."""
    if len(points) < 3:
        return points
    keep, stack = [False] * len(points), [(0, len(points) - 1)]
    keep[0] = keep[-1] = True
    while stack:
        a, b = stack.pop()
        (ax, ay), (bx, by) = points[a], points[b]
        dx, dy, best, idx = bx - ax, by - ay, -1.0, -1
        norm = (dx * dx + dy * dy) ** .5 or 1e-12
        for i in range(a + 1, b):
            px, py = points[i]
            d = abs(dy * px - dx * py + bx * ay - by * ax) / norm
            if d > best:
                best, idx = d, i
        if best > tol:
            keep[idx] = True
            stack += [(a, idx), (idx, b)]
    return [p for p, k in zip(points, keep) if k]


def fetch_geo():
    """Scarica i confini regionali (2,7 MB) se mancano. Senza rete la mappa viene omessa."""
    if GEO.exists():
        return True
    GEO.parent.mkdir(parents=True, exist_ok=True)
    tmp = GEO.with_suffix(".part")
    try:
        print(f"scarico i confini regionali da {GEO_URL}...")
        with urllib.request.urlopen(GEO_URL, timeout=60) as r, open(tmp, "wb") as f:
            f.write(r.read())
        json.loads(tmp.read_text(encoding="utf-8"))   # deve essere JSON valido
        tmp.rename(GEO)
        return True
    except Exception as e:  # noqa: BLE001
        tmp.unlink(missing_ok=True)
        print(f"  confini non disponibili ({e}): la dashboard sarà senza mappa", file=sys.stderr)
        return False


def build_map(width=420, tol=0.6):
    """Confini regionali -> percorsi SVG semplificati (proiezione equirettangolare a 42° N).
    Restituisce {viewBox, regions: [{name, d}]} oppure None se il file non c'è."""
    if not fetch_geo():
        return None
    feats = json.loads(GEO.read_text(encoding="utf-8"))["features"]
    k = math.cos(math.radians(42))
    polys = []
    for f in feats:
        g = f["geometry"]
        rings = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        polys.append((f["properties"]["reg_name"], [[(lon * k, -lat) for lon, lat in poly[0]] for poly in rings]))
    xs = [x for _, rs in polys for r in rs for x, _ in r]
    ys = [y for _, rs in polys for r in rs for _, y in r]
    x0, y0, sc = min(xs), min(ys), width / (max(xs) - min(xs))
    height = (max(ys) - y0) * sc
    out = []
    for name, rings in polys:
        parts = []
        for r in rings:
            pts = [((x - x0) * sc, (y - y0) * sc) for x, y in r]
            area = abs(sum(pts[i][0] * pts[i - 1][1] - pts[i - 1][0] * pts[i][1] for i in range(len(pts)))) / 2
            if area < 4:          # isolette minuscole: invisibili a questa scala
                continue
            mid = len(pts) // 2   # anello chiuso: semplifica le due metà separatamente
            pts = simplify(pts[:mid + 1], tol) + simplify(pts[mid:], tol)[1:]
            if len(pts) >= 3:
                parts.append("M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in pts) + "Z")
        out.append({"name": name, "d": "".join(parts)})
    return {"viewBox": f"0 0 {width} {height:.0f}", "regions": out}


# ── data.json ─────────────────────────────────────────────────────────────────
class Index:
    """Elenco di valori distinti: ogni valore ripetuto è scritto una volta sola e le
    righe ne portano la posizione. index(valore) -> posizione."""

    def __init__(self):
        self.items, self.pos = [], {}

    def __call__(self, value):
        key = json.dumps(value, ensure_ascii=False)
        if key not in self.pos:
            self.pos[key] = len(self.items)
            self.items.append(value)
        return self.pos[key]


def build_data(rows, measures, conc_name, pseudo):
    """Gli aiuti in forma compatta: liste nell'ordine di AIUTO_COLS, con misure,
    concedenti, beneficiari ed etichette sostituiti dalla loro posizione in un elenco."""
    misure, concedenti, benef, labels = Index(), Index(), Index(), Index()
    out = []
    for r in sorted(rows, key=lambda r: (r["data_concessione"], r["cor"])):
        cf = pseudo(r["codice_fiscale_beneficiario"])
        hide = person_names(r["beneficiario"]) if is_person(cf) else []
        titolo = scrub_names(scrub_cf(norm_space(r["titolo_progetto"])), hide)
        desc = scrub_names(scrub_cf(norm_space(r["descrizione_progetto"])), hide)
        if len(desc) > DESC_MAX:
            desc = desc[:DESC_MAX].rsplit(" ", 1)[0] + "…"
        misura = [r["car"], norm_space(r["titolo_misura"]), r["codice_misura_ce"],      # MISURA_COLS
                  norm_space(r["base_giuridica"]), r["tipo_misura"], safe_link(r["link_testo_misura"])]
        beneficiario = [beneficiary_name(r["beneficiario"], cf), cf,                     # BENEFICIARIO_COLS
                        r["tipo_beneficiario"], norm_region(r["regione_beneficiario"])]
        row = {
            "cor": r["cor"], "data": r["data_concessione"],
            "misura": misure(misura),
            "conc": concedenti(conc_name[norm_space(r["soggetto_concedente"]).casefold()]),
            "ben": benef(beneficiario),
            "proc": labels(sorted_parts(r["procedimento"])),
            "obiettivo": labels(sorted_parts(r["obiettivo"])),
            "strumento": labels(strumento_categoria(r["strumento"])),
            "nominale": round(amount(r, "importo_nominale"), 2),
            "elemento": round(amount(r, "elemento_di_aiuto"), 2),
            "titolo": titolo, "descrizione": desc, "cup": r["cup"],
            "link_trasp": safe_link(r["link_trasparenza"]), "link_atto": safe_link(r["link_atto_concessione"]),
            "multi": int(r["settore_multiplo"]),
            "spec": 1 if measures[r["car"]]["classe"] == "specifica" else 0,
        }
        out.append([row[c] for c in AIUTO_COLS])
    return {
        "schema": SCHEMA_VERSION,
        "cols": AIUTO_COLS, "misureCols": MISURA_COLS, "beneficiariCols": BENEFICIARIO_COLS,
        "misure": misure.items, "concedenti": concedenti.items,
        "beneficiari": benef.items, "labels": labels.items, "rows": out,
    }


def check_config():
    """Avvisa se in web/js/config.js mancano autore e contatto per le segnalazioni:
    vanno compilati prima di pubblicare la dashboard."""
    text = (WEB / "js" / "config.js").read_text(encoding="utf-8")
    for name in ("AUTORE", "SEGNALAZIONI"):
        if re.search(rf'^export const {name} = ""', text, re.M):
            print(f"AVVISO: {name} è vuoto in web/js/config.js: compilalo prima di pubblicare", file=sys.stderr)


def write_site(data):
    """site/data.json (scritto per intero e poi rinominato), i file della pagina da web/ e
    il file di classificazione delle misure, che la pagina cita (non contiene dati personali)."""
    SITE.mkdir(exist_ok=True)
    target = SITE / "data.json"
    tmp = target.with_suffix(".part")
    tmp.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    tmp.replace(target)
    shutil.copytree(WEB, SITE, dirs_exist_ok=True)
    shutil.copyfile(REVIEW, SITE / REVIEW.name)
    return target


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dal", default=DATE_FROM, metavar="AAAA-MM-GG",
                    help=f"includi solo gli aiuti concessi da questa data (default {DATE_FROM})")
    ap.add_argument("--min-nominale", type=float, default=MIN_NOMINALE, metavar="EURO",
                    help=f"escludi gli aiuti con importo nominale inferiore (default {MIN_NOMINALE:.0f})")
    a = ap.parse_args()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", a.dal):
        ap.error("--dal vuole una data nel formato AAAA-MM-GG")

    all_rows = load_rows()
    if not all_rows:
        sys.exit(f"manca {AIUTI_CSV.relative_to(ROOT)}: esegui prima rna_cinema.py --all")
    rows, before, small = select_rows(all_rows, a.dal, a.min_nominale)
    print(f"periodo dal {a.dal}: {len(rows) + len(small)} aiuti, {len(before)} esclusi perché precedenti")
    print(f"soglia nominale {a.min_nominale:.0f} €: {len(small)} aiuti esclusi, {len(rows)} restano")

    conc_name = canonical_names(rows, "soggetto_concedente")
    measures = classify_measures(rows, conc_name)
    write_review(measures)
    pseudo = Pseudonyms()
    data = build_data(rows, measures, conc_name, pseudo)

    def excluded(rs):
        return {"excluded": len(rs), "excluded_el": round(sum(amount(r, "elemento_di_aiuto") for r in rs), 2)}
    data.update({
        "map": build_map(),
        "period": {"from": a.dal, **excluded(before)},
        "minNominale": {"value": a.min_nominale, **excluded(small)},
        "files": sorted({r["file"] for r in all_rows}),
        "generato": date.today().isoformat(),
    })
    target = write_site(data)
    check_config()

    n_spec = sum(r[AIUTO_COLS.index("spec")] for r in data["rows"])
    print(f"classificazione: {n_spec} aiuti specifici, {len(rows) - n_spec} generali -> {REVIEW.relative_to(ROOT)}")
    print(f"persone fisiche pseudonimizzate (codice fiscale e nome): {len(pseudo.map)}")
    print(f"{len(rows)} aiuti, {len(data['beneficiari'])} beneficiari, {len(data['concedenti'])} concedenti "
          f"-> {SITE.name}/data.json ({target.stat().st_size / 1e6:.1f} MB) + pagina da {WEB.name}/")


if __name__ == "__main__":
    main()
