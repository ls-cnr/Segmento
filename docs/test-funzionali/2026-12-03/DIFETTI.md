# Difetti funzionali riprodotti

> Aggiornamento del 4 dicembre: F24 (Set Image) e F25 (etichetta tramite Testo) corretti e verificati. [Report e risultati](../../REPORT_SET_IMAGE_ETICHETTE_2026-12-04.md).

> Stato aggiornato: corretti 9 P1 e 13 P2 nei casi verificati; F17 usa fallback raster documentati. Rimane aperto F22 (P3). Vedi [report P2 e risultati finali](../../REPORT_CORREZIONI_P2_2026-12-03.md).

> Aggiornamento del 3 dicembre 2026: i nove difetti P1 sono stati corretti e verificati. Vedi [report delle correzioni P1](../../REPORT_CORREZIONI_P1_2026-12-03.md). Le riproduzioni sotto descrivono lo stato precedente alle correzioni.

P1: integrità del lavoro o flusso essenziale. P2: comportamento importante. P3: rifinitura. Le riproduzioni descrivono lo stato iniziale; lo stato attuale è riportato negli aggiornamenti sopra.

## F01 — P1 — Salvataggio indica pulito un documento modificato durante la scrittura

**Casi:** DOC-10.
**Riproduzione:** Avviare Save su un file esistente; lasciare che arrivi un’altra modifica prima del completamento.
**Osservato:** Con un ritardo controllato della scrittura di 120 ms, la modifica successiva non è nel contenuto salvato ma dirty diventa false.
**Limite della prova:** Il ritardo è introdotto dal driver per rendere deterministica la sovrapposizione; non è una misura della frequenza nel normale uso.
**Riferimento:** [js/app.js:746](/Users/luca/devel/personal-space/omni_clone/js/app.js:746).

## F02 — P1 — Annulla non ripristina il testo libero

**Casi:** TXT-03.
**Riproduzione:** Creare testo libero “Prima”; modificarlo in “Dopo”, confermare e annullare.
**Osservato:** Dopo Undo resta “Dopo”. Le etichette delle forme, invece, passano il round trip di Undo.
**Limite della prova:** Riprodotto in app nativa e versione web.
**Riferimento:** [js/app.js:535](/Users/luca/devel/personal-space/omni_clone/js/app.js:535).

## F03 — P1 — Duplicare/incollare una Bézier perde maniglie e punti ad angolo

**Casi:** LIN-06.
**Riproduzione:** Creare Bézier a tre punti con maniglie asimmetriche; duplicarla.
**Osservato:** I punti della copia conservano solo x/y: il profilo cambia.
**Limite della prova:** Conservati gli SVG prima/dopo nelle evidenze.
**Riferimento:** [js/app.js:269](/Users/luca/devel/personal-space/omni_clone/js/app.js:269).

## F04 — P2 — Invertire una Bézier cambia il profilo

**Casi:** LIN-08.
**Riproduzione:** Sulla stessa Bézier usare Reverse Direction.
**Osservato:** Punte e verso vengono invertiti, ma le maniglie non vengono scambiate correttamente e la curva cambia.
**Limite della prova:** Riprodotto su nativo e web.
**Riferimento:** [js/ui.js:1039](/Users/luca/devel/personal-space/omni_clone/js/ui.js:1039).

## F05 — P1 — Il blocco non viene rispettato da tutti i comandi

**Casi:** ORG-04, ORG-05.
**Riproduzione:** Bloccare una forma e provare Flip, Style Brush e Bring to Front; bloccare una linea e trascinarne un punto.
**Osservato:** Flip, Brush e ordine modificano la forma; la linea bloccata espone maniglie attive e il trascinamento cambia i punti. Nudge e inspector ordinario rispettano invece il blocco.
**Limite della prova:** Blocco parziale, non assenza completa della funzione.
**Riferimento:** [js/ui.js:1035](/Users/luca/devel/personal-space/omni_clone/js/ui.js:1035).

## F06 — P1 — Creazione sul layer anche quando tutti i layer sono bloccati o nascosti

**Casi:** ORG-06.
**Riproduzione:** Bloccare o nascondere l’unico layer; disegnare una forma.
**Osservato:** L’oggetto viene aggiunto comunque, talvolta invisibile. Con un altro layer idoneo il fallback funziona.
**Limite della prova:** Entrambe le varianti riprodotte su nativo e web.
**Riferimento:** [js/app.js:219](/Users/luca/devel/personal-space/omni_clone/js/app.js:219).

## F07 — P1 — Delete può scollegare una forma bloccata che non viene eliminata

**Casi:** ORG-07.
**Riproduzione:** Selezionare una forma bloccata collegata e una forma libera; Delete.
**Osservato:** La forma bloccata resta ma la linea viene scollegata da essa.
**Limite della prova:** Le connessioni vengono staccate prima del filtro che mantiene gli oggetti bloccati.
**Riferimento:** [js/app.js:236](/Users/luca/devel/personal-space/omni_clone/js/app.js:236).

## F08 — P1 — Eliminare un layer lascia riferimenti nelle linee superstiti

**Casi:** LIN-10.
**Riproduzione:** Mettere le due forme di una connessione su layer diversi; cancellare il layer di una forma.
**Osservato:** La linea sull’altro layer conserva from/to dell’oggetto scomparso. Eliminare solo la forma, invece, congela e scollega correttamente l’estremità.
**Limite della prova:** Riproduzione separata dalla cancellazione della singola forma.
**Riferimento:** [js/app.js:462](/Users/luca/devel/personal-space/omni_clone/js/app.js:462).

## F09 — P2 — Aggancio impreciso a triangoli e forme ruotate

**Casi:** LIN-02.
**Riproduzione:** Collegare orizzontalmente un triangolo e un rettangolo 100×20 ruotato di 90°.
**Osservato:** Il triangolo termina a x=200 invece che 175; il rettangolo ruotato a 200 invece che 160 nel documento sintetico.
**Limite della prova:** Rettangoli non ruotati, cerchi e rombi sono gestiti nei casi verificati.
**Riferimento:** [js/model.js:125](/Users/luca/devel/personal-space/omni_clone/js/model.js:125).

## F10 — P2 — Calcolo dell’ingombro ignora la rotazione

**Casi:** CAN-03.
**Riproduzione:** Ruotare di 90° un rettangolo 300×20 e usare i comandi che dipendono dall’ingombro.
**Osservato:** Il bounding box resta quello non ruotato: influenza Size/Fit e altri riferimenti geometrici.
**Limite della prova:** Il ritaglio di export basato su getBBox supera invece il caso specifico testato.
**Riferimento:** [js/model.js:141](/Users/luca/devel/personal-space/omni_clone/js/model.js:141).

## F11 — P2 — None ed Eight Around non cambiano i magneti

**Casi:** LIN-12.
**Riproduzione:** Scegliere 0, 4 e 8 magneti e mostrarli.
**Osservato:** Sono visualizzati sempre quattro magneti. Disabilitare Allow Connections funziona.
**Limite della prova:** La configurazione del numero è solo memorizzata.
**Riferimento:** [js/render.js:363](/Users/luca/devel/personal-space/omni_clone/js/render.js:363).

## F12 — P2 — Automatic Layout non segue tutti gli strumenti

**Casi:** LAY-03.
**Riproduzione:** Attivare Automatic Layout; creare un nodo e una connessione dal canvas.
**Osservato:** Il nuovo collegamento non richiama il riordino; l’automatismo è presente solo in alcuni percorsi.
**Limite della prova:** Lay Out Now funziona; non sono equivalenti.
**Riferimento:** [js/app.js:1104](/Users/luca/devel/personal-space/omni_clone/js/app.js:1104).

## F13 — P2 — Force Layout non separa nodi esattamente coincidenti

**Casi:** LAY-02.
**Riproduzione:** Sovrapporre due nodi e collegarli; usare Force.
**Osservato:** I nodi rimangono perfettamente sovrapposti. Cicli e nodi in posizioni diverse non bloccano gli algoritmi provati.
**Limite della prova:** Difetto riprodotto nella condizione coincidente, non in ogni layout.
**Riferimento:** [js/app.js:607](/Users/luca/devel/personal-space/omni_clone/js/app.js:607).

## F14 — P1 — Export multiplo produce nomi duplicati

**Casi:** EXP-08.
**Riproduzione:** Assegnare lo stesso nome a più canvas ed esportare l’intero documento in SVG.
**Osservato:** Tre output hanno lo stesso nome. Ciò rende indistinguibili le voci e può causare sostituzioni nel salvataggio in cartella.
**Limite della prova:** Provata la collisione dei nomi; nessun file dell’utente è stato sovrascritto.
**Riferimento:** [js/export.js:809](/Users/luca/devel/personal-space/omni_clone/js/export.js:809).

## F15 — P1 — PDF ed EPS perdono testo internazionale

**Casi:** EXP-01, EXP-11.
**Riproduzione:** Esportare testo “è Ω Ж 😀”.
**Osservato:** Il PDF letto da un parser indipendente contiene “è ? ? ?”; anche lo stream EPS usa sostituzioni. PNG/SVG conservano i caratteri del campione.
**Limite della prova:** EPS non è stato renderizzato da un interprete PostScript indipendente.
**Riferimento:** [js/export.js:596](/Users/luca/devel/personal-space/omni_clone/js/export.js:596).

## F16 — P2 — Clip to Shape non è applicato al testo negli export

**Casi:** EXP-11.
**Riproduzione:** Mettere tre righe in una forma bassa; scegliere Clip to Shape ed esportare.
**Osservato:** Il testo SVG viene emesso senza ritaglio; anche i percorsi derivati usano quel testo. Nel canvas il caso rettangolare provato applica overflow hidden.
**Limite della prova:** Non confondere il corretto clipping dell’immagine con quello del testo.
**Riferimento:** [js/render.js:78](/Users/luca/devel/personal-space/omni_clone/js/render.js:78).

## F17 — P2 — Fedeltà vettoriale incompleta

**Casi:** EXP-12.
**Riproduzione:** Confrontare la matrice di stili PNG/PDF.
**Osservato:** Nel PDF Stipple diventa uniforme, l’ombra perde la sfocatura e il testo sottolineato non conserva la sottolineatura.
**Limite della prova:** Gradienti lineari e diversi altri stili sono presenti: non è un export vettoriale completamente assente.
**Riferimento:** [js/export.js:416](/Users/luca/devel/personal-space/omni_clone/js/export.js:416).

## F18 — P2 — Le etichette delle linee ignorano alcuni stili del font

**Casi:** TXT-04.
**Riproduzione:** Impostare grassetto, corsivo e sottolineatura su una linea con testo.
**Osservato:** I valori vengono salvati sull’oggetto ma il renderer della label non li emette.
**Limite della prova:** Famiglia, dimensione e colore sono applicati nel caso verificato.
**Riferimento:** [js/render.js:215](/Users/luca/devel/personal-space/omni_clone/js/render.js:215).

## F19 — P2 — Print Grid dipende dalla visibilità della griglia nell’editor

**Casi:** EXP-10.
**Riproduzione:** Attivare Print Grid e disattivare Show Grid; esportare SVG.
**Osservato:** La griglia non viene inclusa.
**Limite della prova:** Il caso riguarda il percorso export verificato, non una stampa fisica completata.
**Riferimento:** [js/render.js:274](/Users/luca/devel/personal-space/omni_clone/js/render.js:274).

## F20 — P2 — PSD appiattito rispetto ai layer del documento

**Casi:** EXP-13.
**Riproduzione:** Esportare un documento con due layer.
**Osservato:** Pillow legge un solo layer nel PSD, non i due layer originali. Il file si apre e i pixel del composito sono corretti.
**Limite della prova:** Funzione parziale: supporto al formato sì, preservazione della struttura no.
**Riferimento:** [js/export.js:202](/Users/luca/devel/personal-space/omni_clone/js/export.js:202).

## F21 — P2 — Impostazioni predefinite omettono l’immagine di sfondo

**Casi:** DEF-01.
**Riproduzione:** Impostare un’immagine di sfondo, salvare come default e creare un documento.
**Osservato:** Stili, unità e griglia sono ereditati; l’immagine di sfondo no.
**Limite della prova:** Distinto dalla normale persistenza dello sfondo nel documento, che funziona.
**Riferimento:** [js/app.js:121](/Users/luca/devel/personal-space/omni_clone/js/app.js:121).

## F22 — P3 — Entrare e uscire dall’editor senza cambiamenti marca Edited

**Casi:** TXT-07.
**Riproduzione:** Aprire un’etichetta esistente e confermare senza modificarla.
**Osservato:** Il documento viene marcato come modificato.
**Limite della prova:** Il contenuto rimane intatto; è un falso stato di modifica.
**Riferimento:** [js/app.js:535](/Users/luca/devel/personal-space/omni_clone/js/app.js:535).

## F23 — P2 — Shadow In Front non ha comportamento distinto

**Casi:** STY-03.
**Riproduzione:** Alternare Shadow Beneath Objects e Shadow In Front sullo stesso oggetto.
**Osservato:** Il markup prodotto è uguale e l’ordine dell’ombra non cambia.
**Limite della prova:** Gli altri parametri dell’ombra producono i valori previsti nel caso provato.
**Riferimento:** [js/render.js:47](/Users/luca/devel/personal-space/omni_clone/js/render.js:47).

## F24 — P2 — Set Image ridimensiona il box

**Riproduzione precedente:** box bianco vuoto 85×145, Set Image con immagine 240×60. Il box assumeva le dimensioni dell’immagine.
**Stato:** corretto; dimensioni e posizione conservate, verificati selezione multipla, asincronia, cronologia ed export. Vedi report del 4 dicembre.

## F25 — P2 — Testo sulla linea crea testo indipendente

**Riproduzione precedente:** strumento Testo, clic su una linea. Veniva creata una casella separata; l’editor delle label su spezzate usava un centro errato.
**Stato:** corretto per la label interna della linea; verificati accesso via Testo e inspector, centro del percorso, spostamento, multilinea, copia, persistenza, blocco ed export. Vedi report del 4 dicembre.
