# Analisi: Segmento e SegmentoMap, due prodotti su un motore

Data: 2026-12-26. Stato: **analisi da approvare**, con le decisioni aperte in §10. Nessuna modifica al codice.

**SegmentoMap** è un nuovo strumento per disegnare mappe e piante per giochi di ruolo. Nasce da Segmento e ne usa il motore vettoriale. Questo documento dice come far crescere i due prodotti insieme: le correzioni e le novità del motore devono arrivare a entrambi, e ciò che nasce per le mappe deve poter migliorare anche Segmento.

**Già deciso:** SegmentoMap è gratuito e ha la stessa licenza di Segmento (GPL-3.0-or-later). Il codice può quindi essere condiviso senza vincoli.

---

## 1. La proposta in breve

1. **Un solo repository**, con un motore comune, dei moduli e due applicazioni sottili.
2. **Il motore non nomina mai un prodotto.** Se le mappe chiedono un comportamento diverso, il motore offre un punto di estensione.
3. **Versioni separate:** ogni applicazione ha numero, pacchetti e aggiornamenti suoi.
4. **Prima si prepara Segmento**, a passi piccoli che valgono anche da soli. Poi si costruisce un prototipo delle mappe, che dice se il confine è giusto.
5. **Due lavori sul motore vengono prima delle mappe vere:** le immagini condivise nella storia di Annulla e il ridisegno parziale (§5, fase F2).

### Alternative scartate

| Strada | Perché no |
|---|---|
| Fork senza collegamento | Ogni correzione va riportata a mano. I due codici divergono e dopo qualche mese il riporto non è più pratico. La variante collegata è invece una vera controproposta: §9. |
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
- **Quando:** serve alla prima anteprima pubblica, dopo il prototipo (F8). Le altre fasi non cambiano.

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

### Dopo la fase F2

Stessa macchina, `node scripts/misura-disegno.mjs`, tempi in ms fino al fotogramma, prima e dopo. La «mappa» ha 3 000 elementi tutti visibili: forme, linee, etichette e 6 texture su un oggetto ogni cinque.

| Prova | Chromium | WebKit |
|---|---:|---:|
| Un colore, 5 000 forme | 84 → 37 | 117 → 30 |
| Un colore, 10 000 forme | 155 → 69 | 229 → 45 |
| Un colore, 200 con la stessa texture | 351 → 25 | 1 214 → 17 |
| Un colore, mappa | 1 180 → 30 | 3 737 → 24 |
| Ridisegno completo, 10 000 forme | 125 → 146 | 207 → 195 |
| Ridisegno completo, mappa | 972 → 78 | 3 571 → 457 |
| Passo di Annulla, 200 con la stessa texture | 57 MB → 140 KB | 82 MB → 140 KB |
| Passo di Annulla, mappa | 171 → 1,8 MB | 247 → 1,8 MB |

- **I `<pattern>` condivisi non servono:** provati a parte, non sono più veloci di un indirizzo breve (`blob:`) in ogni oggetto.
- **Il ridisegno completo resta** quando si apre un documento, si cambia area o scheda e alla fine del trascinamento di un intero livello. In Chromium, con molte forme semplici, costa circa il 15% in più di prima.

### Cosa la prova non copre

Non ho misurato la mappa intera visibile a zoom basso, le ombre, i testi, Windows e Linux, né l'app impacchettata. La mappa intera visibile è stata poi misurata nella fase F2 (tabella qui sopra).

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

Rivisto il 2026-12-26. È l'unico piano dei lavori: comprende gli interventi di [ANALISI_PATTERN.md](ANALISI_PATTERN.md) e sostituisce le numerazioni precedenti (S1–S5, M1 e P0–P6).

Valgono le regole del refactoring (ANALISI_REFACTORING §10.1): fasi piccole, suite completa verde in Chromium e WebKit, REPORT e PIANO aggiornati, nessun cambiamento visibile nelle fasi di solo codice.

**Criterio dell'ordine:** prima ciò che semplifica il resto, poi gli interventi costosi, poi la seconda applicazione.

| Fase | Contenuto | Costo | Serve anche solo a Segmento? | Finita quando |
|---|---|---|---|---|
| **F0 Difetto di Annulla** | la storia resta intatta dopo un documento di prova | piccolo | sì | **fatta** (2026-12-26), test 65.1 e 65.2 |
| **F1 Transazioni e avvisi** | `edit()` al posto di `checkpoint()` e `changed()`; l'avviso dice che cosa è cambiato; prime conversioni | medio | sì | **fatta** (2026-12-26): le modifiche dell'inspector passano da `edit()`; un'azione senza effetto non crea un passo |
| **F2 Immagini e ridisegno** | una sola copia di ogni immagine; ridisegno dei soli oggetti cambiati; misura ripetibile in `scripts/misura-disegno.mjs` | medio | sì | **fatta** (2026-12-26): un passo di Annulla non contiene immagini; un cambio di colore ridisegna un solo oggetto (misure nel §5) |
| **F3 Strumenti e menu** | ogni strumento è un oggetto con il suo stato; menu composti da id di comandi | medio | sì | **fatta** (2026-12-26): un test definisce da fuori uno strumento e una voce di menu e li usa, senza toccare `app.js`, `ui.js` o `modern.js` |
| **F4 Layout, tipi e Factory** | layout e disegno dei tipi come strategie registrate; Factory degli oggetti; Gantt, UML, profili e Mermaid diventano moduli; controllo del confine | medio | sì | **fatta** (2026-12-26): senza quei moduli il motore parte e disegna, e un test lo controlla insieme al confine |
| **F5 Editor come oggetto** (rimandata, 2026-12-26) | documento, selezione, storia e strumento in un `Editor`, non più in un solo `App` globale | **alto** | in parte | schede e anteprime usano editor distinti; `inScratch` non esiste più |
| **F6 Interfaccia fuori dal motore** | il core chiede all'applicazione ciò che gli serve con `Shell` (`js/shell.js`) e non nomina barre, pannelli o finestre; l'elenco dei suoi file è `core.json` | medio | no | **fatta** (2026-12-26): il core funziona in una pagina con la sola area di disegno, anche da un'altra cartella; test 71.1–71.7 |
| **F7 Identità e cartelle** | nome, prefisso dei dati, aggiornamenti e menu nativi dalla configurazione; poi `engine/`, `modules/`, `apps/` | medio | no | una seconda applicazione vuota si installa accanto a Segmento senza toccarne i dati; i pacchetti di Segmento sono equivalenti a prima |
| **F8 Prototipo di SegmentoMap** | §7, con un'interfaccia sua | medio | – | criteri di §7 |

```mermaid
flowchart LR
  F1[F1 Transazioni e avvisi] --> F2[F2 Immagini e ridisegno]
  F1 --> F3[F3 Strumenti e menu]
  F3 --> F4[F4 Layout, tipi, Factory]
  F4 --> F6[F6 Core senza interfaccia]
  F4 -.-> F5[F5 Editor, rimandata]
  F6 --> F7[F7 Identità e cartelle]
  F7 --> F8[F8 Prototipo]
  F2 --> F8
```

Il lavoro si svolge sul branch `ottimizzazione`, con i diagrammi di ogni fase in [docs/ottimizzazione](ottimizzazione/README.md).

### Perché questo ordine

- **F1 è la prima** perché le altre ci si appoggiano: il ridisegno parziale deve sapere che cosa è cambiato, e strumenti e layout nuovi nascono già con il modo nuovo di modificare il documento.
- **F2 non è un prerequisito di F3–F5.** Riguarda velocità e memoria, e può scambiarsi con F3. La parte delle immagini non dipende nemmeno da F1: si può anticipare se qualcuno segnala problemi con documenti pieni di immagini.
- **F5 è la più importante e la più costosa**, quindi viene dopo F1, F3 e F4, che la semplificano. Quando modifiche, strumenti e layout passano da pochi punti, togliere l'`App` globale significa cambiare quei punti, non 39 moduli.
- **F6 non richiede F5** (corretto il 2026-12-26): vedi [ANALISI_EDITOR.md](ANALISI_EDITOR.md) per che cosa darebbe F5, con rischi e vantaggi.

**Aggiornamento del 2026-12-26.** F1–F4 escono con la 2.0.1. F5 è rimandata: SegmentoMap ha la sua pagina e quindi la sua `App`, e non ha bisogno di più editor insieme. F6 non la richiede: è stata fatta subito dopo, perché decide quali file si importano in SegmentoMap (§9). Poi F7, per la parte che serve al prototipo, e F8. Il branch di F6 è `core`.

**Dopo F4 ci si ferma a valutare:** fino a lì ogni fase serve comunque a Segmento. F5–F7 si affrontano se SegmentoMap è confermato.

F1–F4 possono uscire con le normali versioni 2.x di Segmento, insieme a correzioni e novità. Lo spostamento delle cartelle (F7) va fatto in un momento senza altri lavori aperti, perché tocca quasi tutti i percorsi.

### Rischi

| Rischio | Come si contiene |
|---|---|
| Segmento si ferma mentre si prepara il motore | F1–F4 sono piccole e rilasciabili; tra una fase e l'altra si lavora alle novità |
| Il motore si complica per casi solo immaginati | un punto di estensione nasce solo con due usi reali, o con uno di oggi e uno del prototipo |
| Un rilascio di Segmento aspetta le mappe | le funzioni incomplete stanno in moduli che Segmento non carica |
| Due prodotti da seguire per una persona | SegmentoMap resta un'anteprima (0.x) finché il prototipo non convince |
| Una correzione al motore rompe l'altro prodotto | test del motore in entrambe le applicazioni |

---

## 9. Controsoluzione: un repository clone collegato

SegmentoMap sta in un repository suo, `ls-cnr/SegmentoMap`, che nasce come copia di Segmento **con tutta la sua storia**. Quando il motore di Segmento cambia, SegmentoMap importa le modifiche.

### Si può fare?

Sì. Il collegamento è di Git: grazie alla storia comune, Git sa quali modifiche mancano e unisce solo quelle.

| Modo | Come funziona | Adatto? |
|---|---|---|
| **Clone con `upstream`** | un repository normale che ha Segmento come secondo remoto | **sì**, è la forma proposta qui |
| Fork di GitHub | come sopra, più la scritta "forked from" e il pulsante *Sync fork* | in parte: a quanto mi risulta GitHub non permette il fork nello stesso account, servirebbe un'organizzazione (da verificare). Il pulsante non basta quando ci sono conflitti: si passa da una pull request |
| Repository modello (*template*) | copia i file senza la storia | no: le importazioni successive non avrebbero una base comune |

### Come si lavora

```mermaid
flowchart LR
  S[ls-cnr/Segmento, main] -->|merge regolare| M[ls-cnr/SegmentoMap, main]
  M -->|solo commit sul motore, cherry-pick o pull request| S
```

Preparazione, una volta sola, nella copia locale di SegmentoMap:

```bash
git remote add upstream git@github.com:ls-cnr/Segmento.git
git config remote.upstream.tagOpt --no-tags
```

A ogni importazione:

```bash
git fetch upstream
git switch -c importa-segmento
git merge upstream/main
```

Poi si risolvono i conflitti, si lanciano i test e si unisce a `main`. Un workflow può aprire da solo la pull request di importazione, per esempio ogni settimana.

**I tag di Segmento non vanno importati:** un tag `v2.1.0` inviato a SegmentoMap farebbe partire il suo workflow di rilascio, copiato da Segmento. È il motivo di `--no-tags`.

### Regole necessarie

1. **Il motore si modifica in Segmento.** Se una correzione nasce lavorando alle mappe, si porta prima in Segmento e poi si importa.
2. **Un commit tocca il motore oppure le mappe, mai entrambi.** Altrimenti non si può portare indietro.
3. **SegmentoMap aggiunge file e cambia il meno possibile quelli esistenti.** I moduli di Segmento che non servono si tolgono dall'elenco dei moduli caricati, non dal disco: cancellarli creerebbe un conflitto ogni volta che Segmento li modifica.
4. **Si importa spesso**, almeno a ogni versione di Segmento.

### Quanti conflitti aspettarsi

Un conflitto nasce quando entrambi i repository cambiano le stesse righe. Ecco quanto si sono mossi, nei 132 commit dalla 1.0.0 a oggi, i file che SegmentoMap dovrebbe modificare **con la struttura attuale**:

| File | Commit | Perché SegmentoMap lo toccherebbe |
|---|---:|---|
| `js/locales/it.js` | 72 | testi degli strumenti nuovi |
| `js/modern.js` | 49 | barra degli strumenti |
| `js/app.js` | 42 | strumenti e puntatore |
| `js/render.js` | 34 | disegno di muri e griglie |
| `js/ui.js` | 33 | menu |
| `index.html` | 31 | elenco dei moduli |

Non tutti darebbero un conflitto, ma sono i file più attivi. **Le fasi F3 e F4 riducono molto il problema**, perché strumenti, menu e disegni nuovi finiscono in file propri. F1–F4 servono quindi in entrambe le soluzioni.

C'è poi un rischio che Git non segnala: una modifica al motore si unisce senza conflitti ma rompe le mappe. Lo scoprono solo i test di SegmentoMap, e solo al momento dell'importazione.

### Confronto

| | Repository unico (§2) | Clone collegato |
|---|---|---|
| Correzione al motore → SegmentoMap | immediata | alla prossima importazione |
| Miglioria dalle mappe → Segmento | immediata | commit separato da riportare |
| Rottura dell'altro prodotto | si vede prima di unire | si vede dopo, all'importazione |
| README, sito, release, segnalazioni | serve il repository vetrina (D7) | **già separati**, senza token né vetrina |
| Sorgente allegato alle release (GPL) | da allegare apposta | **già corretto** |
| Libertà di cambiare SegmentoMap | limitata dal motore comune | **piena**, ma ogni differenza si paga nelle importazioni |
| Spostamento delle cartelle (F7) | necessario | si può evitare |
| Lavoro ricorrente | nessuno | importazioni, conflitti, riporti |
| Se un prodotto si ferma | il suo codice resta e va mantenuto o tolto | l'altro non se ne accorge |

### Valutazione

Il clone collegato è praticabile e risolve meglio la parte pubblica: due prodotti, due repository completi. È più debole sull'obiettivo principale, cioè **migliorie in entrambe le direzioni**: verso SegmentoMap richiede un'operazione periodica, verso Segmento richiede disciplina a ogni commit.

- **Conviene il repository unico** se il motore cambia spesso per tutti e due, come nei primi mesi di SegmentoMap.
- **Conviene il clone** se SegmentoMap deve prendere una strada molto sua, o se passa a un altro gruppo di sviluppo.

La proposta resta il repository unico con la vetrina. **La scelta però può aspettare:** F1–F4 si fanno in Segmento e sono uguali nei due casi. Dopo F4 si può provare un clone, contare i conflitti veri e decidere. Passare poi dal repository unico al clone è facile; il contrario costa di più, perché vanno riconciliate le differenze accumulate.

### Il core importato (scelta del 2026-12-26)

Nelle prossime settimane si lavora soprattutto a SegmentoMap, e Segmento si tocca per le funzioni del core. Con un verso solo, da Segmento a SegmentoMap, i due repository reggono. Rispetto al clone cambia una cosa: **si importa solo il core**, non tutto Segmento, quindi interfaccia, Gantt e UML non arrivano e non creano conflitti.

- **Che cosa è il core:** i file elencati in `core.json`, nell'ordine in cui si caricano.
- **Come si importa:** uno script di SegmentoMap (`npm run core:update`) legge `core.json` a un commit di Segmento, ne estrae i file con `git archive` in `core/` e annota il commit e le impronte dei file.
- **Regola 1:** in SegmentoMap il core non si modifica. Un test ricalcola le impronte e fallisce se un file è diverso.
- **Regola 2:** le funzioni del core si fanno in Segmento, con i suoi test, poi si importano. Vale anche per i difetti trovati lavorando alle mappe. Non serve aspettare una release.
- **Regola 3:** le regole stanno in un `CLAUDE.md` in ciascun repository, non nella memoria di chi ci lavora.

Se le importazioni diventano un peso, le due cartelle si possono riunire in un repository solo.

**Identità (parte di F7, fatta il 2026-12-26).** `js/product.js` dice al core quale app è: nome scritto nei file, estensione dei documenti, prefisso delle preferenze. Senza indicazioni è Segmento, con le chiavi di sempre. SegmentoMap usa `.ocmap` e il prefisso `segmentomap/`: sul web le due app stanno sotto lo stesso `ls-cnr.github.io` e condividono `localStorage`. Resta il ponte nativo (`js/native-tauri.js`), che si affronta con l'app installabile di SegmentoMap.

**In locale** SegmentoMap sta accanto a Segmento, in `../segmento_map`.

---

## 10. Decisioni aperte

| N. | Domanda | Proposta |
|---|---|---|
| D1 | Codice in un repository unico o in due (§9)? | **due repository** (2026-12-26): SegmentoMap importa solo il core di Segmento, vedi «Il core importato» nel §9 |
| D2 | Estensione delle mappe | `.ocmap`, con lo stesso contenuto di `.oc`; usata dal prototipo, si può cambiare fino alla prima versione pubblica |
| D3 | Da quale fase cominciare | deciso: F1, transazioni e avvisi |
| D4 | Ramo di lavoro dopo la 2.0.0 | deciso il 2026-12-26: `refactoring` è chiuso, le fasi F1–F8 si fanno sul branch `ottimizzazione` |
| D5 | Chiave di firma degli aggiornamenti | la stessa per le due applicazioni: un solo segreto da custodire |
| D6 | Lingue di SegmentoMap | italiano e inglese dall'inizio, come Segmento |
| D7 | README, sito e release di SegmentoMap | nel suo repository `ls-cnr/SegmentoMap`, che ora contiene anche il codice: la vetrina separata non serve più |
