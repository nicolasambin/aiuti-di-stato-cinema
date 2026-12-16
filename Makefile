# Comandi abituali. Serve solo uv (https://docs.astral.sh/uv/): installa da sé la
# versione di Python indicata in .python-version e l'unica dipendenza (truststore).
#   make dati    scarica ed elabora i file mensili del RNA dal 2022 (20-30 minuti)
#   make sito    genera site/ (pagina + data.json) da output/cinema_aiuti.csv
#   make mostra  serve site/ su http://localhost:8000 (solo da questo computer)
#   make test    esegue i test

.PHONY: dati sito mostra test

dati:
	uv run rna_cinema.py --all --delete-zip

sito:
	uv run build_dashboard.py

mostra:
	cd site && uv run python -m http.server 8000 --bind 127.0.0.1

test:
	uv run python -m unittest discover -s tests -v
