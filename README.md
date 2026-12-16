# Il cinema e gli aiuti pubblici in Italia

Quanto incentivi sono stati concessi alle imprese del cinema e dell'audiovisivo, chi lo concede, a chi arriva e in che forma? Questo progetto prova a rispondere con i dati del **Registro Nazionale degli Aiuti di Stato (RNA)**, la banca dati in cui ogni amministrazione italiana deve registrare gli aiuti che concede alle imprese.

Il risultato è una **[dashboard](https://nicolasambin.github.io/aiuti-di-stato-cinema/)** e un insieme di file ricostruibili da chiunque. Come si generano è spiegato nel [README tecnico](README_TECNICO.md).

> Le cifre di questa pagina si riferiscono agli aiuti concessi dal 1° gennaio 2022 al 2 dicembre 2026 (ultimo aiuto presente) a imprese con attività NACE J.59.1, con importo nominale di almeno 1.000 €. Gli open data RNA sono stati scaricati a dicembre 2026. Gli importi sono in **elemento di aiuto**: il valore economico dell'aiuto *concesso* all'impresa, che non coincide con le somme pagate (vedi [Come leggere gli importi](#come-leggere-gli-importi)).

---

## Come funziona il sostegno pubblico al cinema

### La legge nazionale

Il riferimento è la **legge 14 novembre 2016, n. 220, "Disciplina del cinema e dell'audiovisivo"**. La legge ha istituito presso il Ministero (oggi Ministero della Cultura) un fondo unico per il settore, il **Fondo per lo sviluppo degli investimenti nel cinema e nell'audiovisivo**, gestito dalla Direzione Generale Cinema e audiovisivo.

Il fondo finanzia tre tipi di intervento:

- **Crediti d'imposta (tax credit).** Sono la voce principale. L'impresa recupera una percentuale dei costi sostenuti compensandola con le imposte e i contributi che deve versare, oppure, dove la legge lo consente, cedendo il credito a un intermediario. In nessuno dei due casi riceve un pagamento dallo Stato. Ci sono crediti per la produzione di film e opere audiovisive, per l'attrazione di produzioni estere in Italia, per la distribuzione, per le sale cinematografiche e per le industrie tecniche e di post-produzione.
- **Contributi automatici.** Sono calcolati su parametri di risultato delle opere precedenti, come incassi e premi, e vanno reinvestiti in nuove opere.
- **Contributi selettivi.** Sono assegnati da commissioni di esperti a opere prime e seconde, opere giovani, opere "difficili" e progetti di sviluppo e scrittura.

### Le Regioni

Accanto allo Stato, quasi tutte le Regioni sostengono il settore con fondi propri, spesso gestiti da **film commission** (fondazioni o agenzie regionali). Di solito chiedono in cambio che una parte delle riprese o della spesa avvenga sul territorio.

### Le regole europee

Sono **aiuti di Stato** nel senso del Trattato sul funzionamento dell'Unione europea: vantaggi selettivi concessi con risorse pubbliche. Sono ammessi perché promuovono la cultura (art. 107, par. 3, lett. d TFUE), ma entro regole precise. Le principali sono:

- il Regolamento generale di esenzione per categoria (GBER), che all'art. 54 disciplina i regimi a favore delle opere audiovisive;
- la Comunicazione della Commissione del 2013 sugli aiuti di Stato a favore delle opere cinematografiche e audiovisive.

Le regole fissano, tra l'altro, le intensità massime di aiuto e quanto uno Stato può chiedere di spendere sul proprio territorio.

### Il Registro Nazionale degli Aiuti

Ogni aiuto concesso a un'impresa deve essere registrato nell'RNA prima della concessione. Il registro è pubblicato come open data, un file al mese, su [incentivitalia.gov.it](https://www.incentivitalia.gov.it/open-data/aiuti). Per ogni aiuto riporta:

- la misura e la sua base giuridica;
- il soggetto concedente;
- il beneficiario, con codice fiscale, dimensione e regione;
- il progetto;
- lo strumento;
- l'importo.

È la fonte più completa e dettagliata, ma non è un bilancio: registra **concessioni**, non pagamenti.

---

## Cosa mostrano i dati

### Quanto

Dal 2022 alle imprese del cinema e dell'audiovisivo sono stati concessi aiuti per **6,3 miliardi di euro** di elemento di aiuto:

| | Aiuti | Elemento di aiuto |
|---|---:|---:|
| Misure **per il cinema e l'audiovisivo** | 29.440 | **5,68 mld €** |
| Misure **generali** (Covid, garanzie, ricerca, sgravi) | 25.862 | 0,63 mld € |

Le misure generali sono quelle aperte a tutte le imprese. Ad esempio il Fondo di garanzia PMI, le garanzie SACE, i bandi di ricerca del Ministero dell'Ambiente, i ristori e gli sgravi Covid. La dashboard le esclude per impostazione predefinita, ma un interruttore permette di includerle.

**Per anno (solo misure per il cinema):**

| Anno | Aiuti | Elemento di aiuto |
|---|---:|---:|
| 2022 | 11.508 | 1.690 mln € |
| 2023 | 9.663 | 1.538 mln € |
| 2024 | 2.775 | 854 mln € |
| 2025 | 2.110 | 596 mln € |
| 2026 (fino al 2/12) | 3.384 | 1.008 mln € |

Il calo del 2024–2025 coincide con la revisione delle regole del tax credit avviata nel 2024. Dai soli dati del registro non si può dire quanto dipenda da questo, quanto da un rallentamento delle concessioni e quanto da ritardi di registrazione.

### Chi concede

Il **Ministero della Cultura** concede da solo **5,37 miliardi**, cioè il **94,5%** delle misure per il cinema. Di questi, **5,25 miliardi** sono aiuti della legge 220/2016, che nel registro si riconoscono dalla base giuridica "Disciplina del cinema e dell'audiovisivo". Il resto sono fondi di emergenza Covid gestiti dal Ministero nel 2022–2023. Gli aiuti della legge 220, ripartiti per strumento (2022–2026):

| Strumento (legge 220/2016) | Elemento di aiuto |
|---|---:|
| Tax credit produzione | 2.468 mln € |
| Tax credit attrazione investimenti esteri | 946 mln € |
| Tax credit industrie tecniche e post-produzione | 575 mln € |
| Contributi selettivi | 370 mln € |
| Tax credit potenziamento dell'offerta (sale) | 328 mln € |
| Tax credit distribuzione | 152 mln € |
| Contributi e tax credit per le sale | 156 mln € |
| Contributi automatici | 107 mln € |
| Altro (decreti applicativi del 2025, Covid, minori) | 150 mln € |

Le categorie sono ricavate dal titolo della misura e i totali possono differire di poco da quelli della tabella precedente.

Tutti i soggetti regionali insieme concedono **311 milioni** (5,5%). I primi sono:
- Lazio Innova (42 mln €);
- Regione Siciliana (36 mln €);
- Calabria Film Commission (24 mln €);
- Regione Piemonte (22 mln €);
- Apulia Film Commission (22 mln €);
- IDM Südtirol (21 mln €).

**In che forma:** l'**82%** dell'elemento di aiuto è agevolazione fiscale, quasi tutta tax credit; il **18%** sono contributi. La differenza conta: un contributo è una somma assegnata all'impresa, un credito d'imposta è un minor pagamento di imposte.

### Dove

Gli aiuti sono attribuiti alla regione del beneficiario come registrata nell'RNA:

| Regione | Quota |
|---|---:|
| Lazio | 67,9% |
| Lombardia | 13,2% |
| Veneto | 3,3% |
| Emilia-Romagna | 2,7% |
| Piemonte | 2,1% |
| Campania | 1,9% |

La concentrazione nel Lazio riflette la sede delle società di produzione, non il luogo delle riprese.

### A chi

Gli aiuti delle misure per il cinema sono stati concessi a **3.185 beneficiari**, con una distribuzione molto concentrata:

- all'**1%** dei beneficiari (32 imprese) va il **46%** dell'elemento di aiuto;
- al **10%** va l'**86%**;
- alla **metà** con gli importi più bassi va l'**1,2%**;
- l'**indice di Gini** è **0,90**;
- il valore medio per beneficiario è 1,8 milioni, quello mediano circa 123 mila euro.

I primi beneficiari:

| Beneficiario | Elemento di aiuto 2022–2026 |
|---|---:|
| Wildside | 211 mln € |
| Cattleya | 181 mln € |
| Lux Vide | 144 mln € |
| Palomar | 136 mln € |
| Groenlandia | 132 mln € |
| Indiana Production | 131 mln € |
| Lotus Production | 121 mln € |
| Eagle Pictures | 109 mln € |

Per leggere bene la concentrazione: il tax credit è proporzionale alla spesa, quindi chi produce serie e film ad alto budget ottiene crediti più alti. La concentrazione degli aiuti riflette in buona parte la concentrazione della produzione. Alle grandi imprese va il 44% dell'elemento di aiuto, alle PMI il 56%.

---

## Da approfondire

- **Confronto con i dati ufficiali del Ministero.** La DG Cinema e audiovisivo pubblica i decreti di riparto del fondo e le relazioni annuali. Dal confronto con il registro si vede quanto delle risorse stanziate diventa aiuto concesso, e con quali tempi.
- **Gruppi societari.** Molti produttori operano con più società: aggregando per gruppo la concentrazione potrebbe risultare più alta.
- **Rapporto tra aiuti e opere.** Il registro riporta il titolo del progetto, quindi si possono collegare gli aiuti ai film e alle serie e poi ai loro risultati, come incassi e passaggi in sala.
- **Aiuti fuori dal codice J.59.1.** Restano fuori dall'analisi le emittenti televisive, i videogiochi, i festival e altre imprese registrate con altri codici di attività che ricevono aiuti della legge 220. Per avere il quadro completo della legge 220 bisogna filtrare il registro per base giuridica invece che per settore.

---

## Come leggere gli importi

- **Concessioni, non pagamenti.** Il registro riporta l'aiuto riconosciuto alla concessione. Il credito d'imposta effettivamente usato, o il contributo effettivamente pagato, può essere diverso e arrivare anni dopo. Revoche e riduzioni successive possono non essere riflesse.
- **Elemento di aiuto.** È il valore economico dell'aiuto per l'impresa, calcolato da chi lo concede secondo le regole europee. È la sola misura confrontabile tra strumenti diversi, ed è quella usata in tutte le cifre.
- **Per strumento:**
  - *agevolazione fiscale* (soprattutto crediti d'imposta, il tax credit): l'importo è il beneficio fiscale riconosciuto, non una somma versata dallo Stato;
  - *contributo*: l'importo è la somma concessa;
  - *garanzia* e *prestito*: l'elemento di aiuto è solo il vantaggio rispetto alle condizioni di mercato, molto più piccolo della somma garantita o prestata.
- **Importo nominale.** È il valore registrato prima del calcolo dell'elemento di aiuto: per una garanzia l'importo garantito, in molte misure regionali il budget del progetto. Non va sommato.

## Cautele

- **Il perimetro dipende dal codice di attività.** Il codice NACE J.59.1 è dichiarato da chi registra l'aiuto e può essere impreciso o mancare.
- **Soglia di 1.000 €.** Sono esclusi gli aiuti con importo nominale inferiore a 1.000 €: 6.065 aiuti dal 2022, che valgono 2,8 milioni di elemento di aiuto (0,04% del totale). Sono soprattutto valori di comodo (0 o 0,01 €) e agevolazioni automatiche minime, che peserebbero nei conteggi come un finanziamento a un film. Toglierli cambia i conteggi, non gli importi.
- **2026 incompleto.** Il 2026 si ferma al 2 dicembre, e il file del mese in corso viene aggiornato ogni settimana.
- **Classificazione automatica.** La distinzione tra misure "per il cinema" e "generali" si basa sul soggetto concedente e su parole chiave. Sono "per il cinema" tutte le misure il cui concedente principale è il **Ministero della Cultura**. Per gli altri concedenti (Regioni, Film Commission regionali, società finanziarie regionali, Camere di commercio…) conta il testo: è "per il cinema" una misura il cui titolo, base giuridica, obiettivo o concedente parla di cinema, audiovisivo, film o legge 220/2016. Tutte le altre sono "generali". Il dettaglio misura per misura, con il motivo, è pubblicato insieme alla dashboard (`classificazione_misure.csv`) e si può correggere a mano (vedi il README tecnico).
- **Regione.** È la sede del beneficiario registrata nell'RNA, non il luogo delle riprese.
- **Fonte non ufficiale.** I dati sono riportati come registrati dalle amministrazioni concedenti, che ne sono responsabili. Per ogni aiuto fanno fede l'atto di concessione e il registro.

## Dati personali

Il RNA pubblica questi dati per obbligo di trasparenza (art. 52 della legge 234/2012). Questo progetto li riusa per finalità di informazione e ricerca, limitandoli a quanto serve:

- le persone fisiche che ricevono aiuti come ditte individuali o professionisti **non sono identificabili** nella dashboard: codice fiscale e nome sono sostituiti da un codice (PF-00001…), e il loro nome è tolto anche dai titoli e dalle descrizioni dei loro progetti;
- i codici fiscali di persone fisiche scritti nei testi liberi sono omessi;
- restano, come li pubblica il RNA, i nomi e i codici fiscali delle imprese costituite come società o altri enti.

Chi trova un errore, o ritiene che un dato che lo riguarda sia sbagliato o trattato in modo non corretto, può chiederne la correzione o la rimozione aprendo una segnalazione nel repository.

---

## Fonti e licenze

- **Dati sugli aiuti.** Registro Nazionale degli Aiuti di Stato, [open data](https://www.incentivitalia.gov.it/open-data/aiuti), Ministero delle Imprese e del Made in Italy – Direzione generale per gli incentivi alle imprese. Licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.it), come indicato nelle [note legali](https://www.incentivitalia.gov.it/note-legali) del portale.
- **Confini regionali.** [openpolis/geojson-italy](https://github.com/openpolis/geojson-italy), licenza CC BY 4.0, semplificati per la mappa.
- **Elaborazione.** Gli script di questo repository; le modifiche ai dati originali sono elencate nella sezione «Metodo e fonti» della dashboard e nel [README tecnico](README_TECNICO.md).
- **Dati elaborati** (il file `data.json` della dashboard e gli export CSV): licenza CC BY 4.0. Chi li riusa deve citare sia il RNA sia questa elaborazione.
- **Codice.** Licenza [MIT](LICENSE). La licenza MIT riguarda solo il codice, non i dati.

### Come citare

> Nicola Sambin, *Aiuti di Stato al cinema*, https://nicolasambin.github.io/aiuti-di-stato-cinema/. Elaborazione su open data del Registro Nazionale degli Aiuti di Stato (Ministero delle Imprese e del Made in Italy), licenza CC BY 4.0. Aiuti a imprese con attività NACE J.59.1, concessi dal 2022.
