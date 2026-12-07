# OmniClone — Piani di test funzionali

Preparato il 2 dicembre 2026. Riferimento: funzionalità esposte dall'app e descritte nel README del progetto.

Questo documento è un **piano da eseguire**, non un rapporto di collaudo concluso. I risultati delle prove esplorative precedenti non valgono come approvazione dei casi riportati qui. Nessun test di cybersecurity è incluso.

## 1. Obiettivo e modalità di valutazione

Capire, per ciascuna funzione, se è disponibile, se produce il risultato previsto e se mantiene quel risultato dopo modifica, annullamento, salvataggio e riapertura.

Registrare ogni caso con uno di questi esiti:

| Esito | Quando usarlo |
| --- | --- |
| Da eseguire | Il caso non è ancora stato collaudato nell'ambiente indicato. È lo stato iniziale di tutti i casi del piano. |
| Passa | Tutti i risultati attesi sono stati osservati. |
| Non passa | La funzione esiste ma un risultato atteso non viene rispettato. |
| Non implementata | L'operazione non è disponibile o il comando è un segnaposto senza il comportamento richiesto. |
| Bloccato | Un prerequisito impedisce la prova; indicare quale. |
| Non applicabile | Il caso riguarda un altro ambiente o una funzione esclusa esplicitamente dal prodotto. |

La mancanza di una funzione non deve essere confusa con un errore di una funzione implementata. La presenza di un pulsante, di un valore nell'inspector o di un file esportato non dimostra da sola che la funzione sia completa.

**Priorità:** P1 = flusso essenziale o rischio di perdere modifiche; P2 = funzione importante e uso normale; P3 = completezza, rifiniture o casi meno frequenti. La priorità riguarda l'ordine di esecuzione dei test, non una gravità già attribuita a un difetto.

## 2. Preparazione

Eseguire prima sull'app macOS compilata dal progetto. Ripetere i casi relativi all'editor e ai file nella versione web, registrando separatamente browser e versione. I comportamenti nativi di finestre e dialoghi si verificano soltanto nell'app macOS.

Usare copie di documenti preparati appositamente. Annotare versione dell'app, versione di macOS, dimensione della finestra e zoom iniziale. Per ogni prova partire dal documento indicato; per ogni variazione ricominciare dalla stessa copia.

### Documenti di prova

| Documento | Contenuto da preparare |
| --- | --- |
| D0 — Vuoto | Un canvas, un layer, nessun oggetto, impostazioni di fabbrica. |
| D1 — Diagramma | Sei forme diverse, due etichette di testo libero, quattro linee collegate, una linea libera. Ogni oggetto ha un testo identificativo. |
| D2 — Organizzazione | Tre canvas; nel primo tre layer con oggetti diversi. Un layer nascosto, uno non stampabile. Almeno una connessione tra forme appartenenti a layer diversi. |
| D3 — Stili | Forme con riempimenti, gradienti, bordi e ombre differenti; testo multilinea, accenti italiani, simboli ed emoji; un'immagine con trasparenza. |
| D4 — Curve | Una linea per tipo: Straight, Curved, Orthogonal e Bézier. Almeno una Bézier con tre punti, maniglie asimmetriche e un punto ad angolo. |
| D5 — Dimensioni | Forme vicino ai bordi e fuori dall'area iniziale; un rettangolo largo e basso ruotato; canvas fixed di 2 × 2 pagine. |
| D6 — Carico | Copie del diagramma con circa 100, 500 e 1.000 oggetti, identificati da testo univoco. |

Prima di un caso che modifica le impostazioni predefinite, annotare quelle iniziali e ripristinarle alla fine. Per le immagini usare un'immagine panoramica, una quadrata e un PNG con trasparenza, tutte con dimensioni note.

## 3. Piano A — Documenti, finestre e persistenza

| ID | Priorità | Preparazione e passi | Risultato atteso |
| --- | --- | --- | --- |
| DOC-01 | P1 | Avviare l'app; scegliere File → New. | Documento vuoto utilizzabile, canvas e layer presenti; nessuna modifica segnalata prima di intervenire. Nell'app nativa New apre una finestra distinta. |
| DOC-02 | P1 | In D1 modificare una forma e usare Save; chiudere e riaprire il file. | Geometria, testi, stili, layer e connessioni coincidono con quanto salvato. Il documento riaperto risulta salvato. |
| DOC-03 | P1 | Aprire D1 salvato; modificarlo; eseguire Save e riaprire. | Il file esistente viene aggiornato; non serve scegliere nuovamente il percorso. |
| DOC-04 | P1 | Eseguire Save As con nome e cartella diversi; modificare e salvare ancora. | Esistono entrambi i documenti; i salvataggi successivi aggiornano la nuova copia e il titolo corrisponde al nuovo nome. |
| DOC-05 | P1 | Aprire il dialogo Save As e annullare. | Documento, percorso corrente e modifiche rimangono invariati; nessun falso stato di salvataggio riuscito. |
| DOC-06 | P1 | Chiudere un documento modificato; provare separatamente Save, Don't Save e Cancel. | Save conserva le modifiche; Don't Save chiude senza salvarle; Cancel mantiene aperto il documento modificato. |
| DOC-07 | P1 | Alla chiusura scegliere Save, poi annullare il dialogo del nome file. | La finestra rimane aperta e continua a segnalare le modifiche. |
| DOC-08 | P1 | Con D1 modificato scegliere Open, poi annullare il selettore. | Il lavoro corrente resta disponibile. Nell'app nativa aprire un altro documento non sovrascrive una finestra con modifiche. |
| DOC-09 | P1 | Salvare D2, riaprire e confrontare ogni canvas e layer. | Nomi, ordine, visibilità, stampabilità, blocchi, oggetti e collegamenti sono conservati. |
| DOC-10 | P1 | Avviare un salvataggio; se l'editor consente di continuare a lavorare durante la scrittura, apportare un'altra modifica prima del completamento. | Le modifiche successive non vengono indicate come già salvate. Se l'editor resta bloccato fino al completamento, annotarlo come comportamento osservato. |
| DOC-11 | P2 | Aprire due file diversi, alternare le finestre, modificare e salvare ciascuno. | Selezione, annullamenti, percorso e modifiche appartengono alla finestra corretta. |
| DOC-12 | P2 | Aprire un file da Finder e poi da Open Recent; chiudere l'ultima finestra e creare un nuovo documento. | Il file richiesto si apre correttamente; i recenti sono coerenti; l'app può creare un nuovo documento dopo la chiusura dell'ultima finestra. |

## 4. Piano B — Creazione, selezione e trasformazioni

| ID | Priorità | Preparazione e passi | Risultato atteso |
| --- | --- | --- | --- |
| OBJ-01 | P1 | Da D0 scegliere Shape e trascinare; ripetere con un semplice clic. | Il trascinamento determina posizione e dimensioni; il clic crea una forma con le dimensioni predefinite. |
| OBJ-02 | P2 | Selezionare ogni forma disponibile nell'inspector; applicarla a un oggetto. | La sagoma visualizzata corrisponde alla scelta; dimensioni e testo non vengono persi. |
| OBJ-03 | P1 | In D1 selezionare un oggetto, aggiungerne altri con il modificatore previsto, togliere un oggetto e deselezionare. | Selezione e inspector seguono gli oggetti effettivamente selezionati. |
| OBJ-04 | P2 | Tracciare una selezione rettangolare in entrambe le direzioni, anche su oggetti sovrapposti. | Il criterio di inclusione è coerente; gli oggetti non coinvolti non vengono selezionati accidentalmente. Annotare se il criterio è inclusione totale o intersezione. |
| OBJ-05 | P1 | Spostare una forma, poi una selezione multipla, con mouse e frecce. Ripetere con Shift. | Il movimento è coerente; le distanze relative restano costanti; i modificatori hanno il comportamento documentato. |
| OBJ-06 | P1 | Ridimensionare una forma da ogni maniglia; ripetere con Shift e con una forma ruotata. | Nessun salto inatteso; dimensioni valide; il vincolo di proporzione funziona e le maniglie seguono la rotazione. |
| OBJ-07 | P2 | Modificare posizione, dimensioni e rotazione dall'inspector; confrontare con il canvas. | Valori e disegno coincidono; la selezione resta sull'oggetto corretto. |
| OBJ-08 | P2 | Ruotare e ribaltare una forma con testo e immagine. | Sagoma, testo e immagine seguono il comportamento previsto dal comando; il salvataggio mantiene il risultato. |
| OBJ-09 | P1 | Copiare, incollare, duplicare e tagliare una selezione di forme. Modificare poi solo la copia. | La copia è indipendente; taglia elimina solo dopo aver reso possibile l'incolla; nessuna modifica si propaga all'originale. |
| OBJ-10 | P2 | Sovrapporre tre oggetti; provare Front, Back, Forward e Backward con selezione singola e multipla. | L'ordine cambia come richiesto, conservando quello relativo degli oggetti selezionati quando appropriato. |
| OBJ-11 | P2 | Allineare tre forme di dimensioni diverse sui sei riferimenti; distribuire orizzontalmente e verticalmente. | Bordi e centri coincidono con il riferimento; la distribuzione produce spazi coerenti. Con un solo oggetto verificare il riferimento al canvas. |
| OBJ-12 | P1 | Eliminare una selezione; annullare e ripetere. | Scompaiono e ricompaiono gli stessi oggetti completi di proprietà e collegamenti. |

## 5. Piano C — Testo e stili

| ID | Priorità | Preparazione e passi | Risultato atteso |
| --- | --- | --- | --- |
| TXT-01 | P1 | Creare testo libero; inserire più righe e accenti; confermare. | Il testo rimane visibile, modificabile e correttamente dimensionato. |
| TXT-02 | P1 | Modificare il testo di una forma e l'etichetta di una linea con doppio clic o comando previsto. | Si modifica l'oggetto corretto; al termine l'editor scompare e il testo resta associato all'oggetto. |
| TXT-03 | P1 | Modificare testo libero già esistente; confermare, annullare e ripetere. | Annulla ripristina il testo precedente, non solo posizione o dimensioni; Ripeti recupera quello nuovo. |
| TXT-04 | P2 | Applicare famiglia, dimensione, colore, grassetto, corsivo e sottolineatura a forme e linee. | Ogni proprietà produce un effetto visibile e persiste dopo salvataggio. Verificare anche la selezione multipla. |
| TXT-05 | P2 | Provare allineamenti orizzontali e verticali e attivare/disattivare il ritorno a capo. | Il testo si dispone secondo la scelta. Le opzioni esposte che non hanno effetto vengono registrate come incomplete. |
| TXT-06 | P2 | Inserire testo più grande della forma; scegliere Overflow, Clip to Shape e Resize Shape to Fit. | Overflow lascia eccedere il testo; Clip lo contiene; Resize adatta la forma senza cancellare contenuto. |
| TXT-07 | P2 | Creare una casella di testo e lasciarla vuota; entrare e uscire dall'editor senza modificare un testo esistente. | La casella vuota segue il comportamento dichiarato; uscire senza modificare non altera il contenuto. Annotare eventuali falsi stati di documento modificato. |
| STY-01 | P2 | In D3 provare ogni riempimento, colore secondario e angolo del gradiente. | Il cambiamento è riconoscibile e coincide con la scelta; nessuna opzione cambia solo il valore del controllo. |
| STY-02 | P2 | Provare bordo assente, singolo e doppio; larghezza, tratteggio, estremità e giunzioni. | Sagome e linee mostrano il bordo richiesto, anche a zoom diversi. |
| STY-03 | P2 | Applicare e rimuovere un'ombra; variare colore, opacità, sfocatura e scostamento. | Ogni parametro modifica l'ombra coerentemente; rimuoverla non altera l'oggetto. |
| STY-04 | P2 | Usare Copy Style/Paste Style, Style Brush e Style Tray su oggetti diversi. | Le proprietà di stile vengono trasferite senza cambiare identità, contenuto o connessioni degli oggetti. |
| STY-05 | P2 | Senza selezione modificare lo stile dello strumento, poi creare due oggetti e aprire un nuovo documento. | I nuovi oggetti usano lo stile previsto. Il comportamento tra documenti è coerente con le impostazioni predefinite salvate. |

## 6. Piano D — Linee e connessioni

| ID | Priorità | Preparazione e passi | Risultato atteso |
| --- | --- | --- | --- |
| LIN-01 | P1 | Collegare due forme; spostare e ridimensionare prima una forma e poi entrambe. | Le estremità restano collegate e si aggiornano; il percorso non si scollega involontariamente. |
| LIN-02 | P2 | Collegare rettangolo, cerchio, rombo, triangolo e una forma ruotata. | La linea termina sul contorno visibile, non all'interno o lontano dalla sagoma. |
| LIN-03 | P1 | In D4 alternare Straight, Curved, Orthogonal e Bézier. | Il percorso corrisponde al tipo; le estremità mantengono le connessioni. Per Orthogonal i tratti restano orizzontali o verticali. |
| LIN-04 | P2 | Aggiungere, trascinare e rimuovere punti di controllo per ogni tipo di linea. | Cambia il punto scelto; gli altri rimangono coerenti; non viene eliminata accidentalmente l'intera linea. |
| LIN-05 | P2 | Sulla Bézier modificare maniglie, usare Option dove previsto e alternare Smooth/Sharp. | Le tangenti si comportano secondo il vincolo; un punto ad angolo e uno morbido producono risultati distinti. |
| LIN-06 | P1 | Duplicare e copiare/incollare una Bézier con maniglie asimmetriche e punti ad angolo. | La copia mantiene esattamente il profilo e i tipi di punto, oltre allo spostamento previsto. |
| LIN-07 | P2 | Aggiungere un punto a una Bézier; confrontare il profilo prima e dopo. | L'aggiunta del punto, senza trascinarlo, non cambia la curva in modo apprezzabile. |
| LIN-08 | P2 | Invertire una linea con frecce diverse e maniglie Bézier asimmetriche. | Cambiano verso ed estremità; il profilo geometrico rimane lo stesso. |
| LIN-09 | P1 | Copiare insieme due forme e la connessione; ripetere copiando soltanto la linea. | Nel primo caso la nuova linea collega le copie; nel secondo il comportamento delle estremità è coerente e non altera gli originali. |
| LIN-10 | P1 | Eliminare una forma collegata; annullare. Ripetere eliminando il layer che la contiene. | Le linee superstiti non saltano altrove e non conservano collegamenti a oggetti scomparsi; Annulla ripristina la situazione precedente. |
| LIN-11 | P2 | Provare ogni punta disponibile, estremità iniziale/finale e relative dimensioni. | Simbolo, lato e dimensioni sono corretti; la linea non sporge vistosamente oltre le punte. |
| LIN-12 | P2 | Impostare magneti None, Four Sides ed Eight Around; attivare/disattivare Allow Connections. | Numero e disponibilità dei punti seguono le scelte; con connessioni disabilitate non si creano nuovi agganci alla forma. |

## 7. Piano E — Canvas, layer e blocchi

| ID | Priorità | Preparazione e passi | Risultato atteso |
| --- | --- | --- | --- |
| ORG-01 | P1 | Creare, rinominare, duplicare e cancellare canvas; passare tra i canvas di D2. | Il contenuto appartiene al canvas corretto; una copia è indipendente; l'ultimo canvas non viene eliminato lasciando un documento inutilizzabile. |
| ORG-02 | P1 | Creare, rinominare, duplicare, riordinare e cancellare layer. | Contenuto e ordine visivo corrispondono alla sidebar; le copie sono indipendenti; resta almeno un layer utilizzabile. |
| ORG-03 | P2 | Attivare/disattivare la visibilità di un layer. | Gli oggetti vengono nascosti e mostrati senza essere cancellati; selezione e sidebar restano coerenti. |
| ORG-04 | P1 | Bloccare un oggetto; tentare spostamento, ridimensionamento, rotazione, eliminazione, stile, ribaltamento e cambio d'ordine. | L'oggetto non viene modificato. L'eventuale possibilità di selezionarlo per sbloccarlo non costituisce da sola un difetto. |
| ORG-05 | P1 | Bloccare una linea e il layer che la contiene; provare maniglie, punti, inversione e stili. | Nessuno dei comandi modifica la linea finché il blocco è attivo. |
| ORG-06 | P1 | Bloccare il layer attivo; creare un oggetto. Ripetere con tutti i layer bloccati o nascosti. | Il layer protetto non viene modificato. L'app usa un layer idoneo oppure impedisce la creazione in modo comprensibile. |
| ORG-07 | P2 | In una selezione mista includere oggetti liberi e bloccati; applicare comandi collettivi. | I comandi agiscono solo sugli oggetti modificabili e non scollegano linee dalle forme rimaste intatte. |
| ORG-08 | P2 | Duplicare un canvas e un layer con connessioni interne ed esterne. | I collegamenti interni alle copie puntano alle copie corrette; gli esterni seguono una regola coerente, senza riferimenti inesistenti. |
| ORG-09 | P2 | Marcare un layer come non stampabile; confrontare editor, stampa ed export con inclusione attiva/disattiva. | Il layer resta visibile nell'editor se non nascosto; la sua inclusione nelle uscite segue l'opzione scelta. |
| ORG-10 | P2 | Usare Layers, Outline, Selection, ricerca e selezione delle righe in D2. | La sidebar individua gli oggetti corretti; cambiarne tab o filtro non modifica il documento. |

## 8. Piano F — Dimensioni, righelli, guide e navigazione

| ID | Priorità | Preparazione e passi | Risultato atteso |
| --- | --- | --- | --- |
| CAN-01 | P1 | In canvas Flexible creare e spostare oggetti oltre destra, basso, sinistra e alto. | Il canvas si adatta senza perdere oggetti; vista, guide e connessioni restano coerenti. |
| CAN-02 | P2 | In canvas Fixed impostare 2 × 2 pagine e spostare oggetti oltre i bordi. | Dimensioni e interruzioni seguono il numero di pagine; il canvas non cresce come in Flexible. |
| CAN-03 | P2 | Cambiare più volte Fixed/Flexible e usare Size to Fit Objects, includendo forme ruotate. | Nessuna perdita di contenuto; l'area calcolata comprende gli ingombri visibili secondo il comportamento previsto. |
| CAN-04 | P2 | Cambiare unità tra punti, pollici, centimetri e millimetri. | Righelli e valori cambiano scala correttamente senza ridimensionare il disegno. |
| CAN-05 | P2 | Variare griglia maggiore/minore; provare snap durante creazione, spostamento e ridimensionamento. | Passo e aggancio corrispondono alle impostazioni; disabilitare lo snap permette il posizionamento libero. |
| CAN-06 | P2 | Con Smart Guides attive avvicinare forme a bordi e centri di altre forme; ripetere con funzione disattiva. | Le guide e gli eventuali agganci compaiono solo quando appropriato; non rimangono sovrapposizioni residue. |
| CAN-07 | P2 | Creare guide dai due righelli, spostarle ed eliminarle con il metodo previsto. | Asse e posizione sono corretti; guida e disegno restano allineati cambiando zoom e scorrimento. |
| CAN-08 | P1 | Provare Zoom In/Out, Actual Size, Fit e Zoom to Selection; ripetere vicino ai bordi. | Il riferimento rimane riconoscibile; Fit include il contenuto previsto e non lo taglia. |
| CAN-09 | P2 | Scorrere con Hand/Spazio, poi tornare alla selezione; nascondere e mostrare righelli e pannelli. | La navigazione non modifica gli oggetti e il precedente strumento torna utilizzabile. |

## 9. Piano G — Strumenti speciali, stencil e layout

| ID | Priorità | Preparazione e passi | Risultato atteso |
| --- | --- | --- | --- |
| TLS-01 | P2 | Usare uno strumento con clic singolo, poi con doppio clic. | Nel primo caso torna alla selezione dopo l'uso; nel secondo rimane attivo secondo quanto dichiarato. |
| TLS-02 | P2 | Con Pen creare un tracciato aperto, uno chiuso e una creazione annullata. | Chiusura, riempimento e numero di punti sono coerenti; l'annullamento non lascia oggetti parziali. |
| TLS-03 | P2 | Con Rubber Stamp acquisire una forma e una linea, poi creare più copie. | Le copie hanno stile e geometria corretti, sono indipendenti e compaiono nella posizione prevista. |
| TLS-04 | P2 | Cercare uno stencil; inserirlo con clic/doppio clic o trascinamento, secondo l'interfaccia. | Viene inserito lo stencil scelto, con tutti i suoi elementi e proporzioni corrette. |
| TLS-05 | P2 | Usare Diagram per creare figli collegati nelle quattro direzioni disponibili. | Ogni nuovo nodo viene collocato nella direzione richiesta e collegato al genitore giusto. |
| LAY-01 | P2 | Su una copia di D1 provare Hierarchical nelle diverse direzioni, Circular, Radial e Force. | I risultati sono distinti e coerenti con il layout; testo e collegamenti rimangono associati ai nodi. |
| LAY-02 | P2 | Ripetere i layout con un ciclo, nodi isolati, forme sovrapposte e oggetti bloccati. | Nessun blocco dell'app o coordinata anomala; gli oggetti protetti restano fermi e gli altri vengono organizzati in modo utilizzabile. |
| LAY-03 | P2 | Attivare Automatic Layout; creare e collegare nodi attraverso i diversi strumenti. | Il riordino si attiva negli eventi previsti. Annotare separatamente gli strumenti per i quali l'automatismo non interviene. |
| ACT-01 | P2 | Assegnare azioni Next, Previous, canvas nominato, visibilità layer e URL di prova; usare Action Browse. | Ogni azione interessa la destinazione corretta; usare Selection non esegue accidentalmente l'azione. |
| ACT-02 | P3 | Aggiungere note e dati chiave/valore a più oggetti; cambiare selezione, salvare e riaprire. | I dati restano associati all'oggetto giusto e non vengono cancellati dal cambio di selezione. |

## 10. Piano H — Immagini e impostazioni predefinite

| ID | Priorità | Preparazione e passi | Risultato atteso |
| --- | --- | --- | --- |
| IMG-01 | P2 | Inserire le tre immagini di prova su forme diverse; provare Stretch, Natural e Tile e i controlli disponibili. | Proporzioni, scala, ritaglio nella sagoma, ripetizione e opacità rispondono alla scelta. |
| IMG-02 | P2 | Inserire, modificare e rimuovere un'immagine di sfondo del canvas; salvare e riaprire. | Lo sfondo mantiene immagine e impostazioni; la rimozione non altera gli oggetti. |
| DEF-01 | P2 | Modificare stili degli strumenti, unità, griglia e dimensioni del canvas; usare Set Current as Default Settings e creare un nuovo documento. | Il nuovo documento eredita le impostazioni dichiarate, senza ereditare gli oggetti. Verificare separatamente lo sfondo immagine. |
| DEF-02 | P2 | Ripristinare le impostazioni di fabbrica e creare un altro documento; riavviare l'app. | I nuovi documenti usano i valori di fabbrica. I documenti già salvati mantengono i propri contenuti. |

## 11. Piano I — Esportazione e stampa

Usare D3 e D4. Aprire sempre il risultato in un'app diversa da OmniClone: per esempio Anteprima per immagini/PDF e un lettore compatibile per gli altri formati. Per SVG verificare anche il rendering in un browser. Controllare il contenuto reale, non solo nome ed estensione del file.

| ID | Priorità | Preparazione e passi | Risultato atteso |
| --- | --- | --- | --- |
| EXP-01 | P1 | Esportare D3 separatamente in PNG, JPG, GIF, BMP, TIFF, PSD, SVG, PDF ed EPS. | Ogni file si apre in un lettore compatibile e contiene il disegno previsto. Un formato senza lettore disponibile resta da verificare. |
| EXP-02 | P1 | Esportare nel formato documento OmniClone e riaprire il risultato nell'app. | Il documento rimane modificabile, con forme, testi, connessioni e canvas conservati. |
| EXP-03 | P1 | Per lo stesso disegno esportare documento intero, canvas corrente, pagina intera e selezione. | Oggetti inclusi, ritaglio, numero di file/pagine e dimensioni corrispondono all'area scelta. |
| EXP-04 | P2 | Esportare una selezione vicino al bordo, includendo un oggetto ruotato, bordo spesso e ombra. | Il risultato non taglia parti che dovrebbero essere incluse e non incorpora oggetti estranei. |
| EXP-05 | P2 | Esportare PNG/TIFF e altri formati che espongono trasparenza, con opzione attiva e disattiva. | Lo sfondo e le trasparenze corrispondono alla scelta; i formati privi di trasparenza hanno uno sfondo coerente. |
| EXP-06 | P2 | Esportare a 72 e 144 ppi e con le unità di risoluzione disponibili. | A pari area e scala, 144 ppi raddoppia ciascuna dimensione in pixel; le conversioni di unità sono coerenti. |
| EXP-07 | P2 | Esportare versioni 100% e 200%, con suffissi distinti; confrontare anche qualità JPEG bassa/alta. | Dimensioni e nomi sono corretti; la qualità JPEG modifica qualità/compressione nel verso previsto. |
| EXP-08 | P1 | Esportare D2 con più canvas; ripetere assegnando lo stesso nome a due canvas e usando nomi con caratteri sostituiti negli export. | Nessun file generato sovrascrive un altro della stessa operazione; nomi finali distinguibili. Nel PDF multipagina il numero di pagine è corretto. |
| EXP-09 | P2 | Escludere e includere i layer non stampabili; ripetere con layer nascosti. | Il contenuto coincide con le opzioni e con il comportamento dichiarato per i layer nascosti. |
| EXP-10 | P2 | Esportare con Print Grid attivo prima mostrando e poi nascondendo la griglia nell'editor. | L'opzione di stampa/esportazione della griglia viene rispettata indipendentemente dalla sola visualizzazione nell'editor. |
| EXP-11 | P1 | Confrontare D3 su canvas, PNG, SVG, PDF ed EPS: testi con accenti, simboli, emoji, stili e ritaglio. | Il contenuto non viene sostituito o perso; differenze e limitazioni del formato sono esplicite. Controllare sottolineature e Clip to Shape. |
| EXP-12 | P2 | Confrontare gradienti, ombre, tratteggi, punte, immagini e relative trasparenze tra canvas ed export. | Nessuna perdita silenziosa degli effetti supportati; eventuali approssimazioni vengono documentate per formato. |
| EXP-13 | P2 | Esportare PDF con note incluse/escluse e PSD da un documento con più layer. | Le annotazioni PDF seguono l'opzione. Registrare se il PSD conserva i layer o produce un'immagine appiattita, senza considerare equivalenti i due risultati. |
| EXP-14 | P2 | Annullare la scelta del percorso; ripetere verso file già esistente; nella versione web provare l'esportazione di più file. | Annullare non genera un falso successo; la sostituzione è gestita coerentemente; l'eventuale ZIP contiene tutti i file previsti. |
| PRT-01 | P2 | Stampare D2/D5 o salvarne l'anteprima di stampa in PDF, con zoom editor diverso da 100%. | Scala, pagine e contenuto sono quelli previsti; non compaiono toolbar, selezioni o pannelli. I layer non stampabili sono esclusi. |
| PRT-02 | P3 | Verificare Page Setup e impostazioni di margini disponibili; modificare i valori e confrontare la stampa. | Le impostazioni disponibili hanno effetto. Se Page Setup è disabilitato o i margini non sono applicati, registrare il limite. |

## 12. Piano L — Annullamento, interfaccia e sessioni lunghe

| ID | Priorità | Preparazione e passi | Risultato atteso |
| --- | --- | --- | --- |
| HIS-01 | P1 | Eseguire in sequenza creazione, spostamento, stile, testo, connessione ed eliminazione; annullare ogni passo e ripeterlo. | Si percorrono gli stessi stati in ordine inverso e diretto, senza alterazioni collaterali. |
| HIS-02 | P1 | Annullare un'operazione, eseguirne una diversa e tentare Ripeti. | La sequenza abbandonata non viene riapplicata al nuovo stato. |
| HIS-03 | P1 | Annullare creazione, duplicazione e cancellazione di canvas/layer; dopo ogni passo aggiungere un oggetto. | Canvas e layer attivo sono validi; il nuovo oggetto entra nel contenitore visibile e previsto. |
| HIS-04 | P2 | Cambiare documento dopo aver creato una cronologia; provare Annulla nel nuovo documento. | Non viene recuperato contenuto appartenente al documento precedente. |
| UI-01 | P2 | Per creazione, copia, incolla, salva e annulla confrontare menu, scorciatoia e pulsante quando presenti. | Le diverse modalità invocano la stessa funzione, con gli stessi vincoli e lo stesso risultato. |
| UI-02 | P1 | Con il cursore in un campo testo usare Copy, Paste, Undo e frecce; ripetere con focus sul canvas. | Nel primo caso i comandi operano sul testo; nel secondo sugli oggetti. Nessuna modifica involontaria al diagramma. |
| UI-03 | P2 | Aprire menu contestuali su forma, linea, punto, canvas vuoto, righello e righe della sidebar. | I comandi sono pertinenti al bersaglio; quelli non validi sono disabilitati; il comando agisce sull'elemento scelto. |
| UI-04 | P3 | Ridimensionare la finestra fino alla dimensione minima e riaprire i pannelli nascosti. | Controlli essenziali raggiungibili; nessun pannello impedisce permanentemente l'accesso al canvas. |
| USE-01 | P2 | Su D6 selezionare, trascinare, zoomare e modificare testo; misurare i tempi osservati per ogni taglia. | Nessun blocco persistente o perdita di operazioni. Registrare tempi e numero di oggetti; la sola generazione di SVG non misura la reattività dell'interfaccia. |
| USE-02 | P2 | Su 1.000 oggetti eseguire copia, annulla, salvataggio, riapertura ed export. | Conteggio e contenuti restano corretti; nessun documento parziale o falso completamento. |
| USE-03 | P3 | Lavorare per almeno 30 minuti alternando canvas, strumenti, pannelli e salvataggi. | Nessun progressivo degrado evidente, editor bloccato, selezione fantasma o perdita di comandi. |

## 13. Verifica delle funzioni mancanti o parziali

Questa sezione serve a definire la distanza dal prodotto desiderato. Non presume che tutto OmniGraffle, comprese le funzioni Pro, rientri nello scopo del clone.

Per ogni voce cercare il comando, eseguire una prova minima e registrare **presente / parziale / assente / fuori scope**. Se una funzione è assente, l'assenza è il risultato della verifica: non occorre inventare un percorso per provarla.

| Area da censire | Verifica minima |
| --- | --- |
| Group/Ungroup | Unire due oggetti, spostarli come gruppo, separarli e verificare che restino indipendenti. |
| Combine Shapes | Applicare un'operazione di combinazione a due forme sovrapposte; verificare una modifica geometrica effettiva. |
| Divider | Verificare se lo strumento divide davvero una forma o si limita a un comportamento di selezione. |
| Magneti personalizzabili | Verificare differenza tra sola visualizzazione e gestione effettiva dei punti di aggancio. |
| Tabelle, subgraph e artboard | Individuare creazione, modifica e comportamento come contenitori, se previsti dal prodotto. |
| Layer condivisi | Modificare lo stesso contenuto condiviso da due canvas e verificarne la propagazione, se supportato. |
| Stencil e template personali | Salvare un elemento riutilizzabile e ritrovarlo dopo riavvio; distinguere il catalogo incorporato da una libreria modificabile. |
| Compatibilità con file OmniGraffle | Verificare apertura e modifica di `.graffle`, `.gstencil` e `.gtemplate` soltanto se dichiarate; `.ogclone` è un formato diverso. |
| Import/export Visio | Verificare i formati effettivamente supportati soltanto se compresi nello scopo. |
| Incolla tra documenti e da altre app | Copiare una forma tra due finestre; incollare testo e immagini da applicazioni esterne. Distinguere il clipboard interno da quello di sistema. |
| Salvataggio automatico e recupero | Verificare se esiste un recupero dopo riavvio usando esclusivamente un documento di prova. Il solo avviso di modifiche non equivale al recupero automatico. |
| Formato su disco e compressione | Cambiare Flat/Package e compressione, salvare e verificare una differenza effettiva oltre al valore dell'inspector. |
| Stampa e personalizzazione | Verificare Page Setup, margini, toolbar personalizzabile e palette flottanti solo dove i relativi comandi sono disponibili. |

## 14. Ordine di esecuzione e criteri di completamento

1. **Giro essenziale:** DOC-01–09, OBJ-01/03/05/06/09/12, TXT-01–03, LIN-01/03/06/09/10, ORG-01/02/04–07, EXP-01–03/08/11 e HIS-01–04. Fermarsi a documentare un difetto che impedisce i casi successivi; ripartire da una copia pulita.
2. **Copertura funzionale completa:** tutti gli altri casi, variando tipo di oggetto, selezione singola/multipla e canvas/layer quando indicato.
3. **Regressione delle combinazioni:** per ciascuna funzione modificata ripetere almeno modifica → annulla → ripeti → salva → riapri e un export pertinente.
4. **Censimento dello scope:** compilare la sezione delle funzioni mancanti, distinguendo omissioni deliberate e lavori ancora da completare.

Per considerare concluso il collaudo, ogni caso deve avere un esito e un ambiente; ogni mancato superamento deve riportare passi riproducibili; ogni funzione assente deve essere classificata rispetto allo scope. Non dichiarare una percentuale di completezza di OmniGraffle dal rapporto fra test passati e test eseguiti.

### Scheda di registrazione di un'esecuzione

```text
ID caso:
Data e tester:
Versione app / riferimento sorgenti:
Ambiente (macOS oppure browser e versione):
Documento iniziale e variante:
Passi effettivamente eseguiti:
Risultato atteso:
Risultato osservato:
Esito:
Eventuale difetto collegato:
Screenshot o file di esempio:
```

### Scheda di un difetto funzionale

```text
Titolo: [funzione] comportamento osservato
Caso di test:
Prerequisiti e documento minimo:
Passi per riprodurre:
Atteso:
Osservato:
Frequenza: sempre / intermittente (quante volte su quanti tentativi)
Impatto sul lavoro:
Ambienti verificati:
Allegati:
```
