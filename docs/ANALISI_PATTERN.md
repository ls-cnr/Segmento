# Analisi: design pattern per il motore di Segmento

Data: 2026-12-26. Stato: **report da discutere**, con le decisioni aperte in §9. Nessuna modifica al codice.

**La domanda:** conviene ristrutturare Segmento con pattern come MVC, Observer e i pattern costruzionali, in vista di due applicazioni sullo stesso motore ([ANALISI_DUE_PRODOTTI.md](ANALISI_DUE_PRODOTTI.md))?

---

## 1. Risposta breve

**Sì, ma in modo mirato.** Il refactoring C1–C6 ha già introdotto diversi pattern, e funzionano. Ne mancano pochi, e sono quelli che impediscono a due applicazioni di condividere il motore.

| Priorità | Intervento | Perché |
|---|---|---|
| **1** | **Editor come oggetto**, non unico e globale | oggi esiste un solo `App`: è l'ostacolo maggiore, e ha già causato un difetto (§3.1) |
| **2** | **Transazioni** per ogni modifica al documento | Annulla e avvisi dipendono da chiamate da ricordare a mano |
| **3** | **Observer con contenuto**: l'avviso dice che cosa è cambiato | senza, il ridisegno parziale non è possibile |
| **4** | **State** per gli strumenti | uno strumento nuovo oggi tocca più file |
| **5** | **Strategy** per layout e disegno dei tipi | toglie Gantt e UML dal motore |
| **6** | **Factory** unica per gli oggetti | un solo punto garantisce oggetti validi |

**MVC è la direzione giusta come regola sulle dipendenze:** il modello non conosce la vista. Non serve applicarlo alla lettera, con un controller per ogni pannello.

**Da evitare:** gerarchie di classi per le forme, Redux o simili, contenitori di dependency injection, un framework per l'interfaccia (§6).

---

## 2. I pattern che ci sono già

| Pattern | Dove | Giudizio |
|---|---|---|
| **Registry** | `Kinds`, `Commands`, `Inspector`, `Interact`, `Fields` | buono, da estendere agli strumenti |
| **Command** | `Commands`: id, `applies`, `enabled`, `run` | buono per lanciare le azioni; non gestisce Annulla |
| **Strategy** | gestori di trascinamento in `js/interact/` | buono |
| **Memento** | `App.checkpoint()` salva l'intero documento come testo | semplice e affidabile, ma costoso con le immagini |
| **Observer** | `App.on(fn)` e `App.listeners` | parziale: l'avviso non dice che cosa è cambiato |
| **Factory Method** | `App.makeShape`, `App.makeLine` | parziale: altri file creano gli oggetti da soli |
| **Adapter** | `native-tauri.js`, importatori ed esportatori | buono |
| **Prototype** | `Model.clone`, stili predefiniti, sagome | buono |
| **Singleton** | `App`, `History`, `UI`, `ModernUI`… | **è il problema principale** |

Si parte quindi da una base con una struttura, non da zero.

---

## 3. Dove il codice soffre

Conteggi sulla 2.0.0, esclusi librerie esterne, testi delle lingue e font. Sono ricavati da ricerche nel testo, quindi vanno letti come ordini di grandezza.

### 3.1 Un solo editor per tutta l'applicazione

`App` ha **304 metodi e 45 campi di stato**. Contiene documento, selezione, zoom, strumento, file aperto, interazione, disegno e interfaccia. `History` è una sola, globale. Quando serve un secondo documento, il codice deve travestire `App`:

- **Schede dei documenti:** a ogni cambio di scheda `documents.js` copia 17 campi fuori e dentro `App`, più la storia. Un campo nuovo dimenticato nell'elenco passerebbe da un documento all'altro.
- **Documenti di prova:** `inScratch` e `diagramPreview` (`js/app/diagrams.js`) svuotano `App`, sostituiscono `render` con una funzione vuota, tolgono gli ascoltatori, lavorano e rimettono tutto a posto.

#### Un difetto reale nato da qui

Quando la storia di Annulla è piena (200 passi), dopo un documento di prova **⌘Z sostituisce il disegno con quello di prova**.

| Passi in Annulla | Dopo un'anteprima e ⌘Z |
|---:|---|
| 50, 199 | corretto: torna indietro di un passo |
| 200, 230 | **il disegno dell'utente sparisce** |

L'ho riprodotto in Chromium e WebKit chiamando `App.diagramPreview`, la funzione usata dall'elenco dello strumento Modello. L'importazione Mermaid usa `inScratch`, che ripristina la storia allo stesso modo, ma non l'ho provata direttamente.

**Causa:** il documento di prova aggiunge un passo alla storia vera, che a 200 elimina il più vecchio. Il ripristino guarda solo la lunghezza, rimasta 200, quindi non si accorge del passo estraneo. Il disegno non è perso, perché `undo()` lo mette prima fra i passi di Ripeti, ma l'utente vede l'area cambiare senza motivo.

La correzione immediata è piccola: salvare e ripristinare una copia della storia, come già si fa per Ripeti. Quella strutturale è avere due editor distinti: il problema non potrebbe esistere.

### 3.2 Modificare il documento è un rito da ricordare

```js
App.checkpoint('Spessore');   // 1. ricordarsi di salvare per Annulla
o.stroke.width = 3;           // 2. modificare direttamente l'oggetto
App.changed();                // 3. ricordarsi di avvisare
```

Il rito compare in circa **165 `checkpoint()` e 197 `changed()`**. Se manca il primo, l'azione non si annulla; se manca il secondo, lo schermo resta vecchio; se l'azione non cambia nulla, resta un passo di Annulla vuoto.

**Circa 60 dei `checkpoint()` stanno nei file dell'interfaccia** (`ui.js`, `ui-inspector.js`, `modern.js`, `inspector-schema.js`, `stylekit.js`). Quella logica oggi non è riutilizzabile da un'altra interfaccia: SegmentoMap dovrebbe riscriverla.

### 3.3 Gli avvisi non dicono che cosa è cambiato

`changed()` ricalcola i layout, ridisegna tutto e chiama gli ascoltatori con al più `{ selection: true }`, `{ zoom: true }` o `{ tool: true }`. Altri **21 punti** scorrono `App.listeners` per conto loro. La selezione si assegna direttamente in una sessantina di punti, e chi lo fa deve ricordarsi di avvisare.

Costo di un cambio di colore a un oggetto, in millisecondi (Apple M2 Pro, senza finestra):

| Oggetti | Disegno, Chromium | Disegno, WebKit | Interfaccia, Chromium | Interfaccia, WebKit |
|---:|---:|---:|---:|---:|
| 100 | 0,8 | 1 | 4,6 | 5 |
| 1 000 | 7 | 10 | 4,5 | 5 |
| 3 000 | 19 | 30 | 4,4 | 6 |

**L'interfaccia non è un problema di velocità:** costa circa 5 ms, qualunque sia il documento, ed è già raggruppata per fotogramma. Il costo che cresce è il disegno. Un Observer più ricco serve quindi soprattutto a **ridisegnare solo ciò che cambia** e a separare le viste, non ad accelerare i pannelli.

### 3.4 Le dipendenze vanno in tutte le direzioni

- Tra 66 moduli ci sono circa **346 dipendenze** e **32 coppie che si usano a vicenda**, per esempio `app.js` con `ui.js` e `render.js` con `computed.js`.
- `app.js` è usato da 39 moduli e a sua volta ne usa 12, fra cui l'interfaccia.
- `render.js` chiede ad `App` il modo di un testo e quali sono gli oggetti complessi: la vista dipende dall'applicazione intera, non solo dal modello.
- `model.js` è quasi pulito: usa il browser per misurare i tracciati e chiede a `Computed` i suoi magneti.

### 3.5 Il tipo si controlla ancora in molti punti

- **Strumenti:** 20 righe con `tool === '…'` in `app.js` e altre 8 in quattro file.
- **Layout:** confronti con `'radial'`, `'orthogonal'`, `'swimlane'`, `'gantt'` in **15 file**, 23 righe nel solo `app/diagrams.js`.
- **Oggetti:** oltre a `makeShape` e `makeLine`, altri 5 file scrivono a mano `{ type: 'shape', … }` (`graffle.js`, `importer.js`, `computed.js`, `ui-stencils.js`, `ui.js`).

---

## 4. MVC: sì, con quale forma

```mermaid
flowchart TD
  V[Vista: area SVG, pannelli, barre, menu] -->|gesti e comandi| C[Controllore: strumenti, trascinamenti, comandi]
  C -->|transazioni| M[Modello: documento, geometria, layout, storia]
  M -->|avvisi: che cosa è cambiato| V
  V -->|legge| M
```

| Strato | Contiene | Può usare | Non può usare |
|---|---|---|---|
| **Modello** | documento, geometria, layout, storia, formati | sé stesso | schermo, editor, interfaccia |
| **Controllore** | `Editor`: selezione, strumento attivo, comandi, trascinamenti | modello | pannelli e barre |
| **Vista del disegno** | SVG del documento e maniglie | modello, stato dell'editor in lettura | pannelli e barre |
| **Vista dell'applicazione** | finestra, pannelli, menu, inspector | tutto, ma modifica solo con comandi e transazioni | – |

I primi tre strati formano il motore comune. L'ultimo è ciò che Segmento e SegmentoMap hanno di diverso: è la garanzia che le due interfacce possano essere davvero diverse.

**Due precisazioni:**
- **La selezione, lo zoom e lo strumento non sono modello.** Non si salvano come contenuto e ogni vista può averne di propri. Stanno nell'`Editor`.
- **Niente controller per pannello.** L'inspector descritto (C4) lega già i campi alle proprietà in modo dichiarativo: basta che scriva con una transazione.

---

## 5. I pattern, uno per uno

### 5.1 Editor come oggetto (al posto del Singleton)

```js
const editor = createEditor({ document, modules });   // stato, selezione e storia propri
const scratch = createEditor({ document: Model.newDocument(), modules }); // nessuna vista
```

- **Risolve:** schede senza copie, anteprime senza travestimenti, più viste, test del motore senza interfaccia.
- **Come arrivarci:** `App` resta, ma diventa un rimando all'editor attivo. Il codice esistente continua a funzionare e si sposta un modulo alla volta.
- **Costo: alto.** È l'intervento più grande, perché `App` è usato da 39 moduli.

### 5.2 Transazioni (Command + Memento)

```js
editor.edit('Spessore', (tx) => {
  tx.update(o, { 'stroke.width': 3 });
});
```

`edit` salva per Annulla, esegue, controlla la validità e avvisa una volta sola. Se la funzione fallisce, il documento torna com'era. Se non cambia nulla, non crea un passo. I trascinamenti aprono la transazione all'inizio e la chiudono al rilascio.

- **Memento resta:** l'istantanea del documento è semplice e robusta. Va tolto solo il peso delle immagini (fase S1). Non propongo comandi con operazione inversa: con i layout automatici, che spostano molti oggetti, sarebbero fragili.
- **Durante la migrazione** `checkpoint()` e `changed()` restano validi, e una modifica fatta alla vecchia maniera si tratta come "è cambiato tutto".
- **Costo: medio.** Il meccanismo è piccolo; i punti da convertire sono molti, ma indipendenti.

### 5.3 Observer con contenuto

```js
editor.on('document', ({ added, changed, removed, structure }) => …);
editor.on('selection', ({ ids }) => …);
editor.on('view', ({ zoom }) => …);
```

- **Risolve:** ridisegno dei soli oggetti cambiati; ogni applicazione collega le sue viste senza che il motore le conosca.
- **Dipende da 5.2:** è la transazione a sapere quali oggetti ha toccato.
- **Regole:** pochi canali fissi, avvisi solo a transazione finita, e `on` restituisce la funzione per smettere di ascoltare. Chi ascolta non modifica il documento, altrimenti si creano cicli difficili da seguire.
- **Attenzione ai layout:** il cambio di una forma può spostarne altre e deviare linee. L'avviso deve comprendere anche questi effetti, altrimenti restano sullo schermo oggetti vecchi.
- **Costo: medio.**

### 5.4 State per gli strumenti

```js
Tools.define('wall', {
  icon: 'wall', key: 'w', cursor: 'crosshair',
  down(editor, p, intents) { … }, move() { … }, up() { … }, cancel() { … },
});
```

Ogni strumento è un oggetto con il suo stato, per esempio i punti già messi dalla polilinea, oggi in `App.pen`. L'editor passa gli eventi allo strumento attivo. Sostituisce la catena di `if` e corrisponde alla fase S2. I gestori di `Interact` restano: uno strumento può avviarne uno.

- **Costo: medio-basso**, con un guadagno immediato per SegmentoMap.

### 5.5 Strategy per layout e disegno

```js
Layout.define('gantt', { defaults, apply, bounds, background, drag, commands });
Kinds.kind('uml', { match, layout: 'uml', draw(o, ctx) { … } });
```

Il motore chiede alla strategia, senza conoscere i nomi. Gantt diventa un modulo e una mappa può definire uno sfondo proprio, per esempio esagonale. Corrisponde alla fase S3.

- **Costo: medio**, soprattutto in `app/diagrams.js`.

### 5.6 Pattern costruzionali

| Pattern | Uso | Giudizio |
|---|---|---|
| **Factory** | `Objects.shape()`, `line()`, `text()` nel motore: id, campi obbligatori e valori predefiniti in un punto solo. Le usano strumenti, importatori e script | **sì**, costo basso |
| **Factory registrata** | `Objects.define('room', …)`: ogni modulo aggiunge i suoi oggetti | **sì**, insieme a 5.5 |
| **Builder** | per oggetti complessi fatti di molte parti: alberi, Gantt, un dungeon generato. Raccoglie nodi e linee e consegna tutto in una transazione | **sì**, ma solo dove c'è già ripetizione: importazione Mermaid, `createDiagram` |
| **Prototype** | già usato per stili e sagome | tenere |
| **Abstract Factory** | famiglie intere di oggetti intercambiabili | **no**: l'elenco dei moduli di ogni applicazione basta |
| **Singleton** | – | **da ridurre**; restano unici i registri, che non hanno stato del documento |

### 5.7 Altri pattern utili

| Pattern | Uso | Quando |
|---|---|---|
| **Flyweight** | una sola copia di ogni immagine, condivisa da oggetti, storia e SVG | subito, fase S1: è il rimedio alle texture lente |
| **Adapter** per la piattaforma | dati salvati, file, finestre e aggiornamenti dietro un'interfaccia unica; il prefisso dei dati diventa un parametro | fase dell'identità |
| **Facade** | un'interfaccia piccola e documentata del motore (`createEditor`, `edit`, `on`, registri) | con la separazione delle cartelle |
| **Composite** | i gruppi annidati ci sono già, con `group` e `parent` | non cambiare: è anche nel formato |

---

## 6. Che cosa eviterei

- **Classi per ogni forma** (`class Rectangle extends Shape`). Gli oggetti oggi sono dati semplici: si salvano, si copiano e si confrontano senza conversioni, e i campi sconosciuti sopravvivono. Tipi e tratti di `Kinds` danno già il comportamento, e un oggetto può averne più di uno: con l'ereditarietà sarebbe più difficile.
- **Redux, Flux o stato immutabile.** Obbligano a riscrivere ogni modifica, comprese quelle dei layout. Transazioni e avvisi danno gran parte dei vantaggi.
- **Un framework per l'interfaccia.** L'interfaccia non è lenta e i test la coprono. Per SegmentoMap la scelta si può riaprire: con il motore separato, la sua interfaccia può usare quello che vuole.
- **Un contenitore di dependency injection.** Passare l'editor come parametro basta.
- **Un bus di eventi generico**, dove chiunque pubblica qualunque cosa: rende impossibile capire chi reagisce a che cosa.
- **Applicare un pattern senza un problema.** Ogni intervento deve togliere un controllo ripetuto, una dipendenza o un difetto possibile.

---

## 7. Piano

Gli interventi non sono un progetto a parte: sono **il modo di realizzare le fasi già previste** in ANALISI_DUE_PRODOTTI §8. Cambia un punto dell'ordine: transazioni e avvisi vengono prima del ridisegno parziale, che ne ha bisogno.

| Passo | Contenuto | Fase collegata | Costo | Finito quando |
|---|---|---|---|---|
| **P0** | correzione del difetto di Annulla (§3.1) | subito, versione 2.0.1 | piccolo | un test con 200 passi e un'anteprima passa |
| **P1** | Flyweight per le immagini | S1 | medio | un passo di Annulla non contiene immagini |
| **P2** | `edit()` e avvisi con contenuto; ridisegno parziale; prime conversioni | S1 | medio | cambiare colore a un oggetto su 3 000 ridisegna un solo nodo |
| **P3** | strumenti come State | S2 | medio | nessun `tool === '…'` fuori dagli strumenti |
| **P4** | Strategy per layout e disegno, Factory degli oggetti | S3 | medio | il motore non nomina Gantt né UML |
| **P5** | `Editor` come oggetto | nuova, dopo S3 | alto | schede e anteprime usano editor distinti; `inScratch` non esiste più |
| **P6** | viste fuori dal motore: l'interfaccia modifica solo con comandi e transazioni | separazione dell'interfaccia | alto | il motore funziona in una pagina con la sola area di disegno |

```mermaid
flowchart LR
  P0[P0 Difetto] --> P1[P1 Immagini] --> P2[P2 Transazioni e avvisi]
  P2 --> P3[P3 Strumenti] --> P4[P4 Layout e Factory] --> P5[P5 Editor] --> P6[P6 Viste]
```

**P5 è il più importante, ma non il primo:** diventa più semplice quando modifiche, strumenti e layout passano già da punti unici.

Se SegmentoMap si fermasse, P0–P4 resterebbero utili a Segmento. P5 e P6 si giustificano soprattutto con la seconda applicazione.

### Rischi

| Rischio | Come si contiene |
|---|---|
| Mesi di ristrutturazione senza novità | ogni passo esce in una 2.x; tra un passo e l'altro si aggiungono funzioni |
| Vecchio e nuovo modo che convivono a lungo | ogni conversione aggiorna un conteggio dei `checkpoint()` rimasti, che può solo scendere |
| Il ridisegno parziale lascia oggetti vecchi sullo schermo | nei test, confronto automatico tra ridisegno parziale e completo |
| Codice più difficile da leggere | si usano i nomi del dominio (`edit`, `Tools`), non quelli dei pattern |
| Regressioni | la suite GUI passa senza modifiche ai test, come in C1–C6 |

---

## 8. Come misurare il risultato

| Misura | Oggi | Obiettivo |
|---|---:|---:|
| Coppie di moduli che si usano a vicenda | 32 | 0 fra motore e interfaccia |
| `checkpoint()` nei file dell'interfaccia | circa 60 | 0 |
| Righe con `tool === '…'` | 28 | 0 fuori dagli strumenti |
| File che confrontano il tipo di layout | 15 | solo i moduli dei layout |
| File che creano oggetti senza Factory | 5 | 0 |
| Cambio di colore con 3 000 oggetti, disegno in WebKit | 30 ms | tempo quasi indipendente dal numero di oggetti |

---

## 9. Decisioni aperte

| N. | Domanda | Proposta |
|---|---|---|
| A1 | Correggere subito il difetto di Annulla? | sì, in una 2.0.1 |
| A2 | Quanta ristrutturazione? | P0–P4 per Segmento; P5–P6 prima del prototipo di SegmentoMap |
| A3 | Annulla con istantanee o con operazioni inverse? | istantanee, senza immagini |
| A4 | Oggetti come dati o come classi? | dati, con comportamento nei registri |
| A5 | Moduli ES (`import`) al posto degli script globali? | non ora: basta il controllo del confine. Da rivalutare quando si creano le cartelle |
