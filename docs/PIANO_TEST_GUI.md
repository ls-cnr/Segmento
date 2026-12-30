# Piano dei test di interfaccia grafica (GUI) — OmniClone

Test end-to-end con **Playwright** sulla versione web (`index.html`), servita in locale e guidata come farebbe
un utente: mouse e tastiera reali, trascinamenti, clic con modificatori, menu contestuali, campi dell'inspector.
Lo stato interno (`App`) viene letto **solo per verificare** il risultato, mai per provocarlo.

```bash
npm run test:gui            # Chromium + WebKit
npm run test:gui -- --project=chromium
npm run test:gui:report     # apre il report HTML di Playwright
```

Rapporto degli esiti: `test-results/gui-esiti.md` (generato a ogni esecuzione).

Questa è l'unica suite automatica del progetto. Il vecchio runner funzionale (`npm run test:functional`,
`scripts/tests/functional.js` e `redesign.js`) usava API superate ed è stato rimosso il 2026-12-09; i report storici
che lo citano restano come documentazione. `scripts/tests/validate-exports.py` resta come validatore indipendente.
L'autotest dell'app nativa si avvia con `npm run test:app` (variabile `SEGMENTO_TEST=1`, prima `OMNICLONE_TEST`).

## Classificazione degli esiti

| Esito | Significato |
|---|---|
| **OK** | La funzione risponde e il risultato è quello atteso. |
| **DIFETTO** | La funzione risponde ma il risultato è sbagliato; il rapporto riporta l'asserzione violata, cioè la causa. Ogni errore JavaScript nella pagina rende DIFETTO il caso. |
| **NON IMPL** | La funzione non risponde: controllo disabilitato, dummy o assente. |

## Struttura gerarchica

Il piano segue l'ordine in cui un utente costruisce un diagramma: prima **crea** i contenuti, poi li **seleziona**,
poi ne **modifica le proprietà** dall'inspector, infine **lavora** liberamente sul disegno. Ogni livello usa
contenuti creati con la GUI nel livello precedente (scena standard: due rettangoli, un'ellisse, una linea connessa,
una linea libera, un testo).

### 0. Interfaccia generale — `00-interfaccia.spec.mjs`
- 0.1 Avvio: inspector vuoto, strumento Seleziona attivo, nessun pannello, area "Area 1" visibile, nessun errore JS.
- 0.2 Rail: ogni strumento si attiva al clic e con la scorciatoia (V, S, C, T, E); stato attivo esclusivo.
- 0.3 Pannelli Livelli / Stencil / Comandi mutuamente esclusivi; secondo clic chiude il pannello.
- 0.4 Barra superiore: annulla/ripeti abilitati secondo la cronologia, punto "modifiche non salvate", schede documento (nuova, attiva, chiudi).
- 0.5 Zoom: pulsanti, ⌘+ / ⌘− / ⌘0, percentuale aggiornata. Il menu della percentuale (0.5.4–0.5.5) ha Adatta alla finestra, Adatta alla selezione e Righelli (con spunta, mostra e nasconde i righelli) e resta dentro la finestra.
- 0.6 Pannello Comandi: solo l'elenco, niente ricerca né comandi rapidi (0.6.1, 2026-12-22); esecuzione di un comando, comandi disabilitati; «Oggetti connessi» prende i vicini diretti e i connettori (0.6.4) e apre la barra della selezione estesa (2.13).
- 0.7 Pulizia dell'interfaccia: Impostazioni torna (2026-12-09) con un solo pulsante nella barra e la voce Segmento ▸ Impostazioni…, niente vecchie Preferenze (0.7.1); nel browser niente semaforo disegnato e la prima scheda parte dal bordo (0.7.2); nell'app desktop resta solo lo spazio di 64 px per il semaforo nativo (0.7.3); il pannello Comandi ha solo comandi implementati: File (con i soli generici Importa… ed Esporta…), Modifica, Seleziona, Strumenti avanzati (solo Editor punti), Aiuto; niente categoria Documento, niente Importa SVG…, Esporta per OmniGraffle…, Diagramma, Pennello stile, Timbro, Magneti, Scala, Mano, Azioni, Guide, Outline, Stili e predefiniti, Divisore, Impostazioni né "Altri comandi" (0.7.4, 2026-12-07); Aiuto ▸ Scorciatoie da tastiera funziona (0.7.5); il pannello Livelli non ha la ricerca, Stencil e Comandi tengono la loro (0.7.6).
- 0.7.4–0.7.6 (2026-12-22): Comandi ha File (con Crediti come prima voce), Modifica e Seleziona, niente Aiuto; Crediti mostra icona, versione, autore, agenti, GitHub e licenza; ogni pannello di sinistra si ritira dal pulsante in alto a destra e si riapre dalla barra.
- 0.9 Rail: Primo piano e Sfondo compaiono tra Editor punti e Linee guida solo con una selezione modificabile, cambiano l'ordine nel livello e si annullano (0.9.1–0.9.3).
- 0.8 Esporta: si apre la finestra di export.
- 0.10 Barra in basso a destra — `01-barra-aree.spec.mjs`: elenco delle aree, Righelli, − % +, Adatta alla larghezza, in quest'ordine.
  - 0.10.1 La barra ha tutti i controlli; le voci dell'elenco sono solo testo; con una sola area niente frecce.
  - 0.10.2 L'elenco segue le aree aggiunte dal pannello Livelli; l'area attiva è evidenziata.
  - 0.10.3 Il clic su una voce passa a quell'area (didascalia, oggetti) senza aprire Livelli.
  - 0.10.4 Al passaggio del mouse compare sopra la barra la miniatura dell'area (`Exporter.previewPNG`, la stessa del file .oc), con il nome; cambia passando su un'altra voce, sparisce uscendo, non cambia area.
  - 0.10.5 Con 10 aree compaiono le frecce: l'area attiva è in vista, ogni freccia è disattivata al suo estremo, scorrono l'elenco, una voce raggiunta si sceglie con il clic.
  - 0.10.6 Righelli mostra e nasconde i righelli; il pulsante resta acceso o spento anche quando si usa il menu della percentuale.
  - 0.10.7 Adatta alla larghezza, con e senza righelli e su un'altra area: l'area occupa la larghezza visibile con un margine grigio di 12 px per lato, l'inizio dell'area resta in vista, la percentuale si aggiorna.

### 1. Creazione — `10-creazione.spec.mjs`
- 1.1 **Forme**: trascinamento (posizione e dimensioni), clic semplice (dimensioni predefinite), ⇧ (quadrato), ⌥ (dal centro), Esc annulla la creazione, la forma creata è selezionata e lo strumento torna a Seleziona.
- 1.2 **Sagome**: ogni sagoma del selettore Sagoma applicata a una forma conserva dimensioni e testo.
- 1.3 **Stencil**: doppio clic inserisce al centro, trascinamento sul canvas, ricerca.
- 1.4 **Linee libere**: da vuoto a vuoto, linea corta da clic, Penna con più punti (Invio chiude), poligono chiuso; badge «lunghezza unità · angolo°» disegnando e trascinando un punto (1.4.1b) e tasti della linea nell'inspector.
- 1.5 **Linee connesse**: forma → forma, solo un estremo connesso, stessa forma alle due estremità (anello), la linea segue la forma spostata.
- 1.6 **Etichette**: Testo (T) su una linea, "+ Etichetta" dall'inspector, modifica con doppio clic, linea senza etichetta.
- 1.7 **Testo**: strumento Testo crea un testo libero, digitazione, Esc conferma; doppio clic su forma per scrivere; Invio sulla selezione; testo multilinea.

### 2. Selezione — `20-selezione.spec.mjs`
- 2.1 **Singola**: clic su forma, testo, linea → inspector del tipo (intestazione, sottotitolo, sezioni previste), 8 maniglie, clic sul vuoto / Esc deselezionano. Testo nella forma opzionale ("+ Testo" o doppio clic e digitazione).
- 2.2 **Multipla**: ⇧-clic aggiunge e toglie, rettangolo di selezione (basta toccare l'oggetto), ⌘A, chip dei tipi, clic su chip restringe, × esclude il tipo.
- 2.3 **Inspector multiplo**: forme + linea → Allinea, Gruppo, Tratto; solo linee → niente Allinea; forme + testo → proprietà delle forme; "Misto" sui valori diversi.
- 2.4 **Funzioni solo multiple**: Allinea (6 riferimenti), Distribuisci orizzontale/verticale, ridimensionamento con maniglie del gruppo, modifica di una proprietà su tutti gli oggetti.
- 2.5 **Raggruppa** e **Unione** dai pulsanti dell'inspector → OK; **Layout** → NON IMPL.
- 2.6 Sincronizzazione Livelli ↔ canvas: selezionare una riga seleziona l'oggetto e viceversa; Documento/Area deselezionano gli oggetti.
- 2.7 **Livelli**: con più livelli il contenuto di tutti resta visibile; il pulsante ▸ comprime e mostra; clic sul livello → inspector Livello (Nome, Visibile, Stampabile, Bloccato, livello di disegno, Duplica/Elimina); la matita sceglie il livello di disegno senza cambiare selezione; un livello bloccato non diventa livello di disegno; tutte le aree restano aperte e la freccia di Area comprime/mostra senza selezionare.

- 2.8 **Gruppi** — `21-gruppi.spec.mjs`: ⇧⌘G raggruppa forma, linea e testo; pulsanti Raggruppa/Separa; un clic su un componente seleziona tutto il gruppo; spostamento, copia/incolla e ⌥-trascinamento come unico elemento; gruppi annidati; gerarchia nei Livelli (rientri, comprimi/mostra, clic sulla riga gruppo); un secondo clic entra in focus; in focus un componente si sposta, ridimensiona ed elimina restando nel gruppo (un gruppo con un solo componente si scioglie); Esc risale un livello alla volta; ⌘Z annulla il raggruppamento; il gruppo si salva nel documento.

- 2.9 **Editor punti** — `22-editor-punti.spec.mjs`: pulsante sotto Penna, Oggetto e Computed visibile solo con una forma selezionata; pulsante di modo (resta premuto, si spegne ripremendolo, con F, Esc o deselezionando); i punti sostituiscono le maniglie; trascinare un punto (anche su forma ruotata) lascia fermi gli altri; aggiunta dal punto intermedio; eliminazione con ⌫ fino a tre punti; cerchio con punti curvi; ⌥-clic angolo/curva; ⌘Z ripristina la forma; gruppo: solo in focus; forme combinate (2.9.13–16): punti del contorno modificabili restando forma combinata, contorno e buco separati (minimo tre punti ciascuno), curve semplificate e aggiunta di punti, ⌘Z.

- 2.10 **Magneti** — `23-magneti.spec.mjs`: otto insiemi nel riquadro Magneti e loro posizioni (lati, angoli, 8/12/16 punti, vertici, vertici e metà lati, solo centro); magneti e centro visibili con lo strumento Linea, evidenziazione del magnete vicino; aggancio di inizio e fine a un magnete, al centro tramite l'anello e al centro se lontano dai magneti; il magnete segue spostamento e rotazione; linea collegata al centro e ai punti di un'altra linea, che ne segue gli spostamenti; ricollegamento trascinando l'estremo; distacco all'eliminazione; copia/incolla e annulla; collegamenti circolari tra linee. Cambiando l'insieme di magneti la linea passa al nuovo magnete più vicino (al centro con «Solo centro»).

- 2.11 **Operazioni con le forme** — `24-operazioni-forme.spec.mjs`: sezione nel riquadro Gruppo; disabilitate se le forme non si toccano, con linee o testi, o con una forma lontana; Unione (contorno complessivo, stile e ombra della forma più indietro), Intersezione (solo area comune), Sottrai (morso e buco); lato condiviso: Unione sì, Intersezione no; inspector «Forma combinata» e Ripristina forme originali (anche dopo spostamento e ridimensionamento); ⌘Z; linee collegate che passano alla forma combinata e tornano all'originale; salvataggio, riapertura e copia senza id doppi; Editor punti sì, arrotondamento no sulla forma combinata; in Livelli la forma combinata mostra sotto di sé le forme originali (rientrate, comprimibili; un clic seleziona la forma combinata; la gerarchia sparisce col ripristino).

- 2.12 **Linee guida** — `25-linee-guida.spec.mjs`: pulsante di modo sotto Editor punti (G, Esc, cambio strumento); trascinamento sul foglio = guida inclinata viola lunga quanto il foglio, ⇧ a 15° (orizzontale e verticale); in modalità le forme non si selezionano né si spostano; fuori modalità le guide non si selezionano e stanno sopra il disegno; selezione, spostamento, rotazione, angolo dalla barra (in alto al centro, come quella degli oggetti complessi), Elimina, ⌫, ⌘Z; attrazione di forme trascinate (anche all'incrocio), guida inclinata, punti di linea, creazione e ridimensionamento; ⌘ disattiva l'aggancio; salvataggio; le guide dei righelli sono le stesse guide.
- 2.13 **Selezione estesa** — `26-selezione-estesa.spec.mjs`: Oggetti simili e Oggetti connessi selezionano subito e aprono una barra in alto al centro (sotto la barra dell'oggetto complesso, se c'è) che affina la selezione dagli oggetti di partenza; Fine, Esc o un clic sul disegno la chiudono.
  - 2.13.1 Oggetti simili: stessa sagoma e stile (riempimento, bordo, ombra, testo); i criteri delle linee sono spenti per una forma; Dimensioni spento all'inizio; ignorare Riempimento aggiunge le forme di altro colore, ignorare Sagoma le ellissi dello stesso colore; Fine tiene la selezione.
  - 2.13.2 Oggetti simili: «Cerca in» Livello (gli oggetti di partenza) o Tutta l'area; una linea trova le linee uguali, le punte contano finché non si ignorano; Esc e un clic sul disegno chiudono la barra.
  - 2.13.3 Oggetti connessi in una catena A→B→C→D: da B i vicini diretti con le loro linee; il cursore Estensione arriva alla catena intera («tutta»); Antenati (A), Discendenti (C, D), anche limitati dal cursore; il comando Antenati apre la barra già a monte, fino in fondo.
  - 2.13.4 In una gerarchia (dentro l'oggetto): Antenati di una foglia = foglia, radice e la loro linea, senza l'altra foglia; Discendenti della radice = tutto l'oggetto; risalendo dalla radice non c'è niente e il cursore è spento.

### 3. Inspector — `30-inspector-forma.spec.mjs`, `31-inspector-linea.spec.mjs`, `32-inspector-testo-area.spec.mjs`
Ogni campo viene modificato dall'inspector e verificato sul modello **e** sul disegno SVG.
- 3.1 **Forma**: Geometria (X, Y, W, H, Mantieni proporzioni, Rotazione), Sagoma (selettore, raggio), Riempimento (tipi, colore, campioni, secondo colore con la stessa palette del primo e lo scambio sotto il colore, angolo, opacità), Tratto (tipo, colore, spessore cursore/numero, pattern, giunzioni, estremità), Testo (font, dimensione, colore, B/I/U, interlinea), Posizione testo (allineamento, verticale, adattamento, a capo), Connessioni (consenti collegamenti, magneti).
  - 3.1.fill-7 Opacità del riempimento: cursore a 100 % su una forma che non ne ha; a 40 % il disegno ha `fill-opacity` 0,4 solo sul riempimento (tratto pieno), anche con un gradiente; senza riempimento il cursore è nascosto; ⌘Z la toglie.
  - 3.1.fill-8 Una forma rossa al 50 % sopra una blu: dove si sovrappongono il colore è metà e metà; l'ombra la proietta una sagoma con la stessa opacità.
- 3.1 **Unità nei campi** (3.1.units): Geometria con lettera dell'asse e unità dell'area; Ombra in pt; opacità e scala in %; nomi delle sagome in italiano.
- 3.2 **Forma — proprietà aggiuntive**: Ombra, Immagine, Magneti, Link e azioni (area e livello scelti da un menu e collegati per id: il link regge alla rinomina), Dati oggetto (nome, coppie chiave/valore), Note.
- 3.3 **Linea**: Tratto, Punte (combo coda/punta con anteprima, dimensioni, collega dimensioni, inverti), Percorso (Retto/Curvo/Ortogonale/Bézier, raggio ortogonale), Connessioni (riepilogo, scollega coda/punta), Etichetta, Salti, Ombra, Dati, Note.
- 3.4 **Testo**: Geometria, Testo, Posizione; "+ Sagoma" aggiunge Sagoma, Riempimento e Tratto; Fuori / Ritaglia / Adatta distinti; ridimensionamento manuale → Fuori.
- 3.5 **Area**: Dimensioni (Flessibile/Fissa, pagine), Sfondo, Unità con Scala (1 cm = N px: righelli, geometria, griglia, arrotondamento, margini, linee guida, distanze del layout e passi della copia multipla nell'unità; cambiando unità la scala si conserva), Griglia, Dati area (nessun riquadro Layout: l'area non ha layout automatico); ↑ Trasferisci al Documento per sezione e Trasferisci tutto al Documento, che passano i valori alle aree che ereditano; badge Ereditato/Personalizzato per sezione, ripristino della singola sezione e "Ripristina tutto dal Documento".
- 3.6 **Documento**: valori master (Dimensioni, Unità, Griglia, Sfondo) propagati alle aree che ereditano, non a quelle personalizzate; una nuova area eredita tutto; niente Format né Compress.
- 3.7 **Stile iniziale**: con lo strumento Forma/Linea attivo e nessuna selezione, le modifiche valgono per i prossimi oggetti.
- 3.1 Sagoma ▸ **Arrotondamento spigoli**: etichetta; arrotonda Rettangolo e poligoni (Esagono, Triangolo, Rombo, Stella, Fumetto) restando nel riquadro; disattivato su Cerchio e Nuvola; forme Penna arrotondabili; l'Editor punti conserva l'arrotondamento.
- 3.7 **Sezioni aperte, chiuse e facoltative** — `33-inspector-sezioni.spec.mjs`: elenchi predefiniti per forma (senza Riempimento: le forme nuove non sono riempite), linea (senza Punte: le linee nuove non ne hanno) e testo; le sezioni facoltative aggiunte con il «+» compaiono al loro posto e aperte («+ Riempimento» riempie di bianco, «+ Punte» mette una punta piena); selezione multipla (Allinea e Gruppo aperte, il resto chiuso, Ombra del testo solo con un testo), gruppo e forma combinata (Riempimento e Tratto aperti); la scelta vale per tutte le forme; memoria separata per linee, testi, selezioni multiple, gruppi e forme combinate; la memoria resta in una nuova finestra dell'app; una proprietà aggiunta con il chip resta aperta.
- 3.8 **Etichette delle linee** — `34-etichette-linee.spec.mjs`: menu Disposizione (Stile e Lato solo lungo il percorso); Semplice invariata; Ancorata ruota con la linea e mantiene la distanza, trascinamento della distanza; rombo di ancoraggio lungo la linea con aggancio al vertice; Direttrice: testo fermo quando la linea cambia forma, direttrice al nuovo ancoraggio, testo che viaggia con la linea spostata o duplicata; Lungo il percorso: Arcobaleno su spezzata, lettura da sinistra a destra, Inclinazione, Nastro 3D, Gradini (Gravità tolta: un documento che la usa mostra Arcobaleno), Lato sopra/sulla/sotto; trascinamento, doppio clic, salvataggio, ⌘Z.
- 3.9 **Proprietà del testo** — `35-testo-tipografia.spec.mjs`: riquadro Tipografia per forme e testi (non per le linee); Margini interni orizzontale e verticale indipendenti staccano il testo dal bordo (anche nell'esportazione) e fanno crescere un testo indipendente solo nella loro direzione; un vecchio margine unico vale per entrambi; l'involucro rispetta i due margini; tracking positivo e negativo, una lettera per tspan nell'esportazione; coppie di crenatura dal riquadro (aggiungi, modifica, elimina) e con ⌃⌥←/⌃⌥→ mentre si scrive (⇧ a passi di 50, cursore che resta al suo posto, ⌘Z); crenatura del font attiva di base e disattivabile; involucro (nel riquadro Testo, nascosto per le linee) che riempie un cerchio dall'alto in basso; una parola senza maiuscole («prova») senza spazio sopra né discendenti tagliati; dimensione del font disattivata con l'involucro; con i margini, nell'esportazione e dopo il salvataggio.
- 3.10 **Ombra del testo** — `36-ombra-testo.spec.mjs`: chip su forme e testi (non sulle linee), distinta dall'ombra della sagoma; ombra delle sole lettere a video; colore, opacità, sfocatura, spostamento e Nessuna (con ⌘Z); esportazione SVG con `feDropShadow`, involucro, PDF con l'ombra come immagine e il testo vettoriale sopra, salvataggio; valori mancanti presi dai predefiniti.
- 3.11 **Layout gerarchico** (oggetto complesso) — `37-layout-gerarchico.spec.mjs`: il riquadro Livello non ha layout; la scena diventa un oggetto complesso; barra in alto solo con l'oggetto selezionato o aperto; albero dall'alto in basso (livelli, distanze, genitore centrato, nessuna sovrapposizione); quattro direzioni; distanze con i cursori della barra (dal vivo, un solo ⌘Z per trascinamento); livelli con frecce il più corte possibile, senza scelta nella barra; allineamento a sinistra, al centro, a destra (pulsanti a icona); cicli con la freccia di ritorno piegata; pieghe delle linee lunghe e riduzione degli incroci; + Nodo, + Figlio, + Fratello senza entrare nel testo (si continua subito con la struttura), con ⌘Z; niente Promuovi e Retrocedi; collassa (badge «+N», ⌘A esclude i nascosti) ed espandi con un clic sul badge; nodi non spostabili a mano (trascinamento, frecce, X) né allineabili, ricomposizione al ridimensionamento, altri livelli manuali; salvataggio e ritorno a Manuale; barra in due righe (Allinea seguito dalle operazioni, niente Cicli né Scambia, spiegazioni nei tooltip); cornice del diagramma (il bordo sposta con guide intelligenti e aggancio, ⌘ senza aggancio; l'angolo allarga le distanze, con ⌥ anche i nodi; ⌘Z); trascinare un nodo su un altro per farlo figlio, con ⌥ fratello (non su un discendente; radice con linea nuova; una forma libera, fuori dall'oggetto, lasciata su un nodo entra nell'oggetto come sua figlia con «diventa figlio» e un solo ⌘Z); frecce del layout selezionabili ma non scollegabili (maniglie, Stacca, menu).
- 3.12 **Layout radiale** (oggetto complesso) — `38-layout-radiale.spec.mjs`: barra Radiale in due righe, valori predefiniti propri di ogni stile (resta il posto del diagramma); radice automatica al centro, anelli a distanza costante (almeno il raggio), genitore nel mezzo dei figli, nessuna sovrapposizione, linee dritte; cursori Raggio e Separazione (angolo aggiunto tra sotto-alberi) con ⌘Z; ampiezza 360°/180°/90° (ventaglio verso il basso); testo orizzontale o a raggiera (mai capovolto, rotazioni tolte tornando a Manuale); radice scelta (◎ Al centro) e di nuovo automatica; rotazione e ramo sull'asse (anche nel ventaglio); figlio e fratello senza modifica del testo, collassa con badge sul lato esterno, trascina come figlio; cornice che allarga il raggio (con ⌥ anche i nodi); salvataggio.
- 3.13 ~~Layout a molle (force-directed)~~ — stile tolto il 2026-12-06 (con *Circolare*); `39-layout-molle.spec.mjs` rimosso.
- 3.14 **Layout ortogonale (grafo libero, UML e ontologie)** (oggetto complesso) — `40-layout-ortogonale.spec.mjs`: barra in due righe senza operazioni da albero; forme ferme dove le mette l'utente e agganciate alla griglia (posizione e dimensioni), linee ortogonali con estremi sul bordo e lontane dalle altre forme, riapertura identica; trascinamento a passi di griglia con linee ricalcolate durante il gesto, frecce da tastiera di un passo, ⌘Z; forme e collegamenti nuovi agganciati e instradati, ＋ Nodo accanto alla forma selezionata e collegato; estremo trascinato su un'altra forma che ricollega la linea (⌘Z); cursori Griglia e Distanza con un ⌘Z ciascuno; penalità di piega; porte Lati, Flusso (uscite a destra, ingressi a sinistra) e Perimetro (attacchi distinti); incroci Ponte, Interruzione, Nessuno e Giunzione con pallini, anche nell'esportazione; Compatta (spazi stretti, ordine e allineamenti conservati, nessuna sovrapposizione, un ⌘Z); trascinamento di un tratto centrale; cornice a passi di griglia; ritorno a Manuale con le linee come prima; giunzione anche sulle linee che entrano nello stesso lato di una forma (sottoclassi verso la superclasse), con i pallini.
- 3.15 **Layout a corsie (swimlane)** (oggetto complesso) — `41-layout-corsie.spec.mjs`: tre corsie pronte, barra in due righe; forme già presenti assegnate alla corsia sopra di loro, riapertura identica; nodo trascinato liberamente nella corsia e tenuto dentro, trascinato in un'altra corsia con etichetta *→ nome*, ruolo aggiornato (anche nella barra), frecce ortogonali ricalcolate, ⌘Z; intestazione trascinata che riordina le corsie con i loro nodi (barra di inserimento, ⌘Z, clic senza passo di annullamento); intestazione modificata (testo, colore ripreso dal corpo, forma) e ridimensionata (solo la sua corsia); sequenza: linee di vita, nodi centrati sulla linea che scorrono solo lungo di essa e cambiano partecipante, messaggi orizzontali, chiamata sulla stessa linea con un anello laterale; corsie orizzontali con intestazioni ruotate e ritorno verticale; larghezza adattiva (nodi affiancati) e cursore Corsia con ⌘Z; pool (contenitore, corsie spostate di una riga, riordino del pool intero, Sciogli pool, ⌘Z); intestazioni ripetute su ogni pagina (copie, nodi fuori, foglio allargato, esportazione); ＋ Corsia dopo la selezionata, ＋ Attività collegata; cornice che sposta e allarga, ritorno a Manuale e ad altri stili senza intestazioni nel diagramma; sequenza: attivazioni con magneti fitti sui lati dei messaggi, ⇹ Stacca / Riattacca di un'intestazione (⌘Z, assente in attività); larghezza Fissa con il cursore sulla corsia selezionata e Costante con tutte le corsie uguali; i messaggi restano al magnete dove li si disegna (seguono l'attivazione di partenza), quelli senza magnete al primo posto libero, mai sovrapposti.
- 3.16 **Oggetti complessi** — `42-oggetti-complessi.spec.mjs`: diagrammi a layout automatico inseriti come oggetti: l'unico modo di avere un layout automatico (i livelli e le aree non ne hanno). Mentre si disegna dentro un oggetto la cornice si evidenzia con «Disegna dentro la cornice per aggiungere a «…»»; una forma disegnata fuori resta libera e un avviso lo dice (3.16.8).
  - Strumento *Oggetto* sotto Penna (seguito da *Computed*, 10.30), con il sottomenu orizzontale dei sei tipi (Gerarchia, Radiale, Ortogonale, Classi UML, Attività, Sequenza).
  - Un clic inserisce l'oggetto già disposto e selezionato intero: inspector *Oggetto – tipo*, cornice viola, barra del suo stile, livello senza layout.
  - Radiale, ortogonale, attività con le corsie e sequenza con le linee di vita, indipendenti tra loro.
  - Spostamento intero (anche con le frecce) e ⌘Z.
  - Secondo clic o *Modifica parti* per lavorare sulle parti; i nuovi nodi e le linee ne fanno parte; Esc per uscire.
  - *Converti in disegno* dall'inspector, con ⌘Z: un gruppo normale; attività e sequenza tengono i corpi delle corsie (rettangoli dietro le intestazioni), i pool e le linee di vita (linee tratteggiate) come forme. Lo stile non si cambia dall'inspector.
  - Inspector dell'oggetto: Geometria dell'oggetto intero (X e Y lo spostano, W e H lo allargano; niente rotazione né capovolgimento), Tratto per tutte le parti, Riempimento e Ombra per le forme, Testo; niente Immagine né Magneti.
  - Copia e incolla.
  - 3.16.10 In *Modifica parti*, un clic su uno spazio vuoto dentro la cornice, o sulla maniglia in alto a sinistra senza trascinare, torna all'oggetto intero e alle proprietà del layout; un trascinamento dentro la cornice resta una selezione delle parti.
  - 3.15.17 Sequenza: un messaggio disegnato tra due attivazioni nasce con la freccia piena; tolta a mano, resta tolta.
  - 3.16.9 Cancellare una forma dentro l'oggetto toglie anche le linee collegate a essa, con un solo ⌘Z; fuori da un oggetto complesso la linea resta, libera a quell'estremo.
  - Ortogonale: forme e linee disegnate dentro l'oggetto ne fanno parte, sulla griglia e con le linee instradate.
- 3.18 **Ombre delle forme** — `44-ombre.spec.mjs`: ombra esterna e interna, anche insieme. 3.18.7–3.18.8: l'ombra esterna la proietta la sagoma intera anche senza riempimento e non si vede dentro la forma (niente angoli più scuri), neppure davanti agli oggetti; un tracciato aperto fa l'ombra del solo tratto. 3.18.9: il colore dell'ombra esterna, interna e del testo ha la palette come Riempimento e Tratto; nell'ombra del testo Colore e Opacità sono su due righe.
  - Sezione Ombra: titoli Esterna e Interna; per ciascuna Colore, Opacità, Raggio, Distanza, Angolo (rotella), Intensità; le righe dell'interna compaiono quando è accesa; riepilogo Esterna / Interna / Esterna e interna.
  - Esterna: distanza e angolo spostano l'ombra dal lato opposto alla luce; l'intensità rende piena una parte del raggio; opacità e colore; davanti agli oggetti.
  - Interna: valori predefiniti, filtro in Moltiplica sul corpo della forma, insieme all'esterna o da sola, ⌘Z.
  - Rotella dell'angolo: punta verso la luce, ⇧ a scatti di 15°, un passo di ⌘Z.
  - La luce è della pagina: ruotando la forma l'ombra cade dallo stesso lato.
  - Linea: solo l'esterna. Documenti con l'ombra vecchia (dx, dy): si aprono con distanza e angolo; l'ombra del testo resta com'era.
- 3.17 **Classi UML** — `43-classi-uml.spec.mjs`: oggetto complesso derivato da Ortogonale, con classi UML come nodi e relazioni UML come linee.
  - Inserimento: un'interfaccia e due classi, con una realizzazione e un'associazione; barra *Classi UML* con *＋ Classe*.
  - Classe: tre compartimenti; nome in grassetto e centrato; membri a sinistra; `{static}` sottolineato; dimensione sulla griglia di 10.
  - Varianti:
    - interfaccia: tratteggiata, «interface» piccolo, operazioni in corsivo, *Mostra gli attributi*;
    - astratta: grassetto corsivo, `{abstract}` in corsivo;
    - enumerazione: i valori, niente operazioni se vuote.
  - La dimensione segue il contenuto.
  - Inspector *Classe UML*: tipo, nome, stereotipo, attributi e operazioni, con ⌘Z.
  - Doppio clic sul compartimento sotto il puntatore, ⌘Invio, ⌘Z.
  - Relazioni:
    - tipo predefinito disegnando la linea;
    - sei tipi, ciascuno con il suo aspetto; le punte non si cambiano a mano;
    - tipi non ammessi disattivati, con il motivo;
    - relazione non più ammessa in rosso, con l'avviso;
    - ereditarietà circolare;
    - Inverti verso.
  - Estremità facoltative (molteplicità e ruolo):
    - solo per associazione, aggregazione e composizione;
    - ai due lati della linea, vicino alla classe;
    - restano alla loro classe con Inverti verso;
    - ⌘Z.
  - Una forma disegnata dentro diventa una classe.
  - ＋ Classe e Converti in disegno.

- 3.19 **Connessione multipart** — `45-multipart.spec.mjs`: un nodo centrale (pallino scuro, o pillola con l'etichetta) e rami che sono linee normali.
  - 3.19.1 *Collega (multipart)* sulle forme selezionate: un ramo per forma, la prima è l'origine; un solo ⌘Z.
  - 3.19.2 Etichetta (pillola grande quanto il testo, stesso centro), punta dei rami (l'origine senza), cambio d'origine.
  - 3.19.3 *Aggiungi derivazione* con l'estremo libero da agganciare; ⌥+trascinamento dal nodo centrale fino a una forma.
  - 3.19.4 Spostando il nodo centrale i rami lo seguono; eliminandolo se ne vanno anche i rami; ⌘Z.
  - 3.19.5 `.oc` 1.1: `multipart` e `branch` si salvano e si rileggono; i valori sbagliati si riparano.

### 4. Lavoro da utente — `40-interazioni.spec.mjs`
- 4.1 Spostare: trascinamento, ⇧ vincola l'asse, frecce (1) e ⇧+frecce (10), selezione multipla mantiene le distanze.
- 4.2 Ridimensionare da ognuna delle 8 maniglie, ⇧ mantiene le proporzioni, dimensione minima.
- 4.3 Ruotare con ⌘ + maniglia d'angolo.
- 4.4 Copia / Incolla / Taglia / Duplica (⌘C ⌘V ⌘X ⌘D), ⌥-trascinamento duplica; la copia è indipendente.
- 4.5 Eliminare, Annulla e Ripeti (tastiera e pulsanti), anche di sequenze lunghe.
- 4.6 Ordine: Primo piano / Sfondo / Avanti / Indietro.
- 4.7 Blocca / Sblocca: un oggetto bloccato non si sposta.
- 4.8 Punti delle linee: doppio clic aggiunge, ⌫ rimuove, trascinare un estremo collega/scollega, trascinare l'etichetta.
- 4.9 Guide di allineamento rosse e quote "=" magenta durante creazione e spostamento.
- 4.10 Copia stile / Incolla stile.
- 4.11 Menu contestuali di forma, linea e canvas vuoto.
- 4.12 Sessione libera: un diagramma completo costruito, modificato, annullato fino all'inizio e ripetuto fino alla fine.
- 4.13 **Trascinamento con modificatori** — `41-trascinamento.spec.mjs`: punto di linea con ⇧ (orizzontale, 45°, verticale; nessun aggancio) e con ⌥ (sul bordo di una forma o su un'altra linea, senza aggancio; la linea non segue la forma); senza modificatori aggancio al magnete; creazione di una linea con ⇧ (orizzontale, 45°, verticale, anche premuto dall'inizio; nessun aggancio sopra una forma), con ⌥ (sul bordo senza aggancio) e con ⇧⌥ (retta fino al bordo di una forma o a un'altra linea, senza aggancio; anche trascinando un punto); ⌥-trascinamento copia e ⇧-trascinamento sull'asse per forma, testo, linea, gruppo; ⇧⌥ copia multipla: barra in alto al centro (come quella degli oggetti complessi), passi nell'unità dell'area, righe/colonne con anteprima, OK crea la griglia, passo modificabile, Annulla/Esc lasciano la sola copia, 1×1 la toglie, ⌘Z, forme collegate.
  - 4.13.22 ⇧ trascinando una forma collegata da una linea spezzata: il segmento verso il primo vertice diventa orizzontale o verticale (la posizione più vicina al puntatore); senza linee spezzate ⇧ blocca l'asse come prima.

### 6. File .oc — `60-formato-ogclone.spec.mjs`
- 6.1 Salva scrive un archivio ZIP: `mimetype` per primo e non compresso, `manifest.json` e `document.json` compressi, immagini in `assets/<sha256>.png` (una copia per contenuto, riferite come `asset:`), `preview.png` con lato lungo 512; niente `data:` URL nel documento; dopo il salvataggio il documento non è modificato.
- 6.2 Riaprendo il file il documento è identico: forme, linee, immagini, dati, note, guide, oggetti complessi, più aree.
- 6.3 I dati calcolati dal layout (`layoutAt`, `fromPort`, `layoutOrig`, …) stanno nella `cache` dell'oggetto e tornano al loro posto.
- 6.4 Vista: si riapre l'area attiva con zoom e scorrimento; ogni area ricorda la sua; cambiare la vista non rende il documento modificato.
- 6.5 Non si aprono, con un messaggio: il vecchio formato JSON, un file che non è un documento OmniClone, uno ZIP di altro tipo, un archivio troncato, un pacchetto senza `document.json`; il documento aperto resta com'era.
- 6.6 Versioni: maggiore più alta rifiutata; minore più alta aperta con avviso, campi sconosciuti conservati al salvataggio (documento, area, oggetto).
- 6.7 File con difetti: riepilogo delle correzioni (id doppi, valori e colori non validi, estremi verso oggetti inesistenti, gruppi inesistenti o circolari, layout sconosciuto, area senza livelli, oggetti illeggibili, immagine mancante); documento modificato; segnaposto «immagine mancante» e riferimento conservato al salvataggio.
- 6.8 La data di creazione resta quella del primo salvataggio; Esporta non offre più il documento OmniClone.
- 6.9 Salva usa l'estensione `.oc` (download e selettore di file, con filtro `.oc`); un archivio `.ogclone` si apre ancora e il titolo perde l'estensione.
- 6.10 Opacità del riempimento nel `.oc`: con riempimenti opachi il file resta 1.0, con uno al 35 % è 1.1 e si rilegge uguale; un valore fuori da 0–1 si ripara e il resoconto lo dice.
- I test che salvavano e riaprivano il documento (2.8.16, 2.11.14, 2.12.11, 3.4.x, 3.11.14, 3.12, 3.14.2, 3.15.2, 3.18.6, 5.9b, 5.12, 5.13) passano ora dal file ZIP (`omni.reopen`, `omni.openDoc`, `omni.fileBytes`).

### 7. OmniGraffle — `61-omnigraffle.spec.mjs`
File di prova in `tests/gui/fixtures/graffle/`: un esempio per ogni contenitore e versione (OmniGraffle 5 plist XML, 5 e 6 XML gzip, 7 XML gzip, 7 pacchetto a cartella, 7.18 ZIP con plist XML e immagine, 7.19 ZIP con plist binario).
- 7.1 Ogni file si apre come documento nuovo: numero di oggetti atteso, titolo senza estensione, documento modificato, nessun percorso né handle (Salva non sovrascrive il `.graffle`), resoconto «“…” è stato importato da OmniGraffle» con il conteggio e la nota sul `.oc`; OK lo chiude.
- 7.2 Un pacchetto (cartella) mandato come ZIP non compresso, come fa l'app desktop: quattro aree, immagine importata come `data:` URL, le approssimazioni elencate nel resoconto.
- 7.3 Albero di OmniGraffle 7: nove linee collegate alle forme, frecce piene, testi (anche quelli che vanno a capo da sé), carattere Helvetica Neue; spostando una forma l'inizio delle linee la segue.
- 7.4 File rotti: gzip illeggibile («è danneggiato: i dati compressi non si leggono.») e plist senza disegni («non è un documento OmniGraffle: non contiene disegni.»); il documento aperto non cambia.
- 7.5 Esporta ▸ OmniGraffle: formato nella finestra Esporta con Export Area (senza «whole page») e senza le opzioni delle immagini, anteprima = `preview.jpeg` del file, avviso per l'immagine di sfondo dell'area; il file `Untitled.graffle` è uno ZIP con `data.plist` (GraphDocumentVersion 16, un foglio per area, titolo del foglio, foglio a pagine: `CanvasSizingMode` 1, niente `CanvasSize`, sfondo bianco dalle 0, 0), `image1.png`, `preview.jpeg`; la linea ha Tail e Head sulle due forme; il testo è RTF con Unicode, a capo e parentesi protette; colore del riempimento; il documento aperto resta quello di prima.
- 7.6 Andata e ritorno (esporta e riapri): posizione, dimensioni, rotazione, riempimento sfumato, tratto (spessore e tratteggio), carattere, note e dati delle forme; tipo, frecce, testo ed estremi della linea ortogonale; gruppi con nome; livelli con visibilità, stampa e blocco; la stella torna con i suoi 10 vertici.
- 7.7 Linea ortogonale di OmniGraffle con un gomito: il percorso esce dal lato della forma dove inizia e tiene il gomito; un'etichetta senza contorno diventa il testo della linea.
- 7.8 Comandi ▸ File ha solo il generico «Esporta…»; OmniGraffle si sceglie tra i formati della finestra Esporta.
- 7.9 Linee che finiscono su un'altra linea (resistore di «circuito equivalente»): sul punto toccato della linea se è uno dei suoi punti, libere dove erano se la toccano altrove; griglia con il passo di OmniGraffle (GridSpacing 10, una suddivisione, linee principali spente), che torna uguale all'esportazione.
- 7.10 Area del testo (`TextRelativeArea`, «4 tipi di Adaptation»): testo sotto l'icona → testo a sé, sotto la forma, centrato, senza a capo, raggruppato con la forma; area interna → margine sopra e sotto.
- 7.11 Curva da centro a centro con un punto dentro la forma di partenza («28 [davide]…»): il punto nascosto è scartato, la curva parte dal bordo e non rientra nella forma, la punta resta visibile.
- 7.12 Griglia di passo 1 pt («Architettura_workflow_adattivo_JANOT»): non si disegna (prima colorava di blu l'area); una griglia di 10 pt si vede.
- 7.13 Esporta ▸ OmniGraffle, Export Area: tutto il documento → un foglio per area; area corrente → un foglio; oggetti selezionati → solo quelli, senza la linea verso un oggetto non selezionato. Esportare subito dopo aver cambiato l'area esporta la scelta nuova (prima poteva uscire il file calcolato per la scelta precedente).
- 7.14 Opacità del riempimento in .graffle: è il canale alfa del colore (e del secondo colore dei gradienti); riaperto torna opacità con il colore pieno.

### 8. Importazione da altri formati — `62-importazione.spec.mjs`
File di prova in `tests/gui/fixtures/import/`: `disegno.svg` (scritto a mano), `pianta.dxf` (Model Space e un layout di Paper Space), `arco-2004.dwg` (dai dati di prova di LibreDWG), `grafo.dot`, `flusso.mmd`, `sequenza.mmd`. Il tracciamento di Playwright è spento in questo file: inietta script nell'iframe isolato (`sandbox`) dove si legge l'SVG, e il browser lo segnala come errore in console.
- 8.1.1 Comandi ▸ File ha solo il generico «Importa…»; il pannello ha quattro schede, Destinazione, Livello e l'anteprima; Importa è spento senza file.
- 8.1.2 Ogni scheda mostra le opzioni del suo formato; Esc e Annulla chiudono senza cambiare il documento.
- 8.2.1 SVG: rettangolo, ellisse, sfumatura, tracciati (anche composti, con il foro), testo su due righe, simbolo `<use>`, immagine interna; lo script e `onload` non vengono eseguiti, l'immagine esterna non è caricata (avviso); resoconto con il conteggio; un solo passo di Annulla toglie tutto.
- 8.2.2 SVG: scala 1 px = 1 pt, dimensioni reali (96 px = 1 pollice) e adatta al foglio; «Separa gruppi nidificati» lascia un solo livello di gruppi; «Livelli del file» crea i livelli di Inkscape.
- 8.2.3 Un file che non è SVG dà un errore nel pannello e Importa resta spento.
- 8.3.1 DXF adattato al foglio in una nuova area: unità dell'area mm con la scala del disegno, livelli del file (colori ACI, tipi di linea), muro largo 432 pt.
- 8.3.2 DXF a dimensioni reali: unità, numero di oggetti, livello spento non importato (avviso); quote come gruppi «Quota», testi, tratteggi e blocchi esclusi a richiesta.
- 8.3.3 Paper Space: riquadro del foglio, cartiglio e finestra con il contenuto del Model Space in scala (avviso: senza ritaglio).
- 8.3.4 DWG: convertito in DXF con LibreDWG (WebAssembly) e letto come DXF; i layout compaiono nella scelta della Vista.
- 8.3.5 Un file che non è DXF né DWG dà un errore.
- 8.4.1 DOT: oggetto complesso con layout gerarchico nella direzione del file (`rankdir`), forme e colori dai nodi, archi come connettori agganciati, etichette degli archi.
- 8.4.2 DOT: layout radiale, forme indipendenti (senza oggetto complesso), archi come linee semplici non agganciate.
- 8.4.3 Un DOT con errori di sintassi dà l'errore con il numero di riga.
- 8.5.1 Mermaid (flowchart) in un documento nuovo con il nome del file: forme (rettangolo, rombo, stadio, cilindro, cerchio…), etichette sugli archi, `classDef`/`style`, tipi di freccia (punteggiata, spessa, senza punta), titolo.
- 8.5.2 Testo incollato nella casella, livello corrente; un diagramma Mermaid non di flusso (sequenceDiagram) dà l'errore.
- 8.6.1 Un file scelto nella scheda sbagliata passa da solo alla scheda del suo formato.

### 9. Localizzazione — `70-localizzazione.spec.mjs`
Tutti i testi dell'app stanno nelle tabelle `js/locales/en.js` e `js/locales/it.js` (stesse chiavi, `js/i18n.js`). La lingua si sceglie in Impostazioni ▸ Generale ▸ Lingua; al primo avvio è l'inglese. Gli altri file di test fissano l'italiano nella fixture (`segmento.lang` in localStorage), perché descrivono l'interfaccia italiana.
- 9.1 Primo avvio senza preferenza: interfaccia in inglese (`<html lang="en">`, "Untitled", "No Selection", "Export"); i nomi del nuovo documento sono inglesi (Untitled, Area 1, Layer 1).
- 9.2 Impostazioni si apre dal pulsante della barra e con ⌘,: scheda Generale selezionata, la lingua mostra quella corrente, le lingue compaiono ciascuna nel proprio nome (English, Italiano); Esc chiude.
- 9.3 Il cambio di lingua è immediato, senza riavvio: pannello Livelli, scheda del documento, intestazione dell'inspector e titoli dei pulsanti cambiano subito; i nomi già nel documento restano come sono; si torna all'italiano.
- 9.4 La lingua scelta resta dopo il riavvio.
- 9.5 Le due tabelle hanno le stesse chiavi, nessun testo vuoto e gli stessi segnaposto `{…}` (oltre 1000 chiavi).
- 9.6 Nessuna chiave mancante (`window.__SEGMENTO_I18N_MISSING__`) usando pannelli, disegno di forme e linee, esportazione e impostazioni nelle due lingue.
- 9.7 In inglese, su un documento nato in inglese, nessuna parola italiana nei testi visibili, nei titoli, nelle etichette accessibili e nei segnaposto di pannelli, inspector, esportazione e impostazioni.
- 9.8 Nuovi livelli e aree prendono il nome nella lingua scelta (Layer 2 / Livello 2, Area 2); gli stencil mostrano il nome tradotto e inseriscono il testo tradotto (Process / Processo).

### 10. Computed shape (fase 1) — `80-computed.spec.mjs`
Una forma disegnata da uno script Lua (motore wasmoon, caricato alla prima esecuzione). Contratto e fasi in `docs/ANALISI_COMPUTED_SHAPE.md`, formato in `docs/FORMATO_OGCLONE.md` §16. In questa fase l'unico preset è la torta; gli script personali si provano con documenti costruiti nel test.
- 10.1 Lo Stencil ha la sezione Computed shape con il Grafico a torta: doppio clic lo inserisce; quattro spicchi con le etichette in italiano (`Ricerca 42,0%`); colori dalla palette del documento senza i grigi; l'inspector mostra la sezione Computed shape (preset, stato «Aggiornata») e non le sezioni del testo.
- 10.2 Il doppio clic non apre la modifica del testo; ⌘Z toglie la forma.
- 10.3 Ridimensionando, lo script rifà il disegno alla nuova misura (nuova impronta); ⌘Z ritrova subito il risultato di prima.
- 10.4 I magneti sono quelli restituiti dallo script e seguono la forma quando si sposta.
- 10.5 Cambiando lingua lo script riparte: le percentuali passano a `42.0%`; il nome del preset si traduce.
- 10.6 Salva scrive `formatVersion` 1.1, la ricetta in `computed` e il risultato in `cache.computed` (impronta, motore, misura, 4 primitive, 4 etichette, 4 magneti); in una pagina nuova il file si riapre e si disegna senza caricare il motore.
- 10.7 Un documento senza Computed shape resta nel formato 1.0.
- 10.8 Apertura: una Computed shape senza ricetta diventa un rettangolo, una ricetta su un'altra sagoma si toglie, le righe dei dati prendono il numero di celle delle colonne; il resoconto d'apertura lo dice.
- 10.9 Lo script è isolato: `io`, `os`, `require`, `load`, `debug`, `print`, `_G`… e `string.dump` non ci sono.
- 10.10 Errori: messaggio con la riga, ciclo infinito fermato a 200 ms, oltre 20 000 primitive; segnale d'errore sulla forma e messaggio nell'inspector; le altre forme del documento si disegnano lo stesso.
- 10.11 L'esportazione SVG contiene il disegno dello script.
- 10.12 Script oltre 256 KB e dati oltre 10 000 righe non si eseguono: errore con il limite.
- 10.13 Con `index.html` aperto come file (`file://`) il motore si carica lo stesso (copia del wasm in `glue.wasm.js`) e la torta si disegna.

Fasi 2 e 4: proprietà, dati e script personali. Lo script dichiara `shape.props` e `shape.data.columns`; l'inspector ne fa i campi e la tabella; l'editor degli script (CodeMirror, `js/vendor/codemirror/`) si apre in una finestra che copre l'app, con anteprima dal vivo.
- 10.14 L'inspector mostra le proprietà dichiarate con le etichette nella lingua (Foro centrale, Angolo iniziale, Etichette, Percentuali; Nessuna/Dentro/Fuori). Menu, numero (con la virgola, riportato nei limiti: 1,5 → 0,9) e casella ridisegnano; ogni modifica è un passo di annullamento.
- 10.15 Trascinare il cursore fa un solo passo di annullamento per tutto il movimento.
- 10.16 Tabella dati: modificare una cella (il grafico segue: `Ricerca 50,0%`), aggiungere e togliere righe, incollare da un foglio di calcolo (tabulazioni, riga dei nomi saltata); ⌘Z.
- 10.17 Script personale dallo Stencil: la forma nasce con lo script di partenza (Stella, commenti nella lingua) e l'editor si apre su quasi tutta la finestra, pannelli compresi; anteprima, stato («1 primitive in … ms»), proprietà tradotte; le proprietà dell'editor cambiano l'anteprima; Applica, e l'inspector mostra le proprietà dello script.
- 10.18 Scrivere nell'editor aggiorna anteprima e proprietà; un errore dà il messaggio con la riga, il segno nella riga e l'anteprima attenuata; ⌘Invio applica in un passo di annullamento.
- 10.19 Editor su un preset: avviso; Applica senza cambiare il testo lascia il preset (con le proprietà nuove), cambiandolo la forma diventa script personale; Esc con modifiche chiede conferma.
- 10.20 I tasti nell'editor non arrivano al disegno (Backspace, ⌘Z, frecce), nemmeno con il fuoco su uno spazio vuoto dell'editor; Esc chiude.
- 10.21 Proprietà fuori schema in un file: valori riportati nei limiti o al predefinito, nel disegno e nell'inspector.
- 10.22 Lo Stencil ha tutti i preset in ordine (torta, anello, barre, linee, dispersione, funzione, poligono, script personale): ognuno si inserisce, si disegna senza errori e ha il suo nome nell'inspector; l'anello è la torta con il foro.
- 10.23 Barre: una per valore e serie; impilate e orizzontali; valori sulle barre; «Aggiungi serie» aggiunge una colonna numerica con nome modificabile; ⌘Z.
- 10.24 Barre con valori negativi: barre sotto lo zero, tacche "belle", numeri con la virgola.
- 10.25 Linee: una per serie, punti, area, curve smussate; mesi d'esempio nella lingua; prima e ultima etichetta dentro la forma.
- 10.26 Dispersione: un punto per riga, un colore per gruppo, legenda, linea di tendenza, colonna Dimensione.
- 10.27 Grafico di funzione: formula dall'inspector; formula sbagliata → errore leggibile, ⌘Z; gli asintoti di tan(x) interrompono la curva; la formula non raggiunge `os`, `load`, `string`, ma vede `math` anche senza prefisso.
- 10.28 Poligono e stella: lati, punte, rotazione; un magnete per vertice (punta).
- 10.29 Libreria degli script: `chart.ticks`, `chart.nice`, `chart.scale`, `chart.decimals`, `path()`, `geom.polygon`, `ctx.format` in italiano.
- 10.30 Strumento Computed nella barra a sinistra, subito dopo Oggetto (icona SVG, titolo): un trascinamento crea una Computed shape della misura tracciata con lo script modello (`shape` e `render` vuote, commenti nella lingua) e apre l'editor; un clic usa 200 × 160; finché lo script non disegna nulla c'è un riquadro tratteggiato con un avviso, assente nell'esportazione; ⌘Z.
- 10.31 Gli script di esempio di `docs/scripts` girano tutti senza errori con dati d'esempio, hanno il nome nelle due lingue e disegnano qualcosa; la proprietà `seed` vale anche con il suo valore predefinito (stesso albero su due forme, un altro con un altro seme).
- 10.32 Converti in disegno (pulsante nel riquadro Computed shape): la torta diventa un gruppo, con il nome della forma, di quattro forme libere con gli stessi colori e quattro testi; il gruppo è selezionato; una linea collegata resta dov'era ma si stacca; salvato, il file torna al formato 1.0; ⌘Z riporta la Computed shape con la linea agganciata.
- 10.33 Converti in disegno su una forma ruotata e ridimensionata: i vertici restano dove erano i magneti; un solo oggetto non fa un gruppo; nelle barre assi e tacche diventano linee senza frecce, le barre rettangoli, numeri e nomi testi; pulsante disattivato con la forma bloccata o con uno script che non disegna nulla.
- 10.34 Esporta ▸ .graffle: la torta diventa un gruppo «Grafico a torta» di 4 forme Bezier e 4 testi; la linea collegata c'è ma non è agganciata alla torta; una Computed shape senza disegno resta un rettangolo; il resoconto avvisa di entrambe; il documento in Segmento non cambia; il file riaperto dà lo stesso gruppo.
- 10.35 Converti in disegno: la curva del grafico di funzione diventa una linea dritta con molti punti (non una forma), assi e griglia linee di due punti; le linee smussate diventano linee Bézier con le maniglie, un punto per dato; senza frecce, non agganciate; in .graffle sono linee (Bézier dove serve).
- 10.36 Converti in disegno: le aree semitrasparenti del grafico a linee diventano forme con il colore della serie e opacità 25 %, quindi l'area dietro resta visibile.

### 11. Profili di dominio (fasi 0–7) — `90-profili.spec.mjs`, `91-profili-libreria.spec.mjs`
- 11.1 Il profilo di partenza (architettura a servizi) è valido: tipi concreti Service, Database, Queue; attributi ereditati da Component; estremi astratti espansi; ruoli, porte, regole, layout e temi letti.
- 11.2 Errori di significato con riga, colonna e il nome più simile: chiave sconosciuta, tipo inesistente, ereditarietà circolare, valore fuori dall'elenco, modello di testo rotto, conteggio negativo, vincolo di un altro soggetto, parametro di un altro layout, colore e sagoma sbagliati.
- 11.3 Sintassi YAML con la riga; chiavi doppie; «no» resta testo (YAML 1.2); ancore; `check` accettato con un avviso.
- 11.4 Regole su liste, filtri `where`, messaggi con `{from.x}`, `same_attribute` senza `per`, valori di `when` nei temi.
- 11.5 Menu Oggetto ▸ Script: crea lo Script con il profilo di partenza e il layout Gerarchico; l'inspector mostra nome, id e versione, «Valido»; ⌘Z lo toglie.
- 11.6 Un profilo con errori resta scritto ma il layout resta quello dell'ultimo valido, con gli errori nell'inspector; un profilo valido che estende l'ortogonale o le corsie cambia layout (corsie senza il cambio Attività/Sequenza); ogni cambio è un passo di annullamento.
- 11.7 `.oc`: con uno Script il documento è 1.1 e lo Script si rilegge uguale; uno Script con il profilo illeggibile torna oggetto complesso normale, con il resoconto.
- 11.8 In inglese: messaggi, nome del profilo, stato e profilo di partenza in inglese.
- 11.9 Con `index.html` aperto come file la libreria dei profili si carica.
- 11.10 Inspector ▸ «Modifica profilo…»: finestra con il testo del profilo (YAML colorato) e il riepilogo di cosa definisce (layout, tipi di nodo con attributi e porte, relazioni, regole, temi); i tasti restano nell'editor.
- 11.11 Errori mentre si scrive: elenco con riga e colonna, segno nel testo, clic che porta al punto; Annulla chiede conferma e non cambia nulla.
- 11.12 Applica dà il testo allo Script in un passo di annullamento; un parametro di un altro layout è segnalato; con il livello bloccato l'editor è in sola lettura, senza Applica.
- 11.13 Uno Script nuovo ha nodi e relazioni tipizzati: sagome del tema, testi ed etichette dai modelli.
- 11.14 Stencil: in cima i tipi di nodo dello Script selezionato; il doppio clic ne aggiunge uno, ⌘Z lo toglie; senza Script la sezione non c'è.
- 11.15 Inspector di un nodo (Modifica parti): tipo e attributi; il nome è il testo della forma e viceversa; enum, minimo di un intero; un passo di annullamento.
- 11.16 Cambiare tipo: attributi comuni conservati, sagoma del nuovo tipo; «Non tipizzato» toglie tipo e attributi.
- 11.17 Linee: tipo di relazione scelto da solo (reads, calls), solo i tipi ammessi nel menu, etichetta dal modello; senza relazioni ammesse la linea resta senza tipo.
- 11.18 + Figlio e + Fratello creano nodi del tipo giusto (Coda → Servizio con consumes; fratello di una Coda è una Coda).
- 11.19 `.oc`: `ptype` e `pattrs` salvati e riletti, nessun dato di memoria nel file; valori sbagliati riparati.
- 11.20 Catalogo delle regole: per ogni vincolo (per nodo, relazione, conteggi, cicli, unicità, famiglia, attributo uguale, confronto, liste, `when: leaf`) le parti in difetto e il messaggio, del profilo o dell'app; i controlli impliciti.
- 11.21 Nel diagramma le parti in difetto sono segnate (rosso, arancione) e lo Script le elenca con il conteggio; niente segni nell'SVG esportato e nel `.oc`; ⌘Z toglie il problema.
- 11.22 Un clic su un problema entra in «Modifica parti» e seleziona le parti; l'inspector di una parte mostra i suoi problemi.
- 11.23 Disegnando una linea, una regola di errore non lascia agganciare l'estremo e il motivo compare accanto al cursore (relazione non ammessa, `max_per_source`).
- 11.24 Il tema dà sagoma, colori, tratto, grassetto e punte; lo stile `when` segue l'attributo e torna indietro; la palette ha i colori del tema; un profilo senza temi non tocca lo stile.
- 11.25 Menu Tema dell'inspector dello Script: due temi, cambio di aspetto senza problemi nuovi, `layout.theme`, ⌘Z.
- 11.26 Lo stile cambiato a mano vince sul tema (anche cambiando tema); nel file `pown` sì e i valori in memoria no; «Stile del tema» nella parte e nello Script, ⌘Z.
- 11.27 Profilo ER (`docs/profili/er.yaml`): scomparti dagli attributi e misura dalle righe, punte dalla cardinalità, entità senza chiave segnata in rosso, inspector del tipo e non della Computed shape.
- 11.28 Le quattro punte ER si disegnano e sono nel menu delle punte; errori dei temi con riga e colonna (scomparti, punte).
- 11.29 Ruoli: `cross-link` fuori dai livelli e dall'albero (il Database resta una radice, non è un figlio), linea diritta; `ignore` non si muove quando il layout si rifà.
- 11.30 Porte nel gerarchico: magneti basso → alto dal tema; una relazione senza porte non ne ha; un magnete cambiato a mano resta (`pown`).
- 11.31 Porte nell'ortogonale: l'estremo esce da destra ed entra dall'alto anche con i nodi uno sotto l'altro.
- 11.32 Goal model (`docs/profili/goal-model.yaml`): BT, giunzione AND con un pallino, OR senza, regola AND/OR, goal foglia senza responsabile.
- 11.33 `.oc`: ruoli, lati e giunzioni non si salvano sulle linee; i punti di giunzione nella cache.
- 11.34 statechart: uno stato trascinato dentro uno stato composto ne diventa figlio; il contenitore sta dietro, ha il nome in alto, cresce attorno ai figli e li porta con sé; fuori col centro, il figlio torna al livello più alto.
- 11.35 regole `per: container`: uno stato iniziale per regione, contato a parte nel livello più alto e in ogni stato composto.
- 11.36 Gantt: corsia dalla fase, posizione e lunghezza dalle date (24 pt al giorno), righello per settimane dal lunedì.
- 11.37 Gantt: spostare una barra cambia la data, allungarla la durata, portarla in un'altra corsia la fase; la regola sulle date segnala l'inversione.
- 11.38 `rank_by` e `order_by` nel gerarchico.
- 11.39 gerarchico: il trascinamento sotto un padre senza relazione che formi l'albero si rifiuta, col motivo in rosso; sotto un padre ammesso riesce.
- 11.40 `.oc`: `pparent` si salva e si rilegge, i dati derivati no.
- 11.41 `.oc` del Gantt: `layout.timeOrigin` si salva, il righello no e si rifà all'apertura.
- 11.42 Tabella di un attributo lista: dopo «Aggiungi riga», Tab passa alla cella successiva anche se la cella è cambiata (vale anche per i dati delle Computed shape).
- 11.43 Un profilo nuovo, o parti incollate da un altro Script: i tipi che il profilo non ammette si azzerano, quelli validi restano.
- 11.44 Goal model come grafo (`extends: graph`): nodi dove li si mette, linee dritte; `realizes` e `uses` dal tema.
- 11.45 Goal model: una linea da goal a sottogoal crea la decomposizione multipart AND, la seconda entra nella stessa; OR dall'inspector vale per tutti i figli.
- 11.46 Goal model: impatto dei softgoal con l'etichetta; task senza goal segnalato; un profilo senza decomposizione toglie il tipo al nodo centrale.
- 11.47 `.oc`: il nodo centrale tipizzato si salva e si rilegge con tipo, attributi e rami.
- 11.48–11.55 — `91-profili-libreria.spec.mjs` (fasi 6 e 7):
  - 11.48 Oggetto ▸ Metamodello: i cinque inclusi e «Metamodello vuoto» nella barra dei Comandi; il clic crea lo Script con quel profilo; «Metamodello vuoto» apre l'editor (prima: Stencil ▸ Profili di Script).
  - 11.49 «Salva nella libreria»: il profilo dell'utente prende il posto di quello incluso con lo stesso id; con errori non si salva; × lo toglie.
  - 11.50 Versione più nuova nella libreria: l'avviso nell'inspector, «Aggiorna», ⌘Z.
  - 11.51 Menu *Profilo*: un altro profilo con conferma (rifiutata: nulla cambia); i tipi che non ha si azzerano.
  - 11.52 `.ocprofile`: «Esporta…» scarica `<id>.ocprofile` con il testo; «Importa…» nello Script e nella libreria; un file non valido dà il messaggio con la riga e non cambia nulla; «Importa…» dello Stencil solo nella libreria.
  - 11.53 Regole in Lua: avvisi ed errori con le parti segnate e nell'elenco dei problemi; si ricalcolano cambiando un attributo.
  - 11.54 Regole in Lua sbagliate: errore con la riga del profilo, ciclo infinito fermato a 200 ms, `check` mancante, niente `os`; le regole del catalogo valgono comunque.
  - 11.55 `js/profile-builtin.js` è aggiornato rispetto a `docs/profili/`, e i cinque profili inclusi sono validi.

### 5. Stili — `50-stili.spec.mjs`
- 5.1 Pulsante Stili tra Stencil e Comandi; il pannello ha Colori, Font, Sagome preferite.
- 5.2–5.3 Colori: un solo set per riempimento, tratto e testo, oppure tre set separati; togliere/aggiungere un colore cambia i campioni dell'inspector.
- 5.4 Font: il selettore mostra solo i font scelti (più quello già usato dall'oggetto); si possono aggiungere font installati.
- 5.5 Sagome preferite: l'inspector mostra solo quelle (più la sagoma in uso); "Importa sagome" non ancora disponibile.
- 5.6–5.8 Salva su file (.omnistyle) e Carica da file; un file non valido viene rifiutato senza cambiare lo stile.
- 5.9 Lo stile è salvato nel documento, si annulla/ripete, ogni scheda ha il suo; un documento nuovo usa il predefinito; Ripristina toglie lo stile dal documento.
- 5.9b Aprire un documento con uno stile lo applica. 5.10 Resta sempre almeno un colore, un font e una sagoma.
- Dal 2026-12-11 il pannello è quello di docs/ANALISI_PANNELLO_STILI.md §2: i casi 5.1–5.13 usano la scheda con il menu dello stile (Rinomina, Salva, Carica, Ripristina), il cestino del colore selezionato, il selettore «Nuovo colore», la × di font e sagome.
- 5.14 Menu dello stile: Predefinito, Blueprint, Pastello, Monocromo; scegliere uno stile è un passo di ⌘Z; uno stile caricato da file entra tra i recenti e resta in un documento nuovo; un clic altrove chiude il menu.
- 5.15 Colore selezionato: «Usato da N oggetti» e Seleziona; nome e codice si modificano, il nome segue il codice e compare nei campioni dell'inspector.
- 5.16 Nuovo colore: 32 colori standard, quadrato saturazione/luminosità e tinta, codice; Aggiungi lo seleziona, Annulla e un clic altrove chiudono senza aggiungere.
- 5.17 Trascinare riordina colori, font e sagome (ogni spostamento un passo di ⌘Z) e l'inspector li mostra in quell'ordine.
- 5.18 Le sezioni si chiudono su un riepilogo (pallini e «+N», nomi dei font, icone delle sagome) e il pannello lo ricorda; aprirle non è una modifica.
- 5.19 Aggiungi font: ricerca tra i font installati, «già presente» per quelli dello stile, un nome scritto per intero si aggiunge con Invio, Esc chiude.
- Sagome personali (`51-sagome-personali.spec.mjs`, fase 3 di docs/ANALISI_PANNELLO_STILI.md):
  - 5.20 «Salva come sagoma…»: attivo solo con una forma selezionata; la sagoma entra nel documento, nello stile e nel selettore Forma; un'altra forma la prende (collegamento e nome nell'inspector); una sagoma inclusa toglie il collegamento; ogni passo è un ⌘Z.
  - 5.21 Lo stesso nome propone Sostituisci; la sagoma tiene nome e id, le forme collegate prendono il nuovo contorno e tengono il riquadro.
  - 5.22 Importa un SVG: contorni con buco in una Compound adattata al riquadro, proporzioni fisse, avviso per i testi persi; un SVG non esegue script né gestori di eventi; un file rotto o estraneo non cambia nulla.
  - 5.23 `.ocshapes`: Esporta e Importa in un altro documento; le sagome a più parti si saltano con un avviso; i magneti della sagoma valgono per le linee.
  - 5.24 × toglie una sagoma personale dallo stile, e dal documento solo se nessuna forma la usa; + la ripropone.
  - 5.25 `.oc`: sagome e collegamenti si salvano (formato 1.1, 1.0 senza) e si rileggono; definizioni illeggibili e collegamenti orfani si riparano con il resoconto.
  - 5.26 `.ocstyle` versione 2 con `customShapes`; caricandolo, un id già usato da un'altra sagoma diventa nuovo; un solo ⌘Z; uno stile senza sagome personali resta versione 1.
  - Fase 4, copia o riferimento (5.20 ora verifica che la forma di partenza resti libera; 5.24 e 5.25 usano un riferimento inserito dal pannello):
  - 5.27 Doppio clic su una sagoma la inserisce: la prima volta Riferimento; il popup passa a Copia nello stesso passo di ⌘Z, si chiude con un clic altrove o Esc e ricorda la scelta; una sagoma inclusa si inserisce senza popup.
  - 5.28 Trascinare una sagoma dal pannello sul disegno la inserisce dove la si lascia.
  - 5.29 Un riferimento non apre l'Editor punti; l'inspector lo dice e «Rendi copia» lo scollega (un ⌘Z), poi il contorno si modifica.
  - 5.30 Sostituisci aggiorna i riferimenti e non le copie.
  - 5.31 Il selettore Forma usa la scelta ricordata e mostra il popup; passare a Riferimento tiene il riquadro della forma.
  - Fase 5, sagome a più parti (5.23 ora importa anche la sagoma a più parti del file):
  - 5.32 Salva come sagoma da un gruppo: parti con contorno, colori e testo, proporzioni fisse, icona con tutte le parti; non nel selettore Forma; un oggetto complesso non si salva.
  - 5.33 Inserita come riferimento: gruppo chiuso con le parti colorate; l'inspector mostra solo Gruppo e la nota, niente operazioni sulle forme; un secondo clic non entra; testo ed Editor punti bloccati; si sposta come un tutto.
  - 5.34 Copia: gruppo normale (stesso passo di ⌘Z), ci si entra e lo si ricolora; «Rendi copia» apre un riferimento (un ⌘Z).
  - 5.35 Sostituisci con un gruppo rifà i riferimenti al loro posto, non le copie; un ⌘Z; una forma sola non sostituisce una sagoma a più parti.
  - 5.36 `.oc` 1.1 con un riferimento a più parti, riapertura; riferimento a una sagoma mancante riparato; `.ocshapes` esportato e reimportato a più parti.
  - Fase 6, esportazioni:
  - 5.37 SVG, PDF ed EPS disegnano un riferimento a più parti (colori e testo) e una sagoma semplice con il foro; `.graffle` li scrive come gruppi e forme normali con l'avviso, e riletti non hanno collegamento; il documento non cambia.

## 12. Refactoring (branch `refactoring`, docs/ANALISI_REFACTORING.md §10)

Le fasi C (codice) non cambiano comportamenti: i casi delle sezioni 0–11 devono passare **senza modifiche**. Ogni fase aggiunge qui i casi dei suoi registri.

- 12.1–12.2 — `95-refactoring-registri.spec.mjs` (fase C1, registro dei tipi `js/kinds.js`):
  - 12.1 tipi, tratti e gruppi dichiarati dai moduli (kinds, computed, shapelib, app); tipo di forma, testo, linea, Computed shape, centro multipart, classe UML; capacità tolte dai tratti (testo, linea, Computed shape, sagoma); `why`; tipi di gruppo e `enter`.
  - 12.2 un oggetto bloccato perde modifica, testo ed Editor punti (`why` = `locked`).
  - 12.3 Editor punti non disponibile (né pulsante, né scorciatoia F) su Computed shape, classe UML (dentro le parti) e centro di una multipart; la sagoma resta com'era; su una forma normale sì.
  - 12.4 registro dei comandi: ogni voce dei menu con una chiave è un comando (lo stesso oggetto); `run` rifiuta un comando sconosciuto o non abilitato (Raggruppa con una forma sola) ed esegue quello abilitato; `applies` di Converti in disegno è falso su due forme normali.
  - 12.5 ogni `data-modern-action`, `data-cmd`, operazione con le forme e operazione del layout ha il suo comando; il clic su «Converti in disegno» diventa `Commands.run('computed.convert')`; Seleziona ▸ Tutto del pannello Comandi passa dal registro.
  - 12.6 catalogo dei campi: nei sorgenti `<input type="color"`, i campioni della tavolozza e il cursore compaiono solo in `js/fields.js`; il catalogo ha tutti i costruttori; `ComputedUI.propsForm`/`dataTable` sono `Fields.form`/`table`; la tavolozza di `UI.parts` è `Fields.PALETTE`; il pozzetto ha il markup di prima.
  - 12.7 inspector descritto: ogni sezione nominata da una disposizione è descritta nel registro (o è un gruppo di sezioni); ogni tipo ha disposizione e intestazione; `pnode`/`pline` sono il tipo del profilo seguito da forma/linea; ogni descrizione ha il suo pannello; `modern.js` e `ui.js` non contengono più `INSPECTOR_LAYOUT`, `addPane` né il markup delle sezioni speciali; una torta mostra la disposizione `computed` con l'intestazione del registro; due forme raggruppate la disposizione `group` (gruppo, riempimento, tratto).
  - 12.8 interazione a gestori: i 24 tipi di trascinamento hanno un gestore; i suggerimenti hanno il testo in italiano e in inglese e nominano solo intenzioni note; `Interact.intents` dà la mappa di oggi (⇧ vincola, ⌥ variante, ⌘/Ctrl liberi, ⇧⌥ speciale); `onPointerMove`/`onPointerUp` non hanno più lo `switch`; né `app.js` (funzioni del puntatore) né i gestori leggono i tasti direttamente; un ridimensionamento con ⇧ mantiene le proporzioni.
  - 12.9 una sola interfaccia, file divisi: nessun file caricato dalla pagina (esclusi vendor, lingue e font) supera 1500 righe; `modern.js` e `ui.js` non hanno più `ModernUI.legacy` né `callLegacy`; gli 11 moduli di `js/app/` sono caricati e i loro metodi non sono più in `app.js`; `UI.kit.impl` ha tutte le funzioni di inspector e stencil; `UI.parts` ha FONTS, SWATCHES, STENCILS; i tipi di multipart, UML e Script sono registrati; il pannello Livelli mostra aree e livelli.

## 13. Barra dei Comandi (branch `refactoring`, fase U1)

Le fasi U cambiano l'interfaccia: i casi toccati si aggiornano insieme al codice (U1: 1.4.1b e 0.2.6 leggono i tasti in `#command-hints`, 2.2.14 verifica che la barra contestuale non esista più).

- 13.1–13.8 — `96-barra-comandi.spec.mjs`:
  - 13.1 senza selezione la barra non c'è; con Forma e Linea mostra solo i tasti dello strumento (proporzioni, dal centro, retta, fino al bordo, Esc); niente più `#creation-help`; Esc la chiude.
  - 13.2 forma, testo e linea: i comandi in vista del loro tipo (Editor punti, Primo piano, Sfondo, Oggetti simili; Inverti coda e punta, Stacca), la coda comune in «Altro», i tasti dello spostamento e degli estremi.
  - 13.3 più forme: Raggruppa, operazioni, Collega (multipart); Raggruppa e Separa dalla barra; «Altro ▾» ▸ Bordi sinistri allinea davvero.
  - 13.4 Computed shape (Modifica script…, Converti in disegno), centro multipart (+ Ramo aggiunge un ramo), riferimento a una sagoma (Rendi copia toglie il collegamento e sparisce).
  - 13.5 oggetto complesso: Modifica parti e Converti in disegno, poi la barra del layout dentro la barra dei Comandi; dentro le parti «Esci» e i tasti di un nodo (diventa fratello).
  - 13.6 trascinando con ⇧ si accende ⇧; con ⇧⌥ si accende solo il tasto speciale; finito il trascinamento non resta acceso niente.
  - 13.7 niente barra contestuale; la barra sparisce scrivendo un testo e con le linee guida.
  - 13.8 ogni tipo di selezione ha la sua barra e ogni comando nominato è nel registro.

## 14. Strumenti statici (branch `refactoring`, fase U2)

Casi aggiornati con la fase: 0.9.1–0.9.3 (Primo piano e Sfondo nella barra dei Comandi; bloccato → disattivati), 2.9.x (Editor punti nella barra dei Comandi, `[data-bar-cmd="edit.pointEditor"]`), 2.12.1 (Linee guida nella barra in basso, `#guides-toggle`), 2.13 (Oggetti simili e connessi dalla barra dei Comandi), 2.11.15, 3.1.x di 30-inspector-forma e 12.3 (stesso pulsante dell'Editor punti), 3.16.1 (Computed è l'ultimo strumento).

- 14.1–14.6 — `97-strumenti-statici.spec.mjs`:
  - 14.1 la barra a sinistra ha gli stessi 7 strumenti con o senza selezione; i comandi di prima sono nella barra dei Comandi.
  - 14.2 il segno nell'angolo di Linea apre Linea e Multipart; il pulsante mostra lo strumento scelto e lo riprende con un clic; il clic destro riapre il gruppo; C resta Linea.
  - 14.3 strumento Multipart: origine, poi destinazioni (una ripetuta non conta); clic sul vuoto finisce con il centro selezionato; ⌘Z toglie un ramo alla volta, poi la connessione.
  - 14.4 Esc finisce senza creare niente se c'è solo l'origine; con il doppio clic il Multipart resta attivo dopo ogni connessione.
  - 14.5 «Collega (multipart)» sulle forme selezionate, dalla barra dei Comandi.
  - 14.6 Linee guida nella barra in basso: clic, Esc e G tengono `aria-pressed` in sincronia.

## 15. Inspector con solo proprietà (branch `refactoring`, fase U3)

Casi aggiornati con la fase (i comandi si usano dalla barra con `omni.barRun(id)` e si leggono con `omni.barState(id)`): 2.5.1–2.5.3 (2.5.3 resta NON IMPL senza il pulsante segnaposto), 2.8.2, 2.9.x di 22-editor-punti, 24-operazioni-forme, 31-inspector-linea 3.3.x (Stacca), 33-inspector-sezioni, 37-layout-gerarchico, 42-oggetti-complessi, 43-classi-uml (Inverti), 45-multipart, 51-sagome-personali (Rendi copia), 80-computed, 90-profili, 91-profili-libreria (11.49, 11.50, 11.52), 12.5 (meno azioni nell'inspector).

- 15.1–15.4 — `98-inspector-proprieta.spec.mjs`:
  - 15.1 nessuno dei pulsanti spostati è rimasto nei sorgenti delle sezioni.
  - 15.2 due forme, forma combinata, linea collegata: nessun pulsante d'azione nell'inspector, note presenti, comandi nella barra; Stacca coda funziona e poi si disattiva.
  - 15.3 Computed shape (Converti e Modifica script disattivati se bloccata), Script (stato del profilo nell'inspector; Salva nella libreria disattivato con un profilo errato), multipart (+ Ramo dalla barra aggiunge un ramo).
  - 15.4 riferimento a una sagoma personale: la nota resta, senza pulsante; «Rendi copia» dalla barra.

## 16. Grammatica dei modificatori (branch `refactoring`, fase U4)

Casi aggiornati con la fase: 4.13.4, 4.13.5 e 4.13.18 (l'estremo libero sul bordo si ottiene con ⌘, prima ⌥), 12.8 (intenzioni: niente `meta`; ⌘ sul Mac, Ctrl altrove).

- 16.1–16.4 — `99-modificatori.spec.mjs`:
  - 16.1 nel layout un nodo trascinato su un altro con ⌘ non mostra «diventa figlio» e non cambia genitore; senza ⌘ sì.
  - 16.2 una forma libera trascinata con ⌘ su un nodo resta libera.
  - 16.3 ⌘-clic aggiunge e toglie dalla selezione; sul Mac Ctrl non è più «ignora le regole».
  - 16.4 riga dei suggerimenti: linea (⌘ fino al bordo, ⇧⌥ retta fino al bordo incrociato), forma (⌥ duplica, ⌘ ignora), nodo (⌥ fratello, ⌘ non cambia genitore).

## 17. Correzioni dopo il refactoring (branch `refactoring`, 2026-12-12)

Casi aggiornati con le correzioni: 0.2.6, 13.1, 13.2, 16.4 (suggerimenti solo durante il trascinamento, «⌘ ignora aggancio e guide», nuovo ordine dei comandi), 2.11.15 e 3.7.4 (sezioni delle forme combinate), 3.3.arrows-swap (Inverti nella barra), 3.11.15 e i casi dei layout (parametri nell'inspector, `#layout-params`), 3.15.17 (freccia aperta), 3.17.1 e la sezione 43 (nuovo esempio UML), 11.46 (profilo senza l'esempio iniziale), 3.16.1 e 11.5 (Script → Metamodello), 11.48, 11.49 e 11.52 (la libreria dei metamodelli è nella barra dello strumento Metamodello, non più negli stencil).

- 17.1–17.15 — `A0-dopo-refactoring.spec.mjs`:
  - 17.1 icone, ordine e importanza dichiarati dai comandi; Elimina nella barra.
  - 17.2 con i righelli la barra dei Comandi sta sotto il righello.
  - 17.3 Giunzioni: il modello e il disegno cambiano.
  - 17.4 forma combinata: Testo e le altre sezioni delle forme.
  - 17.5 barra in basso: «+» aggiunge un'area, doppio clic la rinomina (Invio, Esc).
  - 17.6 multipart: il nodo centrale non si ridimensiona, i rami non si staccano dal centro.
  - 17.7 Incolla stile: barra di scelta delle parti, ricordata, un solo passo di ⌘Z.
  - 17.8 sequenza e attività: l'estremo di un messaggio si riaggancia a un'altra attivazione.
  - 17.9 esempi iniziali: Nodo A / Nodo B; ogni profilo incluso parte senza problemi e selezionato per intero.
  - 17.10 statechart: cambiare tipo prende la misura del nuovo tipo; Inverti verso ricontrolla le regole.
  - 17.11 Gantt orizzontale, traguardo senza testo, barre che si allungano solo lungo il tempo.
  - 17.12 goal model: + Sottogoal, + Task, + Softgoal, + Risorsa; un solo passo di ⌘Z.
  - 17.13 Oggetto ▸ Metamodello: scelta nella barra, «Apri gli stencil» ricordato, metamodello vuoto.
  - 17.14 Computed: scelta dello script nella barra, ricordata.
  - 17.15 torta: incollare da foglio di calcolo o CSV riempie la tabella.

## 18. Selezione per parole e linee curve ortogonali (branch `refactoring`, 2026-12-15)

Caso aggiornato: 3.9.6 (la crenatura mentre si scrive passa a ⌃⌥←/⌃⌥→; ⌥ e ⇧⌥ restano al sistema).

- 18.1–18.4 — `B0-correzioni-testo-curve.spec.mjs`:
  - 18.1 mentre si scrive, ⇧⌥→ / ⇧⌥← selezionano per parole e ⌥→ salta di parola; testo e crenatura non cambiano.
  - 18.2 linea curva fra due forme (rettangolo in varie posizioni, cerchio, rombo, esagono, rettangolo ruotato, triangolo riflesso e ruotato): entrambe le estremità sono sul contorno, perpendicolari al lato toccato e rivolte verso l'esterno.
  - 18.3 linea curva su un magnete (alto, destra, basso, sinistra): arriva ortogonale a quel lato, da qualunque parte venga.
  - 18.4 spostando una forma col mouse la linea passa dal lato sinistro a quello superiore e resta ortogonale.

## 19. Strumento Modello, scelta di Computed con anteprime, sfondo per pagina, unità tradotte (branch `refactoring`, 2026-12-15)

Casi aggiornati: 14.1 e 10.30 (barra: Selezione, Forma, Linea, Multipart, Testo, Penna, Oggetto, Modello, Computed), 14.2 (Linea e Multipart sono due pulsanti: niente più gruppo), 14.4 (doppio clic su Multipart), 11.5 (Oggetto senza Metamodello; lo Script nasce dallo strumento Modello), 11.48–11.52, 17.13 e i test dei profili (Modello al posto di Oggetto ▸ Metamodello; «Vuoto»), 17.14–17.15 (Computed apre l'elenco; «Vuoto», «Stella»), 10.17–10.18 (la Stella dagli stencil disegna subito; l'editor si apre da «Modifica script…»).

- 19.1–19.5 — `B1-modello-computed-sfondo.spec.mjs`:
  - 19.1 Modello sotto Oggetto: elenco dei metamodelli con l'anteprima del diagramma di partenza (`sample`), «Vuoto» per ultimo senza anteprima; le anteprime non toccano il documento (⌘Z, stato modificato, oggetti, titolo); la scelta inserisce quel metamodello ed è ricordata.
  - 19.2 Computed: elenco con anteprime grandi, «Stella» e «Vuoto» per ultimi; la Stella disegna subito senza editor, «Vuoto» apre l'editor.
  - 19.3 la Stella dagli stencil disegna subito, senza editor.
  - 19.4 immagine di sfondo in un'area fissa di 2 × 2 pagine: unica (un'immagine) o ripetuta in ogni pagina (quattro, anche nell'esportazione); ⌘Z; un'area flessibile ne ha sempre una.
  - 19.5 le unità di misura dell'area tradotte in inglese e in italiano.


## 20. Uno Script tiene il suo profilo (branch `refactoring`, 2026-12-15)

Casi aggiornati: 11.51 (lo Script inserito non ha il menu «Profilo» per passare a un altro profilo della libreria), 11.52 («Importa…» non è più un comando dello Script: lo strumento Modello mette il profilo solo nella libreria; «Esporta…» resta), 15.x (`98-inspector-proprieta`: il comando `script.importProfile` non esiste più). Restano «Aggiorna» (versione più nuova dello stesso profilo) e «Modifica profilo…». Analisi della barra dei Comandi in docs/ANALISI_BARRA_COMANDI.md.

## 21. Niente pulsante «Esci (Esc)» nella barra dei Comandi (branch `refactoring`, 2026-12-15)

Caso aggiornato: 13.5 (`96-barra-comandi`): dentro «Modifica parti» la barra non ha il pulsante Esci; la riga dei tasti mostra «Esc torna all’\oggetto intero» e Esc esce. Il comando resta nei menu e nel pannello Comandi (docs/ANALISI_BARRA_COMANDI.md, opzione C).

## 22. «+ Tipo» del profilo nella riga del diagramma (opzione A) e un pulsante per tipo (branch `refactoring`, 2026-12-15)

File: `tests/gui/B2-barra-tipi-profilo.spec.mjs`; aggiornato 17.12 (`A0-dopo-refactoring`).

| # | Caso |
|---|---|
| 22.1 | Goal model, un Goal: «+ Sottogoal, + Task, + Softgoal, + Risorsa» nella riga del diagramma, nell’\ordine del profilo, senza «+ Nodo»; la riga di sopra non ha «+»; Compatta resta |
| 22.2 | Architettura a servizi, la Coda: un solo «+ Servizio» (consumes, uscente); il clic crea un Servizio collegato da consumes |
| 22.3 | Script intero: un «+ Tipo» per ciascun tipo concreto, niente Nodo/Figlio/Fratello; il nodo nasce senza collegamenti, ⌘Z lo toglie |
| 22.4 | Un diagramma gerarchico (non Script) tiene + Nodo, + Figlio, + Fratello |

## 23. Barra dei Comandi a tessere, larghezza fissa, «Altro» come seconda fila; Penna → Polilinea (branch `refactoring`, 2026-12-15)

File: `tests/gui/B3-barra-tessere-polilinea.spec.mjs`. Aggiornati: 0.9.1, 2.9.1, 3.15.14, 3.16.1, 3.17.1, 10.32, 13.2–13.5, 17.12, 22.1–22.3 (nomi corti sotto l'icona, nome intero nel titolo; niente «＋»/«⇲» nel testo; niente suggerimento Esc).

| # | Caso |
|---|---|
| 23.1 | La barra ha la stessa larghezza con una forma, con più forme e con un oggetto complesso; con più forme le tessere stanno in una riga e l'ultima è «Altro»; «Altro» apre e chiude la seconda fila, una nuova selezione la chiude |
| 23.2 | Le operazioni del layout (Corsia, Attività…) sono tessere con icona; il nome senza il segno davanti |
| 23.3 | Lo strumento si chiama Polilinea / Polyline, con l'icona a vertici; il disegno non cambia (clic sul primo punto: chiusa) |
| 13.2 | Tessere con icona sopra e nome sotto, larghe 64 px; prima le importanti, poi le altre finché c'è posto |
| 13.3 | «Altro» apre una seconda fila di tessere (niente menu a tendina); un clic su «Sinistra» allinea |

## 24. Polilinea: doppio clic, suggerimenti, posto nella barra (branch `refactoring`, 2026-12-15)

File: `tests/gui/B3-barra-tessere-polilinea.spec.mjs`; aggiornati 0.9.1, 3.16.1, 10.x (elenco della barra), 14.1.

| # | Caso |
|---|---|
| 23.4 | Due vertici, poi doppio clic: la polilinea aperta è una **linea** (tratti dritti, tre punti nei vertici cliccati, estremi liberi); non si apre il testo; ⌘Z la toglie. Aggiornato 1.4.3: con Invio è una linea di quattro punti |
| 23.5 | Con lo strumento la barra dei Comandi dice: primo vertice; poi un altro vertice ed Esc annulla; da due vertici Invio o doppio clic la lasciano aperta; da tre il clic sul primo vertice la chiude; Esc torna all'inizio |
| 23.6 | Polilinea è subito sotto Linea, prima di Multipart |

## 25. Testo v2, fase 1: tipo di testo nel riquadro Testo e nel formato (branch `refactoring`, 2026-12-15)

File: `tests/gui/B4-testo-modi.spec.mjs`; 6.11 in `60-formato-ogclone`.

| # | Caso |
|---|---|
| 25.1 | Forma con testo: Semplice è il tipo iniziale e mostra tutte le voci. LaTeX nasconde font, B/I/U, distorsione, interlinea e a capo, e tiene dimensione e allineamento. ⌘Z torna a Semplice |
| 25.2 | Markdown tiene font, dimensione, interlinea e a capo; nasconde B/I/U, distorsione e il riquadro Tipografia |
| 25.3 | L'etichetta di una linea ha anche lei un tipo; lungo il percorso Markdown e LaTeX sono disattivati, con il motivo nel suggerimento |
| 25.4 | Parte di uno Script e forma Computed: niente scelta del tipo; `textModeOf` dice Semplice anche se il file dicesse LaTeX |
| 6.11 | Semplice: file 1.0. LaTeX: file 1.2, `textMode` e sorgente salvati e riletti. Adatta alla forma da sola: file 1.2. Un tipo sconosciuto diventa semplice e il resoconto lo dice |

## 26. Testo v2, fase 2: LaTeX con MathJax (branch `refactoring`, 2026-12-15)

File: `tests/gui/B5-latex.spec.mjs`.

| # | Caso |
|---|---|
| 26.1 | Una formula nella forma: tracciati nel colore del testo, centrata nella forma, niente HTML; il sorgente resta nel testo |
| 26.2 | Allineata a sinistra e in alto, la formula parte dai margini |
| 26.3 | Una formula sbagliata: il sorgente in rosso, il messaggio nel riquadro Testo |
| 26.4 | Modifica: sorgente in monospazio, anteprima sotto che segue quello che si scrive (anche l'errore); alla conferma la formula torna nella forma |
| 26.5 | Testo libero in LaTeX: la sua misura è quella della formula più i margini |
| 26.6 | Etichetta di linea in LaTeX: la formula al posto del testo, con il riquadro della formula |
| 26.7 | SVG e PDF contengono la formula come tracciati nel suo colore (niente `currentColor`); EPS e PNG si generano |
| 26.8 | Prima del caricamento del motore si vede il sorgente; caricato, si ridisegna da sola |
| 26.9 | L'SVG esportato con un'etichetta di linea semplice e con una in LaTeX è XML valido |

## 27. Testo v2, fase 3: Markdown (branch `refactoring`, 2026-12-15)

File: `tests/gui/B6-markdown.spec.mjs`.

| # | Caso |
|---|---|
| 27.1 | Lettura: titoli, elenchi (con rientro), numeri, formula su una riga, riga vuota, paragrafo; grassetto, corsivo, sottolineato, codice, formula, `\` per tenere un segno |
| 27.2 | Nella forma: testo SVG con peso, stile, sottolineatura e famiglia monospazio per il codice (con il fondo); il sorgente resta nel testo |
| 27.3 | Titoli più grandi e in grassetto; segni di elenco e numeri, voci rientrate |
| 27.4 | A capo dentro la larghezza della forma; senza «A capo» una riga sola |
| 27.5 | `$…$` e `$$…$$` disegnati come formule; una formula sbagliata è il sorgente in rosso |
| 27.6 | Testo libero in Markdown: la misura segue il testo impaginato |
| 27.7 | Etichetta di una linea in Markdown: grassetto e formula |
| 27.8 | SVG esportato valido con il Markdown e la formula; PDF con Helvetica-Bold, Helvetica-Oblique e Courier |
| 27.9 | A sinistra e in alto il testo parte dai margini; senza formule MathJax non si carica |
| 27.10 | Barrato `~~x~~` disegnato con `line-through` |

## 28. Testo v2, fase 4: editor WYSIWYG del Markdown (branch `refactoring`, 2026-12-15)

File: `tests/gui/B7-markdown-editor.spec.mjs`.

| # | Caso |
|---|---|
| 28.1 | Il testo si apre formattato (titolo, stili, codice, elenchi con rientro, numerati, formule); senza cambiamenti il sorgente torna identico |
| 28.2 | ⌘B, ⌘I, ⌘U, ⌘E, ⌘⇧X sulla parola selezionata |
| 28.3 | Mentre si scrive `**x**`, `*x*`, `++x++`, `~~x~~`, `` `x` `` diventano stili e poi si continua in tondo |
| 28.4 | `# `, `- `, `1. ` a inizio riga; Invio continua l'elenco e i numeri; Invio su una voce vuota chiude l'elenco; Tab e ⇧Tab |
| 28.5 | `$…$` diventa formula; un clic la riapre come sorgente; alla conferma resta `$…$` e si disegna |
| 28.6 | `2*3*4` e `a_b` restano lettere (protetti con `\` nel sorgente) |
| 28.7 | Backspace all'inizio di una voce la rende paragrafo |
| 28.8 | Esc conferma, ⌘Z torna al testo di prima |
| 28.9 | Una formula rimasta testo nell'editor (riaperta, incollata, motore non caricato) si salva identica: `_` e `\` non vengono protetti; Markdown `$$…$$` e LaTeX danno la stessa formula |

## 29. Testo v2, fase 5: Adatta alla forma (branch `refactoring`, 2026-12-15)

File: `tests/gui/B8-adatta-alla-forma.spec.mjs`.

| # | Caso |
|---|---|
| 29.1 | La voce «Adatta alla forma» nel riquadro: misura di serie più grande del 12 di partenza, disegnata a quella misura; la misura del testo resta 12; campo dimensione bloccato con la misura scelta e il suggerimento |
| 29.2 | La misura segue la forma che cresce e che si rimpicciolisce |
| 29.3 | Una parola lunga non si spezza (la misura dopo non ci starebbe); un testo che non ci sta a nessuna misura prende la minima |
| 29.4 | Markdown e LaTeX si adattano dentro i margini |
| 29.5 | Si salva e si riapre; l'SVG esportato usa la misura scelta; la modifica avviene alla stessa misura |

## 30. Testo v2, fase 6: etichette delle linee con Markdown e LaTeX (branch `refactoring`, 2026-12-15)

File: `tests/gui/B9-etichette-testo.spec.mjs`.

| # | Caso |
|---|---|
| 30.1 | Con un'etichetta LaTeX «Lungo il percorso» è spenta, con il motivo; tornando a Semplice si riaccende |
| 30.2 | Un'etichetta LaTeX che nel file dice «lungo il percorso» si disegna come semplice con la formula; le voci del percorso sono nascoste |
| 30.3 | Fissata: la formula ruota con la linea inclinata. Con richiamo: Markdown con grassetto e formula, e la riga di richiamo |
| 30.4 | Modifica: Markdown formattato, LaTeX con l'anteprima; il sorgente resta |
| 30.5 | Il riquadro dell'etichetta copre la formula; un clic in alto nell'etichetta seleziona la linea |

## 31. Testo: comportamento, tipi, sorgente del Ricco, etichetta nella barra (branch `refactoring`, 2026-12-15)

File: `tests/gui/BA-testo-comportamento-tipi.spec.mjs`. Aggiornati anche 3.3.label-3, 3.9.1, 3.9.8–3.9.9, 25.1–25.3, 30.1–30.2.

| # | Caso |
|---|---|
| 31.1 | «Comportamento» ha cinque voci. «Distorci nella forma» accende la distorsione, un'altra voce la spegne |
| 31.2 | «Ritaglia alla forma» taglia al contorno anche sullo schermo; «Fuori dalla forma» no |
| 31.3 | I tipi si chiamano Semplice · Ricco · Formula |
| 31.4 | Semplice → Ricco: stesse lettere, il grassetto del blocco diventa Markdown; tornando a Semplice il testo è identico e torna il grassetto |
| 31.5 | Ricco → Semplice legge il testo (• e numeri). Ricco ↔ Formula con una sola formula. ⌘Z annulla il cambio |
| 31.6 | ⇧⌘M e il pulsante passano dal testo formattato al sorgente e ritorno; la modifica si conferma dal sorgente |
| 31.7 | «Etichetta» è il primo comando della linea: prima «Aggiungi», poi «Modifica» |

## 32. Modello con i diagrammi UML, icona script, spostamento dei diagrammi liberi (branch `refactoring`, 2026-12-15)

File: `tests/gui/BB-modello-uml-script.spec.mjs`. Aggiornati anche 0.9.x (42), 3.16.x/3.17.x (43), 11.x (90), 19.1 (B1).

| # | Caso |
|---|---|
| 32.1 | Modello: prima Classi, Attività e Sequenza, senza icona script; poi i metamodelli e Vuoto, con l'icona. Oggetto ha solo Gerarchia, Radiale e Ortogonale |
| 32.2 | Un modello UML scelto in Modello si inserisce con un clic, e non è uno Script |
| 32.3 | Computed: tutte le voci hanno l'icona script, anche Stella e Vuoto |
| 32.4 | Spostando un diagramma ortogonale, l'etichetta con richiamo di una transizione lo segue |

## 33. Testo v2, fase 7: esportazione .graffle (branch `refactoring`, 2026-12-15)

File: `tests/gui/BC-graffle-testo-v2.spec.mjs`.

| # | Caso |
|---|---|
| 33.1 | Il testo Ricco diventa RTF con titolo, grassetto, corsivo, sottolineato, barrato, codice (Menlo), punto e numero degli elenchi, rientro |
| 33.2 | Testo Formula, testo Ricco con formula ed etichetta Formula diventano tre immagini, senza il sorgente come testo; il resoconto lo segnala |
| 33.3 | Una formula con un errore resta il suo sorgente; il testo semplice non cambia |
| 33.4 | «Adatta il testo alla forma» scrive nel file la misura del disegno |
| 33.5 | Il .graffle esportato si riapre: il testo Ricco torna come testo con gli elenchi |

## 34. Computed: cursori, griglia e assi; Sequenza: tipi di messaggio (branch `refactoring`, 2026-12-15)

File: `tests/gui/BD-computed-sequenza.spec.mjs`.

| # | Caso |
|---|---|
| 34.1 | Il cursore «Spazio» delle barre si trascina a passi con il mouse: il pannello non sostituisce il cursore durante il trascinamento (in WebKit lo faceva); un solo passo di annulla |
| 34.2 | I cursori di torta (Foro), linee (Spessore), dispersione (Punti), funzione (Campioni, Spessore) cambiano il valore e il disegno |
| 34.3 | Senza Assi la griglia resta (linee, dispersione, funzione, barre); senza Griglia non c'è |
| 34.4 | Area nel grafico a linee non sposta la griglia |
| 34.5 | Aspetto dei messaggi: sincrono (punta piena), automessaggio (aperta), ritorno (tratteggio, aperta), creazione (tratteggio, «create»), distruzione («destroy») |
| 34.6 | Creazione: la testa dell'oggetto creato scende al messaggio, che vi arriva orizzontale sul fianco; la linea di vita parte da lì; le sue attivazioni stanno sotto |
| 34.7 | Automessaggio: attivazione chiamata annidata mezza larghezza a destra; linea a U ortogonale |
| 34.8 | Distruzione: il messaggio finisce sulla linea di vita, che termina su una X |
| 34.9 | Inspector: si sceglie il tipo (Asincrono, Distruzione), ⌘Z annulla; creazione e automessaggio non hanno scelta, solo la spiegazione |
| 34.10 | Una linea da un'attivazione a sé stessa crea l'attivazione annidata e un automessaggio |
| 34.11 | Il tipo resta salvando e riaprendo; una linea senza tipo lo prende dalla punta |

## 35. Gantt predefinito, fase 1: modello e disegno (branch `refactoring`, 2026-12-15)

File: `tests/gui/BE-gantt-fase1.spec.mjs`. Analisi: `docs/ANALISI_GANTT.md`.

| # | Caso |
|---|---|
| 35.1 | Modello elenca Gantt con l'anteprima e senza icona script, e lo inserisce con un clic; Oggetto non lo elenca |
| 35.2 | Una riga per elemento nell'ordine dell'albero; barre da start a start + duration; traguardo (rombo) centrato sul tick; riepilogo più alto; la fine non si salva |
| 35.3 | Il riepilogo prende inizio, fine e avanzamento (media pesata sulla durata) dai figli, e si aggiorna |
| 35.4 | Un task dura almeno 1 unità, un traguardo 0 |
| 35.5 | Colonna dei nomi rientrata per livello, riepilogo in grassetto con il triangolo; intestazione 0, 1, 2… |
| 35.6 | Con la data d'avvio l'intestazione mostra le date (giorni, settimane, mesi); gli elementi restano relativi; una data non valida torna a 0, 1, 2… |
| 35.7 | Un riepilogo chiuso nasconde le righe dei figli e il diagramma si accorcia |
| 35.8 | Unità, Colonna, Riga, Nomi e Avvio nei parametri del layout |
| 35.9 | Salvando e riaprendo il Gantt resta uguale; l'avanzamento è disegnato nella barra |

## 36. Gantt predefinito, fase 2: interazioni (branch `refactoring`, 2026-12-15)

File: `tests/gui/BF-gantt-fase2.spec.mjs`.

| # | Caso |
|---|---|
| 36.1 | Trascinato in orizzontale, un task si sposta a scatti di un'unità: cambia l'inizio, non la durata; il riepilogo segue; ⌘Z lo riporta |
| 36.2 | Un task non va prima dell'avvio; il traguardo si sposta con il centro sul tick |
| 36.3 | Solo le maniglie delle due estremità: la destra allunga la durata a scatti, mai sotto 1; la sinistra sposta l'inizio |
| 36.4 | Riepilogo e traguardo non hanno maniglie di ridimensionamento |
| 36.5 | Trascinando il riepilogo di delta, tutto ciò che contiene trasla di delta; le righe restano |
| 36.6 | Trascinato in verticale, un elemento cambia riga a scatti; i tempi non cambiano |
| 36.7 | Portato sopra il riepilogo un task esce dal gruppo; portato sotto un riepilogo aperto ci entra |
| 36.8 | Le frecce spostano di un'unità e di una riga; con il riepilogo, anche ciò che contiene |

## 37. Gantt predefinito, fase 3: dipendenze (branch `refactoring`, 2026-12-15)

File: `tests/gui/BG-gantt-fase3.spec.mjs`.

| # | Caso |
|---|---|
| 37.1 | L'esempio ha due dipendenze FS: dalla destra del predecessore alla sinistra del successore, ortogonali, punta piena |
| 37.2 | FS a tre segmenti quando c'è spazio per i due tratti di 12 pt; a cinque, a metà fra le righe, quando il successore comincia prima o proprio alla fine del predecessore |
| 37.3 | SS a «C» a sinistra, FF a «C» rovesciata a destra, SF dalla sinistra di A alla destra di B |
| 37.4 | Il percorso segue gli elementi quando si spostano |
| 37.5 | Riquadro Dipendenza con FS, SS, FF, SF; il clic cambia il tipo; ⌘Z lo annulla |
| 37.6 | Una linea disegnata fra due elementi diventa una dipendenza FS (sul traguardo, dal vertice sinistro) |
| 37.7 | Il tipo resta salvando e riaprendo; un riepilogo chiuso nasconde le dipendenze dei figli |

## 38. Gantt predefinito, fase 4: collasso, comandi, inspector (branch `refactoring`, 2026-12-16)

File: `tests/gui/BH-gantt-fase4.spec.mjs`.

| # | Caso |
|---|---|
| 38.1 | Un clic sul triangolo chiude e riapre il riepilogo; ⌘Z annulla |
| 38.2 | Chiudi/Apri nella barra dei Comandi, attivo solo su un riepilogo con elementi; il nome segue lo stato |
| 38.3 | Chiuso il riepilogo, una dipendenza da un suo figlio verso fuori parte dal bordo del riepilogo; quelle fra i figli si nascondono |
| 38.4 | + Task dopo l'elemento selezionato, nello stesso riepilogo, dove quello finisce; il nuovo è selezionato |
| 38.5 | + Traguardo con il riepilogo selezionato va in fondo al gruppo; + Riepilogo senza selezione va in fondo al Gantt; ⌘Z |
| 38.6 | Inspector: inizio, durata (mai sotto 1 per un task) e avanzamento; quelli del riepilogo ricavati e bloccati; il traguardo non ha durata né avanzamento |

## 39. Gantt predefinito, fase 5: formato, esportazioni, profilo ritirato (branch `refactoring`, 2026-12-16)

File: `tests/gui/BI-gantt-fase5.spec.mjs`. Aggiornati per il profilo ritirato: 11.48, 11.49, 11.55 (`91-profili-libreria`), 17.9, 17.11, 17.13 (`A0-dopo-refactoring`), 19.1 (`B1-modello-computed-sfondo`).

| # | Caso |
|---|---|
| 39.1 | Un documento con un Gantt si salva come `.oc` 1.2; senza Gantt la versione non cambia |
| 39.2 | All'apertura un tipo sconosciuto vale task, una dipendenza sconosciuta FS, un inizio non valido 0, una durata negativa di un task 1 |
| 39.3 | SVG e PDF contengono la griglia, l'intestazione con i numeri e la colonna dei nomi |
| 39.4 | `.graffle`: la griglia e i nomi diventano forme e linee del gruppo, dietro le barre |
| 39.5 | Converti in disegno: la griglia e i nomi restano come forme; niente più automatico |
| 39.6 | Modello non offre più il profilo «Diagramma di Gantt»; uno Script che lo usa si salva, si riapre e non ha problemi |

## 40. Gantt: nome, risorse, linea scura, nomi nelle barre (branch `refactoring`, 2026-12-16)

File: `tests/gui/BJ-gantt-nomi-risorse.spec.mjs`.

| # | Caso |
|---|---|
| 40.1 | Il nome si cambia dal campo Nome del riquadro Elemento del Gantt; la colonna lo mostra; ⌘Z lo riporta |
| 40.2 | Un clic sul nome nella colonna seleziona l'elemento; il doppio clic lo modifica nella sua cella (non sulla barra); Invio conferma |
| 40.3 | Risorse: Invio le aggiunge (anche più d'una, separate da virgola), × le toglie; la colonna le mostra; agli altri elementi sono proposte quelle già usate |
| 40.4 | La colonna delle risorse sta fra i nomi e le barre e sposta le barre della sua larghezza; spenta sparisce |
| 40.5 | Linea scura: senza data ogni 7 giorni; con la data all'inizio di ogni mese; i periodi proposti dipendono dall'unità (giorno 4, mese 2) |
| 40.6 | Nomi nelle barre: la colonna dei nomi sparisce; nome bianco sul riepilogo, dentro la barra di un task, dopo il rombo del traguardo; il triangolo del riepilogo funziona ancora |
| 40.7 | Converti in disegno (e .graffle): la colonna delle risorse, la linea scura e i nomi nelle barre diventano forme, i nomi davanti alle barre |
| 40.8 | Le risorse sono dei soli task: un nome scritto si aggiunge anche uscendo dal campo; la colonna le elenca separate da virgola; riepilogo e traguardo non hanno la lista |

## 41. Gantt: colonne, intestazione a due righe, Excel (branch `refactoring`, 2026-12-16)

File: `tests/gui/BK-gantt-colonne-excel.spec.mjs`. Aggiornati per l'intestazione a due righe e i nomi nelle barre: 35.2, 35.6, 35.7 (`BE-gantt-fase1`), 40.6, 40.7 (`BJ-gantt-nomi-risorse`).

| # | Caso |
|---|---|
| 41.1 | Il triangolo del riepilogo sta dentro la sua barra e lo chiude; la colonna dei nomi non lo ha più |
| 41.2 | «Nomi nelle barre» non toglie la colonna Attività; «Colonna Attività» spenta la toglie, le barre si spostano a sinistra, il cursore della larghezza sparisce |
| 41.3 | La durata del progetto allunga il diagramma anche senza elementi fin lì; 0 torna a quanto serve |
| 41.4 | Colonne Inizio, Fine, Durata (insieme) e %: numeri senza data, date con la data d'avvio; il traguardo senza %; l'unità sotto «Durata» |
| 41.5 | Intestazione a due righe: settimane sopra i giorni (con la data: data del primo giorno, lettere dei giorni, fine settimana), mesi sopra le settimane |
| 41.6 | «Excel» nella barra dei Comandi scarica un `.xlsx`: le sei parti, i testi, l'ID 1.1, la data come numero di Excel, i livelli di struttura, XML valido |
| 41.7 | Converti in disegno: le colonne e l'intestazione a due righe diventano forme |

## 42. Gantt: selezione dallo sfondo, area flessibile (branch `refactoring`, 2026-12-16)

File: `tests/gui/BL-gantt-selezione-area.spec.mjs`.

| # | Caso |
|---|---|
| 42.1 | Un clic sull'intestazione, sulle colonne fuori dai nomi o su una cella vuota seleziona il Gantt intero |
| 42.2 | Dentro il Gantt (Modifica parti) un clic su una cella vuota esce dalle parti e seleziona il Gantt, non un elemento a caso |
| 42.3 | Un'area flessibile cresce con le colonne e con la durata del progetto (non solo con le barre) e torna indietro |

## 43. Zoom iniziale nelle Impostazioni (branch `refactoring`, 2026-12-16)

File: `tests/gui/BM-zoom-iniziale.spec.mjs`. La preparazione dei test (`support/omni.mjs`) fissa lo zoom iniziale a 100%, come quando i casi esistenti sono stati scritti.

| # | Caso |
|---|---|
| 43.1 | Le Impostazioni offrono Adatta alla finestra, Pagina intera, 100%, Ricorda l'ultimo zoom; la scelta resta dopo il riavvio e vale per i documenti nuovi |
| 43.2 | Senza scelta vale «Adatta alla finestra»: all'avvio l'area è larga quanto la finestra |
| 43.3 | «Ricorda l'ultimo zoom»: un documento nuovo e il riavvio riprendono lo zoom usato per ultimo |
| 43.4 | Un file salvato con la sua vista la tiene; uno senza vista prende lo zoom iniziale |

## 44. Mermaid, fase 1: diagrammi di flusso e di sequenza (branch `refactoring`, 2026-12-16)

File: `tests/gui/BN-mermaid-fase1.spec.mjs` (fixture `corsie.mmd`, `sequenza-completa.mmd`). Analisi: `docs/ANALISI_MERMAID.md`.

| # | Caso |
|---|---|
| 44.1 | Il tipo si riconosce: la sequenza non ha opzioni, il diagramma di flusso solo Risultato e Direzione (il layout solo per le forme indipendenti); la riga sotto il nome dice cosa diventa; un file di sequenza va nella scheda Mermaid |
| 44.2 | Un albero diventa Gerarchico, un grafo con un ciclo Ortogonale (nodi disposti dall'alto in basso) |
| 44.3 | Con sottografi diventa Attività: una corsia per sottografo con il suo titolo, i nodi fuori in un'altra; i nodi allo stesso livello affiancati; LR dà corsie orizzontali |
| 44.4 | Sequenza: partecipanti con `as`, sincrono, automessaggio, creazione (la testa scende), asincrono, ritorno, distruzione (X), `autonumber`, `title`; messaggi orizzontali nell'ordine del testo; resoconto con attori, note e frammenti |
| 44.5 | Attivazioni: `+` e `-` sul messaggio, `activate` e `deactivate`; i messaggi arrivano sull'attivazione aperta |

## 45. Mermaid, fase 2: classi, stati, entità-relazione (branch `refactoring`, 2026-12-16)

File: `tests/gui/BO-mermaid-fase2.spec.mjs`. Analisi: `docs/ANALISI_MERMAID.md` §7.

| # | Caso |
|---|---|
| 45.1 | `classDiagram` → Classi UML: tipi (abstract, interface), membri convertiti, generici, classe su una riga; relazioni nel verso giusto (generalizzazione, realizzazione, composizione, aggregazione, associazione, dipendenza) con molteplicità ed etichetta; superclasse e tutto disposti sopra; resoconto con statici e note |
| 45.2 | `stateDiagram-v2` → Statechart (Script del profilo): stati, `as`, stati composti con i sottostati dentro, iniziali e finali per regione, transizioni con evento, guardia e azione |
| 45.3 | `erDiagram` → Entità-relazione (Script del profilo): attributi con PK, cardinalità e verbo, entità alte quanto i loro attributi; resoconto con chiavi esterne e relazioni non identificanti |
| 45.4 | L'anteprima non tocca la cronologia; l'importazione di uno Script si annulla con un solo ⌘Z; un tipo non importato (`pie`) dà errore |

## 46. Mermaid, fase 3: Gantt, mappa mentale, torta, grafico XY (branch `refactoring`, 2026-12-16)

File: `tests/gui/BP-mermaid-fase3.spec.mjs`. Analisi: `docs/ANALISI_MERMAID.md` §8.

| # | Caso |
|---|---|
| 46.1 | `gantt` → Gantt: sezioni come riepiloghi, attività prima delle sezioni fuori, inizio e durata in giorni dalla prima data, `after` come dipendenze FS, `done`/`active` come avanzamento, traguardo; resoconto con `excludes` e `crit` |
| 46.2 | Unità secondo la durata: settimane (con `until`, durate `w`, `dateFormat DD/MM/YYYY`) e mesi (dal primo del mese) |
| 46.3 | `mindmap` → Radiale: figli dal rientro, forme (cerchio, nuvola, esagono), il primo anello alla stessa distanza dalla radice; resoconto con le icone |
| 46.4 | `pie` → Torta con le fette come dati e il titolo sopra; `xychart-beta` → Barre (orizzontali, una colonna per serie) o Linee; resoconto con assi e linee diventate barre |

## 47. Mermaid, fase 4: esportazione e pulsante Importa (branch `refactoring`, 2026-12-16)

File: `tests/gui/BQ-mermaid-fase4.spec.mjs`. Analisi: `docs/ANALISI_MERMAID.md` §9.

| # | Caso |
|---|---|
| 47.1–47.7 | Andata e ritorno per Gerarchico, Radiale, Classi UML, Attività, Sequenza, Statechart, Entità-relazione: importato da Mermaid, esportato con «Mermaid», reimportato; tipo, corsie, nodi (nome, forma, attributi, contenitore), linee (estremi, testo, relazione, molteplicità, tipo di messaggio, attributi) uguali. Per la sequenza: `create participant` e niente sulla linea di vita dopo `destroy` |
| 47.8 | Il comando «Mermaid» c'è per i sette oggetti e non per Ortogonale, Gantt e gli altri profili; scarica `<nome>.mmd` con il titolo |
| 47.9 | «Importa» subito prima di «Esporta» nella barra in alto; apre l'importazione |

## 48. Correzioni di dicembre (branch `refactoring`, 2026-12-16)

File: `tests/gui/BR-correzioni-dicembre.spec.mjs`, più i test aggiornati delle sezioni 3, 8, 10, 17, 35–41, 44 e 6.

| # | Caso |
|---|---|
| 48.1 | Magneti: una forma nuova mostra «Quattro lati»; «Fitti su tutti i lati» li mette sui quattro lati e resta riaprendo; niente «Misti» |
| 48.2 | Tipografia offerta per il testo Semplice, non per Ricco o Formula |
| 48.3 | Una linea con le estremità sovrapposte: «Trasforma in sagoma» la rende una sagoma chiusa (Custom), le linee attaccate la seguono; una linea aperta non ha il comando |
| 48.4 | Allinea con un gruppo e una forma esterna: il gruppo si muove come una forma sola |
| 48.5 | Gerarchico: una sola radice; niente «＋ Nodo», la radice non ha fratelli né con il comando né trascinando |
| 48.6 | Sequenza: niente messaggio fra due attivazioni della stessa linea di vita; un messaggio trascinato sulla linea di vita di un altro oggetto è una distruzione, con la X in fondo alla linea |
| 48.7 | Statechart: una transizione non offre etichetta né punte; il doppio clic non la modifica |
| 48.8 | Gantt nuovo con durata del progetto 10 e intestazione da 1; niente gruppo Computed negli stencil |

## 49. Libreria Computed e impostazioni della tastiera (branch `refactoring`, 2026-12-16)

File: `tests/gui/BS-impostazioni-tasti.spec.mjs`. Codice: `js/keymap.js`, `js/settings-keys.js`, `ComputedLib` in `js/chooser.js`.

| # | Caso |
|---|---|
| 49.1 | «Salva in libreria» di una forma Computed: compare nell'elenco di Computed con anteprima e icona script, si inserisce con le proprietà salvate, lo stesso nome sostituisce, resta fra le sessioni, «Rimuovi» la toglie |
| 49.2 | Impostazioni ▸ Generale ▸ «Righelli nei documenti nuovi»: i documenti nuovi si aprono con i righelli; resta fra le sessioni |
| 49.3 | Tastiera: comandi in sette schede per concetto (Strumenti, File, Modifica, Formato, Disponi, Vista, Pannelli), ognuno una volta sola, senza scorrimento e con la stessa altezza; la ricerca guarda in tutte. I tasti del trascinamento non si cambiano più (2026-12-22) |
| 49.4 | Scorciatoia di un comando cambiata premendo i nuovi tasti; vale subito; chi l'aveva la perde («Tolto da…»); ↺ e «Ripristina tutti» |
| 49.5 | Tasto di uno strumento: solo una lettera o una cifra senza modificatori; vale subito, il vecchio no |

## 50. Correzioni di dicembre (2): Estremità, pan dell'immagine, oggetto perno, ER, Gantt, alberi, distruzione (branch `refactoring`, 2026-12-16)

File: `tests/gui/BT-correzioni-pan-perno.spec.mjs`. Codice: `js/app/imagepan.js` (nuovo), perno in `js/app/shapeops.js`, `joinNearest` e `seqDropEnd` in `js/app/diagrams.js`.

| # | Caso |
|---|---|
| 50.1 | Tratto senza «Estremità»: il tratto è sempre piatto (`butt`); un file vecchio con `stroke.cap` la perde all'apertura |
| 50.2 | Riquadro Immagine ▸ «Sposta» (e «Sposta immagine» nella barra dei Comandi): trascinando nella forma l'immagine si sposta (`image.ox/oy`), la forma no; Esc finisce; «Adatta» la ricentra |
| 50.3 | Oggetto perno: contorno viola tratteggiato sul primo selezionato; un clic su un altro oggetto selezionato lo fa perno; «Allinea» lo tiene fermo; la differenza toglie gli altri dal perno |
| 50.4 | Import ER Mermaid senza PK: il primo attributo di ogni entità diventa la chiave primaria, il resoconto lo dice, nessuna entità in errore |
| 50.5 | Gantt con data d'avvio: intestazione sempre numerata (1, 2, 3…, «Sett. 1»), le date nelle colonne Inizio e Fine |
| 50.6 | Gerarchico: una forma disegnata dentro l'oggetto diventa figlia del nodo più vicino, mai una seconda radice; ⌘Z la toglie |
| 50.7 | Sequenza: l'estremo di una distruzione trascinato sulla linea di vita di un altro oggetto distrugge quello (la X si sposta) |
| 50.8 | Gantt in giorni: sabato e domenica più scuri anche senza data d'avvio (giorni 6 e 7 di ogni settimana); con la data, quelli veri; niente in settimane e mesi |

## 51. Aggiornamenti: versione unica, avviso, installazione dall'app (branch `refactoring`, 2026-12-17)

File: `tests/gui/BU-aggiornamenti.spec.mjs`. Codice: `js/updater.js` (nuovo), `js/version.js`, `src-tauri/src/update.rs`; script `scripts/sync-version.mjs`, `scripts/latest-json.mjs`, `scripts/dist.mjs`. `latest.json` è intercettato: i casi non vanno in rete.

| # | Caso |
|---|---|
| 51.1 | Una sola versione: `APP_VERSION` della pagina = `package.json` (2.0.0) = `Cargo.toml`; `tauri.conf.json` la legge da `package.json`; l'aggiornatore ha endpoint, chiave pubblica e pacchetti firmati |
| 51.2 | Confronto SemVer con le pre-release (`2.1.0-beta.1 < 2.1.0`, `beta.2 < beta.10`, `alpha < beta`); una versione sbagliata non si confronta |
| 51.3 | Web: pillola per una versione minore o maggiore nuova («2.1 disponibile», «3.0.0-beta.1 disponibile»), non per una correzione 2.0.x né per una più vecchia; un errore (JSON sbagliato, 404) non sposta l'ultimo controllo |
| 51.4 | Foglio: note nella lingua dell'interfaccia (titoli, grassetto, codice), «Apri Segmento 2.1»; «Più tardi» nasconde la pillola fino al prossimo controllo; «Salta questa versione» fino alla successiva; Esc chiude |
| 51.5 | Una versione trovata resta segnalata alla riapertura; nessun nuovo controllo prima di 24 ore |
| 51.6 | Controllo automatico: 3 s dopo l'avvio, solo se attivo; sul server locale solo con il permesso dei test |
| 51.7 | Impostazioni ▸ Generale: «Controlla gli aggiornamenti» (si salva), «Controlla adesso» con la risposta (aggiornato, errore); una versione nuova apre il foglio; testi tradotti |
| 51.8 | Segmento ▸ «Controlla aggiornamenti…»: risponde sempre; con una versione nuova mostra il foglio |
| 51.9 | App (ponte simulato): senza pacchetto «Scarica» apre la release nel browser; con il pacchetto «Installa e riavvia» mostra l'avanzamento, installa e chiede il riavvio; un errore lascia «Scarica» come via d'uscita |

Prova a mano con due build vere (2026-12-17): una 1.9.9 di prova con `SEGMENTO_UPDATE_URL` e `SEGMENTO_UPDATE_AUTOINSTALL=1` ha trovato la 2.0.1 su un server locale, l'ha scaricata, installata al suo posto e si è riavviata (bundle 2.0.1, processo nuovo) in 6 s; con il pacchetto manomesso di un byte l'ha rifiutato ed è rimasta 1.9.9.

## 52. Inspector secondo il catalogo dei componenti, fronte 1 (branch `refactoring`, 2026-12-18)

File: `tests/gui/BV-inspector-catalogo.spec.mjs`. Codice: `js/fields.js` (catalogo), `js/inspector-schema.js`, `js/inspector.js`, `js/ui-inspector.js`, `js/modern.js`, `js/app/uml.js`, `js/stylekit.js`, `css/modern.css`. Specifica: `docs/SPECIFICA_INSPECTOR_COMPONENTI.md` (copia di lavoro con le scelte di Segmento, §9).

| # | Caso |
|---|---|
| 52.1 | Il catalogo ha i tipi con i nomi della specifica (`color`, `number/single+slider`, `number/range+group`, `number/pair+link`, `buttons/one`, `toggles`, `tags`…); i vecchi nomi (`select`, `color/palette`, `color/well`, `number/slider`, `number`, `number/value`, `segmented`, `button`, `button/group`) non ci sono; `number/pair+link` senza etichetta del collegamento è un errore |
| 52.2 | Id dei riquadri della specifica (`text`, `textPosition`, `typography`, `textShadow`, `path`, `arrowheads`) e nomi dei chip; la linea con etichetta ha il riquadro Testo subito dopo Etichetta |
| 52.3 | `toggles`: B/I/U con `aria-pressed`; valori diversi nella selezione multipla = misto (punto e `aria-pressed="mixed"`), un clic li rende tutti attivi |
| 52.4 | Interlinea in % a passi di 5 (salvata come rapporto); Esc in un campo numerico riporta il valore che aveva |
| 52.5 | Punte 0–400 %, cursore della spaziatura −100…300 (il campo arriva a 500), tratto a passi di 0,5, colore dell'ombra con la palette del documento |
| 52.6 | Gantt: Colonna, Riga e Nomi in un `number/range+group`; Durata progetto vuota = automatica, 0 rifiutato con «Serve un numero maggiore di 0.» |
| 52.7 | Gantt: Risorse come `tags` (virgola e Invio, doppione rifiutato, ⌫ due volte, ×) |
| 52.8 | Area: colore dalla palette del documento; −/+ sui margini del Documento |

Aggiornati per i nuovi nomi e componenti: 2.1.3, 2.3.4, 3.1.fill-5, 3.1.stroke-3, 3.1.geo-10, 3.1.font-3, 3.1.font-8, 3.3.path-*, 3.5.x e 3.6.x (palette del documento), 3.7.x, 3.9.4a, 3.17.8–3.17.10 (menu del tipo di relazione), 12.6, 12.6b.

## 53. Inspector dichiarativo, fronte 2 (branch `refactoring`, 2026-12-18)

File: `tests/gui/BW-inspector-dichiarazioni.spec.mjs`. Codice: `js/inspector.js` (condizioni, regole, nomi per l'annulla, sezioni con `target`), `js/inspector-schema.js` (condizioni e regole delle sezioni comuni), `js/fields.js` (`data-visible`, `data-active`, `data-reason`), `js/ui-inspector.js`, `js/app.js` (passi di annulla con nome), `js/ui.js`, `js/modern.js`, `js/app/uml.js`.

| # | Caso |
|---|---|
| 53.1 | Le righe condizionali dichiarano `visible` con una condizione con nome (gradiente, angolo del gradiente…); nessuna vecchia classe `when-*` nel markup; nessuna condizione sconosciuta |
| 53.2 | `active` con il motivo: l'arrotondamento su una forma senza angoli è spento, con il suggerimento; torna attivo su un rettangolo |
| 53.3 | Il passo di annulla porta il nome della proprietà: «Annulla Spessore (⌘Z)» sul pulsante, e Ripeti lo conserva |
| 53.4 | Regole dichiarate: minimo dello spessore (−4 → 0), interlinea letta e scritta in %, angolo del gradiente normalizzato |
| 53.5 | Classe UML (sezione con `target`): nome e tipo si leggono e scrivono dai campi; Attributi e «Mostra attributi» seguono il tipo (visibile come funzione dell'oggetto); ⌘Z |
| 53.6 | Elemento del Gantt: inizio contato da 1, − / + attraverso la regola; nel riepilogo i campi sono spenti, con il motivo |

Aggiornati per i nuovi selettori (`data-visible`, `data-model`): 3.1.fill-5, 3.1.fill-7, 3.18.x, 3.17.5, 3.17.8–3.17.12, 38.6, 40.1, 40.3, 40.8, B9.

## 54. Inspector, fronte 3 (branch `refactoring`, 2026-12-18)

File: `tests/gui/BX-inspector-fronte3.spec.mjs`. Codice: `js/fields.js` (componenti `text`, `text+format`, `text/multi*`, `data`; modulo delle proprietà col numero e il colore del catalogo; regole anche sui campi senza riga), `js/datasheet.js` (foglio dati), `js/computed-ui.js` (box Dati), `js/inspector-schema.js` (Note, URL, Area, Documento), `js/inspector-sections.js` (Gruppo e Composta dichiarati), `js/inspector.js` (Livello, letture nelle sezioni con `target`), `js/app/uml.js` (membri controllati riga per riga), `js/profile-ui.js`, `js/app/diagrams.js` (niente segnaposto).

| # | Caso |
|---|---|
| 54.1 | Testo con formato (URL): senza protocollo prende `https://`; uno sbagliato non si applica, il messaggio ha l'esempio; Esc torna al valore di prima |
| 54.2 | Note su più righe: campo largo senza titolo (unico campo del box), cresce con il testo; «Misto» come segnaposto |
| 54.3 | Membri UML: riga sbagliata segnata e detta («Riga 2: manca il tipo dopo «:».»), le righe giuste si applicano, la sbagliata resta da correggere; «Sintassi» apre il promemoria |
| 54.4 | Area: lo sfondo è il componente File (nome, anteprima, Rimuovi solo con un'immagine); opacità e ripetizione solo con un'immagine; la griglia è un gruppo di cinque caselle |
| 54.5 | Dati: nell'inspector solo «Dati…» con il conteggio; il foglio dati (finestra non modale) modifica una cella (passo «Dati»), scambia righe e colonne, legge una tabella incollata; Esc lo chiude e il focus torna su «Dati…»; si chiude se la selezione passa a una forma senza dati |
| 54.6 | Dati con due grafici: «2 grafici», pulsante spento, l'aiuto lo spiega |
| 54.7 | Proprietà delle forme Computed: numero del catalogo con il cursore nel popover, − / +; nessun campo colore di sistema né segnaposto nell'inspector |
| 54.8 | Gruppo e Composta senza `update()`, con `target`; operazioni con le forme visibili per due forme; il Livello ha il gruppo di tre caselle |
| 54.9 | Nessun `placeholder` né `textarea` nelle dichiarazioni; tipi `data` e `text*` nel catalogo; i costruttori delle parti (`well`, `num`, `check`…) non sono nell'API |

Aggiornati: 10.14, 10.15, 10.16, 10.21, 10.23, 10.26, 10.27, 10.28 (numero del catalogo, foglio dati), 17.15, 34.1, 5.33 (`.shape-ops`), 12.6 (API del catalogo).

## 55. Inspector, la lista dopo i tre fronti (branch `refactoring`, 2026-12-18)

File: `tests/gui/BY-inspector-lista.spec.mjs`. Codice: `js/inspector-schema.js` (ombre come gruppo di cursori, Connessioni come gruppo di caselle, Sfondo con «Tipo», pulsanti delle impostazioni predefinite), `js/fields.js` (gruppo di cursori col valore letto in % e pt; i sì/no delle Computed in un gruppo), `js/modern.js` (cursori dei layout in gruppo, niente «Intestazioni»), `js/app/uml.js` e `js/app/multipart.js` (menu con l'anteprima dichiarati con `target`), `js/app/diagrams.js` (box del profilo solo per uno Script), `js/inspector.js` (Ereditarietà, nome di annulla delle caselle di un gruppo), `js/layout.js` e `js/render.js` (tolte le intestazioni ripetute).

| # | Caso |
|---|---|
| 55.1 | Ombra: opacità, raggio, distanza e intensità in un gruppo di cursori, con i valori letti (50 %, 6 pt…); il cursore cambia l'ombra |
| 55.2 | Gerarchia, Radiale, Ortogonale e Classi UML: i cursori della barra del layout sono un gruppo |
| 55.3 | Connessioni: gruppo di due caselle; il passo di annulla prende il nome della casella («Consenti etichette») |
| 55.4 | Dipendenza del Gantt: menu con l'anteprima di quattro scelte; il tipo cambia e l'aiuto lo spiega |
| 55.5 | Multipart: lo stile ha il menu con l'anteprima (cinque scelte); etichetta e contorno solo per «Etichetta»; il numero dei rami |
| 55.6 | Box del profilo solo per uno Script: un oggetto Gerarchia non ha il box vuoto |
| 55.7 | Attività: niente «Intestazioni» nella barra del layout |
| 55.8 | Forme Computed: i sì/no consecutivi in un gruppo «Opzioni», col nome accanto a ogni casella |
| 55.9 | Ereditarietà dell'Area e Impostazioni predefinite del Documento: un pulsante a tutta larghezza per riga, il testo non esce; Sfondo dell'Area con «Tipo» |

Aggiornati: 34.9 (messaggio di sequenza col menu), 37.5 (dipendenza col menu), 3.19.2 (stile del nodo multipart col menu), 3.15.1 e 3.15.10 (niente intestazioni ripetute), 3.16.8 e 3.16.10 (box del profilo solo per uno Script), 10.14 (sì/no in un gruppo), 98.x (stile del nodo multipart), 3.18.1–3.18.3 (le voci dell'ombra in un gruppo di cursori).

## 56. Cappio, ombre e selezione multipla (branch `refactoring`, 2026-12-19)

File: `tests/gui/BZ-cappio-ombre-multipla.spec.mjs`. Codice: `js/model.js` (`loopSide`, percorso del cappio fuori da un lato), `js/app/lines.js` (`ensureSelfLoop`: un cappio a destra invece di due punti fissi), `js/inspector-schema.js` (menu «Cappio» nel Percorso; angolo dell'ombra mostrato dove cade; aiuto sotto i quattro cursori; tolta «Consenti etichette»; tolto il riquadro Allinea), `js/ui-inspector.js` (rotella dell'angolo dell'ombra), `js/render.js` (ombra interna senza riempimento), `js/inspector.js` e `js/inspector-sections.js` (selezione multipla senza Allinea e Gruppo; Gruppo senza le note delle operazioni), `js/commandbar.js` e `js/app/shapeops.js` (il perché di un'operazione spenta nel suggerimento del pulsante), `js/app.js`, `js/app/diagrams.js` e `js/interact/edit.js` (oggetti complessi selezionati interi trascinati con gli altri).

| # | Caso |
|---|---|
| 56.1 | Linea dalla forma alla stessa forma: cappio a destra, fuori dalla forma; menu «Cappio» nel Percorso (destra, sinistra, sopra, sotto, libero), un passo di annulla; il cappio segue la forma |
| 56.2 | Linea fra due forme diverse: niente menu «Cappio» |
| 56.3 | File vecchio con i punti lontani (il caso dell'utente): resta «Libero»; scegliendo un lato il percorso torna vicino alla forma |
| 56.4 | Ombra esterna: l'angolo dell'inspector è dove cade l'ombra (bussola: 0 su, 90 destra, 180 giù); aiuto sotto i cursori |
| 56.5 | Ombra interna anche senza riempimento (disegnata da sola dentro il contorno); con il riempimento, moltiplicata come prima |
| 56.6 | Connessioni: niente «Consenti etichette» |
| 56.7 | Selezione multipla: niente Allinea e Gruppo; il perché di un'operazione spenta è nel suggerimento del pulsante |
| 56.8 | Un oggetto complesso selezionato intero con un'altra forma: trascinati insieme, un passo di annulla |

Aggiornati: 2.3.1–2.3.4 e 3.7.1c (niente Allinea e Gruppo nella selezione multipla), 2.4.x (allineare e distribuire dalla barra dei Comandi; 2.4.9 ora controlla l'assenza dei riquadri), 2.5.x, 2.11.x, 15.2, 54.8 e il test dell'editor dei punti (niente riquadro Gruppo), 55.3 (una sola casella), tolto 3.1.conn-2 (opzione mai fatta), 3.2.2, 3.18.1, 3.18.2, 3.18.4 e l'ombra della linea (l'angolo dove cade l'ombra), 7.x del diagramma di flusso (allineamento dalla barra).

## 57. Barra dei Comandi a minipannelli (branch `refactoring`, 2026-12-19)

File: `tests/gui/C0-barra-minipannelli.spec.mjs`. Codice: `js/commandbar.js` (minipannelli `PANELS` con titolo e nomi brevi `cb.p.<id>`, posti come un'unità sola; coppie esclusive; Duplica ed Elimina sempre in vista), `js/ui.js` (comando `edit.duplicateGrid`, ordine di Duplica ed Elimina), `js/app/gridcopy.js` (`duplicateGrid`: una copia accanto e le copie in griglia), `css/modern.css` (stile dei minipannelli).

| # | Caso |
|---|---|
| 57.1 | Più forme: Combina, Porta, Allinea, Distribuisci, Rendi uguale sono pannelli interi (tutto in vista o tutto in «Altro»), nell'ordine del pannello, col titolo e i nomi brevi; un comando di un pannello in «Altro» funziona |
| 57.2 | Una forma: Seleziona (Simili, Collegati) e Porta (Davanti, Avanti, Indietro, Dietro); il nome intero nel suggerimento |
| 57.3 | Blocca o Sblocca, Raggruppa o Separa: uno solo, secondo la selezione |
| 57.4 | Duplica penultimo ed Elimina ultimo; Duplica apre le copie in griglia (la barra si nasconde), OK fa le copie, Annulla tiene la sola copia; un passo di annulla per ciascuno |

Aggiornati: 0.9.1 (nomi brevi nel pannello Porta), 17.1 (ordine di Elimina), 13.2 e 13.3 (Duplica in vista prima di Elimina, Porta come pannello intero, Raggruppa e Separa uno solo), 23.1 (una riga: le tessere e i pannelli partono alla stessa altezza).

## 58. Barra dei Comandi: priorità per tipo, minipannelli dei layout, larghezze fisse (branch `refactoring`, 2026-12-19)

File: `tests/gui/C1-barra-ordine-pannelli-layout.spec.mjs`. Codice: `js/commandbar.js` (ogni barra elenca i comandi in ordine di priorità, i minipannelli come `@nome`; in fondo sempre Duplica, Blocca o Sblocca, Elimina, che cedono il posto al primo pannello quando non ci sta; minipannello del layout `#layout-bar` col nome dell'oggetto; larghezze 1000/820/620/480; tessere larghe quanto il nome), `js/app/diagrams.js` (le operazioni dei layout sono comandi con applicabilità, abilitazione, nome e icona), `js/modern.js` (i parametri restano nell'inspector, il costruttore `#layout-build` è nascosto; niente scelta della radice del Radiale), `js/layout.js` (radice sempre automatica), `js/icons.js` (icone `mermaidExport`, `excelExport`), `css/modern.css` (tessere su una riga, icone allineate a quelle dei pannelli, pannelli più bassi, inspector accanto al disegno sotto i 900 px).

| # | Caso |
|---|---|
| 58.1 | Ordine di priorità: linea (Etichetta, Inverti, Seleziona, Ordine, Stile), testo (Adatta al testo, Ordine, Seleziona, Stile), più forme (Raggruppa, Allinea, Distribuisci, Combina, Ordine, Rendi uguale, Stile), multipart (+ Ramo, Ordine, Stile); in fondo Duplica, Blocca, Elimina |
| 58.2 | Oggetti complessi (Gerarchia, Radiale, Ortogonale, Classi UML, Sequenza, Attività, Gantt): primo il minipannello col nome dell'oggetto e le sue operazioni, In disegno compreso; divisore nel Gantt; icone di Mermaid ed Excel con la freccia; niente Modifica parti |
| 58.3 | Computed: minipannello «Oggetto Computed» (Script, In libreria, In disegno), poi Ordine nel livello |
| 58.4 | Nessun nome va a capo né esce dalla sua tessera, in italiano e in inglese (anche nella fila «Altro») |
| 58.5 | Larghezza fissa secondo la finestra (1000, 820, 620); a 800 px l'inspector resta accanto al disegno, subito sotto la barra in alto |
| 58.6 | Il minipannello del layout ha lo stesso aspetto degli altri (margini, bordo, titolo, tessere); niente scritta viola |
| 58.7 | Script: il minipannello porta il nome del metamodello (es. «Goal model») e ha Script e In libreria prima di In disegno |
| 58.8 | Suggerimenti dei tasti sempre visibili: con la selezione «Trascinando la selezione, premi:» e i tasti dello spostamento; durante un ridimensionamento quelli del ridimensionamento, senza frase iniziale; con uno strumento di disegno «Disegnando, premi:» |

Aggiornati: 0.2.6, 13.1, 16.4 (suggerimenti sempre visibili), 2.9.1, 3.11.1, 3.11.15, 14.5 (Collega è ultimo: si usa da «Altro»), 3.12.1, 3.12.6 (radice sempre automatica), 3.12.9, 3.14.1, 3.15.1, 3.15.3, 3.15.11 (niente scritta della corsia), 3.16.1, 11.x (`barRun('diagram.editParts')` entra con il comando), 12.5, 13.2, 13.3, 13.5, 13.8, 15.3, 23.1 (le icone allineate), 57.1, 57.2, 57.4.

## 59. Pannelli dentro la barra dei Comandi, stili dell'app, «Importa da…» (branch `refactoring`, 2026-12-22)

File: `tests/gui/C2-pannelli-stili-importa.spec.mjs`. Codice: `js/commandbar.js` (`CommandBar.slot()`, fra le icone e i suggerimenti), `js/pastestyle.js`, `js/app/gridcopy.js`, `js/selectmore.js`, `js/shapelib.js` (`SaveShape`, SVG senza la cornice dello sfondo, niente riferimenti), `js/stylekit.js` (libreria dell'app `segmento.styles.library`, menu), `js/style-import.js` (Design Tokens, ASE, Coolors, Typespiration, testo), `src-tauri/src/style_page.rs` (l'app legge le pagine di Typespiration).

| # | Caso |
|---|---|
| 59.1 | Incolla stile e Copia multipla si aprono dentro la barra, fra le icone e i suggerimenti; durante la copia i comandi sono fermi |
| 59.2 | Oggetti simili e collegati: dentro la barra; Annulla ed Esc riportano la selezione di partenza, Fine la tiene |
| 59.3 | Un pannello alla volta |
| 59.4 | La riga dei suggerimenti non è tagliata |
| 59.5 | Lo stile scelto si salva nel documento; gli altri restano nell'app (più di sei, × per togliere, «Salva nei miei stili») |
| 59.6 | «Importa da…» subito dopo «Carica da file…»; Coolors dal link: solo i colori, un passo di annulla, nome libero |
| 59.7 | Design Tokens: W3C e Tokens Studio, riferimenti, nomi, font; un file senza stili si segnala |
| 59.8 | Adobe Swatch Exchange: RGB, CMYK, grigio, LAB e nomi; un file rotto non cambia niente |
| 59.9 | Typespiration: dal link nell'app, dal testo incollato nel browser; altri siti rifiutati |

Sagome personali (`51-sagome-personali.spec.mjs`): 5.20–5.26 aggiornati (si salva dalla barra, nessun collegamento), 5.27–5.30 riscritti (niente trascinamento né doppio clic dal pannello; «Salva sagoma» nella barra; file con riferimenti; SVG esportato da Segmento e reimportato senza cornice). Tolti i casi su riferimenti, gruppi a più parti ed esportazione .ocshapes. Aggiornati anche 4.13.9, 12.1, 12.6, 13.4, 57.4; tolto 15.4.

## 60. Linee ortogonali con le maniglie, parametri del layout, «Incroci» e «Specchia» (branch `refactoring`, 2026-12-22)

File: `tests/gui/C3-ortogonali-maniglie.spec.mjs`. Codice: `js/model.js` (`line.ortho`, `orthoStretches`, `setOrthoStretch`, `splitOrtho`), `js/render.js` (maniglie `lseg`), `js/interact/edit.js` (gesto `stretch`), `js/modern.js` (parametri del layout, menu «Incroci»), `js/commandbar.js` (pannello `flip`), `js/inspector-schema.js` (Percorso, Geometria).

| # | Caso |
|---|---|
| 60.1 | Una maniglia per ogni tratto di una linea ortogonale libera, tranne il tratto che arriva a una forma (lì decide il magnete); una linea dritta non ne ha |
| 60.2 | Il tratto in mezzo si sposta, le estremità restano attaccate, un solo annulla |
| 60.3 | Spostando una forma la linea regolata resta ortogonale e attaccata; se la forma copre un tratto, la linea esce dal contorno |
| 60.4 | Un'estremità libera segue il suo tratto; da un magnete la linea parte sempre da lì |
| 60.5 | Doppio clic divide un tratto in due; due tratti riallineati tornano uno; passando a Dritta gli angoli diventano punti |
| 60.6 | Il cappio ortogonale si regola (diventa Libero); JSON e ritorno identici; invertire la direzione non cambia il disegno |
| 60.7 | Percorso: «Angoli» solo per le linee ortogonali, 1 pt per una linea nuova; niente Elimina punto, Punto ad angolo, Rimuovi tutti |
| 60.8 | Parametri del layout (gerarchico, radiale, ortogonale, classi): etichette e controlli sulla stessa griglia, niente testi tagliati; «Incroci» è un menu con quattro disegni; niente Allinea |
| 60.9 | «Specchia» è nella barra fra Seleziona e Ordine nel livello, acceso quando la forma è specchiata; non più in Geometria |
| 60.10 | Da un magnete di un lato la linea ortogonale esce e arriva ad angolo retto, mai lungo il bordo; lati diversi: un angolo solo |

Aggiornati: 3.1.geo-10, 3.3.path-radius, 3.3.path-points (1–4), 3.11.6 (l'allineamento di un file vale ancora), 3.11.15, 3.14.1, 3.14.9, 13.3, 52.3, 58.x (pannello `flip`).

## 61. Editor punti con agganci, orientamento della pagina, pannello «Importa da…» (branch `refactoring`, 2026-12-22)

File: `tests/gui/C4-punti-orientamento.spec.mjs` e `C2-pannelli-stili-importa.spec.mjs`. Codice: `js/interact/edit.js` (`snapVertex`), `js/model.js` (`pageSize`, `setOrientation`), `js/style-import-ui.js` (il pannello), `js/stylekit.js` (`applyImport`).

| # | Caso |
|---|---|
| 61.1 | Editor punti, ⇧: il punto si sposta in linea retta da dove era (0°, 45°, 90°) |
| 61.2 | Guide intelligenti: il punto si allinea alle altre forme e agli altri punti della sagoma; ⌘ le ignora |
| 61.3 | Griglia e linee guida; con ⇧ l'aggancio vale solo lungo la direzione |
| 61.4 | I suggerimenti della barra dei Comandi sono quelli dei punti |
| 61.5 | Orientamento dell'Area: scambia i lati di ogni pagina, un passo di annulla, resta nel file |
| 61.6 | Orientamento del Documento: vale per le aree che lo ereditano |
| 61.7 | `.graffle`: la pagina orizzontale resta tale nel giro di andata e ritorno |
| 61.8 | Maniglie Bézier: ⌥ separa quelle di un punto liscio e riallinea quelle di un punto ad angolo; il suggerimento dice quale delle due; un'estremità non ne risente |

Aggiornati 59.5–59.9: «Importa da…» è un pannello con le schede Design Tokens, Adobe ASE, Coolors e (solo nell'app) Typespiration, con anteprima, nome e scelta fra tutto, solo i colori, solo i font. Nuovo 59.10: l'alone del riquadro di testo non è tagliato e non tocca il pulsante sopra, qui e in Importa.

## 62. Ordine dei box dell'inspector e box uniti (branch `refactoring`, 2026-12-22)

File: `tests/gui/C5-ordine-box.spec.mjs`. Codice: `js/inspector.js` (`Inspector.box`, disposizioni `shape`, `line`, `text`), `js/app/multipart.js` (`multipartBox`, `fitHub`), `js/modern.js`.

| # | Caso |
|---|---|
| 62.1 | Forma: ordine, aperti, chiusi e da aggiungere; «Posizione del testo e tipografia» compare chiuso con Testo; l'ombra del testo si accende dal suo menu, con i valori di partenza |
| 62.2 | Connettore: Tratto e Percorso aperti, il resto da aggiungere; con l'etichetta compaiono Etichetta e Testo |
| 62.3 | Testo: Geometria chiuso, Testo aperto, gli altri si aggiungono aperti; senza sagoma c'è solo l'ombra delle lettere |
| 62.4 | Multipart: un box solo con Riempimento e Tratto (e il testo di un'etichetta); punto piccolo di 7 pt, stesso centro |
| 62.5 | Le parti di un box restano aperte e il box si chiude intero; più forme hanno gli stessi box uniti, nello stesso ordine; in una linea l'ombra torna da sola |
| 62.6 | Strumenti Forma, Linea e Testo: lo stile iniziale segue lo stesso ordine |
| 62.7 | Le proprietà da aggiungere hanno un nome, mai un identificatore: per una linea «+ Connessioni» |

Aggiornati ai box nuovi: 2.1.x, 2.10.1, 2.11.15, 3.2.x, 3.4.4, 3.7.x, 3.9.1, 3.10.x, 3.19.1–2, 12.7, 48.1–2, 52.2, 55.3. `omni.openPane` e `omni.addProperty` trovano da soli il box che contiene una sezione.

### Selezione multipla e pannello Stili (2026-12-22)

- **2.3.1–2.3.4:** la selezione multipla segue l'ordine della forma, con i box uniti, poi Percorso ed Etichetta se ci sono linee; con sole linee, l'ordine del connettore. I box partono chiusi.
- **5.16:** il link «Selettore di sistema…» è coperto dal campo colore vero, e il colore scelto lì aggiorna il codice. Che si apra la finestra dei colori del sistema va guardato a mano.
- **59.6:** Coolors ha descrizione e link al sito, e niente «Importa:».
- **59.9:** nel browser una pagina di Typespiration si incolla nella scheda Design Tokens.
- **59.11** (nuovo): importare in uno stile nuovo, o al posto dei colori o dei font dello stile in uso, che tiene nome e sagome; un passo di annulla; nella scheda Coolors un testo senza colori non si importa.

## 63. Segni dei campi colore (branch `refactoring`, 2026-12-22)

File: `tests/gui/C6-segni-colore.spec.mjs`. Codice: `js/fields.js` (`colorPopover`), `css/modern.css` («colour marks»), `ViewPrefs.colorMarks` in `js/ui.js`.

| # | Caso |
|---|---|
| 63.1 | Rettangolo per il riempimento, linea per il tratto, «Aa» per il testo, nel campo e nella palette, che dice nel titolo cosa si colora |
| 63.2 | Un colore chiaro di linea o testo ha un contorno sottile, senza fondo; colori diversi nella selezione multipla |
| 63.3 | L'interruttore in Impostazioni ▸ Generale riporta i campi di prima, e la scelta resta fra le sessioni |
| 63.4 | Il secondo clic sul campo chiude il pannello, il terzo lo riapre: colori, forma, carattere, tratteggio; dopo una scelta un clic lo riapre subito |

## 64. Windows e Linux (branch `refactoring`, 2026-12-22)

File: `tests/gui/C7-windows-linux.spec.mjs`. Il sistema è simulato nella pagina; la prova sui sistemi veri la fa `.github/workflows/release.yml` (autotest dell'app compilata, documento aperto, tasti veri, immagini, chiusura).

| # | Caso |
|---|---|
| 64.1 | Sul Mac i segni ⌘ ⌥ ⇧ restano; altrove i testi dicono Ctrl, Alt, Shift (`I18n.keys`) |
| 64.2 | Fuori dal Mac nessun segno del Mac nella finestra, nei Comandi, nella barra e nelle Impostazioni |
| 64.3 | App per Windows: niente menu nativo né spazio per i pulsanti del Mac; le scorciatoie funzionano nella pagina, Ctrl+S anche da un campo di testo |
| 64.4 | App per Windows: «Apri recente» e «Salva col nome» nei Comandi |
| 64.5 | Pacchetti: icona `.ico`, macOS 12, i quattro obiettivi in `latest.json` |
| 64.6 | Una scorciatoia senza la posizione del tasto (tastiera su schermo, desktop remoto) si riconosce dal carattere |

## 65. Annulla e documenti di prova (branch `refactoring`, 2026-12-26)

File: `tests/gui/C8-annulla-documento-di-prova.spec.mjs`. Codice: `inScratch` e `diagramPreview` in `js/app/diagrams.js`.

| # | Caso |
|---|---|
| 65.1 | Dopo le anteprime dello strumento Modello la storia è la stessa, con 20 passi e con 200 (piena); ⌘Z torna indietro di un passo |
| 65.2 | Importare da Mermaid un diagramma ER con la storia piena aggiunge un solo passo; ⌘Z toglie il diagramma e lascia il disegno |

## 66. F1, transazioni e avvisi (branch `ottimizzazione`, 2026-12-26)

File: `tests/gui/C9-transazioni.spec.mjs`. Codice: `js/app/edit.js` (`edit`, `begin`, `on`, `notify`, `dropStep`).

| # | Caso |
|---|---|
| 66.1 | `edit`: un passo col suo nome, un disegno e un avviso, anche con `edit`, `checkpoint` e `changed` al suo interno; Annulla e Ripeti |
| 66.2 | Una modifica senza effetto non crea passi, non svuota Ripeti e non segna il documento come modificato |
| 66.3 | Una modifica che fallisce rimette documento, storia e Ripeti com'erano; l'errore arriva a chi ha chiamato |
| 66.4 | L'avviso distingue aggiunti, cambiati, tolti e struttura; `all` quando non si sa che cosa è cambiato |
| 66.5 | L'avviso comprende i nodi spostati da un layout automatico |
| 66.6 | Canali selezione, vista e strumento; la selezione assegnata direttamente si avvisa al primo cambio |
| 66.7 | `begin`: un gesto è un passo; se torna al punto di partenza non ne lascia |
| 66.8 | Un clic su una maniglia senza trascinare non svuota Ripeti |
| 66.9 | Inspector: lo stesso valore non crea passi, uno nuovo ne crea uno col suo nome |
| 66.10 | Nessun `checkpoint()` nell'inspector e nei suoi pannelli; altrove al massimo 112 (128 alla fine di F1); nessun `History.undo.pop()` |

## 67. F2, immagini condivise e ridisegno parziale (branch `ottimizzazione`, 2026-12-26)

File: `tests/gui/CA-immagini-ridisegno.spec.mjs`. Codice: `js/images.js`, `js/scene.js`, `Render.canvasParts`.

| # | Caso |
|---|---|
| 67.1 | Un passo di Annulla non contiene immagini; Annulla e Ripeti le rimettono su oggetti e sfondo |
| 67.2 | Una modifica che fallisce rimette le immagini; l'avviso riconosce l'oggetto che ha cambiato immagine |
| 67.3 | Sullo schermo un solo indirizzo breve per immagine, e l'immagine si vede (tre posizionamenti) |
| 67.4 | SVG esportato, documento salvato e riaperto contengono le immagini vere |
| 67.5 | Un cambio di colore ridisegna un solo oggetto; senza cambi nulla; Annulla solo quello |
| 67.6 | Spostare una forma ridisegna le linee collegate e non le altre |
| 67.7 | Ordine, livelli, eliminazione, copia, Annulla, Ripeti e zoom: schermo uguale al ridisegno completo |
| 67.8 | Trascinamento con una linea e di tutto il livello: nessun nodo doppio |
| 67.9 | Chiusa una scheda si dimenticano solo le sue immagini, anche quelle usate dalla sola storia restano |
| 67.10 | Finita la modifica di un gruppo nessun oggetto resta sbiadito |

**Verifica estesa:** `SCENE_CHECK=1 npx playwright test` confronta lo schermo con un ridisegno completo dopo ogni disegno, in tutti i casi.

## 68. F3, strumenti e menu in un registro (branch `ottimizzazione`, 2026-12-26)

File: `tests/gui/CB-strumenti-menu.spec.mjs`. Codice: `js/tools/*.js` (`Tools`), `js/menus.js` (`Menus`), `js/menu-layout.js`.

| # | Caso |
|---|---|
| 68.1 | Uno strumento definito dal test: pulsante, tasto, clic, suggerimenti, Esc, stato azzerato, un passo di Annulla |
| 68.2 | Doppio clic sul suo pulsante: resta attivo; il tasto è nell'elenco degli strumenti |
| 68.3 | Nessun file fuori da `js/tools` confronta o sceglie uno strumento per nome |
| 68.4 | Ogni id della disposizione dei menu esiste, ogni voce è in un menu, nessuna due volte |
| 68.5 | Una voce nuova entra in un menu con la sua scorciatoia; una si toglie e il comando resta; menu sconosciuto: errore |
| 68.6 | Pennello, timbro, multipart e polilinea: lo stato si azzera cambiando strumento |
| 68.7 | Pennello: un passo di Annulla; sullo stesso stile nessuno |

---

## 69. F4, layout, tipi e moduli (branch `ottimizzazione`, 2026-12-26)

File: `tests/gui/CC-layout-moduli.spec.mjs`. Codice: `Layout.define`, `Kinds.diagram`, `Kinds.drawing`, `js/objects.js`, `js/gantt-app.js`, `js/uml.js`.

| # | Caso |
|---|---|
| 69.1 | Senza Gantt, UML, profili e Mermaid: l'app parte, disegna, dispone, converte e annulla, senza errori |
| 69.2 | Senza uno solo dei quattro moduli gli altri oggetti complessi funzionano (un caso per modulo) |
| 69.3 | Un documento con Gantt, classi e Script si apre senza i loro moduli; oggetti e dati restano |
| 69.4 | Un layout e un tipo definiti dal test: posizioni, sfondo, comandi, parametri, Annulla, conversione |
| 69.5 | Un oggetto con un disegno proprio definito dal test: testo, aspetto, nome nella barra laterale |
| 69.6 | La Factory: campi, id, stile copiato; nessun altro file crea oggetti da sé |
| 69.7 | Il confine: i file del motore non nominano Gantt, profili, Mermaid né i tipi UML |
| 69.8 | Senza Mermaid l'importazione non lo offre e un grafo DOT entra come forme |

---

## 70. Schede e gruppo in modifica (2.0.1, 2026-12-26)

File: `tests/gui/CD-schede-gruppo.spec.mjs`. Codice: `js/documents.js`.

| # | Caso |
|---|---|
| 70.1 | Cambiando scheda e tornando si è ancora dentro il gruppo, con la stessa selezione; la scheda nuova non lo eredita |

---

## 71. F6, il core senza interfaccia (branch `core`, 2026-12-26)

File: `tests/gui/CE-core.spec.mjs`. Codice: `core.json`, `js/shell.js`, `js/segmento-shell.js`, `js/inspector-objects.js`, `css/core.css`.

| # | Caso |
|---|---|
| 71.1 | Pagina con la sola area di disegno: disegno, spostamento, testo, Annulla, oggetto complesso, zoom, PNG, senza errori |
| 71.2 | Un `.oc` scritto dal core si riapre nel core |
| 71.3 | Con il core in un'altra cartella, formule e script si caricano |
| 71.4 | Un'altra interfaccia risponde con `Shell.use`; una voce sconosciuta è un errore |
| 71.5 | `core.json`: file esistenti, stesso ordine di `index.html` |
| 71.6 | Il confine: nessun file del core nomina un oggetto definito fuori dal core |
| 71.7 | In Segmento: misure uguali nel riquadro e coordinate nella barra di stato |
| 71.8 | Un'altra app (`window.PRODUCT`): nome nei file, estensione, preferenze proprie; quelle di Segmento restano |
| 71.9 | La finestra di scelta di un file: l'elemento resta nella pagina fino alla scelta, poi sparisce |
| 71.10 | Un fondale (`Kinds.backdrop`): generato dagli oggetti del livello, sotto e sopra, vivo durante il trascinamento, assente dal file e presente nell'esportazione |
| 71.11 | Un tipo che si aggancia dal centro (`snapEdges`): trascinato resta centrato sulla griglia; gli altri si agganciano dal bordo |
| 71.12 | Oggetto ruotato: il puntatore sulle maniglie segue la direzione che hanno sulla pagina |
| 71.13 | Una pagina molto grande si vede intera anche sotto il 10%; una normale si ferma al 10%; lo zoom salvato torna |
| 71.14 | ⌘ premuto: gli angoli di un oggetto, anche ruotato, mostrano il puntatore della rotazione |

---

## 72. Riempimento a reticolo (branch `core`, 2026-12-27)

File: `tests/gui/CF-reticolo.spec.mjs`. Codice: `js/patterns.js`.

| # | Caso |
|---|---|
| 72.1 | Dall'inspector: motivo, modulo, spessore, angolo, colori; un passo di Annulla per modifica |
| 72.2 | Ogni motivo, dritto e ruotato, si ripete senza giunture |
| 72.3 | Formato 1.3: salvato e riaperto uguale, valori errati riparati; senza reticoli la versione non cambia |
| 72.4 | EPS (stesso percorso del PDF): linee vettoriali; semitrasparente diventa immagine |
| 72.5 | In .graffle resta il colore di fondo |

## Prova a mano dell'app Mac: avvio da un documento (2026-12-28)

Con Segmento chiuso, aprire un `.oc` dal Finder: una sola finestra, con il documento. Senza documento: una finestra vuota. Da ripetere prima di ogni rilascio.
