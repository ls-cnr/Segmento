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
