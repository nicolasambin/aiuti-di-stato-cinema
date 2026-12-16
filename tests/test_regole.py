"""Test delle regole di merito: quali aiuti sono «cinema», come si classificano le misure,
come si normalizzano regioni e strumenti, come si proteggono i dati personali.

    python3 -m unittest discover -s tests -v

Usano solo la libreria standard e dati inventati: non servono i file scaricati.
"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import build_dashboard as bd  # noqa: E402
import rna_cinema as rc       # noqa: E402

# Codici fiscali inventati, con il carattere di controllo (l'ultimo) volutamente sbagliato:
# hanno la forma giusta per le regole, ma non possono essere il codice di nessuno.
CF_PERSONA = "RSSMRA80A01H501X"
CF_SOCIETA = "01234567890"


class Settore(unittest.TestCase):
    """Un aiuto è incluso se una componente ha settore NACE J.59.1 o un suo sottocodice."""

    def test_codici_inclusi(self):
        for s in ["J.59.1", "J.59.11", "J.59.14", "J5914", "(NACE Rev. 2) J.59.12"]:
            self.assertTrue(rc.is_cinema(s)[0], s)

    def test_codici_esclusi(self):
        for s in ["J.59.2", "J.59.20", "J.60.1", "R.90.01", ""]:
            self.assertFalse(rc.is_cinema(s)[0], s)

    def test_mese_del_file(self):
        self.assertEqual(rc.file_month("OpenData_Aiuti_2026_11.zip"), "2026-11")
        self.assertEqual(rc.file_month("OpenData_Aiuti_2019_01_002.zip"), "2019-01")
        self.assertEqual(rc.file_month("OpenData_Aiuti_2022_01"), "2022-01")

    def test_aggregazione_per_aiuto(self):
        base = {"file": "OpenData_Aiuti_2026_11", **{c: "" for c, _ in rc.AIUTO_FIELDS}, "cor": "1",
                "procedimento": "", "regolamento": "", "obiettivo": "", "settore_attivita": "J.59.11"}
        rows = [{**base, "id_componente": "a", "settore_multiplo": 0, "strumento": "credito", "importo_nominale": "100", "elemento_di_aiuto": "40"},
                {**base, "id_componente": "a", "settore_multiplo": 1, "strumento": "contributo", "importo_nominale": "50.5", "elemento_di_aiuto": ""},
                {**base, "cor": "2", "id_componente": "b", "settore_multiplo": 0, "strumento": "credito", "importo_nominale": "1", "elemento_di_aiuto": "1"}]
        out = rc.aggregate(rows)
        self.assertEqual([r["cor"] for r in out], ["1", "2"])
        self.assertEqual((out[0]["importo_nominale"], out[0]["elemento_di_aiuto"]), ("150.50", "40.00"))
        self.assertEqual((out[0]["n_componenti"], out[0]["n_strumenti"], out[0]["settore_multiplo"]), (1, 2, 1))
        self.assertEqual(out[0]["strumento"], "credito | contributo")
        self.assertEqual(set(out[0]), set(rc.COLUMNS))

    def test_lettura_xml(self):
        """Un aiuto con una componente J.59.1 (due strumenti) e una di altro settore."""
        import io
        ns = "http://www.rna.it/RNA_aiuto/schema"
        xml = f"""<LISTA_AIUTI xmlns="{ns}"><AIUTO><COR>99</COR><CAR>7</CAR><DATA_CONCESSIONE>2024-03-01</DATA_CONCESSIONE>
          <COMPONENTI_AIUTO>
            <COMPONENTE_AIUTO><ID_COMPONENTE_AIUTO>1</ID_COMPONENTE_AIUTO><SETTORE_ATTIVITA>J.59.11</SETTORE_ATTIVITA>
              <STRUMENTI_AIUTO>
                <STRUMENTO_AIUTO><DES_STRUMENTO>credito</DES_STRUMENTO><IMPORTO_NOMINALE>100</IMPORTO_NOMINALE><ELEMENTO_DI_AIUTO>30</ELEMENTO_DI_AIUTO></STRUMENTO_AIUTO>
                <STRUMENTO_AIUTO><DES_STRUMENTO>contributo</DES_STRUMENTO><IMPORTO_NOMINALE>10</IMPORTO_NOMINALE><ELEMENTO_DI_AIUTO>10</ELEMENTO_DI_AIUTO></STRUMENTO_AIUTO>
              </STRUMENTI_AIUTO></COMPONENTE_AIUTO>
            <COMPONENTE_AIUTO><ID_COMPONENTE_AIUTO>2</ID_COMPONENTE_AIUTO><SETTORE_ATTIVITA>C.10.1</SETTORE_ATTIVITA>
              <STRUMENTI_AIUTO><STRUMENTO_AIUTO><IMPORTO_NOMINALE>999</IMPORTO_NOMINALE><ELEMENTO_DI_AIUTO>999</ELEMENTO_DI_AIUTO></STRUMENTO_AIUTO></STRUMENTI_AIUTO>
            </COMPONENTE_AIUTO>
          </COMPONENTI_AIUTO></AIUTO></LISTA_AIUTI>""".encode() + b"\x1a"   # carattere di controllo da togliere
        rows = rc.aggregate(rc.parse_aiuti(rc.CleanStream(io.BytesIO(xml)), "OpenData_Aiuti_2024_03"))
        self.assertEqual(len(rows), 1)
        r = rows[0]
        self.assertEqual((r["cor"], r["car"], r["data_concessione"], r["file"]), ("99", "7", "2024-03-01", "OpenData_Aiuti_2024_03"))
        self.assertEqual((r["importo_nominale"], r["elemento_di_aiuto"], r["n_strumenti"]), ("110.00", "40.00", 2))

    def test_elenco_di_piu_codici_e_multisettore(self):
        self.assertEqual(rc.is_cinema("J.59.11, J.59.12"), (True, True))
        self.assertEqual(rc.is_cinema("C.10.1, J.59.13"), (True, True))
        self.assertEqual(rc.is_cinema("J.59.11"), (True, False))


class ClassificazioneMisure(unittest.TestCase):
    def test_ministero_della_cultura_e_specifica(self):
        classe, _ = bd.classify_measure(["Contributo alle imprese"], "Ministero della Cultura")
        self.assertEqual(classe, "specifica")

    def test_parole_chiave(self):
        for testo in ["Tax credit per la produzione cinematografica", "Fondo audiovisivo regionale",
                      "Legge 220/2016 art. 16", "L. n. 220 del 2016", "Bando film commission"]:
            self.assertEqual(bd.classify_measure([testo], "Regione Lazio")[0], "specifica", testo)

    def test_misure_generali(self):
        for testo in ["Fondo di garanzia PMI", "Decontribuzione Sud", "Contributo a fondo perduto Covid-19"]:
            self.assertEqual(bd.classify_measure([testo], "INPS")[0], "generale", testo)

    def test_filmato_non_e_film_ma_il_prefisso_conta(self):
        # \bfilm trova anche «filmato»: la regola è volutamente larga, le eccezioni si correggono a mano
        self.assertEqual(bd.classify_measure(["Produzione di filmati promozionali"], "Camera di commercio")[0], "specifica")

    def test_la_correzione_manuale_vince(self):
        self.assertEqual(bd.classify_measure(["Tax credit cinema"], "Ministero della Cultura", "generale"),
                         ("generale", "correzione manuale"))


class Normalizzazione(unittest.TestCase):
    def test_regioni(self):
        self.assertEqual(bd.norm_region("Lazio"), "Lazio")
        self.assertEqual(bd.norm_region("Lazio, Lombardia"), "Più regioni")
        self.assertEqual(bd.norm_region("Francia"), "Estero")
        self.assertEqual(bd.norm_region("Lazio, Francia"), "Estero")
        self.assertEqual(bd.norm_region(""), "Non indicata")
        self.assertEqual(bd.norm_region("Provincia Autonoma di Trento"), "Provincia Autonoma di Trento")

    def test_categoria_dello_strumento(self):
        self.assertEqual(bd.strumento_categoria(
            "contributo a fondo perduto (Categoria: Sovvenzione/Contributo in conto interessi)"),
            "Sovvenzione o contributo in conto interessi")
        self.assertEqual(bd.strumento_categoria("credito d'imposta (Categoria: Agevolazione fiscale o esenzione fiscale)"),
                         "Agevolazione o esenzione fiscale")
        # la categoria ufficiale ha una coda variabile («Garanzia (se del caso con un riferimento…)»)
        self.assertEqual(bd.strumento_categoria(
            "garanzia su prestito (Categoria: Garanzia (se del caso con un riferimento alla decisione della Commissione (10)))"),
            "Garanzia")
        self.assertEqual(bd.strumento_categoria(""), "")

    def test_valori_multipli_in_ordine(self):
        self.assertEqual(bd.sorted_parts("Esenzione | De Minimis"), bd.sorted_parts("De Minimis | Esenzione"))

    def test_nomi_dei_concedenti(self):
        rows = [{"c": "INPS"}, {"c": "inps"}, {"c": " INPS "}, {"c": "Regione  Lazio"}, {"c": ""}]
        names = bd.canonical_names(rows, "c")
        self.assertEqual(names["inps"], "INPS")
        self.assertEqual(names["regione lazio"], "Regione Lazio")
        self.assertEqual(names[""], "Non indicato")

    def test_link_solo_http(self):
        self.assertEqual(bd.safe_link(" https://example.org/a "), "https://example.org/a")
        self.assertEqual(bd.safe_link("javascript:alert(1)"), "")

    def test_soglia_e_periodo(self):
        rows = [{"data_concessione": "2021-12-31", "importo_nominale": "5000"},
                {"data_concessione": "2022-01-01", "importo_nominale": "999.99"},
                {"data_concessione": "2022-01-01", "importo_nominale": "1000"},
                {"data_concessione": "2023-05-01", "importo_nominale": ""}]
        kept, before, small = bd.select_rows(rows, "2022-01-01", 1000)
        self.assertEqual((len(kept), len(before), len(small)), (1, 1, 2))


class DatiPersonali(unittest.TestCase):
    def test_pseudonimi(self):
        p = bd.Pseudonyms()
        self.assertEqual(p(CF_PERSONA), "PF-00001")
        self.assertEqual(p(CF_PERSONA.lower()), "PF-00001")      # stesso codice, stesso pseudonimo
        self.assertEqual(p("BNCGNN75C41F205X"), "PF-00002")   # anche questo con controllo errato
        self.assertEqual(p(CF_SOCIETA), CF_SOCIETA)              # le società restano visibili

    def test_codici_nei_testi(self):
        t = bd.scrub_cf(f"Progetto di {CF_PERSONA} per la società {CF_SOCIETA}")
        self.assertNotIn(CF_PERSONA, t)
        self.assertIn("[codice fiscale omesso]", t)
        self.assertIn(CF_SOCIETA, t)

    def test_il_nome_delle_persone_fisiche_non_si_pubblica(self):
        self.assertEqual(bd.beneficiary_name("CINEMA ALBA DI MARIO ROSSI", "PF-00007"), "Persona fisica (PF-00007)")
        self.assertEqual(bd.beneficiary_name(CF_PERSONA, "PF-00007"), "Persona fisica (PF-00007)")

    def test_il_nome_delle_imprese_resta(self):
        self.assertEqual(bd.beneficiary_name("Alba Film  S.r.l.", CF_SOCIETA), "Alba Film S.r.l.")
        self.assertEqual(bd.beneficiary_name(f"Alba Film {CF_PERSONA}", CF_SOCIETA), "Alba Film [codice fiscale omesso]")

    def test_il_nome_della_persona_si_toglie_dai_testi(self):
        names = bd.person_names("CINEMA ALBA DI MARIO ROSSI")
        self.assertEqual(set(names), {"CINEMA ALBA DI MARIO ROSSI", "MARIO ROSSI"})
        self.assertEqual(bd.scrub_names("Restauro della sala di Mario Rossi a Alba", names),
                         "Restauro della sala di [nome omesso] a Alba")
        self.assertEqual(bd.scrub_names("Progetto CINEMA ALBA DI MARIO ROSSI", names), "Progetto [nome omesso]")


class FormatoDati(unittest.TestCase):
    """Le colonne di data.json devono restare allineate a quelle lette da web/js/data.js."""

    def test_versione_uguale_nella_pagina(self):
        js = (Path(bd.WEB) / "js" / "data.js").read_text(encoding="utf-8")
        self.assertIn(f"const SCHEMA = {bd.SCHEMA_VERSION};", js)

    def test_la_pagina_usa_solo_colonne_esistenti(self):
        import re
        js = (Path(bd.WEB) / "js" / "data.js").read_text(encoding="utf-8")
        for prefix, cols in [("C", bd.AIUTO_COLS), ("M", bd.MISURA_COLS), ("B", bd.BENEFICIARIO_COLS)]:
            used = set(re.findall(rf"\b{prefix}\.(\w+)", js))
            self.assertTrue(used, prefix)
            self.assertLessEqual(used, set(cols), f"colonne {prefix} sconosciute: {used - set(cols)}")

    def test_indice_dei_valori_ripetuti(self):
        idx = bd.Index()
        self.assertEqual([idx("a"), idx(["x", 1]), idx("a"), idx(["x", 1])], [0, 1, 0, 1])
        self.assertEqual(idx.items, ["a", ["x", 1]])



class SitoGenerato(unittest.TestCase):
    """Controlli sul sito già generato (saltati se site/data.json non c'è)."""

    @classmethod
    def setUpClass(cls):
        path = bd.SITE / "data.json"
        if not path.exists():
            raise unittest.SkipTest("site/data.json non c'è: esegui prima build_dashboard.py")
        cls.raw = path.read_text(encoding="utf-8")

    def test_nessun_codice_fiscale_di_persona(self):
        self.assertEqual(bd.CF_IN_TEXT_RE.findall(self.raw), [])

    def test_beneficiari_persone_fisiche_senza_nome(self):
        import json
        d = json.loads(self.raw)
        i_nome, i_cf = d["beneficiariCols"].index("nome"), d["beneficiariCols"].index("cf")
        for b in d["beneficiari"]:
            if b[i_cf].startswith("PF-"):
                self.assertEqual(b[i_nome], f"Persona fisica ({b[i_cf]})")


if __name__ == "__main__":
    unittest.main()
