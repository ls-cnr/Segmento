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
