# Risultati Set Image ed etichette

| Ambiente | Caso | Variante | Esito | Errore |
| --- | --- | --- | --- | --- |
| nativo | P1-F01 | salvataggio incompleto impedisce chiusura e il successivo salva tutte le modifiche | PASS |  |
| nativo | P1-F01 | salvataggio precedente non ripulisce un altro documento | PASS |  |
| nativo | P1-F01 | testo iniziato durante salvataggio resta da salvare | PASS |  |
| nativo | P1-F01 | annullamento Save As conserva modifiche e percorso | PASS |  |
| nativo | P1-F02 | testo libero undo redo e annullamento editor | PASS |  |
| nativo | P1-F03 | Bézier duplica incolla e indipendenza delle maniglie | PASS |  |
| nativo | P1-F05 | blocco oggetto e layer: comandi e maniglie | PASS |  |
| nativo | P1-F06 | nessuna creazione con tutti i layer indisponibili e fallback valido | PASS |  |
| nativo | P1-F07 | Delete misto conserva aggancio bloccato; undo redo coerenti | PASS |  |
| nativo | P1-F08 | elimina layer congela estremità e conserva Bézier e cronologia | PASS |  |
| nativo | P1-F14 | collisioni nomi case sanitizzazione suffissi e ZIP | PASS |  |
| nativo | P1-F15 | Unicode PDF EPS con glifi e mappa testo | PASS |  |
| nativo | P1-F15 | fallback glifo di sistema e PDF su più canvas | PASS |  |
| nativo | P2-F04 | Reverse doppio e profilo Bézier collegata con cronologia | PASS |  |
| nativo | P2-F09 | agganci a sagome ruotate e specchiate | PASS |  |
| nativo | P2-F10 | ingombro rotazioni arbitrarie e zoom selezione | PASS |  |
| nativo | P2-F11 | magneti sul contorno ruotato e disattivati | PASS |  |
| nativo | P2-F12 | Automatic Layout e Undo in una transazione per connessione e incolla | PASS |  |
| nativo | P2-F13 | Force separa quattro nodi coincidenti e conserva blocco | PASS |  |
| nativo | P2-F16 | ritaglio del testo su rombo esportato | PASS |  |
| nativo | P2-F17 | pattern ombra sfumata sottolineatura su sfondo colorato | PASS |  |
| nativo | P2-F18 | label linea grassetto corsivo e sottolineatura negli export | PASS |  |
| nativo | P2-F19 | Print Grid con livelli non stampabili inclusi | PASS |  |
| nativo | P2-F20 | PSD con tre layer distinti ed esclusioni | PASS |  |
| nativo | P2-F21 | sfondo nei default e indipendenza fra canvas | PASS |  |
| nativo | P2-F23 | ombre fronte retro differiscono nei pixel | PASS |  |
| nativo | USR-F24 | Set Image mantiene box vuoto bianco, geometria e cronologia | PASS |  |
| nativo | USR-F24 | Set Image multiplo con box diversi e selezione cambiata durante scelta | PASS |  |
| nativo | USR-F24 | Set Image ignora oggetto bloccato durante scelta e nuovo documento | PASS |  |
| nativo | USR-F25 | strumento Testo crea etichetta della linea senza testo separato | PASS |  |
| nativo | USR-F25 | editor e label sul centro del percorso, anche con linea spezzata | PASS |  |
| nativo | USR-F25 | label multilinea segue connessione, copia, salvataggio ed export | PASS |  |
| nativo | USR-F25 | clic su label non aggiunge punti; linea bloccata non modificabile | PASS |  |
| nativo | DOC-02 | salva e riapre D1 dal disco | PASS |  |
| nativo | DOC-03 | aggiornamento file esistente | PASS |  |
| nativo | DOC-09 | D2 multicanvas e layer round trip | PASS |  |
| nativo | DOC-10 | modifica durante scrittura con ritardo controllato | PASS |  |
| nativo | OBJ-01 | forma per trascinamento e clic | PASS |  |
| nativo | OBJ-02 | tutte le sagome tramite inspector | PASS |  |
| nativo | OBJ-03 | selezione singola e modificatori | PASS |  |
| nativo | OBJ-04 | marquee in entrambe le direzioni | PASS |  |
| nativo | OBJ-05 | sposta singolo multiplo e frecce Shift | PASS |  |
| nativo | OBJ-06 | otto maniglie e proporzioni | PASS |  |
| nativo | OBJ-06 | ridimensionamento forma ruotata | PASS |  |
| nativo | OBJ-07 | geometria inspector | PASS |  |
| nativo | OBJ-08 | rotazione e flip con immagine e testo persistenti | PASS |  |
| nativo | OBJ-09 | copia incolla duplica taglia indipendenti | PASS |  |
| nativo | OBJ-10 | ordine front back forward backward | PASS |  |
| nativo | OBJ-11 | sei allineamenti e due distribuzioni | PASS |  |
| nativo | OBJ-12 | elimina annulla ripeti con connessioni | PASS |  |
| nativo | TXT-01 | testo libero multilinea accenti | PASS |  |
| nativo | TXT-02 | editor forma e linea da doppio clic | PASS |  |
| nativo | TXT-03 | annulla modifica testo libero | PASS |  |
| nativo | TXT-04 | font singolo multiplo e label linea | PASS |  |
| nativo | TXT-05 | allineamenti testo e wrapping nella forma | PASS |  |
| nativo | TXT-06 | overflow crop resize nel canvas | PASS |  |
| nativo | TXT-07 | testo vuoto e uscita senza cambiamenti | FAIL | Uscire senza cambiare il testo marca il documento come modificato |
| nativo | STY-01 | riempimenti esposti e parametri | PASS |  |
| nativo | STY-02 | bordi pattern cap join | PASS |  |
| nativo | STY-03 | ombra parametri e fronte retro | PASS |  |
| nativo | STY-04 | copy style brush e tray | PASS |  |
| nativo | STY-05 | stili strumento e nuovi documenti | PASS |  |
| nativo | LIN-01 | connessioni dopo move e resize | PASS |  |
| nativo | LIN-02 | aggancio a contorni non rettangolari e ruotati | PASS |  |
| nativo | LIN-03 | quattro tipi di linea | PASS |  |
| nativo | LIN-04 | aggiunta modifica rimozione punti per tipo | PASS |  |
| nativo | LIN-05 | maniglie e Smooth Sharp | PASS |  |
| nativo | LIN-06 | duplica e incolla Bézier con maniglie | PASS |  |
| nativo | LIN-07 | inserimento Bézier conserva profilo | PASS |  |
| nativo | LIN-08 | inversione Bézier conserva profilo | PASS |  |
| nativo | LIN-09 | copia diagramma e linea singola | PASS |  |
| nativo | LIN-10 | elimina forma e annulla | PASS |  |
| nativo | LIN-10 | elimina layer e annulla | PASS |  |
| nativo | LIN-11 | tutte le punte e scale | PASS |  |
| nativo | LIN-12 | None Four Eight e connessioni disabilitate | PASS |  |
| nativo | ORG-01 | canvas creazione rename copia cancellazione | PASS |  |
| nativo | ORG-02 | layer create rename reorder duplicate delete | PASS |  |
| nativo | ORG-03 | visibilità layer | PASS |  |
| nativo | ORG-04 | blocco forma e tutti i comandi | PASS |  |
| nativo | ORG-05 | blocco linea maniglie e reverse | PASS |  |
| nativo | ORG-06 | creazione con tutti i layer bloccati | PASS |  |
| nativo | ORG-06 | creazione con tutti i layer nascosti | PASS |  |
| nativo | ORG-06 | fallback a layer modificabile | PASS |  |
| nativo | ORG-07 | elimina selezione mista mantiene connessione protetta | PASS |  |
| nativo | ORG-08 | copia layer canvas con connessioni | PASS |  |
| nativo | ORG-09 | esclusione layer non stampabili negli export | PASS |  |
| nativo | ORG-10 | sidebar tab ricerca selezione | PASS |  |
| nativo | CAN-01 | Flexible nei quattro versi | PASS |  |
| nativo | CAN-02 | Fixed due per due pagine | PASS |  |
| nativo | CAN-03 | Fit Objects comprende ingombro ruotato | PASS |  |
| nativo | CAN-04 | conversioni unità non ridimensionano oggetti | PASS |  |
| nativo | CAN-05 | griglia snap creazione move resize | PASS |  |
| nativo | CAN-06 | Smart Guides attive e disattive | PASS |  |
| nativo | CAN-07 | guide righelli spostamento eliminazione | PASS |  |
| nativo | CAN-08 | zoom fit selezione actual size | PASS |  |
| nativo | CAN-09 | hand spazio pannelli senza mutazioni | PASS |  |
| nativo | TLS-01 | strumenti singolo uso e persistenti | PASS |  |
| nativo | TLS-02 | Pen aperto chiuso e annullato | PASS |  |
| nativo | TLS-03 | Rubber Stamp forma e linea libera | PASS |  |
| nativo | TLS-04 | ricerca e inserimento stencil | PASS |  |
| nativo | TLS-05 | Diagram quattro direzioni | PASS |  |
| nativo | LAY-01 | quattro algoritmi e quattro direzioni | PASS |  |
| nativo | LAY-02 | cicli e blocchi | PASS |  |
| nativo | LAY-02 | Force separa nodi coincidenti | PASS |  |
| nativo | LAY-03 | Automatic Layout dopo nuovi collegamenti | PASS |  |
| nativo | ACT-01 | browse next prev canvas layer | PASS |  |
| nativo | ACT-02 | note dati proprietà su due oggetti e round trip | PASS |  |
| nativo | IMG-01 | importazione PNG via drop e placement | PASS |  |
| nativo | IMG-02 | sfondo salva riapre rimuove | PASS |  |
| nativo | DEF-01 | default stili griglia unità dimensioni | PASS |  |
| nativo | DEF-01 | default immagine di sfondo | PASS |  |
| nativo | DEF-02 | ripristino factory conserva documento salvato | PASS |  |
| nativo | EXP-01 | genera tutti i nove formati grafici | PASS |  |
| nativo | EXP-02 | export nativo modificabile | PASS |  |
| nativo | EXP-03 | aree documento canvas pagina selezione | PASS |  |
| nativo | EXP-04 | ritaglio selezione con rotazione ombra bordo | PASS |  |
| nativo | EXP-05 | trasparenza opaca e attiva | PASS |  |
| nativo | EXP-06 | 72 144 ppi e conversione ppcm | PASS |  |
| nativo | EXP-07 | scale suffissi e qualità JPEG | PASS |  |
| nativo | EXP-08 | nomi canvas duplicati e caratteri sostituiti | PASS |  |
| nativo | EXP-08 | PDF multipagina | PASS |  |
| nativo | EXP-09 | inclusione non stampabili e nascosti | PASS |  |
| nativo | EXP-10 | Print Grid con griglia invisibile editor | PASS |  |
| nativo | EXP-11 | testo internazionale e Clip to Shape | PASS |  |
| nativo | EXP-12 | matrice stili raster vettoriale | PASS |  |
| nativo | EXP-13 | note PDF e PSD multilayer | PASS |  |
| nativo | EXP-14 | ZIP di più file | PASS |  |
| nativo | HIS-01 | sequenza composta undo redo | PASS |  |
| nativo | HIS-02 | nuova azione elimina redo | PASS |  |
| nativo | HIS-03 | canvas layer undo e destinazione nuova forma | PASS |  |
| nativo | HIS-04 | nuovo documento azzera cronologia | PASS |  |
| nativo | UI-01 | pulsanti e menu selezione copia undo | PASS |  |
| nativo | UI-03 | menu contestuali bersagli | PASS |  |
| nativo | USE-01 | reattività 100 500 1000 oggetti | PASS |  |
| nativo | USE-02 | 1000 oggetti copia annulla salva riapri export | PASS |  |
| nativo | DOC-01 | New crea seconda finestra vuota | PASS |  |
| web | P1-F02 | testo libero undo redo e annullamento editor | PASS |  |
| web | P1-F03 | Bézier duplica incolla e indipendenza delle maniglie | PASS |  |
| web | P1-F05 | blocco oggetto e layer: comandi e maniglie | PASS |  |
| web | P1-F06 | nessuna creazione con tutti i layer indisponibili e fallback valido | PASS |  |
| web | P1-F07 | Delete misto conserva aggancio bloccato; undo redo coerenti | PASS |  |
| web | P1-F08 | elimina layer congela estremità e conserva Bézier e cronologia | PASS |  |
| web | P1-F14 | collisioni nomi case sanitizzazione suffissi e ZIP | PASS |  |
| web | P1-F15 | Unicode PDF EPS con glifi e mappa testo | PASS |  |
| web | P1-F15 | fallback glifo di sistema e PDF su più canvas | PASS |  |
| web | P2-F04 | Reverse doppio e profilo Bézier collegata con cronologia | PASS |  |
| web | P2-F09 | agganci a sagome ruotate e specchiate | PASS |  |
| web | P2-F10 | ingombro rotazioni arbitrarie e zoom selezione | PASS |  |
| web | P2-F11 | magneti sul contorno ruotato e disattivati | PASS |  |
| web | P2-F12 | Automatic Layout e Undo in una transazione per connessione e incolla | PASS |  |
| web | P2-F13 | Force separa quattro nodi coincidenti e conserva blocco | PASS |  |
| web | P2-F16 | ritaglio del testo su rombo esportato | PASS |  |
| web | P2-F17 | pattern ombra sfumata sottolineatura su sfondo colorato | PASS |  |
| web | P2-F18 | label linea grassetto corsivo e sottolineatura negli export | PASS |  |
| web | P2-F19 | Print Grid con livelli non stampabili inclusi | PASS |  |
| web | P2-F20 | PSD con tre layer distinti ed esclusioni | PASS |  |
| web | P2-F21 | sfondo nei default e indipendenza fra canvas | PASS |  |
| web | P2-F23 | ombre fronte retro differiscono nei pixel | PASS |  |
| web | USR-F24 | Set Image mantiene box vuoto bianco, geometria e cronologia | PASS |  |
| web | USR-F24 | Set Image multiplo con box diversi e selezione cambiata durante scelta | PASS |  |
| web | USR-F24 | Set Image ignora oggetto bloccato durante scelta e nuovo documento | PASS |  |
| web | USR-F25 | strumento Testo crea etichetta della linea senza testo separato | PASS |  |
| web | USR-F25 | editor e label sul centro del percorso, anche con linea spezzata | PASS |  |
| web | USR-F25 | label multilinea segue connessione, copia, salvataggio ed export | PASS |  |
| web | USR-F25 | clic su label non aggiunge punti; linea bloccata non modificabile | PASS |  |
| web | OBJ-01 | forma per trascinamento e clic | PASS |  |
| web | OBJ-02 | tutte le sagome tramite inspector | PASS |  |
| web | OBJ-03 | selezione singola e modificatori | PASS |  |
| web | OBJ-04 | marquee in entrambe le direzioni | PASS |  |
| web | OBJ-05 | sposta singolo multiplo e frecce Shift | PASS |  |
| web | OBJ-06 | otto maniglie e proporzioni | PASS |  |
| web | OBJ-06 | ridimensionamento forma ruotata | PASS |  |
| web | OBJ-07 | geometria inspector | PASS |  |
| web | OBJ-08 | rotazione e flip con immagine e testo persistenti | PASS |  |
| web | OBJ-09 | copia incolla duplica taglia indipendenti | PASS |  |
| web | OBJ-10 | ordine front back forward backward | PASS |  |
| web | OBJ-11 | sei allineamenti e due distribuzioni | PASS |  |
| web | OBJ-12 | elimina annulla ripeti con connessioni | PASS |  |
| web | TXT-01 | testo libero multilinea accenti | PASS |  |
| web | TXT-02 | editor forma e linea da doppio clic | PASS |  |
| web | TXT-03 | annulla modifica testo libero | PASS |  |
| web | TXT-04 | font singolo multiplo e label linea | PASS |  |
| web | TXT-05 | allineamenti testo e wrapping nella forma | PASS |  |
| web | TXT-06 | overflow crop resize nel canvas | PASS |  |
| web | TXT-07 | testo vuoto e uscita senza cambiamenti | FAIL | Uscire senza cambiare il testo marca il documento come modificato |
| web | STY-01 | riempimenti esposti e parametri | PASS |  |
| web | STY-02 | bordi pattern cap join | PASS |  |
| web | STY-03 | ombra parametri e fronte retro | PASS |  |
| web | STY-04 | copy style brush e tray | PASS |  |
| web | STY-05 | stili strumento e nuovi documenti | PASS |  |
| web | LIN-01 | connessioni dopo move e resize | PASS |  |
| web | LIN-02 | aggancio a contorni non rettangolari e ruotati | PASS |  |
| web | LIN-03 | quattro tipi di linea | PASS |  |
| web | LIN-04 | aggiunta modifica rimozione punti per tipo | PASS |  |
| web | LIN-05 | maniglie e Smooth Sharp | PASS |  |
| web | LIN-06 | duplica e incolla Bézier con maniglie | PASS |  |
| web | LIN-07 | inserimento Bézier conserva profilo | PASS |  |
| web | LIN-08 | inversione Bézier conserva profilo | PASS |  |
| web | LIN-09 | copia diagramma e linea singola | PASS |  |
| web | LIN-10 | elimina forma e annulla | PASS |  |
| web | LIN-10 | elimina layer e annulla | PASS |  |
| web | LIN-11 | tutte le punte e scale | PASS |  |
| web | LIN-12 | None Four Eight e connessioni disabilitate | PASS |  |
| web | ORG-01 | canvas creazione rename copia cancellazione | PASS |  |
| web | ORG-02 | layer create rename reorder duplicate delete | PASS |  |
| web | ORG-03 | visibilità layer | PASS |  |
| web | ORG-04 | blocco forma e tutti i comandi | PASS |  |
| web | ORG-05 | blocco linea maniglie e reverse | PASS |  |
| web | ORG-06 | creazione con tutti i layer bloccati | PASS |  |
| web | ORG-06 | creazione con tutti i layer nascosti | PASS |  |
| web | ORG-06 | fallback a layer modificabile | PASS |  |
| web | ORG-07 | elimina selezione mista mantiene connessione protetta | PASS |  |
| web | ORG-08 | copia layer canvas con connessioni | PASS |  |
| web | ORG-09 | esclusione layer non stampabili negli export | PASS |  |
| web | ORG-10 | sidebar tab ricerca selezione | PASS |  |
| web | CAN-01 | Flexible nei quattro versi | PASS |  |
| web | CAN-02 | Fixed due per due pagine | PASS |  |
| web | CAN-03 | Fit Objects comprende ingombro ruotato | PASS |  |
| web | CAN-04 | conversioni unità non ridimensionano oggetti | PASS |  |
| web | CAN-05 | griglia snap creazione move resize | PASS |  |
| web | CAN-06 | Smart Guides attive e disattive | PASS |  |
| web | CAN-07 | guide righelli spostamento eliminazione | PASS |  |
| web | CAN-08 | zoom fit selezione actual size | PASS |  |
| web | CAN-09 | hand spazio pannelli senza mutazioni | PASS |  |
| web | TLS-01 | strumenti singolo uso e persistenti | PASS |  |
| web | TLS-02 | Pen aperto chiuso e annullato | PASS |  |
| web | TLS-03 | Rubber Stamp forma e linea libera | PASS |  |
| web | TLS-04 | ricerca e inserimento stencil | PASS |  |
| web | TLS-05 | Diagram quattro direzioni | PASS |  |
| web | LAY-01 | quattro algoritmi e quattro direzioni | PASS |  |
| web | LAY-02 | cicli e blocchi | PASS |  |
| web | LAY-02 | Force separa nodi coincidenti | PASS |  |
| web | LAY-03 | Automatic Layout dopo nuovi collegamenti | PASS |  |
| web | ACT-01 | browse next prev canvas layer | PASS |  |
| web | ACT-02 | note dati proprietà su due oggetti e round trip | PASS |  |
| web | IMG-01 | importazione PNG via drop e placement | PASS |  |
| web | IMG-02 | sfondo salva riapre rimuove | PASS |  |
| web | DEF-01 | default stili griglia unità dimensioni | PASS |  |
| web | DEF-01 | default immagine di sfondo | PASS |  |
| web | DEF-02 | ripristino factory conserva documento salvato | PASS |  |
| web | EXP-01 | genera tutti i nove formati grafici | PASS |  |
| web | EXP-02 | export nativo modificabile | PASS |  |
| web | EXP-03 | aree documento canvas pagina selezione | PASS |  |
| web | EXP-04 | ritaglio selezione con rotazione ombra bordo | PASS |  |
| web | EXP-05 | trasparenza opaca e attiva | PASS |  |
| web | EXP-06 | 72 144 ppi e conversione ppcm | PASS |  |
| web | EXP-07 | scale suffissi e qualità JPEG | PASS |  |
| web | EXP-08 | nomi canvas duplicati e caratteri sostituiti | PASS |  |
| web | EXP-08 | PDF multipagina | PASS |  |
| web | EXP-09 | inclusione non stampabili e nascosti | PASS |  |
| web | EXP-10 | Print Grid con griglia invisibile editor | PASS |  |
| web | EXP-11 | testo internazionale e Clip to Shape | PASS |  |
| web | EXP-12 | matrice stili raster vettoriale | PASS |  |
| web | EXP-13 | note PDF e PSD multilayer | PASS |  |
| web | EXP-14 | ZIP di più file | PASS |  |
| web | HIS-01 | sequenza composta undo redo | PASS |  |
| web | HIS-02 | nuova azione elimina redo | PASS |  |
| web | HIS-03 | canvas layer undo e destinazione nuova forma | PASS |  |
| web | HIS-04 | nuovo documento azzera cronologia | PASS |  |
| web | UI-01 | pulsanti e menu selezione copia undo | PASS |  |
| web | UI-03 | menu contestuali bersagli | PASS |  |
| web | USE-01 | reattività 100 500 1000 oggetti | PASS |  |
