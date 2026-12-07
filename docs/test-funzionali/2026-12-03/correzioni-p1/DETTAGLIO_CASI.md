# Riesecuzione dopo le correzioni P1

| Ambiente | Caso | Variante | Esito | Dettaglio errore |
| --- | --- | --- | --- | --- |
| Nativo | P1-F01 | salvataggio incompleto impedisce chiusura e il successivo salva tutte le modifiche | PASS |  |
| Nativo | P1-F01 | salvataggio precedente non ripulisce un altro documento | PASS |  |
| Nativo | P1-F01 | testo iniziato durante salvataggio resta da salvare | PASS |  |
| Nativo | P1-F01 | annullamento Save As conserva modifiche e percorso | PASS |  |
| Nativo | P1-F02 | testo libero undo redo e annullamento editor | PASS |  |
| Nativo | P1-F03 | Bézier duplica incolla e indipendenza delle maniglie | PASS |  |
| Nativo | P1-F05 | blocco oggetto e layer: comandi e maniglie | PASS |  |
| Nativo | P1-F06 | nessuna creazione con tutti i layer indisponibili e fallback valido | PASS |  |
| Nativo | P1-F07 | Delete misto conserva aggancio bloccato; undo redo coerenti | PASS |  |
| Nativo | P1-F08 | elimina layer congela estremità e conserva Bézier e cronologia | PASS |  |
| Nativo | P1-F14 | collisioni nomi case sanitizzazione suffissi e ZIP | PASS |  |
| Nativo | P1-F15 | Unicode PDF EPS con glifi e mappa testo | PASS |  |
| Nativo | P1-F15 | fallback glifo di sistema e PDF su più canvas | PASS |  |
| Nativo | DOC-02 | salva e riapre D1 dal disco | PASS |  |
| Nativo | DOC-03 | aggiornamento file esistente | PASS |  |
| Nativo | DOC-09 | D2 multicanvas e layer round trip | PASS |  |
| Nativo | DOC-10 | modifica durante scrittura con ritardo controllato | PASS |  |
| Nativo | OBJ-01 | forma per trascinamento e clic | PASS |  |
| Nativo | OBJ-02 | tutte le sagome tramite inspector | PASS |  |
| Nativo | OBJ-03 | selezione singola e modificatori | PASS |  |
| Nativo | OBJ-04 | marquee in entrambe le direzioni | PASS |  |
| Nativo | OBJ-05 | sposta singolo multiplo e frecce Shift | PASS |  |
| Nativo | OBJ-06 | otto maniglie e proporzioni | PASS |  |
| Nativo | OBJ-06 | ridimensionamento forma ruotata | PASS |  |
| Nativo | OBJ-07 | geometria inspector | PASS |  |
| Nativo | OBJ-08 | rotazione e flip con immagine e testo persistenti | PASS |  |
| Nativo | OBJ-09 | copia incolla duplica taglia indipendenti | PASS |  |
| Nativo | OBJ-10 | ordine front back forward backward | PASS |  |
| Nativo | OBJ-11 | sei allineamenti e due distribuzioni | PASS |  |
| Nativo | OBJ-12 | elimina annulla ripeti con connessioni | PASS |  |
| Nativo | TXT-01 | testo libero multilinea accenti | PASS |  |
| Nativo | TXT-02 | editor forma e linea da doppio clic | PASS |  |
| Nativo | TXT-03 | annulla modifica testo libero | PASS |  |
| Nativo | TXT-04 | font singolo multiplo e label linea | FAIL | Label linea perde grassetto: null != "700" |
| Nativo | TXT-05 | allineamenti testo e wrapping nella forma | PASS |  |
| Nativo | TXT-06 | overflow crop resize nel canvas | PASS |  |
| Nativo | TXT-07 | testo vuoto e uscita senza cambiamenti | FAIL | Uscire senza cambiare il testo marca il documento come modificato |
| Nativo | STY-01 | riempimenti esposti e parametri | PASS |  |
| Nativo | STY-02 | bordi pattern cap join | PASS |  |
| Nativo | STY-03 | ombra parametri e fronte retro | FAIL | Shadow In Front produce lo stesso markup di Shadow Beneath |
| Nativo | STY-04 | copy style brush e tray | PASS |  |
| Nativo | STY-05 | stili strumento e nuovi documenti | PASS |  |
| Nativo | LIN-01 | connessioni dopo move e resize | PASS |  |
| Nativo | LIN-02 | aggancio a contorni non rettangolari e ruotati | FAIL | Expected 175, got 200 |
| Nativo | LIN-03 | quattro tipi di linea | PASS |  |
| Nativo | LIN-04 | aggiunta modifica rimozione punti per tipo | PASS |  |
| Nativo | LIN-05 | maniglie e Smooth Sharp | PASS |  |
| Nativo | LIN-06 | duplica e incolla Bézier con maniglie | PASS |  |
| Nativo | LIN-07 | inserimento Bézier conserva profilo | PASS |  |
| Nativo | LIN-08 | inversione Bézier conserva profilo | FAIL | Il profilo cambia invertendo la Bézier |
| Nativo | LIN-09 | copia diagramma e linea singola | PASS |  |
| Nativo | LIN-10 | elimina forma e annulla | PASS |  |
| Nativo | LIN-10 | elimina layer e annulla | PASS |  |
| Nativo | LIN-11 | tutte le punte e scale | PASS |  |
| Nativo | LIN-12 | None Four Eight e connessioni disabilitate | FAIL | Numero magneti non segue inspector: 4 != 0 |
| Nativo | ORG-01 | canvas creazione rename copia cancellazione | PASS |  |
| Nativo | ORG-02 | layer create rename reorder duplicate delete | PASS |  |
| Nativo | ORG-03 | visibilità layer | PASS |  |
| Nativo | ORG-04 | blocco forma e tutti i comandi | PASS |  |
| Nativo | ORG-05 | blocco linea maniglie e reverse | PASS |  |
| Nativo | ORG-06 | creazione con tutti i layer bloccati | PASS |  |
| Nativo | ORG-06 | creazione con tutti i layer nascosti | PASS |  |
| Nativo | ORG-06 | fallback a layer modificabile | PASS |  |
| Nativo | ORG-07 | elimina selezione mista mantiene connessione protetta | PASS |  |
| Nativo | ORG-08 | copia layer canvas con connessioni | PASS |  |
| Nativo | ORG-09 | esclusione layer non stampabili negli export | PASS |  |
| Nativo | ORG-10 | sidebar tab ricerca selezione | PASS |  |
| Nativo | CAN-01 | Flexible nei quattro versi | PASS |  |
| Nativo | CAN-02 | Fixed due per due pagine | PASS |  |
| Nativo | CAN-03 | Fit Objects comprende ingombro ruotato | FAIL | Ingombro ruotato non incluso: {"x":100,"y":50,"w":300,"h":20} |
| Nativo | CAN-04 | conversioni unità non ridimensionano oggetti | PASS |  |
| Nativo | CAN-05 | griglia snap creazione move resize | PASS |  |
| Nativo | CAN-06 | Smart Guides attive e disattive | PASS |  |
| Nativo | CAN-07 | guide righelli spostamento eliminazione | PASS |  |
| Nativo | CAN-08 | zoom fit selezione actual size | PASS |  |
| Nativo | CAN-09 | hand spazio pannelli senza mutazioni | PASS |  |
| Nativo | TLS-01 | strumenti singolo uso e persistenti | PASS |  |
| Nativo | TLS-02 | Pen aperto chiuso e annullato | PASS |  |
| Nativo | TLS-03 | Rubber Stamp forma e linea libera | PASS |  |
| Nativo | TLS-04 | ricerca e inserimento stencil | PASS |  |
| Nativo | TLS-05 | Diagram quattro direzioni | PASS |  |
| Nativo | LAY-01 | quattro algoritmi e quattro direzioni | PASS |  |
| Nativo | LAY-02 | cicli e blocchi | PASS |  |
| Nativo | LAY-02 | Force separa nodi coincidenti | FAIL | Force lascia i due nodi perfettamente sovrapposti |
| Nativo | LAY-03 | Automatic Layout dopo nuovi collegamenti | FAIL | Automatic Layout non viene richiamato dalla creazione di linee tramite il canvas |
| Nativo | ACT-01 | browse next prev canvas layer | PASS |  |
| Nativo | ACT-02 | note dati proprietà su due oggetti e round trip | PASS |  |
| Nativo | IMG-01 | importazione PNG via drop e placement | PASS |  |
| Nativo | IMG-02 | sfondo salva riapre rimuove | PASS |  |
| Nativo | DEF-01 | default stili griglia unità dimensioni | PASS |  |
| Nativo | DEF-01 | default immagine di sfondo | FAIL | Immagine di sfondo non ereditata dal nuovo documento |
| Nativo | DEF-02 | ripristino factory conserva documento salvato | PASS |  |
| Nativo | EXP-01 | genera tutti i nove formati grafici | PASS |  |
| Nativo | EXP-02 | export nativo modificabile | PASS |  |
| Nativo | EXP-03 | aree documento canvas pagina selezione | PASS |  |
| Nativo | EXP-04 | ritaglio selezione con rotazione ombra bordo | PASS |  |
| Nativo | EXP-05 | trasparenza opaca e attiva | PASS |  |
| Nativo | EXP-06 | 72 144 ppi e conversione ppcm | PASS |  |
| Nativo | EXP-07 | scale suffissi e qualità JPEG | PASS |  |
| Nativo | EXP-08 | nomi canvas duplicati e caratteri sostituiti | PASS |  |
| Nativo | EXP-08 | PDF multipagina | PASS |  |
| Nativo | EXP-09 | inclusione non stampabili e nascosti | PASS |  |
| Nativo | EXP-10 | Print Grid con griglia invisibile editor | FAIL | Print Grid ignorato quando Show Grid è disattivato |
| Nativo | EXP-11 | testo internazionale e Clip to Shape | FAIL | Export SVG ignora Clip to Shape |
| Nativo | EXP-12 | matrice stili raster vettoriale | PASS |  |
| Nativo | EXP-13 | note PDF e PSD multilayer | PASS |  |
| Nativo | EXP-14 | ZIP di più file | PASS |  |
| Nativo | HIS-01 | sequenza composta undo redo | PASS |  |
| Nativo | HIS-02 | nuova azione elimina redo | PASS |  |
| Nativo | HIS-03 | canvas layer undo e destinazione nuova forma | PASS |  |
| Nativo | HIS-04 | nuovo documento azzera cronologia | PASS |  |
| Nativo | UI-01 | pulsanti e menu selezione copia undo | PASS |  |
| Nativo | UI-03 | menu contestuali bersagli | PASS |  |
| Nativo | USE-01 | reattività 100 500 1000 oggetti | PASS |  |
| Nativo | USE-02 | 1000 oggetti copia annulla salva riapri export | PASS |  |
| Nativo | DOC-01 | New crea seconda finestra vuota | PASS |  |
| Web | P1-F02 | testo libero undo redo e annullamento editor | PASS |  |
| Web | P1-F03 | Bézier duplica incolla e indipendenza delle maniglie | PASS |  |
| Web | P1-F05 | blocco oggetto e layer: comandi e maniglie | PASS |  |
| Web | P1-F06 | nessuna creazione con tutti i layer indisponibili e fallback valido | PASS |  |
| Web | P1-F07 | Delete misto conserva aggancio bloccato; undo redo coerenti | PASS |  |
| Web | P1-F08 | elimina layer congela estremità e conserva Bézier e cronologia | PASS |  |
| Web | P1-F14 | collisioni nomi case sanitizzazione suffissi e ZIP | PASS |  |
| Web | P1-F15 | Unicode PDF EPS con glifi e mappa testo | PASS |  |
| Web | P1-F15 | fallback glifo di sistema e PDF su più canvas | PASS |  |
| Web | OBJ-01 | forma per trascinamento e clic | PASS |  |
| Web | OBJ-02 | tutte le sagome tramite inspector | PASS |  |
| Web | OBJ-03 | selezione singola e modificatori | PASS |  |
| Web | OBJ-04 | marquee in entrambe le direzioni | PASS |  |
| Web | OBJ-05 | sposta singolo multiplo e frecce Shift | PASS |  |
| Web | OBJ-06 | otto maniglie e proporzioni | PASS |  |
| Web | OBJ-06 | ridimensionamento forma ruotata | PASS |  |
| Web | OBJ-07 | geometria inspector | PASS |  |
| Web | OBJ-08 | rotazione e flip con immagine e testo persistenti | PASS |  |
| Web | OBJ-09 | copia incolla duplica taglia indipendenti | PASS |  |
| Web | OBJ-10 | ordine front back forward backward | PASS |  |
| Web | OBJ-11 | sei allineamenti e due distribuzioni | PASS |  |
| Web | OBJ-12 | elimina annulla ripeti con connessioni | PASS |  |
| Web | TXT-01 | testo libero multilinea accenti | PASS |  |
| Web | TXT-02 | editor forma e linea da doppio clic | PASS |  |
| Web | TXT-03 | annulla modifica testo libero | PASS |  |
| Web | TXT-04 | font singolo multiplo e label linea | FAIL | Label linea perde grassetto: null != "700" |
| Web | TXT-05 | allineamenti testo e wrapping nella forma | PASS |  |
| Web | TXT-06 | overflow crop resize nel canvas | PASS |  |
| Web | TXT-07 | testo vuoto e uscita senza cambiamenti | FAIL | Uscire senza cambiare il testo marca il documento come modificato |
| Web | STY-01 | riempimenti esposti e parametri | PASS |  |
| Web | STY-02 | bordi pattern cap join | PASS |  |
| Web | STY-03 | ombra parametri e fronte retro | FAIL | Shadow In Front produce lo stesso markup di Shadow Beneath |
| Web | STY-04 | copy style brush e tray | PASS |  |
| Web | STY-05 | stili strumento e nuovi documenti | PASS |  |
| Web | LIN-01 | connessioni dopo move e resize | PASS |  |
| Web | LIN-02 | aggancio a contorni non rettangolari e ruotati | FAIL | Expected 175, got 200 |
| Web | LIN-03 | quattro tipi di linea | PASS |  |
| Web | LIN-04 | aggiunta modifica rimozione punti per tipo | PASS |  |
| Web | LIN-05 | maniglie e Smooth Sharp | PASS |  |
| Web | LIN-06 | duplica e incolla Bézier con maniglie | PASS |  |
| Web | LIN-07 | inserimento Bézier conserva profilo | PASS |  |
| Web | LIN-08 | inversione Bézier conserva profilo | FAIL | Il profilo cambia invertendo la Bézier |
| Web | LIN-09 | copia diagramma e linea singola | PASS |  |
| Web | LIN-10 | elimina forma e annulla | PASS |  |
| Web | LIN-10 | elimina layer e annulla | PASS |  |
| Web | LIN-11 | tutte le punte e scale | PASS |  |
| Web | LIN-12 | None Four Eight e connessioni disabilitate | FAIL | Numero magneti non segue inspector: 4 != 0 |
| Web | ORG-01 | canvas creazione rename copia cancellazione | PASS |  |
| Web | ORG-02 | layer create rename reorder duplicate delete | PASS |  |
| Web | ORG-03 | visibilità layer | PASS |  |
| Web | ORG-04 | blocco forma e tutti i comandi | PASS |  |
| Web | ORG-05 | blocco linea maniglie e reverse | PASS |  |
| Web | ORG-06 | creazione con tutti i layer bloccati | PASS |  |
| Web | ORG-06 | creazione con tutti i layer nascosti | PASS |  |
| Web | ORG-06 | fallback a layer modificabile | PASS |  |
| Web | ORG-07 | elimina selezione mista mantiene connessione protetta | PASS |  |
| Web | ORG-08 | copia layer canvas con connessioni | PASS |  |
| Web | ORG-09 | esclusione layer non stampabili negli export | PASS |  |
| Web | ORG-10 | sidebar tab ricerca selezione | PASS |  |
| Web | CAN-01 | Flexible nei quattro versi | PASS |  |
| Web | CAN-02 | Fixed due per due pagine | PASS |  |
| Web | CAN-03 | Fit Objects comprende ingombro ruotato | FAIL | Ingombro ruotato non incluso: {"x":100,"y":50,"w":300,"h":20} |
| Web | CAN-04 | conversioni unità non ridimensionano oggetti | PASS |  |
| Web | CAN-05 | griglia snap creazione move resize | PASS |  |
| Web | CAN-06 | Smart Guides attive e disattive | PASS |  |
| Web | CAN-07 | guide righelli spostamento eliminazione | PASS |  |
| Web | CAN-08 | zoom fit selezione actual size | PASS |  |
| Web | CAN-09 | hand spazio pannelli senza mutazioni | PASS |  |
| Web | TLS-01 | strumenti singolo uso e persistenti | PASS |  |
| Web | TLS-02 | Pen aperto chiuso e annullato | PASS |  |
| Web | TLS-03 | Rubber Stamp forma e linea libera | PASS |  |
| Web | TLS-04 | ricerca e inserimento stencil | PASS |  |
| Web | TLS-05 | Diagram quattro direzioni | PASS |  |
| Web | LAY-01 | quattro algoritmi e quattro direzioni | PASS |  |
| Web | LAY-02 | cicli e blocchi | PASS |  |
| Web | LAY-02 | Force separa nodi coincidenti | FAIL | Force lascia i due nodi perfettamente sovrapposti |
| Web | LAY-03 | Automatic Layout dopo nuovi collegamenti | FAIL | Automatic Layout non viene richiamato dalla creazione di linee tramite il canvas |
| Web | ACT-01 | browse next prev canvas layer | PASS |  |
| Web | ACT-02 | note dati proprietà su due oggetti e round trip | PASS |  |
| Web | IMG-01 | importazione PNG via drop e placement | PASS |  |
| Web | IMG-02 | sfondo salva riapre rimuove | PASS |  |
| Web | DEF-01 | default stili griglia unità dimensioni | PASS |  |
| Web | DEF-01 | default immagine di sfondo | FAIL | Immagine di sfondo non ereditata dal nuovo documento |
| Web | DEF-02 | ripristino factory conserva documento salvato | PASS |  |
| Web | EXP-01 | genera tutti i nove formati grafici | PASS |  |
| Web | EXP-02 | export nativo modificabile | PASS |  |
| Web | EXP-03 | aree documento canvas pagina selezione | PASS |  |
| Web | EXP-04 | ritaglio selezione con rotazione ombra bordo | PASS |  |
| Web | EXP-05 | trasparenza opaca e attiva | PASS |  |
| Web | EXP-06 | 72 144 ppi e conversione ppcm | PASS |  |
| Web | EXP-07 | scale suffissi e qualità JPEG | PASS |  |
| Web | EXP-08 | nomi canvas duplicati e caratteri sostituiti | PASS |  |
| Web | EXP-08 | PDF multipagina | PASS |  |
| Web | EXP-09 | inclusione non stampabili e nascosti | PASS |  |
| Web | EXP-10 | Print Grid con griglia invisibile editor | FAIL | Print Grid ignorato quando Show Grid è disattivato |
| Web | EXP-11 | testo internazionale e Clip to Shape | FAIL | Export SVG ignora Clip to Shape |
| Web | EXP-12 | matrice stili raster vettoriale | PASS |  |
| Web | EXP-13 | note PDF e PSD multilayer | PASS |  |
| Web | EXP-14 | ZIP di più file | PASS |  |
| Web | HIS-01 | sequenza composta undo redo | PASS |  |
| Web | HIS-02 | nuova azione elimina redo | PASS |  |
| Web | HIS-03 | canvas layer undo e destinazione nuova forma | PASS |  |
| Web | HIS-04 | nuovo documento azzera cronologia | PASS |  |
| Web | UI-01 | pulsanti e menu selezione copia undo | PASS |  |
| Web | UI-03 | menu contestuali bersagli | PASS |  |
| Web | USE-01 | reattività 100 500 1000 oggetti | PASS |  |
