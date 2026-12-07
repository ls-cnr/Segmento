# Risultati dei 108 casi funzionali

Esecuzione del 3 dicembre 2026. **Passa** si riferisce alle varianti e al metodo indicati; le parti non percorse sono esplicitate. Il driver usa WebKit e DOM reali; alcune gesture sono sintetiche. Non tutti i casi sono una prova manuale completa.

| Caso | Priorità | Esito | App macOS | Versione web | Osservato / limite | Difetti |
| --- | --- | --- | --- | --- | --- | --- |
| DOC-01 | P1 | Passa | Passa nelle varianti eseguite | Non eseguito / nativo per i dialoghi macOS | New crea seconda finestra vuota |  |
| DOC-02 | P1 | Passa | Passa nelle varianti eseguite | Non eseguito / nativo per i dialoghi macOS | salva e riapre D1 dal disco |  |
| DOC-03 | P1 | Passa | Passa nelle varianti eseguite | Non eseguito / nativo per i dialoghi macOS | aggiornamento file esistente |  |
| DOC-04 | P1 | Passa | Passa (manuale) | Non eseguito / nativo per i dialoghi macOS | Dialogo macOS verificato tramite CUA, su file temporanei. |  |
| DOC-05 | P1 | Passa | Passa (manuale) | Non eseguito / nativo per i dialoghi macOS | Dialogo macOS verificato tramite CUA, su file temporanei. |  |
| DOC-06 | P1 | Passa | Passa (manuale) | Non eseguito / nativo per i dialoghi macOS | Dialogo macOS verificato tramite CUA, su file temporanei. |  |
| DOC-07 | P1 | Passa | Passa (manuale) | Non eseguito / nativo per i dialoghi macOS | Dialogo macOS verificato tramite CUA, su file temporanei. |  |
| DOC-08 | P1 | Passa | Passa (manuale) | Non eseguito / nativo per i dialoghi macOS | Dialogo macOS verificato tramite CUA, su file temporanei. |  |
| DOC-09 | P1 | Passa | Passa nelle varianti eseguite | Non eseguito / nativo per i dialoghi macOS | D2 multicanvas e layer round trip |  |
| DOC-10 | P1 | Non passa | Non passa | Non eseguito / nativo per i dialoghi macOS | Le modifiche successive alla fotografia salvata sono marcate come salvate | F01 |
| DOC-11 | P2 | Bloccato (parziale) | Parziale / bloccato | Non eseguito / nativo per i dialoghi macOS | Verificata creazione di finestre distinte; alternanza, menu e salvataggi incrociati non completati dopo l’intervento manuale sulla finestra. |  |
| DOC-12 | P2 | Bloccato (parziale) | Parziale / bloccato | Non eseguito / nativo per i dialoghi macOS | Apertura da percorso verificata, ma Finder, associazione del formato e Open Recent non collaudati sulla build installata originale. |  |
| OBJ-01 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | Clic/trascinamento nel driver e un trascinamento reale macOS verificati. |  |
| OBJ-02 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | 19 sagome disponibili controllate nell’inspector e nel catalogo visuale. |  |
| OBJ-03 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | selezione singola e modificatori |  |
| OBJ-04 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | Il criterio di selezione rettangolare è l’intersezione, in entrambe le direzioni. |  |
| OBJ-05 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | sposta singolo multiplo e frecce Shift |  |
| OBJ-06 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | Otto maniglie, proporzioni e forma ruotata verificate con input DOM sintetico; cattura OS del mouse non misurata. |  |
| OBJ-07 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | geometria inspector |  |
| OBJ-08 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | Il flip riguarda sagoma e immagine; il testo resta leggibile. Persistenza verificata. |  |
| OBJ-09 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | copia incolla duplica taglia indipendenti |  |
| OBJ-10 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | ordine front back forward backward |  |
| OBJ-11 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | sei allineamenti e due distribuzioni |  |
| OBJ-12 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | elimina annulla ripeti con connessioni |  |
| TXT-01 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | testo libero multilinea accenti |  |
| TXT-02 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | editor forma e linea da doppio clic |  |
| TXT-03 | P1 | Non passa | Non passa | Non passa | Annulla non ripristina il testo libero: "Dopo" != "Prima" | F02 |
| TXT-04 | P2 | Non passa | Non passa | Non passa | Label linea perde grassetto: null != "700" | F18 |
| TXT-05 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | allineamenti testo e wrapping nella forma |  |
| TXT-06 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | overflow crop resize nel canvas |  |
| TXT-07 | P2 | Non passa | Non passa | Non passa | Uscire senza cambiare il testo marca il documento come modificato | F22 |
| STY-01 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | riempimenti esposti e parametri |  |
| STY-02 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | bordi pattern cap join |  |
| STY-03 | P2 | Non passa | Non passa | Non passa | Shadow In Front produce lo stesso markup di Shadow Beneath | F23 |
| STY-04 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | Copy/Paste Style, Style Brush e trasferimento Fill della Style Tray verificati su oggetti modificabili. |  |
| STY-05 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | stili strumento e nuovi documenti |  |
| LIN-01 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | connessioni dopo move e resize |  |
| LIN-02 | P2 | Non passa | Non passa | Non passa | Expected 175, got 200 | F09 |
| LIN-03 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | quattro tipi di linea |  |
| LIN-04 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | Inserimento, movimento e rimozione su tutti i tipi. Il driver usa tolleranza di 1 pt per l’arrotondamento dei clientX/clientY sintetici. |  |
| LIN-05 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | maniglie e Smooth Sharp |  |
| LIN-06 | P1 | Non passa | Non passa | Non passa | La copia perde le maniglie Bézier e i flag dei punti ad angolo; il profilo cambia. | F03 |
| LIN-07 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | inserimento Bézier conserva profilo |  |
| LIN-08 | P2 | Non passa | Non passa | Non passa | Il profilo cambia invertendo la Bézier | F04 |
| LIN-09 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | copia diagramma e linea singola |  |
| LIN-10 | P1 | Non passa | Non passa | Non passa | Eliminazione della singola forma corretta; eliminazione del suo layer lascia il riferimento nella linea superstite. | F08 |
| LIN-11 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | Undici punte, testa/coda e scale; catalogo PNG ispezionato visivamente. |  |
| LIN-12 | P2 | Non passa | Non passa | Non passa | Allow Connections funziona. None/Eight Around mostrano comunque quattro magneti. | F11 |
| ORG-01 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | canvas creazione rename copia cancellazione; rename canvas da sidebar |  |
| ORG-02 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | Creazione, copia, eliminazione, riordino e rinomina da sidebar verificati. |  |
| ORG-03 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | visibilità layer |  |
| ORG-04 | P1 | Non passa | Non passa | Non passa | Il blocco è rispettato da nudge/inspector, ma Flip, Brush e cambio ordine lo ignorano. Vedere F05. | F05 |
| ORG-05 | P1 | Non passa | Non passa | Non passa | Le maniglie di una linea bloccata restano attive; trascinarle modifica i punti. | F05 |
| ORG-06 | P1 | Non passa | Non passa | Non passa | Creazione scrive comunque sul layer bloccato: 1 != 0 | F06 |
| ORG-07 | P2 | Non passa | Non passa | Non passa | Delete scollega una linea da una forma bloccata non eliminata: null != "omx7aaygqab" | F07 |
| ORG-08 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | copia layer canvas con connessioni |  |
| ORG-09 | P2 | Bloccato (parziale) | Parziale / bloccato | Passa nelle varianti eseguite | Visibilità ed esclusione dei layer negli export verificate; percorso di stampa non completato. |  |
| ORG-10 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | sidebar tab ricerca selezione |  |
| CAN-01 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | Flexible nei quattro versi |  |
| CAN-02 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | Fixed due per due pagine |  |
| CAN-03 | P2 | Non passa | Non passa | Non passa | Ingombro ruotato non incluso: {"x":100,"y":50,"w":300,"h":20} | F10 |
| CAN-04 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | conversioni unità non ridimensionano oggetti |  |
| CAN-05 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | griglia snap creazione move resize |  |
| CAN-06 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | Smart Guides attive e disattive |  |
| CAN-07 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | guide righelli spostamento eliminazione |  |
| CAN-08 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | zoom fit selezione actual size |  |
| CAN-09 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | hand spazio pannelli senza mutazioni |  |
| TLS-01 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | strumenti singolo uso e persistenti |  |
| TLS-02 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | Pen aperto chiuso e annullato |  |
| TLS-03 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | Rubber Stamp forma e linea libera |  |
| TLS-04 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | ricerca e inserimento stencil |  |
| TLS-05 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | Diagram quattro direzioni |  |
| LAY-01 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | quattro algoritmi e quattro direzioni |  |
| LAY-02 | P2 | Non passa | Non passa | Non passa | Force lascia i due nodi perfettamente sovrapposti | F13 |
| LAY-03 | P2 | Non passa | Non passa | Non passa | Automatic Layout non viene richiamato dalla creazione di linee tramite il canvas | F12 |
| ACT-01 | P2 | Bloccato (parziale) | Parziale / bloccato | Passa nelle varianti eseguite | Next/Previous, salto per nome, layer e Action Browse verificati. Apertura effettiva di un URL esterno non completata. |  |
| ACT-02 | P3 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | note dati proprietà su due oggetti e round trip |  |
| IMG-01 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | importazione PNG via drop e placement |  |
| IMG-02 | P2 | Bloccato (parziale) | Parziale / bloccato | Passa nelle varianti eseguite | Rendering, persistenza e rimozione dello sfondo verificati; inserimento tramite selettore del file di sfondo non completato. |  |
| DEF-01 | P2 | Non passa | Non passa | Non passa | Immagine di sfondo non ereditata dal nuovo documento | F21 |
| DEF-02 | P2 | Bloccato (parziale) | Parziale / bloccato | Passa nelle varianti eseguite | Ripristino factory nella sessione e conservazione dei documenti verificati; riavvio esplicito dopo il ripristino non incluso nella prova. |  |
| EXP-01 | P1 | Non passa | Non passa | Generazione verificata; lettori esterni applicati ai file nativi | Nove formati generati; raster, SVG e PDF aperti con lettori indipendenti. Il PDF perde simboli/emoji del documento D3; EPS non validato da un interprete PostScript. | F15 |
| EXP-02 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | export nativo modificabile |  |
| EXP-03 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | aree documento canvas pagina selezione |  |
| EXP-04 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | ritaglio selezione con rotazione ombra bordo |  |
| EXP-05 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | trasparenza opaca e attiva |  |
| EXP-06 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | 72 144 ppi e conversione ppcm |  |
| EXP-07 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | scale suffissi e qualità JPEG |  |
| EXP-08 | P1 | Non passa | Non passa | Non passa | Nomi file duplicati nello stesso export: 1 != 3 | F14 |
| EXP-09 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | inclusione non stampabili e nascosti |  |
| EXP-10 | P2 | Non passa | Non passa | Non passa | Print Grid ignorato quando Show Grid è disattivato | F19 |
| EXP-11 | P1 | Non passa | Non passa | Non passa | Export SVG ignora Clip to Shape | F15, F16 |
| EXP-12 | P2 | Non passa | Non passa | Generazione verificata; lettori esterni applicati ai file nativi | I raster confrontati sono coerenti; nel PDF il pattern Stipple diventa un colore uniforme, l’ombra perde la sfocatura e la sottolineatura non viene riprodotta. | F17 |
| EXP-13 | P2 | Non passa | Non passa | Generazione verificata; lettori esterni applicati ai file nativi | Annotazioni PDF attive/disattive corrette. Il PSD di un documento con due layer contiene un solo layer. | F20 |
| EXP-14 | P2 | Bloccato (parziale) | Parziale / bloccato | Passa nelle varianti eseguite | ZIP con tre file SVG e CRC validi verificato. Annullamento/sostituzione degli export nativi e download web non convalidati end-to-end. |  |
| PRT-01 | P2 | Bloccato (parziale) | Parziale / bloccato | Non eseguito / nativo per i dialoghi macOS | Prova manuale di stampa non conclusa: la finestra è stata modificata manualmente. Nessuna stampa inviata. |  |
| PRT-02 | P3 | Non implementata | Non implementata | Non eseguito / nativo per i dialoghi macOS | Page Setup disabilitato. Margini esposti ma non usati dal percorso di stampa nel codice analizzato. |  |
| HIS-01 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | sequenza composta undo redo |  |
| HIS-02 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | nuova azione elimina redo |  |
| HIS-03 | P1 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | canvas layer undo e destinazione nuova forma |  |
| HIS-04 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | nuovo documento azzera cronologia |  |
| UI-01 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | Callback menu, toolbar e scorciatoie native dei dialoghi file verificati; non tutte le combinazioni di tastiera sono state percorse manualmente. |  |
| UI-02 | P1 | Bloccato (parziale) | Parziale / bloccato | Non verificato | Il driver della finestra nascosta non riesce a darle focus: activeElement=body, document.hasFocus=false. Non è considerato un difetto dell’app. Copia/incolla/undo nei campi nativi richiede una prova manuale dedicata. |  |
| UI-03 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | Menu di forma, linea, punto, canvas, righello, sidebar, inspector e toolbar verificati nei bersagli provati. |  |
| UI-04 | P3 | Passa | Non verificato | Passa (manuale) | Passa nel browser a 820×520: nascondendo i pannelli si libera il canvas. Ridimensionamento della finestra macOS non completato. |  |
| USE-01 | P2 | Passa | Passa nelle varianti eseguite | Passa nelle varianti eseguite | Misurati comandi, creazione DOM/sidebar e layout a 100/500/1.000 oggetti. Non è una misura degli fps o della latenza del mouse. |  |
| USE-02 | P2 | Passa | Passa nelle varianti eseguite | Non verificato | 1.000 oggetti, copia a 2.000, undo a 1.000, scrittura reale, riapertura e SVG verificati. |  |
| USE-03 | P3 | Passa | Passa | Non eseguito (prova di durata nativa) | 30.0 minuti, 90 cicli, tre canvas e 49 oggetti per canvas. Errore finale: None. |  |
