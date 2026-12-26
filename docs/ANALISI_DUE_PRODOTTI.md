# Analisi: Segmento e SegmentoMap, due prodotti su un motore

Data: 2026-12-26. Stato: **analisi da approvare**, con le decisioni aperte in §9. Nessuna modifica al codice.

**SegmentoMap** è un nuovo strumento per disegnare mappe e piante per giochi di ruolo. Nasce da Segmento e ne usa il motore vettoriale. Questo documento dice come far crescere i due prodotti insieme: le correzioni e le novità del motore devono arrivare a entrambi, e ciò che nasce per le mappe deve poter migliorare anche Segmento.

**Già deciso:** SegmentoMap è gratuito e ha la stessa licenza di Segmento (GPL-3.0-or-later). Il codice può quindi essere condiviso senza vincoli.

---

## 1. La proposta in breve

1. **Un solo repository**, con un motore comune, dei moduli e due applicazioni sottili.
2. **Il motore non nomina mai un prodotto.** Se le mappe chiedono un comportamento diverso, il motore offre un punto di estensione.
3. **Versioni separate:** ogni applicazione ha numero, pacchetti e aggiornamenti suoi.
4. **Prima si prepara Segmento**, a passi piccoli che valgono anche da soli. Poi si costruisce un prototipo delle mappe, che dice se il confine è giusto.
5. **Due lavori sul motore vengono prima delle mappe vere:** le immagini condivise nella storia di Annulla e il ridisegno parziale (§5).

### Alternative scartate

| Strada | Perché no |
|---|---|
| Fork del repository | Ogni correzione va riportata a mano. I due codici divergono e dopo qualche mese il riporto non è più pratico. |
| Motore in un repository a parte, come pacchetto | Ogni modifica che tocca motore e applicazione richiede due commit, una pubblicazione e un aggiornamento di versione. Ha senso con più squadre, non con una persona. |
| SegmentoMap come profilo o plugin dentro Segmento | Le mappe chiedono un'interfaccia propria. Dentro Segmento sarebbero nascoste, e i menu dei diagrammi confonderebbero chi disegna mappe. |

Il monorepo non chiude la seconda strada: se un giorno servisse, `engine/` si può estrarre.

---

## 2. Struttura

```mermaid
flowchart TD
  S[apps/segmento] --> D[modules: uml, gantt, mermaid, profili, graffle]
  S --> C[modules condivisi: computed, testo ricco, texture]
  M[apps/segmentomap] --> C
  M --> P[modules: mappa, simboli, generatore]
  D --> E[engine]
  C --> E
  P --> E
```

```
engine/              modello, disegno, registri, interazione, formato .oc, esportazione, inspector
modules/<nome>/      una funzione che si registra da sola: tipi, strumenti, comandi, sezioni, testi, test
apps/segmento/       elenco dei moduli, menu, barra strumenti, nome, icona, aggiornamenti
apps/segmentomap/    lo stesso per le mappe
src-tauri/           guscio nativo comune, con una configurazione per applicazione
```

**Le dipendenze vanno in un solo verso:** applicazione → moduli → motore. Un modulo può dipendere da un altro solo se lo dichiara.

`layout.js` può restare nel motore all'inizio: non usa `App` né `document`, quindi a SegmentoMap costa poco. Estrarlo subito significherebbe toccare 15 righe di `app.js` e 73 di `app/diagrams.js` senza un vantaggio immediato.

---

## 3. Il codice oggi

### Cosa è già pronto

- **Registri** di tipi (`kinds.js`), comandi (`commands.js`), sezioni dell'inspector (`inspector.js`) e trascinamenti (`interact/`): un modulo può aggiungere le sue voci senza toccare gli altri.
- **Il formato `.oc`** conserva i campi sconosciuti a ogni livello (FORMATO §9) e riconosce i file dal contenuto, non dall'estensione.
- **I test GUI** coprono l'interfaccia in Chromium e WebKit: sono la rete per spostare i file.

### Cosa lega ancora il motore a Segmento

| Punto | Dove | Cosa serve |
|---|---|---|
| Strumenti | elenco fisso `TOOLS` in `app.js`, catena di `if (tool === …)` in `onPointerDown`, secondo elenco in `modern.js` | un registro `Tools` |
| Menu | `MENUS`, fisso in `ui.js` | menu composti dall'applicazione con gli id dei comandi |
| Moduli caricati | elenco di `<script>` in `index.html` | un elenco per applicazione |
| Domini nel disegno e nell'interazione | Gantt e UML chiamati per nome in `render.js` e `app.js`; Gantt anche in `modern.js` e `interact/edit.js` | punti di estensione: disegno di un tipo, sfondo di un livello, regola di spostamento |
| Dati salvati | chiavi `segmento.*` e `omniclone.*` in `localStorage` | un prefisso per applicazione |
| Aggiornamenti | indirizzo di `latest.json` fisso in `updater.js` e in `tauri.conf.json` | configurazione dell'applicazione |
| Guscio nativo | "Segmento" nei menu di `main.rs`, identificativo, tipi di file, Quick Look | configurazione dell'applicazione |

**Due vincoli da rispettare:**
- L'identificativo `local.omniclone.app` e le chiavi di Segmento **non si cambiano**: chi ha già l'app perderebbe impostazioni e librerie.
- Sul sito le due versioni web avrebbero la stessa origine (`ls-cnr.github.io`), quindi lo stesso `localStorage`. Senza prefissi diversi si sovrascriverebbero le impostazioni.

---

## 4. Come passano le migliorie da un prodotto all'altro

### Dove va una modifica

1. **Corregge o migliora qualcosa che entrambi usano?** Va nel motore e arriva a tutti e due.
2. **È una funzione nuova che può servire a entrambi?** È un modulo condiviso. Ogni applicazione decide se accenderlo.
3. **Ha senso solo in un dominio?** È un modulo di quel prodotto.
4. **Non è chiaro?** Nasce nel modulo del prodotto che la chiede e si sposta quando serve davvero all'altro. Spostarla dopo costa meno che generalizzare troppo presto.

| Nel motore | Modulo condiviso | Solo SegmentoMap | Solo Segmento |
|---|---|---|---|
| griglie esagonali e isometriche | riempimenti a texture e tratteggi | stanze, muri, porte | UML, Gantt |
| ridisegno parziale | tratti irregolari "a mano" | simboli fantasy | Mermaid, `.graffle` |
| immagini condivise | pennello che sparge simboli | generatore di dungeon | profili di dominio |
| registro degli strumenti | Computed (Lua) | versione master e giocatori, tavoli virtuali | importazione DWG |

Le Computed sono un buon ponte: uno script Lua può disegnare una scala, una torre o un albero parametrico con il motore che esiste già. L'importazione DWG resta fuori da SegmentoMap per il peso: LibreDWG occupa 7,7 MB.

### Regole che impediscono la deriva

- **Un controllo automatico del confine:** uno script fallisce se `engine/` nomina un modulo o un prodotto. Parte con l'elenco delle eccezioni di oggi, che può solo accorciarsi.
- **I test si dividono come il codice.** I test del motore girano in entrambe le applicazioni, quelli di un modulo in quelle che lo usano.
- **Una modifica al motore si unisce solo se passano i test di entrambe.**
- **Lavoro su `main` con rami brevi.** Nessun ramo permanente per prodotto: sarebbe un fork con un altro nome.

### Rilasci

- **Tag:** `v2.1.0` per Segmento, come oggi, e `map-v0.1.0` per SegmentoMap. Il workflow attuale parte solo con `v*`, quindi il secondo tag non lo attiva per errore.
- **Aggiornamenti:** due `latest.json`. Le release di SegmentoMap escono nel suo repository vetrina (qui sotto), quindi ognuno dei due prodotti ha la sua "Latest".
- **Correzioni urgenti:** partono dal tag dell'applicazione interessata, e la correzione torna subito in `main`.
- **Il motore non ha una versione pubblica.** Il formato `.oc` conserva la sua numerazione, unica per i due prodotti.

### README, sito e release: un repository vetrina

GitHub dà a ogni repository una sola README, un solo sito e una sola release "Latest". Il codice resta in un posto solo, le vetrine sono due.

| | `ls-cnr/Segmento` | `ls-cnr/SegmentoMap` |
|---|---|---|
| Contiene | tutto il codice, anche quello delle mappe | README, sito e release, senza codice |
| Sito | `ls-cnr.github.io/Segmento/`, invariato | `ls-cnr.github.io/SegmentoMap/` |
| Segnalazioni | Segmento e motore | mappe |

- **I sorgenti della vetrina** (README, sito, manuale) stanno in `apps/segmentomap/`. Uno script li pubblica; la vetrina non si modifica a mano.
- **Le due README si citano a vicenda** con una sezione breve e un link.
- **Permessi:** il workflow di Segmento pubblica nella vetrina con un token limitato a quel repository, creato dall'utente.
- **Sorgente e GPL:** lo zip che GitHub allega da solo conterrebbe soltanto la vetrina. Ogni release indica quindi il tag `map-v…` in `ls-cnr/Segmento` e allega il sorgente completo di quel tag.
- **Quando:** serve alla prima anteprima pubblica, dopo M1. Le fasi S1–S5 non cambiano.

**Alternativa più semplice:** tutto in `ls-cnr/Segmento`, con una README comune e il sito in `/Segmento/map/`. Non chiede permessi, ma SegmentoMap sembrerebbe un accessorio e le release si mescolerebbero.

---

## 5. Prova di velocità

Le mappe possono avere molti più oggetti di un diagramma e usano immagini ripetute. Ho misurato la 2.0.0 con documenti sintetici.

**Condizioni:** Apple M2 Pro, browser di Playwright senza finestra, 1440 × 880, zoom 185 %. Forme semplici senza testo né ombre, valori mediani in millisecondi. Un fotogramma a 60 Hz dura circa 17 ms.

| Oggetti | Ridisegno completo, Chromium | Ridisegno completo, WebKit | Trascinare una forma, Chromium | Trascinare una forma, WebKit |
|---:|---:|---:|---:|---:|
| 1 000 | 17 | 20 | 3 | 10 |
| 2 000 | 22 | 41 | 5 | 12 |
| 5 000 | 56 | 92 | 10 | 20 |
| 10 000 | 121 | 181 | 23 | 49 |
| 200 con la stessa texture | 282 | **948** | 2 | **538** |

Lo scorrimento della pagina è rimasto a circa 17 ms in tutti i casi.

### Cosa dicono i numeri

1. **SVG regge per le forme semplici.** Fino a 5 000 oggetti il trascinamento sta intorno a un fotogramma. Non serve riscrivere il disegno in canvas o WebGL per cominciare.
2. **Il ridisegno completo è il primo limite.** `App.render()` ricostruisce tutto l'SVG a ogni modifica. A 5 000 oggetti si comincia a sentire. Pesa soprattutto sui muri, che cambiano i vicini mentre si trascinano.
3. **Le texture sono il problema serio, già con 200 oggetti.** Ogni oggetto porta la sua copia dell'immagine dentro l'SVG.
4. **Annulla con le immagini consuma troppa memoria.** Ogni passo salva l'intero documento come testo, immagini comprese, e la storia tiene 200 passi. Con 200 oggetti e una texture ogni passo pesa **57 MB in Chromium e 82 MB in WebKit**: poche decine di modifiche arrivano a diversi gigabyte.

I punti 2, 3 e 4 riguardano anche Segmento, per chi usa molte immagini: correggerli è il primo caso di miglioria nata per le mappe che torna indietro.

### Rimedi

- **Immagini per riferimento:** una tabella delle immagini nel documento aperto; oggetti e storia tengono solo un identificativo. Il file `.oc` fa già così con `asset:`. Nell'SVG, un solo `<pattern>` per texture e scala.
- **Ridisegno parziale:** si aggiornano solo i nodi degli oggetti cambiati. `renderTranslation` lo fa già per gli spostamenti semplici.
- **Terreni come aree, non come caselle:** un prato è una forma con una texture, non mille quadretti.

### Cosa la prova non copre

Non ho misurato la mappa intera visibile a zoom basso, le ombre, i testi, Windows e Linux, né l'app impacchettata. La fase S1 deve ripetere la misura con una mappa realistica.

---

## 6. Il formato dei file

**Proposta: lo stesso formato `.oc`, con estensione `.ocmap` per le mappe.**

- Il contenuto è identico, quindi c'è un solo lettore, un solo scrittore e una sola specifica.
- L'estensione diversa fa aprire ogni file con la sua applicazione. Se entrambe si dichiarassero proprietarie di `.oc`, il sistema ne sceglierebbe una.
- Segmento apre un `.ocmap` e SegmentoMap apre un `.oc`.

**Regola per gli oggetti delle mappe**, la stessa delle Computed: un muro o una stanza si salva come forma normale, con la sua geometria già calcolata e un campo in più, per esempio `map: { kind: "room", … }`. Chi non conosce `map` vede il disegno giusto e conserva il campo.

**Un caso da risolvere:** Segmento sposta una stanza e non aggiorna i dati in `map`. Serve un'impronta della geometria, come quella già usata per la cache delle Computed: se non coincide, SegmentoMap ricalcola dalla forma visibile.

---

## 7. Il primo SegmentoMap

Il prototipo deve verificare il confine tra motore e moduli, non essere un prodotto completo.

**Dentro:** griglia quadrata con aggancio, strumento Stanza, strumento Muro, porta agganciata a un muro, una texture per i pavimenti, dieci simboli, esportazione PNG con la dimensione della casella in pixel.

**Fuori, per ora:** esagoni, generatore di dungeon, luci, livelli del master, esportazione per i tavoli virtuali, importazioni.

**È riuscito se:**
- una pianta di dieci stanze si disegna senza usare strumenti di Segmento nati per i diagrammi;
- in `engine/` non compare nessun riferimento alle mappe;
- il file si apre in Segmento con lo stesso aspetto;
- i test di Segmento passano senza modifiche.

La domanda di progetto più difficile è **come si uniscono i muri**. Il punto di partenza è l'unione di poligoni che Segmento usa già per le operazioni con le forme (`polygon-clipping`).

---

## 8. Piano

Valgono le regole del refactoring (ANALISI_REFACTORING §10.1): fasi piccole, suite completa verde in Chromium e WebKit, REPORT e PIANO aggiornati, nessun cambiamento visibile nelle fasi di solo codice.

| Fase | Contenuto | Vale anche senza SegmentoMap? | Finita quando |
|---|---|---|---|
| **S1 Immagini e ridisegno** | immagini per riferimento in memoria e nella storia; `<pattern>` condivisi; ridisegno parziale; misura ripetibile in `scripts/` | sì | un passo di Annulla non contiene immagini; le misure di §5 migliorano nettamente |
| **S2 Strumenti e menu** | registro `Tools`; menu composti da id di comandi | sì | aggiungere uno strumento non tocca `app.js`, `ui.js` o `modern.js` |
| **S3 Domini fuori dal motore** | punti di estensione per disegno, livelli e spostamento; Gantt, UML, profili e Mermaid diventano moduli; controllo del confine | sì | il motore parte e disegna senza quei moduli |
| **S4 Identità** | nome, prefisso dei dati, aggiornamenti e menu nativi letti dalla configurazione | no | una seconda applicazione vuota si installa accanto a Segmento senza toccarne i dati |
| **S5 Cartelle** | `engine/`, `modules/`, `apps/`; elenco dei moduli per applicazione; test e workflow divisi | in parte | i pacchetti di Segmento sono equivalenti a prima |
| **M1 Prototipo** | §7 | – | criteri di §7 |

```mermaid
flowchart LR
  S1[S1 Immagini e ridisegno] --> M1[M1 Prototipo]
  S2[S2 Strumenti e menu] --> S3[S3 Domini fuori dal motore]
  S3 --> S5[S5 Cartelle]
  S4[S4 Identità] --> S5
  S5 --> M1
```

S1, S2 e S3 possono uscire con le normali versioni 2.x di Segmento, insieme a correzioni e novità. Lo spostamento delle cartelle (S5) va fatto in un momento senza altri lavori aperti, perché tocca quasi tutti i percorsi.

### Rischi

| Rischio | Come si contiene |
|---|---|
| Segmento si ferma mentre si prepara il motore | S1–S3 sono piccole e rilasciabili; tra una fase e l'altra si lavora alle novità |
| Il motore si complica per casi solo immaginati | un punto di estensione nasce solo con due usi reali, o con uno di oggi e uno del prototipo |
| Un rilascio di Segmento aspetta le mappe | le funzioni incomplete stanno in moduli che Segmento non carica |
| Due prodotti da seguire per una persona | SegmentoMap resta un'anteprima (0.x) finché il prototipo non convince |
| Una correzione al motore rompe l'altro prodotto | test del motore in entrambe le applicazioni |

---

## 9. Decisioni aperte

| N. | Domanda | Proposta |
|---|---|---|
| D1 | Un solo repository o due per il codice? | uno |
| D2 | Estensione delle mappe | `.ocmap`, con lo stesso contenuto di `.oc` |
| D3 | Da quale fase cominciare | S1, che risolve un problema già presente in Segmento |
| D4 | Ramo di lavoro dopo la 2.0.0 | chiudere `refactoring` e lavorare su `main` con rami brevi |
| D5 | Chiave di firma degli aggiornamenti | la stessa per le due applicazioni: un solo segreto da custodire |
| D6 | Lingue di SegmentoMap | italiano e inglese dall'inizio, come Segmento |
| D7 | README, sito e release di SegmentoMap | un repository vetrina `ls-cnr/SegmentoMap`, senza codice (§4) |
