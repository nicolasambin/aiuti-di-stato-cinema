# README tecnico

Come si scaricano e si elaborano i dati e come si genera la dashboard. Per il contesto e i risultati vedi il [README](README.md).

## Requisiti

- [uv](https://docs.astral.sh/uv/). La versione di Python è fissata in `.python-version` (3.15; il minimo è 3.14, in `pyproject.toml`) e uv la installa da sé se manca.
- Una sola dipendenza, [truststore](https://pypi.org/project/truststore/), che uv installa da sé: per i download HTTPS fa usare a Python i certificati del sistema operativo. Senza, il Python installato da uv non riconosce il certificato di incentivitalia.gov.it (la radice GlobalSign Root R46 è nel portachiavi di macOS ma non nell'elenco interno di Python). Per il resto gli script usano solo la libreria standard. `pyproject.toml` e `uv.lock` fissano versioni e ambiente, così chiunque esegue gli script nelle stesse condizioni.
- Circa 3 GB di banda: si scaricano solo i file mensili da gennaio 2022 (una settantina, ~45 MB l'uno). Dentro ogni zip c'è un XML da ~1,3 GB, che non viene mai estratto su disco. Con `--delete-zip` ogni zip è cancellato subito dopo l'elaborazione.
- Per l'elaborazione completa servono circa 20–30 minuti, a seconda della connessione.

## In breve

```bash
uv run rna_cinema.py --all --delete-zip   # scarica ed elabora i file mensili dal 2022
uv run build_dashboard.py                 # genera il sito in site/
cd site && uv run python -m http.server --bind 127.0.0.1   # poi apri http://localhost:8000
```

Gli stessi passi sono nel `Makefile`: `make dati`, `make sito`, `make mostra`, e `make test` per i test.

## Struttura

```
rna_cinema.py                       scarica gli open data e ne estrae gli aiuti al cinema
build_dashboard.py                  legge output/cinema_aiuti.csv, classifica le misure, genera il sito
web/                                la dashboard: HTML, CSS e JS, senza librerie e senza dati
grafica/anteprima.html              sorgente dell'immagine di anteprima per i social (web/anteprima.png)
tests/test_regole.py                test delle regole di merito
tests/test_estrazione.py            test del percorso completo di rna_cinema.py, su zip finti
README.md, README_TECNICO.md        contesto e risultati; questo documento
LICENSE                             licenza MIT del codice
CITATION.cff                        come citare il progetto (pulsante «Cite this repository» su GitHub)
.github/                            test automatici, Dependabot, modulo per le segnalazioni
Makefile                            i comandi abituali
misure_classificazione_manuale.csv  (facoltativo) correzioni manuali della classificazione
pyproject.toml, uv.lock             progetto uv: versione minima di Python, dipendenze
.python-version                     versione di Python usata (3.15)

data/zip/                           zip scaricati                       (non versionato)
data/geo/                           confini regionali                   (non versionato)
output/                             cinema_aiuti.csv e classificazione_misure.csv (non versionato)
site/                               sito generato: copia di web/ + data.json (non versionato)
```

Dati scaricati e file generati sono esclusi dal repository con `.gitignore`: si ricostruiscono con gli script, pesano centinaia di MB e contengono dati personali.

## 1. Estrazione: `rna_cinema.py`

### Fonte

<https://www.incentivitalia.gov.it/open-data/aiuti> pubblica un file zip al mese (`OpenData_Aiuti_AAAA_MM.zip`, a volte con suffisso `_002`), ciascuno con un XML (namespace `http://www.rna.it/RNA_aiuto/schema`). L'elenco è paginato (`?page=N`): lo script legge le pagine finché non trova più file nuovi.

### Struttura dell'XML

```
LISTA_AIUTI
└── AIUTO                    COR (id aiuto), CAR (id misura), misura, concedente,
    │                        progetto, beneficiario, data di concessione…
    └── COMPONENTI_AIUTO
        └── COMPONENTE_AIUTO procedimento, regolamento, obiettivo, SETTORE_ATTIVITA
            └── STRUMENTI_AIUTO
                └── STRUMENTO_AIUTO  DES_STRUMENTO, IMPORTO_NOMINALE, ELEMENTO_DI_AIUTO
```

Gli importi stanno **solo a livello di strumento**. Il settore di attività sta a livello di componente e può essere un elenco separato da virgole.

### Regola di inclusione

Una componente è inclusa se uno dei suoi codici di settore corrisponde a `^J\.?59\.?1\d*$`. Nei file dal 2022 compare solo il codice J.59.1 (NACE 2.1); la regola accetta anche i sottocodici J.59.11–J.59.14 della vecchia classificazione NACE 2, nel caso qualche amministrazione li usi ancora. Di un aiuto si tengono **solo le componenti nel settore**; gli importi delle altre componenti non sono contati. `settore_multiplo = 1` segnala le componenti con più codici di settore.

### Uso

```bash
uv run rna_cinema.py --list                              # elenca i file disponibili
uv run rna_cinema.py --all [--delete-zip]                # i file da gennaio 2022 in poi
uv run rna_cinema.py --all --dal 2024-01                 # da un mese successivo
uv run rna_cinema.py --all --force                       # riparte da zero
uv run rna_cinema.py --files OpenData_Aiuti_2026_11.zip  # rielabora uno o più file
uv run rna_cinema.py --local data/zip/OpenData_Aiuti_2026_11.zip  # zip già scaricati
```

- **Solo dal 2022:** il progetto usa solo gli aiuti concessi dal 1° gennaio 2022. Un file mensile contiene gli aiuti concessi in quel mese o prima, quindi bastano i file da gennaio 2022.
- **Un solo file in uscita:** gli aiuti di ogni mese si accumulano e alla fine sono scritti in `output/cinema_aiuti.csv`. Rilanciando `--all` si elaborano solo i mesi nuovi, e quelli già presenti restano.
- **Ripresa:** ogni mese completato viene aggiunto subito a `output/cinema_aiuti.part.csv`. Se l'esecuzione si interrompe, rilanciando lo stesso comando si riparte dal mese successivo. A fine elaborazione il file parziale diventa `cinema_aiuti.csv`.
- **Mese in corso:** il registro aggiorna il file del mese corrente ogni settimana. Per questo `--all` scarica ed elabora sempre di nuovo i file dell'ultimo mese (anche quelli con suffisso `_002`…).
- **Download:** avviene in un file `.part`, rinominato solo se è davvero uno zip.
- **XML:** viene letto in streaming dallo zip (`iterparse`, con gli elementi liberati dopo l'uso), così la memoria resta bassa anche con file da 1,3 GB.
- **Caratteri non validi:** alcuni file contengono caratteri di controllo non ammessi in XML (per esempio `0x1A`). `CleanStream` li rimuove prima del parsing.
- **Errori di rete:** si riprova solo su timeout ed errori 5xx.

### Output

**`output/cinema_aiuti.csv`**: una riga per aiuto (COR), per tutti i mesi elaborati.

| Colonna | Livello |
|---|---|
| `file` | file mensile da cui viene l'aiuto |
| `car`, `titolo_misura`, `tipo_misura`, `codice_misura_ce`, `base_giuridica`, `soggetto_concedente` | misura |
| `cor`, `titolo_progetto`, `descrizione_progetto`, `link_testo_misura`, `link_trasparenza`, `link_atto_concessione`, `data_concessione`, `cup` | aiuto |
| `beneficiario`, `codice_fiscale_beneficiario`, `tipo_beneficiario`, `regione_beneficiario` | aiuto |
| `n_componenti`, `n_strumenti` | quante componenti J.59.1 e quanti strumenti sono stati sommati |
| `importo_nominale`, `elemento_di_aiuto` | somma sugli strumenti delle componenti J.59.1 |
| `procedimento`, `regolamento`, `obiettivo`, `settore_attivita`, `strumento` | valori distinti delle componenti J.59.1, separati da ` | ` |
| `settore_multiplo` | 1 se almeno una componente ha più codici di settore |

Il COR è univoco: nessun aiuto compare in due file mensili.

## 2. Dashboard: `build_dashboard.py`

```bash
uv run build_dashboard.py                    # aiuti concessi dal 2022-01-01
uv run build_dashboard.py --dal 2024-01-01   # un periodo più breve
uv run build_dashboard.py --min-nominale 0   # senza soglia sull'importo nominale
```

Cosa fa, nell'ordine:

1. **Legge** `output/cinema_aiuti.csv` e tiene gli aiuti con `data_concessione >= --dal` e `importo_nominale >= --min-nominale`.
   - La soglia di default è 1.000 €. Esclude valori di comodo (0 o 0,01 €) e agevolazioni automatiche minuscole: dal 2022 sono 6.065 aiuti, 2,8 milioni di elemento di aiuto, lo 0,04% del totale.
   - Gli aiuti esclusi per soglia sono dichiarati, con numero e valore, nella vista Metodo. Lo stesso vale per quelli esclusi per periodo, se ce ne sono: con i file dal 2022 non ce n'è nessuno.
2. **Normalizza:**
   - **Concedenti:** le varianti che differiscono solo per maiuscole o spazi diventano una sola (`inps` → `INPS`).
   - **Regioni:** le 19 regioni e le 2 province autonome restano come sono; più regioni italiane diventano "Più regioni"; elenchi con paesi esteri diventano "Estero"; i valori vuoti diventano "Non indicata".
   - **Strumenti:** il campo è testo libero con la categoria ufficiale tra parentesi ("contributo a fondo perduto (Categoria: Sovvenzione/…)"): si tiene solo la categoria.
3. **Classifica le misure** (CAR) in *specifica* per il cinema o *generale*:
   - *specifica* se il concedente prevalente è il Ministero della Cultura, oppure se titolo, base giuridica, obiettivo o concedente corrispondono a `cinem|audiovis|\bfilm|opere (cinematograf|audiovis)|disciplina del cinema|legge 220`;
   - *generale* in tutti gli altri casi.
   - L'esito, con il motivo, è scritto in `output/classificazione_misure.csv` (separatore `;`).
   - Per correggere una misura si crea `misure_classificazione_manuale.csv`:
     ```
     car;classe;nota
     12345;generale;misura Covid con "audiovisivo" nel titolo
     ```
     Una classe diversa da `specifica` o `generale` viene segnalata e ignorata.
4. **Toglie i dati personali:**
   - un beneficiario con codice fiscale di 16 caratteri è una persona fisica (ditta individuale, professionista). Il codice è sostituito da `PF-00001`, `PF-00002`… in ordine di prima comparsa: è stabile dentro una build, non è reversibile e può cambiare tra una build e l'altra;
   - anche il **nome** di questi beneficiari è sostituito, da "Persona fisica (PF-…)", perché il nome di una ditta individuale contiene di solito nome e cognome del titolare ("CINEMA X DI MARIO ROSSI");
   - lo stesso nome, e la parte dopo l'ultimo " DI ", sono tolti dai titoli e dalle descrizioni dei loro progetti;
   - i codici fiscali di persone scritti in qualsiasi testo libero diventano "[codice fiscale omesso]";
   - restano nomi e codici fiscali delle società (11 cifre).

   Dopo la build, `make test` controlla anche che in `site/data.json` non resti nessun codice fiscale di persona e nessun nome di persona fisica come beneficiario.
5. **Scarica i confini regionali** da [openpolis/geojson-italy](https://github.com/openpolis/geojson-italy) (CC BY 4.0) in `data/geo/`, se mancano. Li semplifica con l'algoritmo di Douglas-Peucker e li proietta in percorsi SVG (~26 KB). Senza rete la dashboard viene generata senza mappa.
6. **Genera il sito in `site/`:**
   - `data.json` contiene i dati in JSON compatto (vedi sotto). Pesa ~23 MB, ~3 MB compresso con gzip;
   - gli altri file sono una copia di `web/`, più `classificazione_misure.csv`, citato dalla pagina (contiene solo misure e soggetti concedenti, nessun dato personale);
   - in `data.json` c'è anche la data dell'elaborazione (`generato`), mostrata nel piè di pagina insieme all'ultimo file mensile usato.
7. **Controlla `web/js/config.js`** e avvisa se mancano `AUTORE` o `SEGNALAZIONI`.

Il codice è diviso per fase: percorsi e scelte di merito in cima al file (`DATE_FROM`, `MIN_NOMINALE`, `SPECIFIC_GRANTOR`, `SPECIFIC_RX`…), poi normalizzazione, dati personali, filtri, classificazione, mappa e scrittura del sito. `main()` si limita a chiamare queste fasi in ordine.

### Il formato di `data.json`

Le righe sono liste, non oggetti, per tenere il file piccolo. I nomi delle colonne sono nel file stesso, quindi la pagina legge ogni campo per nome e non per posizione.

| Chiave | Contenuto |
|---|---|
| `schema` | versione del formato (oggi 2). La pagina rifiuta un file di un'altra versione e chiede di rigenerarlo |
| `cols` | nomi delle colonne di `rows` (`AIUTO_COLS` nello script) |
| `rows` | una lista per aiuto. `misura`, `conc`, `ben`, `proc`, `obiettivo` e `strumento` sono posizioni negli elenchi qui sotto; `spec` vale 1 per le misure specifiche per il cinema; `multi` vale 1 per gli aiuti multisettore |
| `misure`, `misureCols` | una lista per misura: `car`, `titolo`, `codice_ce`, `base_giuridica`, `tipo`, `link` |
| `beneficiari`, `beneficiariCols` | una lista per beneficiario: `nome`, `cf` (o `PF-…`), `tipo`, `regione` |
| `concedenti`, `labels` | elenchi di testi: nomi dei concedenti; valori di procedimento, obiettivo e strumento |
| `map` | `{viewBox, regions: [{name, d}]}` con i percorsi SVG delle regioni, oppure `null` |
| `period`, `minNominale` | data d'inizio e soglia, con numero ed elemento di aiuto degli aiuti esclusi |
| `files` | i file mensili usati |
| `generato` | data dell'elaborazione (AAAA-MM-GG) |

Per un cambio incompatibile (colonne rinominate o tolte, significato diverso di un campo) va aumentato `SCHEMA_VERSION` in `build_dashboard.py` e `SCHEMA` in `web/js/data.js`. Un test controlla che i due valori coincidano e che la pagina usi solo colonne esistenti.

### La pagina

`web/` contiene tutto il codice della dashboard e nessun dato: all'avvio la pagina carica `data.json` dalla stessa cartella. Per questo va servita via http, con GitHub Pages o in locale con `make mostra`. Aperta come file locale, il browser blocca la lettura del JSON e la pagina mostra un messaggio che spiega cosa fare.

```
web/index.html     struttura della pagina: intestazione, filtri, le cinque schede, il pannello laterale
web/style.css      stile; colori e misure sono variabili in :root
web/js/util.js     formati di numeri e date, piccoli aiuti per il DOM
web/js/data.js     carica data.json, controlla la versione, ricostruisce un oggetto per aiuto
web/js/state.js    stato dei filtri (S) e insiemi filtrati (F, BASE, FY, FR) ricalcolati da compute()
web/js/charts.js   grafici SVG: colonne, grafico annuale, mappa, barre, curva di Lorenz, istogramma
web/js/combo.js    campo di ricerca con elenco (combobox ARIA) usato dai tre filtri
web/js/drawer.js   pannello laterale: scheda dell'aiuto e del beneficiario
web/js/views.js    le schede Panoramica, Concedenti, Beneficiari, Aiuti, Metodo; tabelle ed export CSV
web/js/app.js      punto d'ingresso: filtri in alto, navigazione, piè di pagina, avvio
web/js/config.js   autore (con link facoltativo), repository e contatto per le segnalazioni
```

I moduli si importano in quest'ordine, senza cicli: `util → data → state → charts → combo, drawer → views → app`. Quando un grafico o una scheda deve ridisegnare la pagina o cambiare scheda chiama `app.render()` o `app.go()`. `app` è un oggetto di `state.js` che `app.js` riempie all'avvio.

Il flusso è semplice: un'azione dell'utente cambia `S`, poi `render()` ricalcola gli insiemi filtrati e ridisegna da zero la scheda visibile. Su 55.000 aiuti questo richiede qualche decina di millisecondi.

**Nomi nel codice.** I campi dei dati e i concetti del dominio hanno nomi italiani, come nel registro (`elemento`, `misura`, `conc`, `ben`, `drawAiuti`). I meccanismi generici hanno nomi inglesi (`render`, `compute`, `combo`, `drawer`). I testi visibili sono sempre in italiano.

Per modificare la dashboard si lavora in `web/` e si rilancia `build_dashboard.py`, oppure si copiano i file in `site/`: i dati non cambiano.

**Anteprima nei social.** `web/index.html` contiene i tag Open Graph: titolo, descrizione e l'immagine `anteprima.png` (1200×630), mostrati quando il link è condiviso su LinkedIn, social o chat. Gli indirizzi sono assoluti, quindi chi pubblica il sito altrove deve cambiarli. L'immagine non contiene numeri, così non invecchia con gli aggiornamenti. Si rigenera da `grafica/anteprima.html` con Chrome:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars \
  --force-device-scale-factor=1 --window-size=1200,630 \
  --screenshot=web/anteprima.png "file://$PWD/grafica/anteprima.html"
```

**Telefoni.** Sotto i 640 px di larghezza le tabelle mostrano solo le colonne essenziali (le altre hanno `mobile: false` in `views.js`): il resto è nella scheda che si apre toccando la riga.

La pagina non carica nulla da altri siti (niente font esterni, statistiche o cookie): così chi la visita non trasmette il proprio indirizzo IP a terzi. I titoli usano un font serif di sistema (Bodoni 72 su macOS, altrimenti Didot o Georgia).

- **Tecnologia:** JavaScript senza librerie e grafici in SVG.
- **Viste:** Panoramica, Concedenti, Beneficiari, Aiuti e Metodo. La vista corrente è nell'hash dell'URL.
- **Filtri globali:**
  - perimetro: solo misure per il cinema oppure tutte;
  - regione;
  - soggetto concedente;
  - beneficiario;
  - anni, selezionabili cliccando o trascinando sul grafico annuale.
- **Beneficiari:** la curva di Lorenz e l'indice di Gini sono calcolati sull'elemento di aiuto per beneficiario, con due commenti: la quota della metà che riceve meno e quella del 10% che riceve di più.
- **Aiuti:** l'istogramma mostra quanti aiuti cadono in ogni fascia di valore, su scala logaritmica con due fasce per decade (1 – 3,2 – 10), tutte larghe uguali. L'altezza è il numero di aiuti, e due linee segnano mediana e media. L'elenco è ordinato per elemento di aiuto decrescente; tutte le colonne si ordinano anche da tastiera.
- **Sicurezza:**
  - i testi dei dati sono inseriti sempre come testo, mai come HTML;
  - i link sono accettati solo se iniziano con `http(s)://`;
  - nell'export CSV le celle che iniziano con `= + - @` sono precedute da un apostrofo, perché Excel non le legga come formule.

### Pubblicazione

`site/` è un sito statico: basta un qualsiasi hosting di file statici, per esempio GitHub Pages.

In questo repository i branch sono due:

- **`main`** contiene solo il codice, senza dati;
- **`gh-pages`** contiene solo il sito pubblicato, cioè il contenuto di `site/` con `data.json`, ed è la sorgente di GitHub Pages.

Così i dati, rigenerati a ogni aggiornamento, non appesantiscono la storia del codice. I due branch non vanno mai uniti.

Prima di pubblicare il sito vanno compilati `AUTORE` e `SEGNALAZIONI` in `web/js/config.js`, e conviene lanciare `make test`, che controlla anche che in `site/data.json` non restino dati personali. Quello che si pubblica è pubblico: nomi e codici fiscali delle società, titoli e descrizioni dei progetti.

## Test e controlli

```bash
uv run python -m unittest discover -s tests -v    # oppure: make test
```

Su GitHub i test girano a ogni push e pull request (`.github/workflows/test.yml`).

I test usano dati inventati e non richiedono né i file scaricati né la rete.

`tests/test_estrazione.py` esegue `rna_cinema.py` per intero su zip finti, con un server simulato, e controlla:

- che `--all` scarichi solo i file dal 2022 e scriva un solo file finale, senza file parziali né zip rimasti con `--delete-zip`;
- che rilanciando `--all` si elaborino solo i mesi nuovi e si riscarichino sempre i file dell'ultimo mese;
- che dopo un'interruzione si riparta dal mese successivo;
- `--force`, `--files` (rielabora un mese e tiene gli altri) e `--local`.

`tests/test_regole.py` copre:

- la regola sul settore J.59.1;
- la lettura di un piccolo XML finto, con un carattere di controllo da togliere;
- il mese ricavato dal nome del file e l'aggregazione per aiuto (somme, valori distinti);
- la classificazione delle misure, comprese le correzioni manuali;
- la normalizzazione di regioni, strumenti e nomi dei concedenti;
- periodo e soglia;
- la pseudonimizzazione di codici fiscali e nomi delle persone fisiche;
- l'allineamento del formato tra `build_dashboard.py` e la pagina;
- se il sito è già stato generato, che `site/data.json` non contenga codici fiscali di persone né nomi di persone fisiche come beneficiari.

Controlli eseguiti sui dati veri:

- **Conteggi su un file mensile (2026_11).** Le righe estratte corrispondono al numero di componenti J.59.1 contate direttamente nell'XML.
- **Totali.** I totali per aiuto coincidono al centesimo con quelli per strumento.

## Limiti noti

Sono descritti anche nella vista "Metodo e fonti" della dashboard.

- Il settore di attività è dichiarato da chi registra l'aiuto e può essere impreciso o mancare.
- La regione è quella del beneficiario registrata nell'RNA, non il luogo di realizzazione del progetto.
- La classificazione specifica/generale è automatica: va controllata su `output/classificazione_misure.csv` per le misure più rilevanti.
- I beneficiari sono identificati dal codice fiscale: le società di uno stesso gruppo restano distinte.

## Fonti e licenze

- Codice di questo repository: licenza [MIT](LICENSE).
- Open data del [Registro Nazionale degli Aiuti di Stato](https://www.incentivitalia.gov.it/open-data/aiuti), Ministero delle Imprese e del Made in Italy, licenza CC BY 4.0 ([note legali](https://www.incentivitalia.gov.it/note-legali)).
- Dati elaborati (`data.json`, export CSV, `classificazione_misure.csv`): CC BY 4.0, citando il RNA e questa elaborazione.
- Confini regionali: [openpolis/geojson-italy](https://github.com/openpolis/geojson-italy), CC BY 4.0.
