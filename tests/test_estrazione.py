"""Test del percorso completo di rna_cinema.py, su zip finti e senza rete: scelta dei file
dal 2022, accumulo in un solo file, ripresa dopo un'interruzione, aggiornamento del mese
in corso, --force, --files e --local.

    uv run python -m unittest discover -s tests -v
"""
import csv
import io
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import rna_cinema as rc  # noqa: E402

NS = "http://www.rna.it/RNA_aiuto/schema"


def fake_zip(aiuti):
    """Byte di uno zip con un XML di aiuti. aiuti: [(cor, settore, elemento)]."""
    body = "".join(
        f"<AIUTO><COR>{cor}</COR><DATA_CONCESSIONE>2022-01-01</DATA_CONCESSIONE><COMPONENTI_AIUTO>"
        f"<COMPONENTE_AIUTO><ID_COMPONENTE_AIUTO>{cor}</ID_COMPONENTE_AIUTO>"
        f"<SETTORE_ATTIVITA>{settore}</SETTORE_ATTIVITA><STRUMENTI_AIUTO><STRUMENTO_AIUTO>"
        f"<IMPORTO_NOMINALE>{el}</IMPORTO_NOMINALE><ELEMENTO_DI_AIUTO>{el}</ELEMENTO_DI_AIUTO>"
        f"</STRUMENTO_AIUTO></STRUMENTI_AIUTO></COMPONENTE_AIUTO></COMPONENTI_AIUTO></AIUTO>"
        for cor, settore, el in aiuti)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("aiuti.xml", f'<LISTA_AIUTI xmlns="{NS}">{body}</LISTA_AIUTI>')
    return buf.getvalue()


class Estrazione(unittest.TestCase):
    def setUp(self):
        tmp = Path(tempfile.mkdtemp())
        self.addCleanup(lambda: __import__("shutil").rmtree(tmp))
        self.out = tmp / "output"
        for name, value in [("ZIP_DIR", tmp / "zip"), ("OUT_DIR", self.out),
                            ("OUT_FILE", self.out / "cinema_aiuti.csv"),
                            ("PART_FILE", self.out / "cinema_aiuti.part.csv"), ("ROOT", tmp)]:
            p = mock.patch.object(rc, name, value)
            p.start()
            self.addCleanup(p.stop)
        # il "server": nome del file -> byte dello zip
        self.server = {
            "OpenData_Aiuti_2021_12.zip": fake_zip([("1", "J.59.1", 10)]),
            "OpenData_Aiuti_2022_01.zip": fake_zip([("2", "J.59.1", 20), ("3", "C.10.1", 99)]),
            "OpenData_Aiuti_2022_02.zip": fake_zip([("4", "J.59.11", 40)]),
        }
        self.downloads = []
        for name, fn in [("list_files", lambda: sorted(self.server)), ("http_get", self.http_get)]:
            p = mock.patch.object(rc, name, side_effect=fn)
            p.start()
            self.addCleanup(p.stop)

    def http_get(self, url):
        name = url.rsplit("/", 1)[1]
        self.downloads.append(name)
        return io.BytesIO(self.server[name])

    def run_main(self, *args):
        with mock.patch.object(sys, "argv", ["rna_cinema.py", *args]), \
             mock.patch("sys.stdout", io.StringIO()):
            rc.main()

    def result(self):
        with open(rc.OUT_FILE, newline="", encoding="utf-8") as f:
            return {r["cor"]: (r["file"], r["elemento_di_aiuto"]) for r in csv.DictReader(f)}

    def test_solo_dal_2022_in_un_file(self):
        self.run_main("--all", "--delete-zip")
        self.assertEqual(self.result(), {"2": ("OpenData_Aiuti_2022_01", "20.00"),
                                         "4": ("OpenData_Aiuti_2022_02", "40.00")})
        self.assertNotIn("OpenData_Aiuti_2021_12.zip", self.downloads)
        self.assertFalse(rc.PART_FILE.exists())
        self.assertEqual(list(rc.ZIP_DIR.iterdir()), [])   # zip cancellati
        self.assertEqual(sorted(p.name for p in self.out.iterdir()), ["cinema_aiuti.csv"])

    def test_aggiornamento_mesi_nuovi_e_mese_in_corso(self):
        self.run_main("--all", "--delete-zip")
        # il mese 2022_02 viene aggiornato e compare il 2022_03, in due file
        self.server["OpenData_Aiuti_2022_02.zip"] = fake_zip([("4", "J.59.1", 41)])
        self.server["OpenData_Aiuti_2022_03.zip"] = fake_zip([("5", "J.59.1", 50)])
        self.server["OpenData_Aiuti_2022_03_002.zip"] = fake_zip([("6", "J.59.1", 60)])
        self.downloads.clear()
        self.run_main("--all", "--delete-zip")
        self.assertEqual(sorted(self.downloads), ["OpenData_Aiuti_2022_03.zip", "OpenData_Aiuti_2022_03_002.zip"])
        self.assertEqual(self.result()["4"], ("OpenData_Aiuti_2022_02", "40.00"))  # mese chiuso: non riletto
        # ora 2022_03 è il mese in corso: rilanciando, i suoi due file si riscaricano sempre
        self.server["OpenData_Aiuti_2022_03.zip"] = fake_zip([("5", "J.59.1", 55), ("7", "J.59.1", 70)])
        self.downloads.clear()
        self.run_main("--all")
        self.assertEqual(sorted(self.downloads), ["OpenData_Aiuti_2022_03.zip", "OpenData_Aiuti_2022_03_002.zip"])
        r = self.result()
        self.assertEqual((r["5"][1], r["7"][1], r["6"][1]), ("55.00", "70.00", "60.00"))
        self.assertEqual(len(r), 5)

    def test_ripresa_dopo_interruzione(self):
        real = rc.process_zip
        calls = []

        def boom(path):
            calls.append(path.stem)
            if len(calls) == 2:
                raise KeyboardInterrupt
            return real(path)

        with mock.patch.object(rc, "process_zip", side_effect=boom):
            with self.assertRaises(KeyboardInterrupt):
                self.run_main("--all")
        self.assertFalse(rc.OUT_FILE.exists())
        self.assertTrue(rc.PART_FILE.exists())   # il primo mese è salvato
        self.downloads.clear()
        with mock.patch.object(rc, "process_zip", side_effect=real) as pz:
            self.run_main("--all")
        self.assertEqual([c.args[0].stem for c in pz.call_args_list], ["OpenData_Aiuti_2022_02"])
        self.assertEqual(set(self.result()), {"2", "4"})
        self.assertFalse(rc.PART_FILE.exists())

    def test_force_riparte_da_zero(self):
        self.run_main("--all", "--delete-zip")
        self.server["OpenData_Aiuti_2022_01.zip"] = fake_zip([("2", "J.59.1", 21)])
        self.run_main("--all", "--force", "--delete-zip")
        self.assertEqual(self.result()["2"][1], "21.00")

    def test_files_rielabora_un_mese_e_tiene_gli_altri(self):
        self.run_main("--all", "--delete-zip")
        self.server["OpenData_Aiuti_2022_01.zip"] = fake_zip([("8", "J.59.1", 80)])
        self.run_main("--files", "OpenData_Aiuti_2022_01.zip", "--force", "--delete-zip")
        self.assertEqual(set(self.result()), {"4", "8"})   # il vecchio aiuto 2 del mese è sparito

    def test_local(self):
        z = rc.ZIP_DIR / "OpenData_Aiuti_2022_05.zip"
        z.parent.mkdir(parents=True)
        z.write_bytes(fake_zip([("9", "J.59.1", 90)]))
        self.run_main("--local", str(z))
        self.assertEqual(self.result(), {"9": ("OpenData_Aiuti_2022_05", "90.00")})
        self.assertEqual(self.downloads, [])
        self.assertTrue(z.exists())   # gli zip locali non si cancellano


if __name__ == "__main__":
    unittest.main()
