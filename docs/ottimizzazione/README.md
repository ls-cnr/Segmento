# Diagrammi dell'ottimizzazione

Diagrammi UML che documentano, fase per fase, il piano di [ANALISI_DUE_PRODOTTI.md](../ANALISI_DUE_PRODOTTI.md) §8. Il lavoro si svolge sul branch `ottimizzazione`. Le fasi precedenti (C1–C6, U1–U4) sono in [docs/refactoring](../refactoring/README.md).

Ogni diagramma esiste come `.oc`, da aprire e modificare in Segmento, e come `.svg`, da leggere su GitHub. Si generano dalle descrizioni in [diagrammi.mjs](diagrammi.mjs):

```bash
node scripts/refactoring-diagrams.mjs F1
```

---

## F1 – Transazioni e avvisi

Una modifica del documento è una funzione passata a `App.edit(nome, fn)` (`js/app/edit.js`). Ne derivano un passo di Annulla, un disegno e un avviso.

- **Nessun effetto, nessun passo:** se il documento resta uguale, il passo si toglie e Ripeti resta.
- **Un errore non lascia modifiche a metà:** il documento torna com'era.
- **Una modifica dentro un'altra** ne fa parte. Per i gesti che durano, come i cursori, ci sono `App.begin(nome)` e `commit()`.
- **L'avviso dice che cosa è cambiato:** `App.on('document', ({ changes }) => …)`, con gli id degli oggetti aggiunti, cambiati e tolti, compresi quelli spostati dai layout. I cambi si calcolano solo se qualcuno li legge. Gli altri canali sono `selection`, `view` e `tool`.

**Chi modifica e chi ascolta** — [F1-transazioni-classi.oc](F1-transazioni-classi.oc)

![F1 – transazioni](F1-transazioni-classi.svg)

**Cambiare lo spessore dall'inspector** — [F1-sequenza-spessore.oc](F1-sequenza-spessore.oc)

![F1 – sequenza](F1-sequenza-spessore.svg)

**Convertiti:** inspector, livelli, stili, sagome, parametri dei layout, Computed e tabella dei dati. Le chiamate a `checkpoint()` nel resto del codice sono 128 e possono solo diminuire: lo controlla il test 66.10. Menu e strumenti si convertono in F3, i layout in F4.

---

## F2 – Immagini condivise e ridisegno parziale

Due moduli nuovi, senza cambi nel documento né nei file.

- **`js/images.js` (Flyweight):** ogni immagine esiste una volta sola. I passi di Annulla ne tengono il nome (`shared-image:n`) e lo schermo la disegna da un indirizzo breve (`blob:`). Salvataggio ed esportazione usano sempre i dati veri. Quando si chiude una scheda, le immagini che nessuno usa più si dimenticano.
- **`js/scene.js`:** `Render.canvasParts()` descrive l'area come elenco di pezzi, uno per oggetto. `Scene.draw()` sostituisce solo quelli il cui SVG è cambiato. Così si aggiornano da sé anche le linee collegate, i salti e gli oggetti spostati da un layout, senza sapere in anticipo che cosa è cambiato.
- **Chi tocca i nodi a mano** lo dichiara con `move`, `replace` o `reset`.

**I due moduli e chi li usa** — [F2-disegno-classi.oc](F2-disegno-classi.oc)

![F2 – disegno](F2-disegno-classi.svg)

**Cambiare un colore** — [F2-sequenza-colore.oc](F2-sequenza-colore.oc)

![F2 – sequenza](F2-sequenza-colore.svg)

**Verifica:** con `SCENE_CHECK=1` ogni caso della suite confronta, dopo ogni disegno, lo schermo con un ridisegno completo. Le misure prima e dopo sono in [ANALISI_DUE_PRODOTTI.md](../ANALISI_DUE_PRODOTTI.md) §5 e si ripetono con `node scripts/misura-disegno.mjs`.

---

## F3 – Strumenti e menu

Due registri. Chi li usa non nomina nessuno strumento e nessuna posizione di menu.

- **`js/tools/tools.js` (State):** ogni strumento è un oggetto dichiarato con `Tools.define(id, …)`, in un file di `js/tools/`. Dice dove compare (pulsante, tasto), che stile prende il nuovo oggetto, i suoi suggerimenti e che cosa fa con clic, movimento, doppio clic e tasti. I campi di stato che dichiara si azzerano quando si cambia strumento.
- **`js/menus.js` e `js/menu-layout.js`:** le voci sono comandi con un id; la disposizione è un elenco di id. Un'altra applicazione può scrivere la sua, o aggiungere voci con `Menus.insert()`.
- **Il trascinamento non cambia:** lo strumento lo avvia con `K.start()`, poi prosegue nei gestori di `js/interact/`.

**I registri e chi li usa** — [F3-strumenti-classi.oc](F3-strumenti-classi.oc)

![F3 – strumenti](F3-strumenti-classi.svg)

**Un clic con lo strumento Linea** — [F3-sequenza-clic.oc](F3-sequenza-clic.oc)

![F3 – sequenza](F3-sequenza-clic.svg)

**Verifica:** menu, scorciatoie, elenco degli strumenti, comandi e pulsanti della barra, estratti dall'app prima e dopo, sono identici. Le chiamate a `checkpoint()` scendono da 128 a 112.

**Restano fuori:** la modalità Linee guida, che è un modo e non uno strumento, e i menu contestuali, ancora scritti in `ui.js`.

---

## F4 – Layout, tipi e moduli

Il motore non sa più che cosa sono un Gantt, una classe UML, un profilo o Mermaid: chiede a tre registri.

- **`Layout.define(tipo, …)` (Strategy, `js/layout.js`):** un layout dichiara come dispone gli oggetti, che cosa disegna dietro e davanti, i passi del trascinamento, i suoi comandi e i suoi parametri. I quattro del motore si registrano allo stesso modo del Gantt.
- **`Kinds.diagram(nome, …)` e `Kinds.drawing(nome, …)` (`js/kinds.js`):** i tipi di oggetto complesso, con il diagramma di partenza e le regole, e gli oggetti con un disegno proprio, come una classe UML. Elenchi, barra dei Comandi e anteprime ne derivano. `App.hook(oggetto, nome, …)` chiede al modulo del tipo.
- **`Objects` (Factory, `js/objects.js`):** l'unico punto che dà a un oggetto nuovo id, campi obbligatori e stile. Lo usano strumenti, importatori, Computed e stencil.

**Il motore e i moduli** — [F4-moduli-classi.oc](F4-moduli-classi.oc)

![F4 – moduli](F4-moduli-classi.svg)

**Una modifica in un Gantt** — [F4-sequenza-disegno.oc](F4-sequenza-disegno.oc)

![F4 – sequenza](F4-sequenza-disegno.svg)

| Modulo | File | Senza |
|---|---|---|
| Gantt | `js/gantt.js`, `gantt-app.js`, `gantt-xlsx.js` | le barre restano forme, senza griglia |
| UML | `js/uml.js`, `js/app/uml.js` | le classi restano rettangoli, senza scomparti |
| Profili | `js/profile*.js`, `js/app/script.js` | uno Script resta un diagramma con il suo layout |
| Mermaid | `js/mermaid.js`, `js/mermaid-export.js` | un grafo DOT entra come forme |

**Verifica:** per ognuno degli otto tipi, documento, SVG, schermo, barra e inspector sono stati estratti prima e dopo in sette momenti (creazione, aggiunte, spostamento, conversione…): identici. Cambia solo l'ordine interno in cui si registrano comandi e tipi. Le chiamate a `checkpoint()` scendono da 112 a 103.

**Restano nel motore:**

- **le regole delle sequenze dentro il layout a corsie** (`js/layout.js`, `js/render.js`): linee di vita e attivazioni sono intrecciate al calcolo delle corsie, e separarle ora costerebbe più di quanto rende;
- **i parametri dei quattro layout** nell'inspector (`js/modern.js`), che passano con l'interfaccia in F6;
- **il formato `.oc`** (`js/ogclone.js`), che deve conoscere Gantt e Script per scrivere la versione giusta del file;
- **la palette dei tipi di uno Script** negli stencil, che compare solo se il modulo c'è.

La Factory con tipi registrati (`Objects.define`) e il Builder previsti dall'analisi non sono stati fatti: oggi nessuno li userebbe. Si valutano con le stanze di SegmentoMap.

---

## F6 – Il core senza interfaccia

Il core è l'insieme dei file che SegmentoMap importerà. L'elenco è in [core.json](../../core.json): 53 script e un foglio di stile.

- **`Shell` (`js/shell.js`):** tutto ciò che il core chiede all'applicazione sta in un oggetto solo: scorciatoie, barra, pannelli, schede, altri formati, scelte degli strumenti. Ogni voce ha una risposta predefinita innocua, quindi il core funziona anche da solo.
- **Le risposte di Segmento** sono in `js/segmento-shell.js`. SegmentoMap avrà un file uguale, con le sue.
- **`js/inspector-objects.js`:** le sezioni dell'inspector per connessioni multiple e oggetti complessi, prima dentro `js/app/multipart.js` e `js/app/diagrams.js`.
- **`css/core.css`:** gli stili dell'area di disegno, prima in `app.css` e `modern.css`.
- **Righelli facoltativi,** e file caricati a richiesta (formule, script) cercati accanto al core, in qualunque cartella sia.

**Il core e le due applicazioni** — [F6-core-classi.oc](F6-core-classi.oc)

![F6 – core](F6-core-classi.svg)

**Una scorciatoia e un modo con la sua barra** — [F6-sequenza-shell.oc](F6-sequenza-shell.oc)

![F6 – sequenza](F6-sequenza-shell.svg)

**Verifica:** in una pagina con la sola area di disegno si disegna, sposta, scrive, annulla, dispone, esporta, salva e riapre. Gli stili calcolati di 970 elementi, in chiaro e in scuro, sono identici a prima. Un test controlla che nessun file del core nomini un oggetto definito fuori.

**Cambia per chi usa Segmento:** nel riquadro delle misure, «= 3 oggetti» è ora tradotto in inglese. Era scritto sempre in italiano.

**Restano fuori dal core:** l'inspector e i suoi campi (`js/inspector.js`, `js/fields.js`), utili anche a SegmentoMap ma ancora legati agli stili di Segmento; il pannello di esportazione, che sta in `js/export.js` ma senza gli stili di Segmento non è presentabile; l'importazione; i parametri dei layout in `js/modern.js` e i menu del clic destro in `js/ui.js`, che sono interfaccia.

**Identità (parte di F7).** `Product` (`js/product.js`) contiene nome, estensione e prefisso delle preferenze. Un'altra app li dichiara in `window.PRODUCT` prima di caricare il core (test 71.8).

**Difetto trovato e corretto:** nel browser, «Apri» a volte non apriva la finestra di scelta del file, perché l'elemento creato per aprirla poteva essere eliminato prima. Ora resta nella pagina fino alla scelta (`App.pickFile`), anche per le immagini e per i dati delle forme Computed. Riguarda solo i browser senza la finestra di sistema moderna, come Safari e Firefox; l'app installata usa un'altra strada.
