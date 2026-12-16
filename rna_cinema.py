#!/usr/bin/env -S uv run
"""
Scarica gli open data "Aiuti" del Registro Nazionale Aiuti
(https://www.incentivitalia.gov.it/open-data/aiuti), un file mensile alla volta,
ne estrae gli aiuti destinati alla cinematografia (settore NACE J.59.1) e li
accumula in un solo file:

  output/cinema_aiuti.csv   una riga per aiuto (COR): importi sommati sulle
                            componenti J.59.1, campi di componente e strumento
                            uniti con ' | '; la colonna "file" dice da quale
                            file mensile viene l'aiuto

Durante l'elaborazione i mesi completati sono scritti in output/cinema_aiuti.part.csv:
se l'esecuzione si interrompe, rilanciando lo stesso comando riparte da dove era
arrivata. A fine elaborazione il file parziale diventa output/cinema_aiuti.csv.

Uso:
    uv run rna_cinema.py --list                       # elenca i file disponibili
    uv run rna_cinema.py --all                        # i file da gennaio 2022 in poi
    uv run rna_cinema.py --all --dal 2024-01          # da un mese successivo
    uv run rna_cinema.py --files OpenData_Aiuti_2026_11.zip
    uv run rna_cinema.py --local data/zip/OpenData_Aiuti_2026_11.zip
"""
import argparse
import csv
import re
import ssl
import sys
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path
from xml.etree.ElementTree import iterparse

import truststore

BASE = "https://www.incentivitalia.gov.it"
LIST_URL = BASE + "/open-data/aiuti"
NS = "{http://www.rna.it/RNA_aiuto/schema}"

ROOT = Path(__file__).resolve().parent
ZIP_DIR = ROOT / "data" / "zip"
OUT_DIR = ROOT / "output"
OUT_FILE = OUT_DIR / "cinema_aiuti.csv"            # il risultato, letto da build_dashboard.py
PART_FILE = OUT_DIR / "cinema_aiuti.part.csv"      # mesi già elaborati di un'esecuzione in corso

# Primo mese scaricato di default. Un file mensile contiene aiuti concessi in quel mese o
# prima, quindi per analizzare gli aiuti dal 2022 bastano i file dal 2022.
DEFAULT_FROM = "2022-01"

# Nomi dei file pubblicati (anche come difesa: il nome finisce in un URL e in un percorso)
NAME_RE = re.compile(r"^OpenData_Aiuti_\w+\.zip$")

# Codice settore da cercare: J.59.1 (NACE 2.1) e sottocodici J.59.11..J.59.14 (NACE 2)
SECTOR_RE = re.compile(r"^J\.?59\.?1\d*$")

# Campi a livello di AIUTO: (nome colonna, tag XML)
AIUTO_FIELDS = [
    ("car", "CAR"),
    ("titolo_misura", "TITOLO_MISURA"),
    ("tipo_misura", "DES_TIPO_MISURA"),
    ("codice_misura_ce", "COD_CE_MISURA"),
    ("base_giuridica", "BASE_GIURIDICA_NAZIONALE"),
    ("soggetto_concedente", "SOGGETTO_CONCEDENTE"),
    ("cor", "COR"),
    ("titolo_progetto", "TITOLO_PROGETTO"),
    ("descrizione_progetto", "DESCRIZIONE_PROGETTO"),
    ("link_testo_misura", "LINK_TESTO_INTEGRALE_MISURA"),
    ("link_trasparenza", "LINK_TRASPARENZA_NAZIONALE"),
    ("link_atto_concessione", "LINK_ATTO_CONCESSIONE"),
    ("data_concessione", "DATA_CONCESSIONE"),
    ("cup", "CUP"),
    ("beneficiario", "DENOMINAZIONE_BENEFICIARIO"),
    ("codice_fiscale_beneficiario", "CODICE_FISCALE_BENEFICIARIO"),
    ("tipo_beneficiario", "DES_TIPO_BENEFICIARIO"),
    ("regione_beneficiario", "REGIONE_BENEFICIARIO"),
]
# Campi a livello di COMPONENTE_AIUTO
COMP_FIELDS = [
    ("id_componente", "ID_COMPONENTE_AIUTO"),
    ("procedimento", "DES_PROCEDIMENTO"),
    ("regolamento", "DES_REGOLAMENTO"),
    ("obiettivo", "DES_OBIETTIVO"),
    ("settore_attivita", "SETTORE_ATTIVITA"),
]
# Campi a livello di STRUMENTO_AIUTO
STRUM_FIELDS = [
    ("strumento", "DES_STRUMENTO"),
    ("importo_nominale", "IMPORTO_NOMINALE"),
    ("elemento_di_aiuto", "ELEMENTO_DI_AIUTO"),
]
# Colonne del file finale: una riga per aiuto (COR)
COLUMNS = (["file"] + [c for c, _ in AIUTO_FIELDS]
           + ["n_componenti", "n_strumenti", "importo_nominale", "elemento_di_aiuto"]
           + ["procedimento", "regolamento", "obiettivo", "settore_attivita",
              "settore_multiplo", "strumento"])
JOIN = " | "


# ── Download ──────────────────────────────────────────────────────────────────
# Certificati del sistema operativo (portachiavi di macOS, archivio di Windows, bundle di
# Linux) invece dell'elenco interno di Python: il Python installato da uv non riconosce la
# radice GlobalSign Root R46 usata da incentivitalia.gov.it.
TLS = truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)


def http_get(url, retries=3):
    req = urllib.request.Request(url, headers={"User-Agent": "rna-opendata-script"})
    for i in range(retries):
        try:
            return urllib.request.urlopen(req, timeout=120, context=TLS)
        except urllib.error.HTTPError as e:
            if e.code < 500 or i == retries - 1:   # 4xx: riprovare non serve
                raise
            print(f"  errore {e}, riprovo...", file=sys.stderr)
            time.sleep(5 * (i + 1))
        except Exception as e:  # noqa: BLE001  (rete, timeout)
            if i == retries - 1:
                raise
            print(f"  errore {e}, riprovo...", file=sys.stderr)
            time.sleep(5 * (i + 1))


def list_files():
    """Restituisce i nomi dei file .zip elencati in tutte le pagine della lista."""
    found, page = [], 0
    while True:
        html = http_get(f"{LIST_URL}?page={page}").read().decode("utf-8", "replace")
        names = re.findall(r"/open-data/aiuti/(OpenData_Aiuti_\w+\.zip)", html)
        new = [n for n in dict.fromkeys(names) if n not in found]
        if not new:
            break
        found.extend(new)
        page += 1
    return sorted(found)


def file_month(name):
    """'OpenData_Aiuti_2026_11.zip' (anche con suffisso, es. '_002') -> '2026-11'."""
    m = re.search(r"_(\d{4})_(\d{2})", name)
    return f"{m.group(1)}-{m.group(2)}" if m else ""


def download(name, fresh=False):
    """Scarica lo zip in data/zip/ (se non c'è già, o sempre con fresh=True)."""
    if not NAME_RE.match(name):
        raise ValueError(f"nome di file non valido: {name!r}")
    dest = ZIP_DIR / name
    if dest.exists() and not fresh:
        print(f"  {name} già presente")
        return dest
    ZIP_DIR.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".part")
    print(f"  scarico {name}...")
    with http_get(f"{LIST_URL}/{name}") as r, open(tmp, "wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)
    if not zipfile.is_zipfile(tmp):   # es. pagina di errore al posto dello zip
        tmp.unlink()
        raise RuntimeError(f"{name}: il server non ha restituito un file zip")
    tmp.replace(dest)
    return dest


# ── Lettura dell'XML ──────────────────────────────────────────────────────────
def text(el, tag):
    child = el.find(NS + tag)
    return (child.text or "").strip() if child is not None else ""


def is_cinema(settore):
    """(c'è un codice J.59.1?, il settore è un elenco di più codici?)"""
    codes = [c.strip() for c in re.sub(r"^\(NACE[^)]*\)", "", settore).split(",")]
    return any(SECTOR_RE.match(c) for c in codes), len(codes) > 1


class CleanStream:
    """Rimuove i caratteri di controllo non ammessi in XML 1.0 (es. 0x1A),
    presenti in alcuni file. Sicuro sui byte UTF-8: valori < 0x20 non compaiono
    mai dentro un carattere multibyte."""
    BAD = bytes(c for c in range(32) if c not in (9, 10, 13))

    def __init__(self, raw):
        self.raw = raw

    def read(self, n=-1):
        return self.raw.read(n).translate(None, self.BAD)


def parse_aiuti(stream, source):
    """Legge in streaming un XML di aiuti e restituisce una riga per strumento di
    ogni componente J.59.1, con i campi di aiuto e componente ripetuti."""
    root = None
    for event, el in iterparse(stream, events=("start", "end")):
        if root is None:
            root = el
        if event != "end" or el.tag != NS + "AIUTO":
            continue
        base = None
        for comp in el.iter(NS + "COMPONENTE_AIUTO"):
            match, multi = is_cinema(text(comp, "SETTORE_ATTIVITA"))
            if not match:
                continue
            if base is None:
                base = {"file": source, **{c: text(el, t) for c, t in AIUTO_FIELDS}}
            row = {**base, **{c: text(comp, t) for c, t in COMP_FIELDS},
                   "settore_multiplo": int(multi)}
            strumenti = list(comp.iter(NS + "STRUMENTO_AIUTO")) or [None]
            for s in strumenti:
                yield {**row, **{c: (text(s, t) if s is not None else "")
                                 for c, t in STRUM_FIELDS}}
        el.clear()   # libera memoria: i file sono da >1 GB...
        root.clear()  # ...e stacca dalla radice gli aiuti già letti


def aggregate(rows):
    """Righe per strumento -> una riga per aiuto (COR), nell'ordine di prima comparsa:
    importi sommati, campi di componente e strumento uniti (valori distinti, ' | ')."""
    groups = {}
    for r in rows:
        groups.setdefault(r["cor"], []).append(r)
    out = []
    for rs in groups.values():
        first = rs[0]
        agg = {c: first[c] for c in ["file"] + [c for c, _ in AIUTO_FIELDS]}
        agg["n_componenti"] = len({r["id_componente"] for r in rs})
        agg["n_strumenti"] = len(rs)
        for c in ("importo_nominale", "elemento_di_aiuto"):
            agg[c] = f"{sum(float(r[c] or 0) for r in rs):.2f}"
        for c in ("procedimento", "regolamento", "obiettivo", "settore_attivita", "strumento"):
            agg[c] = JOIN.join(dict.fromkeys(r[c] for r in rs if r[c]))
        agg["settore_multiplo"] = max(int(r["settore_multiplo"]) for r in rs)
        out.append(agg)
    return out


def process_zip(path):
    """Gli aiuti cinema di uno zip mensile, una riga per aiuto."""
    t0 = time.time()
    with zipfile.ZipFile(path) as z:
        xml_name = next(m for m in z.namelist() if m.lower().endswith(".xml"))
        with z.open(xml_name) as stream:
            rows = aggregate(parse_aiuti(CleanStream(stream), path.stem))
    print(f"  {len(rows)} aiuti cinema ({time.time() - t0:.0f}s)")
    return rows


# ── Accumulo in un solo file ──────────────────────────────────────────────────
def read_rows(path):
    """{file mensile: {cor: riga}} da un CSV di aiuti; vuoto se il file non c'è.
    Le righe di un file mensile sono contigue. Se lo stesso file compare in due blocchi
    (rielaborato dopo una ripresa), vale solo l'ultimo blocco."""
    out, prev = {}, None
    if path.exists():
        with open(path, newline="", encoding="utf-8") as f:
            for r in csv.DictReader(f):
                if r["file"] != prev:
                    prev = r["file"]
                    out[prev] = {}
                out[prev][r["cor"]] = r
    return out


def append_part(rows):
    """Aggiunge le righe di un mese al file parziale (con intestazione se è nuovo)."""
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    new = not PART_FILE.exists()
    with open(PART_FILE, "a", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=COLUMNS)
        if new:
            w.writeheader()
        w.writerows(rows)


def write_final(done):
    """Scrive output/cinema_aiuti.csv (prima .tmp, poi rinominato) e toglie il parziale."""
    tmp = OUT_FILE.with_suffix(".tmp")
    n = 0
    with open(tmp, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=COLUMNS)
        w.writeheader()
        for source in sorted(done):
            w.writerows(done[source].values())
            n += len(done[source])
    tmp.replace(OUT_FILE)
    PART_FILE.unlink(missing_ok=True)
    print(f"{n} aiuti da {len(done)} file mensili -> {OUT_FILE.relative_to(ROOT)}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--list", action="store_true", help="elenca i file disponibili")
    g.add_argument("--all", action="store_true", help="scarica ed elabora i file da --dal in poi")
    g.add_argument("--files", nargs="+", help="nomi dei file .zip da scaricare ed elaborare")
    g.add_argument("--local", nargs="+", type=Path, help="zip già scaricati da elaborare")
    ap.add_argument("--dal", default=DEFAULT_FROM, metavar="AAAA-MM",
                    help=f"con --all, primo mese da scaricare (default {DEFAULT_FROM})")
    ap.add_argument("--delete-zip", action="store_true", help="cancella lo zip dopo l'elaborazione")
    ap.add_argument("--force", action="store_true",
                    help="con --all, riparti da zero: rielabora tutti i file invece di aggiungere solo i nuovi")
    a = ap.parse_args()
    if not re.fullmatch(r"\d{4}-\d{2}", a.dal):
        ap.error("--dal vuole un mese nel formato AAAA-MM")

    if a.list:
        print("\n".join(list_files()))
        return

    # mesi già elaborati: quelli del file finale e quelli di un'esecuzione interrotta.
    # --files e --local rielaborano i file indicati e tengono gli altri mesi.
    done = {}
    if a.all and a.force:
        PART_FILE.unlink(missing_ok=True)
    else:
        done = read_rows(OUT_FILE)
        done.update(read_rows(PART_FILE))
    if a.all:   # con --all il risultato contiene solo i mesi da --dal in poi
        done = {k: v for k, v in done.items() if file_month(k) >= a.dal}

    latest = set()   # i file dell'ultimo mese, da scaricare ed elaborare sempre di nuovo
    if a.local:
        jobs = [(p.resolve(), None) for p in a.local]
    else:
        names = list_files() if a.all else a.files
        bad = [n for n in names if not NAME_RE.match(n)]
        if bad:
            ap.error("nomi non validi (attesi OpenData_Aiuti_AAAA_MM.zip): " + ", ".join(bad))
        if a.all:
            names = [n for n in names if file_month(n) >= a.dal]
            # il registro aggiorna ogni settimana il mese in corso (che può avere più file, _002…)
            last_month = max(map(file_month, names), default=None)
            latest = {n for n in names if file_month(n) == last_month}
            print(f"{len(names)} file mensili da {a.dal}; quelli di {last_month} vengono sempre aggiornati")
        jobs = [(None, n) for n in names]

    for i, (path, name) in enumerate(jobs, 1):
        stem = path.stem if path else Path(name).stem
        print(f"[{i}/{len(jobs)}] {stem}")
        if a.all and stem in done and name not in latest:
            print("  già elaborato, salto")
            if name and a.delete_zip:
                (ZIP_DIR / name).unlink(missing_ok=True)
            continue
        zpath = path or download(name, fresh=(name in latest))
        rows = process_zip(zpath)
        append_part(rows)   # salvato subito: un'interruzione non fa perdere il mese
        done[stem] = {r["cor"]: r for r in rows}
        if name and a.delete_zip:
            zpath.unlink(missing_ok=True)

    write_final(done)


if __name__ == "__main__":
    main()
