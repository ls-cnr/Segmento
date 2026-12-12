# Diagrammi del refactoring

Diagrammi UML che documentano, fase per fase, il refactoring descritto in [ANALISI_REFACTORING.md](../ANALISI_REFACTORING.md) §10. Il lavoro si svolge sul branch `refactoring`.

Ogni diagramma esiste in due forme:
- **`.oc`**: documento di Segmento, da aprire e modificare nell'app;
- **`.svg`**: la stessa immagine, da leggere qui su GitHub.

I diagrammi si generano con Segmento stesso, a partire dalle descrizioni in [diagrammi.mjs](diagrammi.mjs):

```bash
node scripts/refactoring-diagrams.mjs C1
```

Senza argomento li rigenera tutti; con un prefisso (`C1`, `C2`…) solo quelli della fase.

---

## C1 – Registro dei tipi

Il registro (`js/kinds.js`) dice cosa è un oggetto e cosa ci si può fare. I moduli vi scrivono all'avvio; il resto dell'app gli fa domande invece di controllare i campi degli oggetti.

**Chi scrive e chi legge** — [C1-registro-classi.oc](C1-registro-classi.oc)

![C1 – registro](C1-registro-classi.svg)

**Tratti e capacità** — [C1-tratti-capacita.oc](C1-tratti-capacita.oc). Un oggetto ha un solo *tipo* (il primo che corrisponde, dal più specifico: decide le sezioni dell'inspector) e più *tratti* (linea, testo, bloccato, parte di una sagoma…). Una capacità vale se nessuno dei suoi tratti la toglie.

![C1 – tratti](C1-tratti-capacita.svg)

**Un esempio di domanda al registro** — [C1-sequenza-testo.oc](C1-sequenza-testo.oc)

![C1 – sequenza](C1-sequenza-testo.svg)

## C2 – Registro dei comandi

Il registro (`js/commands.js`) raccoglie ogni azione dell'interfaccia con un id (`computed.convert`, `arrange.group`, `layout.add-child`…). Menu, scorciatoie, inspector, barra Strumenti, barra del layout e pannello Comandi la eseguono con `Commands.run(id)`, che prima chiede al comando se riguarda la selezione (`applies`) e se si può eseguire (`enabled`).

**Chi scrive e chi legge** — [C2-registro-comandi.oc](C2-registro-comandi.oc). Le voci dei menu sono già comandi: `Commands.adoptMenus(MENUS)` le registra così come sono (lo stesso oggetto), e `MENUS` resta solo la disposizione dei menu.

![C2 – registro](C2-registro-comandi.svg)

**Un esempio: il pulsante «Converti in disegno»** — [C2-sequenza-converti.oc](C2-sequenza-converti.oc)

![C2 – sequenza](C2-sequenza-converti.svg)

## C3 – Catalogo dei campi

Il catalogo (`js/fields.js`) costruisce i campi ripetuti: il selettore di colore (`colorInput`, l'unico dell'app), il pozzetto dell'inspector, i campioni della tavolozza, numero, lunghezza, cursore, quadrante, menu, casella, e due campi composti: il modulo delle proprietà dichiarate (`form`) e la tabella dei dati (`table`), usati sia dalle Computed shape sia dagli attributi dei profili degli Script.

**Chi usa il catalogo** — [C3-catalogo-campi.oc](C3-catalogo-campi.oc)

![C3 – catalogo](C3-catalogo-campi.svg)

## C4 – Inspector descritto

Ogni sezione dell'inspector è una descrizione nel registro `js/inspector.js`: titolo, campi (dal catalogo di C3), come mostra la selezione (`update`) e i suoi eventi. Quali sezioni mostra un tipo di selezione, in che ordine e con quale intestazione è la sua **disposizione**, nel registro dei tipi (`Kinds.layout`). L'inspector (`modern.js`) chiede ai due registri e non conosce più nessun tipo di oggetto.

**Sezioni e disposizioni** — [C4-inspector-descritto.oc](C4-inspector-descritto.oc)

![C4 – inspector descritto](C4-inspector-descritto.svg)

**Selezionare una torta** — [C4-sequenza-selezione.oc](C4-sequenza-selezione.oc)

![C4 – selezione di una torta](C4-sequenza-selezione.svg)

## C5 – Interazione a gestori

Ogni tipo di trascinamento (spostare, ridimensionare, disegnare una linea, spostare un nodo di un oggetto complesso…) ha un gestore in `js/interact/`. Quando il puntatore scende, `app.js` decide quale trascinamento comincia; poi passa soltanto il puntatore al gestore. I tasti modificatori si leggono in un punto solo e diventano intenzioni (`constrain`, `alternate`, `free`, `special`), con la mappa di oggi; ogni gestore dichiara anche che cosa fa ciascun tasto, per la barra dei Comandi di U1.

**Registro e gestori** — [C5-gestori.oc](C5-gestori.oc)

![C5 – gestori](C5-gestori.svg)

**Ridimensionare con ⇧** — [C5-sequenza-ridimensiona.oc](C5-sequenza-ridimensiona.oc)

![C5 – ridimensionare con ⇧](C5-sequenza-ridimensiona.svg)

## C6 – Una sola interfaccia e file divisi

Il vecchio percorso dell'interfaccia (`ModernUI.legacy`, `callLegacy`) non c'è più, e i file troppo grandi sono divisi per dominio. Da `app.js` escono 11 moduli in `js/app/`, ciascuno con i suoi metodi, tipi, comandi e sezioni dell'inspector; da `ui.js` escono l'inspector classico (`ui-inspector.js`) e gli stencil (`ui-stencils.js`); da `computed.js` i preset Lua (`computed-presets.js`). Nessun file supera 1500 righe.

**Moduli** — [C6-moduli.oc](C6-moduli.oc)

![C6 – moduli](C6-moduli.svg)

**Il pannello Livelli senza il vecchio percorso** — [C6-sequenza-livelli.oc](C6-sequenza-livelli.oc)

![C6 – pannello Livelli](C6-sequenza-livelli.svg)

## U1 – Barra dei Comandi

La barra in alto compare per ogni selezione e per gli strumenti di disegno. Ha tre parti: i comandi della selezione (quelli in vista per il suo tipo, poi «Altro ▾»), la sezione dell'oggetto complesso (la vecchia barra del layout) e cosa fanno ⇧, ⌥, ⌘ e ⇧⌥ in quel momento; durante il trascinamento il tasto premuto si accende. I comandi vengono dal registro, quindi sono gli stessi dei menu e del pannello Comandi.

**La barra e i registri** — [U1-barra-comandi.oc](U1-barra-comandi.oc)

![U1 – barra dei Comandi](U1-barra-comandi.svg)

**Selezionare una forma e trascinarla con ⇧** — [U1-sequenza-tasti.oc](U1-sequenza-tasti.oc)

![U1 – i tasti](U1-sequenza-tasti.svg)

## U2 – Strumenti statici

La barra a sinistra contiene solo strumenti e pannelli e non cambia più con la selezione. Editor punti, Primo piano, Sfondo, Oggetti simili e connessi sono nella barra dei Comandi; le Linee guida nella barra in basso. Linea è un gruppo con Linea e Multipart, e lo strumento Multipart collega una forma di origine a più destinazioni con un clic su ciascuna.

**Ogni zona il suo ruolo** — [U2-zone.oc](U2-zone.oc)

![U2 – zone](U2-zone.svg)

**Lo strumento Multipart** — [U2-sequenza-multipart.oc](U2-sequenza-multipart.oc)

![U2 – strumento Multipart](U2-sequenza-multipart.svg)

## U3 – Inspector solo proprietà

L'inspector mostra solo campi e note. Raggruppa, operazioni con le forme, Converti in disegno, Modifica script…, Modifica profilo…, la libreria dei profili, + Ramo, Inverti, Stacca e Rendi copia stanno solo nella barra dei Comandi; le condizioni che disattivavano i pulsanti sono passate ai comandi.

**Sezioni e comandi** — [U3-inspector-barra.oc](U3-inspector-barra.oc)

![U3 – inspector e barra](U3-inspector-barra.svg)

## U4 – Grammatica dei modificatori

Un significato per tasto: ⇧ vincola, ⌥ variante, ⌘ ignora le regole (anche il magnete delle linee, prima su ⌥, e il «diventa figlio»), ⇧⌥ speciale. «Ignora le regole» è ⌘ sul Mac e Ctrl negli altri sistemi.

**I quattro tasti** — [U4-grammatica-tasti.oc](U4-grammatica-tasti.oc)

![U4 – grammatica dei tasti](U4-grammatica-tasti.svg)
