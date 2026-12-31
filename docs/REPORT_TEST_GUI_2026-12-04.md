# Rapporto test GUI — 4 dicembre 2026

Suite Playwright descritta in [PIANO_TEST_GUI.md](PIANO_TEST_GUI.md): 333 casi per browser, eseguiti su
**Chromium** e **WebKit** (lo stesso motore dell'app Tauri su macOS). Due esecuzioni complete consecutive
hanno dato lo stesso risultato. Il dettaglio di ogni caso è in `test-results/gui-esiti.md`, rigenerato a ogni esecuzione.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 318 | 5 | 10 | 333 |
| WebKit | 316 | 7 | 10 | 333 |

## Dopo le correzioni

Tutti i difetti sotto sono stati corretti. Suite rieseguita per intero (335 casi per browser, inclusi 2 nuovi casi di regressione):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 325 | 0 | 10 | 335 |
| WebKit | 325 | 0 | 10 | 335 |

| # | Correzione |
|---|---|
| D1 | `onPointerDown` (`js/app.js`): il trascinamento `move` parte solo se nella selezione c'è almeno un oggetto non bloccato. |
| D2 | Strumento Testo: `e.preventDefault()` sul `pointerdown`, così il `mousedown` compatibile, che in WebKit arriva al nodo SVG appena ridisegnato e staccato, non sposta più il focus fuori dall'editor. |
| D3–D4 | `onKeyDown`: Invio e Spazio su un'opzione di elenco o su una combo (`[role=option]`, `[role=combobox]`) agiscono sul controllo e non come scorciatoie del canvas. |
| D5 | `commitTextEdit`: per un testo appena creato con lo strumento Testo la prima digitazione fa parte del passo di creazione. Se il testo viene abbandonato vuoto, quel passo viene tolto dalla cronologia. Nuovi casi 4.5.7 e 4.5.8. |
| D6 | `UI.init` (`js/ui.js`): Esc chiude il menu contestuale aperto prima di ogni altra gestione di Esc. |

## Pannello Livelli ed ereditarietà Documento → Aree

Nuove funzioni, richieste dopo la prima tornata di correzioni:

- **Livelli sempre aperti**: il contenuto di tutti i livelli resta visibile; il pulsante ▸ di ogni livello lo comprime e lo mostra (lo stato è ricordato).
- **Livello selezionabile**: il clic sulla riga apre l'inspector Livello (Nome, Visibile, Stampabile, Bloccato, livello di disegno, numero di oggetti, Duplica/Elimina) e, se il livello non è bloccato, lo rende livello di disegno. La matita sceglie solo il livello di disegno, senza toccare la selezione.
- **Ereditarietà reale**: il Documento contiene i valori master di Dimensioni, Unità, Griglia e Sfondo. Ogni Area mostra per sezione "Ereditato" finché non la modifica, poi "Personalizzato" con il pulsante di ripristino; la sezione Ereditarietà riassume lo stato e ripristina tutto. I documenti esistenti ricavano il master dall'Area 1.
- **Difetto trovato e corretto durante i test**: bloccando il livello di disegno, i nuovi oggetti finivano su un altro livello mentre l'interfaccia indicava ancora quello bloccato. Ora il livello di disegno passa al primo livello scrivibile.

Suite rieseguita per intero (346 casi per browser: 11 nuovi, 3 ex NON IMPL ora verificati):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 339 | 0 | 7 | 346 |
| WebKit | 339 | 0 | 7 | 346 |

## Seconda segnalazione: stile, punte, testo, aree

| # | Segnalazione | Esito e correzione |
|---|---|---|
| S1 | Copia stile → Incolla stile non funziona (browser) | **Causa probabile**: sul Mac i browser riservano ⌥⌘C ai propri strumenti (Chrome: Ispeziona elemento; Firefox: Ispettore; Safari con menu Sviluppo: Console), quindi la pagina non riceve la scorciatoia, lo stile non viene copiato e Incolla stile resta disattivato. Playwright invia i tasti direttamente alla pagina e non può riprodurlo. Nel browser ora valgono anche ⌥⇧⌘C / ⌥⇧⌘V, mostrate nei menu e nel pannello Comandi (nuovo caso 4.4.8b). Le altre vie erano già funzionanti: scorciatoie ⌥⌘C/⌥⌘V, menu contestuale e pannello Comandi incollano lo stile. Migliorato: lo stile ora comprende dimensioni delle punte, collegamento delle dimensioni, Fuori/Ritaglia/Adatta e A capo; la copia mostra una conferma e aggiorna subito il menu nativo dell'app; nel pannello Comandi c'è "Incolla stile" accanto a "Copia stile". Nuovi casi 4.4.9–4.4.11. |
| S2 | Punte con dimensioni collegate: il valore digitato non aggiorna l'altra estremità | **DIFETTO** confermato: il modello si aggiornava, ma il controllo della coda che riceveva il fuoco (Tab) restava al valore vecchio, perché l'inspector non aggiorna mai il controllo che ha il fuoco. Ora salta solo il campo in cui si sta digitando. Nuovo caso 3.3.arrows-link-2. |
| S3 | Nella Forma il testo deve essere opzionale | Testo e Posizione del testo compaiono solo se la forma ha un testo; altrimenti c'è "+ Testo", che apre subito la scrittura. Anche doppio clic e digitazione li fanno comparire. Nuovi casi 2.1.1b–d. |
| S4 | Selezionando un'Area le altre si chiudono | Aree aperte di default, come i livelli; freccia a sinistra di Area e Livello per comprimere/mostrare (ricordata), senza selezionare. "Canvas N" ora si legge "Area N". Nuovo caso 2.7.10. |
| S5 | Nel Testo la Sagoma deve essere opzionale | "+ Sagoma" aggiunge Sagoma, Riempimento e Tratto (sostituisce "+ Riempimento" e "+ Tratto"); resta visibile se il testo ha riempimento, tratto o sagoma non rettangolare. Caso 3.4.4 aggiornato. |
| S6 | Nel Testo Ritaglia, Adatta e Fuori fanno la stessa cosa | **DIFETTO** confermato: un Testo veniva sempre ridimensionato sul contenuto. Ora solo con Adatta; con Fuori e Ritaglia mantiene il riquadro. Ridimensionare un Testo a mano lo passa a Fuori (prima lo trasformava in Forma). Nuovi casi 3.4.4b, 3.4.4c. |

Suite rieseguita per intero (357 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 350 | 0 | 7 | 357 |
| WebKit | 350 | 0 | 7 | 357 |

## Nuova funzione: pannello Stili

Pulsante **Stili** tra Stencil e Comandi. Il pannello definisce i colori (un solo set, oppure tre set per riempimento, tratto e testo), i font del selettore e le sagome preferite; l'inspector mostra solo queste scelte, più quelle già usate dall'oggetto selezionato (segnate «fuori stile»). Il Testo ha ora anche i campioni di colore. Lo stile è salvato **nel documento** (`styleKit` nel file): si annulla con ⌘Z, ogni documento ha il suo e un documento nuovo parte dallo stile predefinito; si salva/carica anche come file `.omnistyle` per riusarlo in altri documenti. L'importazione di sagome è rimandata (pulsante presente ma disattivato).

**Caricamento da file (segnalazione successiva).** Nel browser automatico salvataggio e caricamento funzionavano; due cause possibili nell'uso reale, entrambe corrette:
- i selettori di file filtravano per `.ogclone` / `.omnistyle`, estensioni che Safari (e il selettore classico) non conosce e può mostrare in grigio: ora non c'è filtro e il contenuto viene controllato dopo la lettura, con un messaggio chiaro;
- **DIFETTO**: il campo "Formato documento" (`format: automatic/flat`) usa la stessa chiave del marcatore di file e all'apertura veniva cancellato; ora resta.
"Carica da file…" negli Stili accetta anche un documento `.ogclone` e ne prende lo stile. Icona `palette` aggiunta al font delle icone (procedura in `assets/fonts/README.md`). Nuovi casi 5.11–5.13, con `tests/gui/fixtures/senza-titolo-3.ogclone`.

Suite rieseguita per intero (371 casi per browser, 14 in `50-stili.spec.mjs`):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 364 | 0 | 7 | 371 |
| WebKit | 364 | 0 | 7 | 371 |

## Nuova funzione: Gruppi

**Raggruppa** (⇧⌘G, menu Disponi, menu contestuale, pulsante nella sezione Gruppo dell'inspector) unisce più elementi, anche di tipo diverso (forme, linee, testi, altri gruppi), in un gruppo che si seleziona, sposta, copia/incolla e duplica (⌥-trascinamento) come un unico elemento. **Separa** (⇧⌘U) lo scioglie. I gruppi si annidano: raggruppare un gruppo con altri elementi crea una gerarchia a più livelli.
- **Modello**: gli oggetti restano nei loro livelli; `o.group` indica il gruppo che li contiene direttamente, `canvas.groups` elenca i gruppi (`id`, `parent`, `name`). Al raggruppamento i componenti diventano contigui nel livello del componente più in primo piano. Un gruppo vuoto viene eliminato, uno con un solo componente si scioglie. Tutto passa per la cronologia (⌘Z) e viene salvato nel file.
- **Livelli**: ogni gruppo è una riga con freccia per comprimere/mostrare e il numero di componenti; i componenti sono rientrati sotto di essa, i gruppi annidati un livello più a destra. Clic sulla riga → seleziona il gruppo; clic su un componente → lo seleziona dentro il suo gruppo.
- **Focus**: un clic su un gruppo già selezionato entra nel gruppo: gli elementi esterni si attenuano, una cornice tratteggiata grigia delimita il gruppo e i componenti si selezionano, spostano, ridimensionano o eliminano singolarmente restando nel gruppo. Con gruppi annidati si scende un livello per clic; Esc risale di un livello (riselezionando il gruppo), il clic sul vuoto o fuori dal gruppo esce.
- L'inspector di un gruppo si intitola «Gruppo» e mostra la sezione Gruppo per prima. **Unisci** e **Layout** restano NON IMPL.

Nuovo file `tests/gui/21-gruppi.spec.mjs` (casi 2.8.1–2.8.16); il caso 2.5.1 da NON IMPL diventa OK. Suite rieseguita per intero (387 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 381 | 0 | 6 | 387 |
| WebKit | 381 | 0 | 6 | 387 |

## Nuova funzione: Editor punti

Pulsante di modo **Editor punti** nella barra di sinistra, subito sotto Penna (scorciatoia F). Compare solo quando è selezionata una sola forma (non con linee, testi, selezioni multiple o un gruppo intero; in focus su un componente di un gruppo sì). Premuto resta grigio finché non lo si ripreme; esce anche con Esc o deselezionando, mentre passando direttamente a un'altra forma resta attivo.
- **Visualizzazione**: al posto della cornice con le 8 maniglie, la sagoma è ripassata in blu e ne mostra i punti: quadrati per gli angoli, cerchi per i punti curvi, il punto selezionato in arancione; un cerchietto chiaro a metà di ogni lato serve ad aggiungere punti.
- **Modifica**: trascinare un punto cambia la sagoma (con aggancio alla griglia, ⌘ per disattivarlo) senza spostare gli altri punti, anche su forme ruotate; clic o trascinamento sul cerchietto intermedio aggiunge un punto; un punto selezionato si elimina con ⌫ (restano almeno tre punti); ⌥-clic alterna angolo e curva.
- **Modello**: alla prima modifica la forma diventa `Custom` con gli stessi punti (rettangolo e terminatore conservano l'arrotondamento, le curve di cerchio, nuvola, cilindro ecc. diventano punti curvi; i ribaltamenti vengono incorporati). I punti curvi passano per il punto con tangenti Catmull-Rom; le forme Penna esistenti restano invariate. Il riquadro si riadatta ai punti; ⌘Z riporta la forma originale.

Nuovo file `tests/gui/22-editor-punti.spec.mjs` (casi 2.9.1–2.9.12). Suite rieseguita per intero (399 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 393 | 0 | 6 | 399 |
| WebKit | 393 | 0 | 6 | 399 |

## Nuova funzione: Magneti

Prima i magneti si vedevano ma non servivano: una linea andava sempre al centro della forma. Ora:
- **Insiemi di magneti** (riquadro Magneti): Solo centro, Quattro lati (predefinito), Quattro angoli, Otto punti, Dodici punti, Sedici punti, Vertici della sagoma (gli spigoli della sagoma, anche dopo l'Editor punti), Vertici e metà lati. Il **centro** è sempre un magnete: agganciata lì la linea si comporta come prima (punta al centro e si ferma sul bordo).
- **Aggancio**: con lo strumento Linea si vedono i magneti di tutte le forme (punti blu, anello per il centro); vicino a un magnete (entro 9 px a schermo) questo si evidenzia in arancione e la linea vi si aggancia, sia all'inizio sia alla fine; dentro una forma ma lontano dai magneti si aggancia al centro. Lo stesso vale trascinando l'estremo di una linea esistente. Il magnete segue la forma quando si sposta, si ridimensiona o ruota.
- **Magneti delle linee**: ogni punto di una linea e il suo centro (metà della lunghezza) sono magneti, quindi una linea può collegarsi a un'altra linea e ne segue gli spostamenti. Avvicinandosi a una linea mentre si collega se ne vedono i magneti. Collegamenti circolari (A su B e B su A) non bloccano il calcolo.
- **Modello**: `line.fromMagnet` / `line.toMagnet` = indice del magnete (assente = centro). Eliminando l'oggetto di arrivo la linea si stacca dove si trovava; copia/incolla e ⌘Z conservano il collegamento.

- **Cambio dei magneti** (segnalazione successiva): se dall'inspector si cambia l'insieme di magneti (o la sagoma) di una forma con linee agganciate a un magnete, ogni linea passa al nuovo magnete più vicino al precedente; con «Solo centro» va al centro. È un unico passo di ⌘Z. Caso 2.10.15.

Nuovo file `tests/gui/23-magneti.spec.mjs` (casi 2.10.1–2.10.15). Suite rieseguita per intero (414 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 408 | 0 | 6 | 414 |
| WebKit | 408 | 0 | 6 | 414 |

Il caso 3.4.4 falliva raramente sotto carico (circa 1 volta su 30): leggeva le sezioni dell'inspector prima del suo aggiornamento, che avviene al fotogramma successivo. Ora attende l'aggiornamento; ripetuto 50 volte senza errori. Non era un difetto dell'app.

## Arrotondamento spigoli (5 dicembre)

**Perché funzionava solo sui rettangoli.** Il valore (`radius`) veniva passato a tutte le sagome, ma solo il generatore del Rettangolo lo usava; gli altri lo ignoravano.

**Correzione.**
- Tutte le sagome a poligono (Rombo, Triangolo, Triangolo rettangolo, Pentagono, Esagono, Ottagono, Parallelogramma, Trapezio, Croce, Stella, Freccia, Doppia freccia, Fumetto) ora arrotondano gli spigoli con lo stesso contorno delle forme Penna/Custom, che limita il raggio a metà del lato più corto. Anche le forme Penna e quelle modificate con l'Editor punti si arrotondano, sui punti ad angolo. Il Fumetto è ora descritto come poligono (stesso aspetto).
- Sulle sagome senza spigoli (Cerchio, Nuvola, Cilindro, Documento, Nota, Terminatore, Custom con soli punti curvi) il campo è disattivato, con il suggerimento «Questa sagoma non ha spigoli da arrotondare».
- Nell'inspector la proprietà si chiama **«Arrotondamento spigoli»**, con l'etichetta sopra il campo. La stessa proprietà compariva anche in Tratto ▸ «Angoli»: quel doppione è stato tolto.
- Convertendo un poligono arrotondato con l'Editor punti l'arrotondamento resta; i magneti «Vertici della sagoma» restano sugli spigoli teorici.

Nuovi casi 3.1.sag-1b – 3.1.sag-1f (9 per browser). Suite rieseguita per intero (423 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 417 | 0 | 6 | 423 |
| WebKit | 417 | 0 | 6 | 423 |

## Trascinamento con modificatori e copia multipla (5 dicembre)

**Punti di una linea.**
- **⇧** mentre si trascina un punto: il tratto verso il punto vicino resta dritto (orizzontale, verticale o a 45°). L'estremo non si aggancia a forme o magneti.
- **⌥** mentre si trascina un punto: il punto va sul bordo più vicino di una forma o su un'altra linea (entro 12 px a schermo), ma resta libero: niente aggancio, la linea non segue la forma. Sulle linee Bézier, ⌥ premuto *prima* del clic su un punto continua a estrarre le maniglie, come prima.
- Senza modificatori l'estremo si aggancia ai magneti, come prima.

**Forme, testi, linee, gruppi.** ⌥-trascinamento crea una copia e ⇧-trascinamento blocca l'asse: c'erano già, ora verificati per i quattro tipi. Correzione: con ⇧ e la griglia magnetica attiva la coordinata bloccata poteva spostarsi di qualche punto per l'aggancio alla griglia; ora resta identica.

**Copia multipla (⇧⌥-trascinamento).** Al rilascio appare la copia e, in basso a sinistra, la barra «Copia multipla» con Righe, Colonne, passo orizzontale ↔ e verticale ↕ e il numero di copie. Il passo nella direzione del trascinamento è lo spostamento della copia; l'altro è la dimensione dell'oggetto più lo stesso spazio. Le celle ancora da creare si vedono in anteprima trasparente; la copia già fatta segue la sua cella e si attenua se la griglia la esclude (1×1). **OK** (o Invio) crea la griglia e seleziona le copie; **Annulla**, Esc o un clic sulla tela lasciano solo la prima copia, dove era stata rilasciata. ⌘Z dopo OK torna alla sola copia. Funziona anche con più oggetti, gruppi e forme collegate (ogni copia ha le sue linee). Massimo 50 righe e 50 colonne.

Nuovo file `tests/gui/41-trascinamento.spec.mjs` (casi 4.13.1–4.13.14, 20 per browser). Suite rieseguita per intero (443 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 437 | 0 | 6 | 443 |
| WebKit | 437 | 0 | 6 | 443 |

## Nuova funzione: Operazioni con le forme (5 dicembre)

Nel riquadro **Gruppo** dell'inspector, sotto Raggruppa/Separa/Layout, la sezione **Operazioni con le forme** ha tre pulsanti: **Unione**, **Intersezione**, **Sottrai** (al posto del vecchio «Unisci» dummy).
- **Unione**: un'unica forma con il solo contorno esterno complessivo (spariscono i bordi interni). **Intersezione**: solo l'area comune a tutte le forme. **Sottrai**: le forme davanti ritagliano quella più indietro e scompaiono; se sono tutte dentro, lasciano un buco.
- **Quando si abilitano**: almeno due forme (non linee né testi), sbloccate, e ognuna deve toccare almeno un'altra (sovrapporsi o condividere un lato). Se non si toccano i pulsanti sono disabilitati e la nota lo spiega; Intersezione è disabilitata anche se non esiste un'area comune a tutte (es. forme che condividono solo un lato).
- **Geometria**: le forme diventano poligoni in coordinate di pagina (spigoli esatti per i contorni dritti, contorno campionato per curve e arrotondamenti; rotazione e ribaltamento inclusi); l'operazione usa la libreria **polygon-clipping 0.15.7** (MIT, `js/vendor/polygon-clipping.umd.min.js`, offline). Il risultato è una forma `Compound` (contorni e buchi normalizzati al riquadro), che si sposta, ridimensiona, salva e copia come le altre.
- **Stile**: la forma risultante prende riempimento, tratto e ombra (e gli altri stili) della forma più indietro; testo e immagine non vengono ereditati.
- **Reversibile**: ⌘Z annulla; inoltre selezionando il risultato l'inspector mostra «Forma combinata · Unione di N forme» e il riquadro **Forma combinata** con **Ripristina forme originali**, che rimette le forme di partenza (seguendo eventuali spostamenti e ridimensionamenti) e ricollega al loro magnete le linee che vi erano agganciate (durante la combinazione le linee si agganciano alla forma combinata).
- La forma combinata non ha arrotondamento spigoli (l'Editor punti è stato aggiunto il 5 dicembre, vedi sotto); il vecchio comando «Combine Shapes» esegue l'Unione.

Nuovo file `tests/gui/24-operazioni-forme.spec.mjs` (casi 2.11.1–2.11.15); il caso 2.5.2 (prima NON IMPL per «Unisci» dummy) ora verifica l'Unione. Suite rieseguita per intero (458 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 453 | 0 | 5 | 458 |
| WebKit | 453 | 0 | 5 | 458 |

## Nuova funzione: disposizione delle etichette delle linee (5 dicembre)

Nel riquadro **Etichetta** dell'inspector della linea c'è il menu **Disposizione**:
- **Semplice**: come prima, orizzontale al centro della linea; trascinandola scorre lungo la linea.
- **Ancorata**: il testo è legato a un punto di ancoraggio della linea, con una distanza fissa misurata nel sistema della linea stessa. Ruota con la linea (senza mai capovolgersi) e la segue se la linea cambia forma o si sposta. Trascinando il testo cambia la distanza.
- **Direttrice**: il testo è libero sul foglio, unito al punto di ancoraggio da una direttrice spezzata (un tratto orizzontale, poi dritta fino alla linea) che finisce con un punto. Se la linea cambia forma (forme collegate spostate, punti modificati) il testo resta fermo e la direttrice si adatta. Se si sposta la linea stessa (trascinandola, con le frecce, duplicandola, copiandola) il testo viaggia con essa.
- **Lungo il percorso**: una lettera per carattere, lungo il percorso visibile della linea (spezzata, curva o Bézier), centrata nel punto di ancoraggio. Si legge sempre da sinistra a destra, anche su una linea disegnata da destra a sinistra. **Stile**:
  - **Arcobaleno**: ogni lettera ruota secondo la tangente.
  - **Inclinazione**: lettere con i lati verticali, inclinate in modo che la base segua la curva.
  - **Nastro 3D**: base orizzontale e lati perpendicolari alla linea, scorciati in prospettiva.
  - **Gradini**: lettere dritte che salgono e scendono a scalini.

  Inclinazione e Gradini distanziano le lettere in orizzontale, così non si sovrappongono nei tratti ripidi. **Lato**: sopra la linea, sulla linea (con un alone del colore di fondo) o sotto. Trascinando il testo scorre lungo la linea; il doppio clic lo modifica.
- **Punto di ancoraggio**: per Ancorata e Direttrice, con la linea selezionata un rombo arancione sulla linea si trascina lungo il percorso e si aggancia agli estremi, ai vertici e al punto medio.
- Tutto si salva nel documento (`labelMode`, `labelPath`, `labelSide`, `labelOffset`, `labelAt`) e si annulla con ⌘Z.

Nuovo file `tests/gui/34-etichette-linee.spec.mjs` (casi 3.8.1–3.8.12). Suite rieseguita per intero (499 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 494 | 0 | 5 | 499 |
| WebKit | 494 | 0 | 5 | 499 |

## Nuova funzione: Linee guida (5 dicembre)

- **Modalità «Linee guida»**: pulsante di modo nella barra di sinistra, subito sotto Editor punti, sempre visibile (anche tasto **G**). Resta premuto finché non lo si ripreme. Si esce anche con Esc, con «Fine» nella barra o scegliendo un altro strumento. In basso a sinistra una barra dice cosa fare e, con una guida selezionata, ne mostra l'**Angolo** (modificabile) e il pulsante **Elimina**.
- **In modalità**:
  - trascinando sul foglio si traccia una linea guida che passa per i due punti, a qualunque inclinazione (⇧: passi di 15°);
  - un clic su una guida la seleziona; trascinandola si sposta, e trascinando il punto bianco la si ruota attorno al suo punto pieno (⇧: 15°);
  - ⌫ o Elimina la tolgono, le frecce la spostano di 1 pt (⇧: 10 pt), ⌘Z annulla;
  - il menu contestuale offre Elimina, Elimina tutte ed Esci.
  - Il disegno non reagisce: le forme non si selezionano, non si spostano e non si modificano (nemmeno con il doppio clic).
- **Aspetto**: viola (#8b3dff), sempre lunghe quanto il foglio, sempre in primo piano. Fuori dalla modalità non si possono selezionare: un clic sulla guida seleziona la forma che sta sotto.
- **Attrattori**: entro 8 punti dello schermo da una guida, si appoggiano alla guida, o all'incrocio di due guide:
  - una forma trascinata, con i suoi spigoli, le metà dei lati o il centro;
  - il punto di una linea, la fine di una nuova linea e un punto dell'Editor punti;
  - lo spigolo di una forma che si disegna;
  - lo spigolo o il lato di una forma che si ridimensiona (per le forme non ruotate).

  Con ⌘ premuto l'aggancio è disattivato, come per la griglia. L'aggancio alla griglia («Aggancia alla griglia») resta com'era: con la griglia le coordinate vanno sempre sulla linea della griglia; una guida vicina ha la precedenza.
- **Guide dei righelli**: le guide trascinate dai righelli, dal menu o dal pannello Guide sono le stesse linee guida. Sono viola, si modificano solo in modalità e si possono anche inclinare. Il pannello Guide mostra quelle inclinate con il loro angolo. Le guide si salvano nel documento, una serie per area.

Nuovo file `tests/gui/25-linee-guida.spec.mjs` (casi 2.12.1–2.12.11). Suite rieseguita per intero (487 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 482 | 0 | 5 | 487 |
| WebKit | 482 | 0 | 5 | 487 |

## Forme combinate: Editor punti e gerarchia in Livelli; ⇧ e ⇧⌥ nel disegno delle linee (5 dicembre)

- **Editor punti sulla forma combinata**: il pulsante compare anche per le forme combinate. Ogni contorno e ogni buco ha i suoi punti (con i punti intermedi per aggiungerne). Si possono trascinare, aggiungere ed eliminare (⌫), e ogni contorno tiene almeno tre punti. I segmenti sono sempre dritti: ⌥-clic non trasforma i punti in curve. La forma resta una forma combinata, con Ripristina forme originali.
- **Meno punti sulle curve**: al momento della combinazione i contorni campionati (cerchi, arrotondamenti) sono semplificati, togliendo i punti allineati entro 0,3 pt. Un cerchio unito a un rettangolo mostra così meno di 48 punti in tutto.
- **Livelli**: la forma combinata («Forma combinata») ha il triangolino e il numero di forme, come un gruppo. Sotto, rientrate e in corsivo, compaiono le forme originali, dalla più avanti alla più indietro. Non sono oggetti del disegno: un clic seleziona la forma combinata. Con il ripristino la gerarchia sparisce e tornano le forme.
- **Disegno di una linea**:
  - **⇧** la tiene orizzontale, verticale o a 45° dal punto di partenza, anche se è premuto già all'inizio. La fine resta libera e non si aggancia alle forme.
  - **⌥** porta la fine sul bordo più vicino di una forma o su una linea, senza agganciarla.
  - **⇧⌥** fa entrambe le cose: la linea resta dritta e si ferma dove la sua direzione incontra il bordo di una forma o un'altra linea, vicino al puntatore. Non si aggancia al magnete, quindi spostando la forma la linea non la segue.
- La stessa combinazione ⇧⌥ vale ora anche trascinando un punto di una linea esistente (prima vinceva ⇧).

Nuovi casi: 2.9.13–2.9.16 in `22-editor-punti.spec.mjs`, 2.11.16 in `24-operazioni-forme.spec.mjs` (2.11.15 ora verifica che l'Editor punti sia disponibile), 4.13.15–4.13.21 in `41-trascinamento.spec.mjs`. Suite rieseguita per intero (476 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 471 | 0 | 5 | 476 |
| WebKit | 471 | 0 | 5 | 476 |

## Sezioni dell'inspector aperte/chiuse (5 dicembre)

- **Predefinito**: tutte le sezioni aperte tranne **Geometria** e **Connessioni** (per le linee la loro sezione Connessioni).
- **Memoria per tipo**: cinque memorie separate — forme, linee, testi, gruppi e forme combinate (una sola memoria per entrambi), selezioni multiple. Aprire o chiudere una sezione vale per tutti gli elementi dello stesso tipo; anche una proprietà aggiunta con un chip («+ Ombra»…) resta aperta per quel tipo.
- **Tra un uso e l'altro**: la memoria è salvata nelle impostazioni dell'app (`localStorage`, chiave `omniclone.inspectorPanes`), non nel documento.
- Documento, Area, Livello e stile della nuova forma mantengono il comportamento precedente.

Nuovo file `tests/gui/33-inspector-sezioni.spec.mjs` (casi 3.7.1–3.7.6; la persistenza è verificata aprendo una seconda finestra dell'app con le stesse impostazioni). Suite rieseguita per intero (464 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 459 | 0 | 5 | 464 |
| WebKit | 459 | 0 | 5 | 464 |

## Proprietà del testo: margini interni, tracking, crenatura, involucro (5 dicembre)

Valgono per il testo dentro le forme e per i testi indipendenti (non per le etichette delle linee).
- **Margini interni** (riquadro *Posizione del testo*): due campi, **↔ orizzontale** (sinistra e destra) e **↕ verticale** (sopra e sotto), in punti, predefiniti 4. Un documento con il vecchio margine unico (`textPadding`) lo usa in entrambe le direzioni finché non si modifica uno dei due campi. Vale a video, nell'editor, nell'esportazione e nel calcolo della dimensione dei testi indipendenti, che crescono con i margini.
- **Tipografia** (nuovo riquadro, dopo *Testo*):
  - **Spaziatura (tracking)** in millesimi di em, da cursore o campo: allarga o stringe tutte le lettere.
  - **Crenatura del font (automatica)**: attiva di base; spenta, il font non avvicina più le coppie come AV.
  - **Crenatura delle coppie**: elenco di coppie di lettere con il loro valore in millesimi di em; si aggiungono, modificano ed eliminano dal riquadro. Mentre si scrive, **⌥←** e **⌥→** con il cursore tra due lettere stringono o allargano quella coppia di 10 (⇧: 50); il cursore resta dov'era e ⌘Z annulla.
- **Distorsione con involucro** (riquadro *Testo*, sotto il font; non per le linee): il testo viene stirato per riempire la sagoma, e la dimensione del font viene disattivata perché non conta più. Ogni riga è portata alla larghezza della più larga, il blocco all'altezza della forma (meno i margini) misurata sull'inchiostro reale, dalla cima delle lettere della prima riga al fondo dei discendenti dell'ultima, e ogni sottile striscia orizzontale alla larghezza del contorno a quell'altezza. Funziona con tutte le sagome, Penna e forme combinate comprese (per queste si usa l'ingombro esterno, i buchi sono ignorati).
- Nell'esportazione SVG/PDF il testo con tracking o crenatura ha una lettera per `tspan` in posizione esplicita, così schermo ed esportazione coincidono.
- Si salva nel documento (`textPaddingX`, `textPaddingY`, `textEnvelope`, `font.tracking`, `font.kerning`, `kernPairs`).
- Etichette delle linee: tolto lo stile **Gravità**; un documento che lo usa mostra Arcobaleno.

Nuovo file `tests/gui/35-testo-tipografia.spec.mjs` (casi 3.9.1–3.9.9); aggiornati gli elenchi dei riquadri attesi in `20-selezione`, `32-inspector-testo-area` e `33-inspector-sezioni`. Suite rieseguita per intero (508 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 503 | 0 | 5 | 508 |
| WebKit | 503 | 0 | 5 | 508 |

### Correzione dell'involucro

Segnalato: con «prova» rimaneva spazio bianco sopra il testo e la p veniva tagliata in fondo. L'altezza del blocco era calcolata sull'altezza della H maiuscola, senza discendenti: le parole senza maiuscole partivano più in basso e i discendenti finivano oltre il fondo della forma. Ora si usa l'inchiostro reale della prima e dell'ultima riga. La casella è stata spostata nel riquadro *Testo* e disattiva il campo della dimensione. Nuovi casi 3.9.8b (rasterizza il testo: nessuno spazio sopra, nulla oltre il fondo; fallisce con il calcolo precedente, 40 pt di vuoto in alto) e 3.9.8c. Suite rieseguita per intero (510 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 505 | 0 | 5 | 510 |
| WebKit | 505 | 0 | 5 | 510 |

### Margini orizzontali e verticali

Il margine interno unico è diviso in orizzontale e verticale; valgono a video, nell'editor, nell'esportazione, nella dimensione dei testi indipendenti e nell'involucro (le strisce si stringono del margine orizzontale, il blocco del verticale). Casi 3.9.2, 3.9.3 e 3.9.9 aggiornati, nuovo 3.9.2b (vecchio margine unico). Suite rieseguita per intero (511 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 506 | 0 | 5 | 511 |
| WebKit | 506 | 0 | 5 | 511 |

## Nuova funzione: Ombra del testo (5 dicembre)

Nuovo riquadro **Ombra del testo**, distinto da *Ombra* (che resta l'ombra della sagoma). Si aggiunge con il chip «+ Ombra del testo» su forme, testi indipendenti e selezioni multiple (non sulle linee).
- Tipo (**Nessuna** / **Sotto il testo**), colore con opacità, sfocatura e spostamento X/Y. Valori iniziali: nero al 50%, sfocatura 3, spostamento 1, 2.
- A video è un `text-shadow` CSS sulle lettere; nell'esportazione SVG/PNG un filtro `feDropShadow` sul solo testo; con la distorsione con involucro l'ombra segue il testo deformato.
- Nel PDF solo l'ombra sfocata diventa un'immagine, sotto: le lettere restano testo vero, selezionabile.
- Si salva nel documento (`textShadow`), si annulla con ⌘Z ed è copiata con Copia/Incolla stile.

Nuovo file `tests/gui/36-ombra-testo.spec.mjs` (casi 3.10.1–3.10.5); aggiunto il chip negli elenchi attesi di `20-selezione` (2.1.9) e `32-inspector-testo-area` (3.4.4). Suite rieseguita per intero (516 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 511 | 0 | 5 | 516 |
| WebKit | 511 | 0 | 5 | 516 |

## Sezioni dell'inspector: aperte, chiuse e facoltative per tipo (5 dicembre)

Ogni tipo di selezione ha il suo elenco di sezioni. *Aperta* / *chiusa* è lo stato la prima volta (poi vale quello ricordato per quel tipo); *facoltativa* vuol dire che la sezione non c'è finché non si aggiunge con il suo «+» (o finché l'oggetto non la usa già).

| Tipo | Sezioni |
|---|---|
| Forma | Geometria (chiusa), Sagoma (aperta), Riempimento (facoltativa), Tratto (aperta), Testo con Posizione del testo (facoltativa), Tipografia e Ombra del testo (facoltative, solo se c'è il testo), Ombra, Immagine, Magneti (facoltative), Connessioni (chiusa); Link e azioni, Dati oggetto, Note restano facoltative in fondo |
| Linea | Tratto (aperta), Percorso (aperta), Punte, Etichetta, Ombra, Salti (facoltative), Connessioni (chiusa); Dati oggetto, Note facoltative |
| Testo | Geometria (chiusa), Testo (aperta), Tipografia (facoltativa), Posizione del testo (aperta), Sagoma (facoltativa), Ombra (facoltativa, solo se c'è la sagoma), Ombra del testo (facoltativa); Link e azioni, Dati oggetto, Note facoltative |
| Selezione multipla | Geometria (chiusa), Allinea e distribuisci, Gruppo (aperte), Riempimento, Ombra, Tratto, Testo, Posizione del testo, Tipografia (chiuse), Ombra del testo (chiusa, se c'è almeno un testo), Salti ed Etichetta (chiuse, se c'è almeno una linea) |
| Gruppo | Gruppo, Riempimento, Tratto (aperte) |
| Forma combinata | Forma combinata, Riempimento, Tratto (aperte) |

- **Nuovi predefiniti**: una forma nuova non ha riempimento, una linea nuova non ha punte. «+ Riempimento» dà un riempimento bianco pieno, «+ Punte» una punta piena; entrambi si annullano con ⌘Z. Il diagramma di esempio mantiene forme bianche e frecce.
- Selezione di sole linee: Geometria, Allinea e le sezioni delle forme non compaiono; restano Punte, Percorso e Connessioni (chiuse) per poterle modificare insieme.
- Gruppi e forme combinate non condividono più la memoria: ognuno ha la sua, come forme, linee, testi e selezioni multiple.
- Il supporto dei test (`openPane`) aggiunge con il «+» una sezione facoltativa che non c'è ancora.

Test aggiornati: `20-selezione` (2.1.1–2.1.3, 2.1.9, 2.3.1–2.3.4), `24-operazioni-forme` (2.11.15), `31-inspector-linea` (Inverti coda e punta), `32-inspector-testo-area` (3.4.4), `33-inspector-sezioni` (riscritto: 3.7.1, nuovi 3.7.1b e 3.7.1c, 3.7.2–3.7.5), `35-testo-tipografia` (3.9.1), `40-interazioni` (4.5.3: aggiungere il riempimento è un passo annullabile). Suite rieseguita per intero (518 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 513 | 0 | 5 | 518 |
| WebKit | 513 | 0 | 5 | 518 |

## Nuova funzione: layout automatico di un livello — Gerarchico (5 dicembre)

Il layout automatico si sceglie per **livello** (riquadro *Livello* ▸ *Layout*: Manuale o Gerarchico; gli altri stili sono elencati come «prossimamente»). Nella stessa area possono convivere livelli automatici e manuali. Il codice è in `js/layout.js`.

- **Algoritmo (Sugiyama)**: i nodi sono le forme e i testi collegati del livello, gli archi le linee tra loro.
  1. *Cicli*: le frecce che chiudono un anello si invertono solo per il calcolo, con l'euristica **Greedy (Eades)** (predefinita: inverte meno frecce possibile; a parità parte dal nodo più vicino alle radici) o **In profondità (DFS)**.
  2. *Livelli*: **Percorso più lungo** (le foglie in basso), **Albero compatto** (le radici scendono vicino ai figli), **Network simplex** (predefinito: frecce più corte possibile).
  3. Le frecce lunghe più di un livello hanno nodi invisibili, che diventano le pieghe della linea.
  4. *Ordine nel livello*: passate del baricentro in su e in giù, più la trasposizione dei vicini, per ridurre gli incroci; a parità vale l'ordine dei fratelli.
  5. *Coordinate*: ogni livello è impacchettato con la distanza tra nodi (minimi quadrati), i figli di un genitore affiancati e allineati a lui (**centro**, **sinistra**, **destra**); il genitore si centra sui figli.
- **Barra del layout** in alto, quando si lavora sul livello (selezione nel livello, o livello di disegno senza selezione): Direzione (↓ ↑ → ←), Tra livelli, Tra nodi, Livelli, Allinea, Cicli; tutto annullabile con ⌘Z.
- **Operazioni**: + Nodo (nuova radice), + Figlio, + Fratello (subito a destra), Promuovi / Retrocedi (il nodo cambia livello e i vicini si spostano per fargli posto), Collassa / Espandi (i discendenti spariscono; un badge viola «+N» sul nodo dice quanti sono e un clic lo riespande), Scambia fratelli (due nodi selezionati, o il nodo con il fratello accanto: il ramo li segue). I nuovi nodi prendono lo stile del nodo di partenza e aprono subito la scrittura.
- **Operazioni inibite** nel livello automatico: trascinare i nodi, spostarli con le frecce, cambiare X/Y (il layout li rimette al loro posto), Allinea e distribuisci. Ridimensionare un nodo o scriverci ricompone il livello.
- I nodi nascosti non si disegnano, non si selezionano con ⌘A né con il riquadro di selezione, e non escono nell'esportazione; tornando a *Manuale* ricompaiono.
- Si salva nel documento (`layer.layout`, e per nodo `layoutOrder`, `layoutRankShift`, `layoutCollapsed`). Il vecchio *Layout globale* dell'area resta e ignora i livelli che hanno un layout proprio.

Nuovo file `tests/gui/37-layout-gerarchico.spec.mjs` (casi 3.11.1–3.11.14). Suite rieseguita per intero (532 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 527 | 0 | 5 | 532 |
| WebKit | 527 | 0 | 5 | 532 |

## Layout gerarchico: cursori, spiegazioni, cornice, trascina come figlio (2026-12-05)

Interventi chiesti dopo la prima prova del layout gerarchico:

- **Distanze con cursori.** *Tra livelli* e *Tra nodi* sono cursori da 0 a 240 pt, con il valore accanto. Il diagramma segue dal vivo e tutto un trascinamento è un solo passo di ⌘Z. ⌘Z funziona anche con il cursore ancora attivo: la barra non blocca più le scorciatoie con ⌘.
- **Spiegazioni nella barra.** Una riga in fondo dice cosa fa il comando sotto il puntatore, e altrimenti cosa fanno le scelte correnti di *Livelli* e *Cicli*. Calcola anche se una scelta conta nel diagramma corrente:
  - senza cicli il menu *Cicli* è disattivato («nessun ciclo in questo diagramma»);
  - se le tre assegnazioni dei livelli danno lo stesso risultato, la riga lo dice;
  - con un ciclo conta le frecce invertite;
  - spiega perché *Scambia fratelli* è disattivato (il nodo non ha fratelli, oppure i due nodi non sono fratelli).
- **Livelli: tre esiti distinti.** *Albero compatto* ora mette ogni nodo il più in alto possibile, con tutte le radici sul primo livello. *Network simplex* invece accorcia le frecce: una seconda radice scende accanto ai suoi figli. Prima le due scelte coincidevano.
- **Cornice del diagramma.** Lavorando sul livello compare una cornice viola tratteggiata:
  - trascinandone il bordo, o la maniglia in alto a sinistra, si sposta tutto il diagramma (`layout.origin`);
  - la maniglia in basso a destra lo allarga o lo stringe, ricalcolando distanza tra livelli e tra nodi.
  Alla prima applicazione il diagramma resta dove stavano i nodi, invece di ripartire dal margine sinistro.
- **Trascina come figlio.** Si trascina un nodo su un altro: il bersaglio si evidenzia con la scritta «diventa figlio» e, al rilascio, la linea dal vecchio genitore parte dal nuovo. Una radice riceve una linea nuova. Non si può rilasciare su un proprio discendente. ⌘Z annulla.

`37-layout-gerarchico.spec.mjs` cambia in tre punti:

- 3.11.4 ora usa i cursori, compreso un trascinamento vero con un solo passo di ⌘Z;
- 3.11.5 distingue albero compatto e network simplex;
- nuovi i casi 3.11.15 (spiegazioni), 3.11.16 (cornice: sposta e allarga, ⌘Z) e 3.11.17 (trascina come figlio, discendente rifiutato, radice, ⌘Z).

Suite rieseguita per intero (535 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 530 | 0 | 5 | 535 |
| WebKit | 530 | 0 | 5 | 535 |

## Layout gerarchico: frecce bloccate, ⌥ fratello, ⌥ ridimensiona, guide (2026-12-05, secondo giro)

- **Frecce non scollegabili.** Nel livello automatico una freccia si seleziona (i capi appaiono come segni non interattivi) ma non si stacca dai nodi. Sono bloccati:
  - le maniglie dei capi e dei punti;
  - i pulsanti *Stacca* del riquadro Connessioni;
  - le voci *Detach* del menu contestuale;
  - `App.detachEnd`.
- **⌥ durante il trascinamento di un nodo.** La scritta diventa «diventa fratello», anche premendo ⌥ a mouse fermo. Al rilascio il nodo passa sotto il genitore del bersaglio, subito dopo di lui; con un bersaglio radice diventa radice e perde la freccia entrante.
- **Livelli rimosso** dalla barra. Il layout usa sempre *network simplex*, cioè frecce il più corte possibile.
- **Allinea con icone.** Ogni pulsante mostra la barra del genitore sopra i due figli, a sinistra, al centro o a destra, con la descrizione nel tooltip.
- **Angolo della cornice.** Senza ⌥ cambiano solo le distanze (le frecce si allungano). Con ⌥ anche i nodi si ridimensionano, in proporzione, insieme alle distanze.
- **Spostare la cornice usa gli agganci delle forme:** guide intelligenti sugli oggetti degli altri livelli, griglia, guide dei righelli, ⇧ per un solo asse, ⌘ per disattivare l'aggancio.

`37-layout-gerarchico.spec.mjs` cambia così:

- 3.11.5 verifica che *Livelli* non c'è più e che le frecce restano corte;
- 3.11.6 verifica le icone;
- 3.11.16 aggiunge il ridimensionamento con ⌥ e il suo ⌘Z;
- 3.11.17 aggiunge «diventa fratello» con ⌥ e il suo ⌘Z;
- nuovi i casi 3.11.18 (frecce non scollegabili) e 3.11.19 (guide e aggancio della cornice, ⌘ senza aggancio).

Suite rieseguita per intero (537 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 532 | 0 | 5 | 537 |
| WebKit | 532 | 0 | 5 | 537 |

## Layout gerarchico ripulito e layout Radiale (2026-12-05, terzo giro)

**Gerarchico**

- *Cicli* e *Scambia fratelli* sono tolti dalla barra. I cicli si gestiscono sempre con il metodo greedy di Eades. Per riordinare i fratelli si usa ⌥+trascina («diventa fratello»).
- La barra sta in due righe:
  - prima riga: Direzione e i due cursori;
  - seconda riga: le icone di Allinea, subito seguite da ＋ Nodo / ＋ Figlio / ＋ Fratello / Promuovi / Retrocedi / Collassa.
  La riga di spiegazione è tolta; le spiegazioni restano nei tooltip.
- Un nodo nuovo, creato con ＋ Nodo, ＋ Figlio o ＋ Fratello, resta selezionato e non entra in modifica del testo. La barra resta visibile e si può continuare subito con la struttura. Ogni operazione è un passo di ⌘Z.

**Radiale** (nuovo: `js/layout.js`, `applyRadial`)

- **Radice al centro:**
  - *Automatica*: tra i nodi a cui non arriva nessuna freccia, quello con più connessioni (se ogni nodo è in un ciclo, il più connesso in assoluto);
  - *◎ Al centro*: il nodo selezionato, salvato in `layout.root`, con gli anelli ricalcolati attorno a lui.
- Gli altri nodi stanno su anelli concentrici, in base alla distanza dalla radice, lungo un albero di copertura percorso nell'ordine dei fratelli. Le componenti staccate pendono dalla radice.
- **Ampiezza:** 360°, 180° o 90°; il ventaglio è aperto verso il basso.
- **Raggio:** distanza minima tra due anelli. Un anello si allarga da solo se i suoi nodi si toccherebbero.
- **Separazione:** angolo minimo aggiunto tra sotto-alberi vicini.
- **Rotazione:** angolo di partenza (−180°…180°).
- **⤒ Ramo sull'asse:** ruota tutto il diagramma per portare il ramo selezionato in alto; nel ventaglio, sull'asse del ventaglio.
- **Testo:** orizzontale o a raggiera. A raggiera il nodo ruota lungo il raggio senza mai capovolgersi (`o.layoutRotated`); la rotazione sparisce tornando a orizzontale, a Gerarchico o a Manuale.
- Valgono anche qui:
  - ＋ Nodo, ＋ Figlio, ＋ Fratello e Collassa (il badge sta sul lato esterno del nodo);
  - il trascinamento come figlio o fratello;
  - la cornice: il bordo sposta il diagramma, l'angolo cambia il raggio (per bisezione), con ⌥ anche i nodi;
  - le guide durante lo spostamento;
  - le frecce non scollegabili.
- Ogni stile parte dai suoi valori predefiniti; cambiando stile si conserva solo il posto del diagramma.

Test:

- `37-layout-gerarchico.spec.mjs`:
  - 3.11.9: il nodo nuovo non va in modifica e si aggiunge subito un nipote;
  - 3.11.15: barra in due righe, niente Cicli né Scambia;
  - 3.11.7 senza la scelta dei cicli;
  - 3.11.12 (scambio) tolto.
- Nuovo `38-layout-radiale.spec.mjs` (3.12.1–3.12.9).

Suite rieseguita per intero (545 casi per browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 540 | 0 | 5 | 545 |
| WebKit | 540 | 0 | 5 | 545 |

## Layout A molle (force-directed) (2026-12-05)

Nuovo stile *A molle* (`js/layout.js`, `applyForce`): una simulazione fisica.

**Forze**

- **Repulsione:** ogni coppia di nodi si respinge, più debolmente con la distanza.
- **Molla:** ogni linea ha una lunghezza a riposo, misurata tra i bordi dei due nodi, e una **rigidità**.
- **Gravità:** una debole attrazione verso il centro del diagramma impedisce alle parti staccate di allontanarsi.
- **Collisione:** un margine attorno a ogni forma. Si applica dopo la prima fase di raffreddamento, così i nodi possono passarsi accanto mentre il grafo si districa. Alla fine alcune passate garantiscono zero sovrapposizioni.
- **Iterazioni:** la simulazione si raffredda e si ferma dopo il numero scelto di passi, o prima se nulla si muove più.

**Valori predefiniti** (scelti contando gli incroci su sei disposizioni di partenza): repulsione 1500, molla 100 pt, rigidità 0,5, gravità 0,1, collisione 12 pt, 300 iterazioni.

**Stabilità**

- La simulazione parte sempre dalla stessa disposizione: una spirale attorno al centro, nell'ordine di visita dalla radice, con una spinta casuale da un seme (`layout.seed`).
- Il risultato dipende solo da struttura, parametri e nodi fissati. Ricalcolare, annullare o riaprire il documento non sposta nulla.
- Nella prima versione la simulazione ripartiva dalle posizioni correnti e il grafo continuava ad allargarsi a ogni modifica.

**Nodi fissati** (`o.layoutPinned`)

- La disposizione libera si calcola come se nessun nodo fosse fissato. Da lì i nodi fissati vanno al loro posto e gli altri si riassestano, a temperatura più bassa.
- Fissare un nodo dov'è non cambia nulla.
- Si fissa trascinando il nodo (gli altri si ridispongono durante il trascinamento) oppure con *⊙ Fissa/Libera* sui nodi selezionati.
- *Libera tutti* libera ogni nodo; anche un clic sullo spillo viola nell'angolo libera il nodo.
- Gli spilli spariscono tornando a Manuale.

**Altre operazioni**

- **↯ Scuoti:** nuovo seme, quindi nuova disposizione; ⌘Z la riporta.
- ＋ Nodo, ＋ Figlio, ＋ Fratello e Collassa.
- **Cornice:**
  - il bordo sposta rigidamente tutto, nodi fissati e centro compresi, con le guide;
  - l'angolo allunga la molla (per bisezione), con ⌥ anche i nodi.
- In questo stile il trascinamento fissa il nodo invece di farlo diventare figlio.

**Corretto anche:** durante i trascinamenti che ridispongono il diagramma a ogni movimento (nodo a molle, cornice), il foglio non si allarga più. Prima si spostava sotto il puntatore quando il diagramma usciva dall'area, e il nodo trascinato finiva altrove. Il foglio si adatta al rilascio.

**Test**

- Nuovo `39-layout-molle.spec.mjs` (3.13.1–3.13.8).
- 3.11.1 ora verifica come stile non ancora disponibile *Circolare*.
- La suite completa ha dato 1094 OK e 2 DIFETTO, cioè 3.11.1 nei due browser, che si aspettava *A molle* ancora disattivato. Corretto il test, 3.11.1 passa in entrambi.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 548 | 0 | 5 | 553 |
| WebKit | 548 | 0 | 5 | 553 |

## Layout Ortogonale (2026-12-06)

Nuovo stile *Ortogonale* (`js/layout.js`, `applyOrtho`). I nodi vengono disposti a livelli come nel *Gerarchico*. Le linee vengono poi instradate su una griglia, solo con tratti orizzontali e verticali.

**Parametri**

- **Griglia** (10 pt): gli angoli dei nodi e i tratti delle linee si agganciano alle linee della griglia.
- **Distanza** (10 pt): distanza minima tra una linea e una forma che non sia la sua, e tra due linee.
- **Pieghe** (3): costo di ogni piega nel percorso. Più è alto, più le linee sono dritte, anche se più lunghe.
- **Incroci:** *Nessuno*, *Ponte* (archetto), *Interruzione*, *Giunzione*.
  - In *Giunzione* le linee che partono dallo stesso nodo condividono il tronco e un pallino segna dove si separano.
  - I pallini fanno parte del disegno e restano nell'esportazione.
- **Porte:**
  - *Flusso*: uscite da un lato, ingressi dal lato opposto, nel verso della direzione;
  - *Lati*: ogni linea esce dal lato rivolto all'altro nodo;
  - *Perimetro*: attacchi distribuiti in modo uniforme su tutto il contorno, ruotati per stare il più vicino possibile all'altro estremo.

**Instradamento**

- Ricerca A* sui punti della griglia, con stato (punto, direzione) e senza inversioni a U.
- Il costo somma la lunghezza, le pieghe, il passaggio troppo vicino a forme o ad altre linee e gli incroci.
- Le linee della stessa sorgente pagano metà, così condividono il tronco.
- Da ogni attacco parte un breve tratto perpendicolare fino alla prima linea di griglia utile.
- Le linee si salvano come punti, con gli attacchi in `fromPort`/`toPort`. Tornando a Manuale, o passando a un altro stile, gli attacchi spariscono e le linee ritrovano tipo e salti di prima.

**Operazioni**

- **⇲ Compatta:** riduce passo per passo la distanza tra i livelli e tra i nodi, finché pieghe, incroci e violazioni della distanza minima non aumentano. Un solo ⌘Z.
- **Trascinamento di un tratto:** selezionata una linea, sui tratti centrali compaiono maniglie viola.
  - Trascinandole, il tratto si sposta, agganciato alla griglia, e i tratti vicini restano ortogonali.
  - Gli estremi restano agli attacchi.
  - La posizione si salva in `layoutSegs` e sopravvive ai ricalcoli.
- ＋ Nodo, ＋ Figlio, ＋ Fratello e Collassa, come negli altri stili.

**Prestazioni:** 8–16 ms per ricalcolo con 10 nodi e 12 linee.

**Test**

- Nuovo `40-layout-ortogonale.spec.mjs` (3.14.1–3.14.9).
- Si verificano geometricamente:
  - tratti solo orizzontali e verticali;
  - nodi e pieghe sulla griglia;
  - distanza minima da ogni forma estranea;
  - attacchi sul lato giusto per ogni modo delle porte.
- *Circolare* è stato saltato, come richiesto; resta tra gli stili non ancora disponibili.
- La suite completa ha dato 1114 OK, 0 DIFETTO e 10 NON IMPL, al primo giro.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 557 | 0 | 5 | 562 |
| WebKit | 557 | 0 | 5 | 562 |

## Layout Corsie (swimlane) (2026-12-06)

Nuovo stile *Corsie* (`js/layout.js`, `applySwim`). Serve per due tipi di diagrammi UML: di **attività** e di **sequenza**.

**Struttura**

- Le **intestazioni** delle corsie sono forme del livello (`o.layoutLane = 'lane'`), in ordine (`layoutOrder`).
  - Si modificano come qualunque forma: testo, tipo di forma, colori.
  - Non si spostano: trascinata, un'intestazione riordina le corsie, e ogni corsia porta con sé i suoi nodi.
- Ogni altro nodo appartiene a una corsia (`o.layoutLaneId`, l'attributo ruolo/proprietario) e ha un posto dentro di essa (`o.layoutPos`). Il posto è relativo alla corsia, quindi i nodi seguono la corsia quando questa si sposta o si allarga.
- Un nodo spostato a mano, in qualunque modo (trascinamento, frecce, ispettore), entra nella corsia in cui cade il suo centro e viene tenuto dentro di essa. Per accorgersi dello spostamento si confronta con l'ultimo riquadro disposto (`o.layoutAt`).
- Passando a uno stile con le forme già presenti, nascono da due a quattro corsie sopra di esse, e ogni forma entra nella corsia sopra di lei. Con il livello vuoto nascono tre corsie.

**Parametri**

- **Diagramma:**
  - *Attività*: corpi delle corsie colorati come l'intestazione; i nodi stanno dove li metti.
  - *Sequenza*: ogni corsia diventa una linea di vita tratteggiata. I nodi (attivazioni) stanno sulla linea e scorrono solo lungo di essa; trascinandoli si allineano agli altri nodi.
    - Una linea tra due nodi che si sovrappongono lungo il flusso è un messaggio orizzontale.
    - Una chiamata sulla stessa linea di vita esce di lato con un anello.
- **Corsie:** *Verticali* (colonne, flusso dall'alto in basso) od *Orizzontali* (righe, flusso da sinistra a destra, intestazione ruotata di 90°).
- **Larghezza:**
  - *Fissa*: il cursore Corsia (200 pt). Ridimensionando un'intestazione si cambia solo la sua corsia.
  - *Adattiva*: ogni corsia è larga quanto i nodi affiancati che contiene, con i margini.
- **Intestazioni:** *All'inizio* oppure *Su ogni pagina*.
  - Con *Su ogni pagina*, una copia delle intestazioni compare all'inizio di ogni pagina, anche in stampa e nell'esportazione.
  - I nodi restano fuori dalle copie.
- **Linee** (solo attività): *Ortogonali* usa l'instradatore dello stile Ortogonale, con le intestazioni come ostacoli; *Libere* lascia le frecce come le disegni.

**Operazioni**

- **Cambio di corsia:** si trascina un nodo in un'altra corsia. Durante il trascinamento la corsia di arrivo è evidenziata e compare *→ nome*. Il ruolo si aggiorna, le frecce si ricalcolano e la barra mostra *Corsia: nome*.
- **Riordino:** si trascina un'intestazione. Una barra viola indica dove andrà la corsia.
- **＋ Corsia** (dopo quella selezionata, nel suo pool).
- **＋ Pool:** raggruppa le corsie selezionate, o tutte quelle libere, sotto un contenitore con intestazione propria. Le corsie fuori dal pool hanno un'intestazione alta due righe.
- **Sciogli pool.**
- **＋ Attività / ＋ Attivazione:** aggiunge un nodo in fondo alla corsia; in Attività lo collega al nodo selezionato.
- **Cornice:** il bordo sposta tutto; l'angolo allarga corsie e lunghezza (con ⌥ anche i nodi).

**Corretto anche**

- Quando il foglio si allarga in alto o a sinistra, gli oggetti venivano spostati ma l'origine dei layout automatici no. Ora si spostano anche l'origine (e il centro dello stile A molle) e i riquadri disposti.
- Il foglio si allarga anche per contenere i corpi delle corsie, che non sono oggetti.

**Difetti trovati durante lo sviluppo**

- La posizione nella corsia veniva salvata già arrotondata alla griglia: spostando la cornice a piccoli passi, i nodi scivolavano di qualche punto. Ora si salva prima dell'arrotondamento.
- In sequenza, una linea tra due nodi della stessa linea di vita passava sopra i nodi e ne intercettava il clic. Ora esce di lato con un anello.

**Test**

- Nuovo `41-layout-corsie.spec.mjs` (3.15.1–3.15.12).
- La suite completa ha dato 1138 OK, 0 DIFETTO e 10 NON IMPL, al primo giro.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 569 | 0 | 5 | 574 |
| WebKit | 569 | 0 | 5 | 574 |

## Layout Ortogonale rivisto: grafo libero (2026-12-06)

Lo stile *Ortogonale* non dispone più le forme ad albero. Ora è un editor di **grafi liberi**, pensato per diagrammi UML e ontologie: l'utente mette e collega le forme come vuole, il layout si occupa solo di griglia e linee.

**Forme**

- Restano dove l'utente le mette. Il layout le aggancia alla griglia: posizione e dimensioni, quindi tutti e quattro gli angoli.
- Trascinate, si muovono a passi di griglia e le linee si ricalcolano a ogni passo, durante il trascinamento.
- Le frecce da tastiera le spostano di un passo di griglia.
- Con lo strumento Linea si collegano due forme qualsiasi: la linea diventa subito ortogonale.

**Linee**

- Sempre ortogonali e gestite dal layout, con lo stesso instradatore di prima: distanza minima, penalità di piega, incroci, porte.
- Selezionata una linea:
  - gli estremi verdi si trascinano su un'altra forma per ricollegarla;
  - le maniglie viola spostano i tratti centrali.
- Se un estremo viene staccato, la linea torna dell'utente.

**Barra**

- Prima riga: Griglia, Distanza, Pieghe.
- Seconda riga:
  - Incroci;
  - Porte: *Lati* (predefinito, verso l'altra forma), *Flusso* (ingressi a sinistra, uscite a destra), *Perimetro*;
  - **⇲ Compatta**;
  - **＋ Nodo:** una forma accanto a quella selezionata, collegata a lei.
- Tolte: Direzione, ＋ Figlio, ＋ Fratello e Collassa.

**Compatta:** restringe le fasce vuote tra le forme, prima le colonne e poi le righe, a un margine piccolo. Ordine e allineamenti delle forme restano gli stessi. Un solo ⌘Z.

**Cornice:**

- il bordo sposta tutto a passi di griglia;
- l'angolo distribuisce lo spazio tra le forme (con ⌥ ridimensiona anche le forme).

**Test**

- `40-layout-ortogonale.spec.mjs` riscritto (3.14.1–3.14.12). Nuovi i casi su:
  - forme ferme e agganciate;
  - trascinamento a passi di griglia con linee già ricalcolate a metà gesto;
  - frecce da tastiera;
  - forme e collegamenti nuovi;
  - ricollegamento di un estremo;
  - compattazione che conserva ordine e allineamenti;
  - cornice a passi di griglia.
- Nel caso dei pallini di giunzione il test usa le porte *Flusso*. Con *Lati* le uscite di una forma vanno su lati diversi e non formano un tronco comune: è il comportamento corretto.
- La suite completa ha dato 1144 OK, 0 DIFETTO e 10 NON IMPL.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 572 | 0 | 5 | 577 |
| WebKit | 572 | 0 | 5 | 577 |

## Ritocchi a Ortogonale e Corsie; tolti A molle e Circolare (2026-12-06)

**Tolti gli stili *A molle* e *Circolare*.**

- Spariscono dal riquadro Livello, insieme al codice:
  - la simulazione;
  - gli spilli;
  - le operazioni Fissa, Libera tutti e Scuoti;
  - i cursori della barra.
- Rimosso `39-layout-molle.spec.mjs`. 3.11.1 ora verifica che i due stili non siano tra le scelte.
- Un documento salvato con lo stile *A molle* si apre con quel livello in Manuale.

**Ortogonale: giunzione anche sulle linee in ingresso.**

- Con *Giunzione*, le linee che entrano nello stesso lato di una forma condividono la porta e il tronco, e un pallino segna dove si separano. Prima valeva solo per le linee in uscita.
- È il caso tipico delle sottoclassi verso la superclasse in un diagramma UML.

**Corsie, diagramma di sequenza**

- Le nuove attivazioni hanno magneti fitti sui due lati dove arrivano i messaggi, circa ogni 10 pt: sinistra e destra, oppure sopra e sotto con le corsie orizzontali.
- I due nuovi insiemi di magneti (*Fitti a sinistra e a destra*, *Fitti in alto e in basso*) si possono scegliere per qualunque forma nel riquadro Magneti.
- **⇹ Stacca / Riattacca:** l'intestazione selezionata si separa dalle vicine, con un margine di 16 pt per lato; la linea di vita resta al centro. Serve per esempio quando un partecipante diventa un cilindro (database).

**Corsie, larghezza**

- *Fissa*: ogni corsia ha la sua larghezza. Il cursore Corsia agisce sulla corsia selezionata, o su quella del nodo selezionato, e mostra la sua larghezza. Senza selezione agisce sulle corsie che non hanno una larghezza propria.
- *Costante*: tutte le corsie larghe uguali; il cursore, o il ridimensionamento di un'intestazione, le cambia tutte.
- *Adattiva*: invariata.
- Tornando da Costante a Fissa, ogni corsia ritrova la sua larghezza.

**Test**

- Nuovi casi:
  - 3.14.13: linee in ingresso unite, con i pallini;
  - 3.15.13: magneti delle attivazioni;
  - 3.15.14: Stacca e Riattacca;
  - 3.15.15: larghezza Fissa per corsia e Costante.
- 2.10.1 ora conosce i due nuovi insiemi di magneti.
- **Prima esecuzione:** 1134 OK e 2 DIFETTO, cioè 2.10.1 nei due browser, che si aspettava l'elenco dei magneti senza le due nuove voci. Corretto il test: 30 OK su `23-magneti.spec.mjs`.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 568 | 0 | 5 | 573 |
| WebKit | 568 | 0 | 5 | 573 |

## Corsie, sequenza: i messaggi restano al magnete scelto (2026-12-06)

**Difetto segnalato.** In un diagramma di sequenza il layout agganciava ogni messaggio sempre a 10 pt dall'inizio del tratto in cui le due attivazioni si sovrappongono. Ignorava quindi il magnete dove lo si disegnava: un secondo messaggio finiva sopra il primo, e uno disegnato a metà saliva in cima.

**Correzione**

- Il messaggio resta all'altezza del magnete dove lo si disegna, o di quello a cui lo si ricollega.
- L'altezza è salvata come distanza dall'inizio dell'attivazione di partenza (`layoutMsgAt`), quindi il messaggio la segue quando la si sposta.
- Un messaggio collegato senza magnete va al primo posto libero, 10 pt dopo gli altri, e non si sovrappone a nessuno.
- La posizione viene tolta solo tornando a Manuale.

**Test.** Nuovo caso 3.15.16:
- messaggi disegnati col mouse a 40, 140 e 100 pt;
- due collegati senza magnete, nessuno sovrapposto;
- l'attivazione spostata si porta dietro il messaggio.


## Oggetti complessi: diagrammi a layout automatico come oggetti (2026-12-06)

Un prototipo da confrontare con i layout dei livelli, che restano invariati.

**Strumento Oggetto.**
- Nella barra a sinistra sotto Penna, prima di Editor punti.
- Un clic apre a destra un sottomenu orizzontale: Gerarchia, Radiale, Ortogonale, Attività, Sequenza.
- Scelto il tipo, un clic sul disegno inserisce l'oggetto in quel punto, già disposto e selezionato. Si parte con radice e figli, centro e quattro nodi, due classi collegate, oppure tre corsie.

**Modello.**
- Un oggetto complesso è un gruppo con un layout proprio (`group.layout`, gli stessi parametri dei livelli).
- Il motore lo vede come un livello che contiene solo i membri del gruppo. Un livello con layout ignora gli oggetti complessi che contiene.
- Copia, incolla, eliminazione e ⌘Z sono quelli dei gruppi. La copia incollata ha un suo layout, spostato con lei.

**Uso.**
- **Selezionato intero:** l'inspector mostra *Oggetto – Gerarchia* (ecc.), la cornice viola e la barra del suo stile. Si trascina o si sposta con le frecce intero, e il layout lo segue; l'angolo della cornice lo allarga.
- **Le parti:** un secondo clic, o *Modifica parti*, entra nell'oggetto. Le parti si selezionano una alla volta con la barra del suo stile (＋ Figlio, ＋ Attivazione, corsie…). Le forme e le linee disegnate dentro, o le linee tra due sue parti, ne fanno parte. Esc esce.
- **Inspector, riquadro *Oggetto complesso*:**
  - *Stile*, per cambiare tipo (le corsie nuove entrano nell'oggetto);
  - *Modifica parti*;
  - *Converti in disegno*: diventa un gruppo normale, senza layout automatico, e ogni parte si modifica liberamente.

**Test.**
- Nuovo file `42-oggetti-complessi.spec.mjs`, casi da 3.16.1 a 3.16.7.
- 2.9.1 ora verifica l'ordine Penna, Oggetto, Editor punti.
- Prima esecuzione: 2 DIFETTO, cioè 2.9.1 nei due browser, che si aspettava Editor punti subito sotto Penna. Corretto il test.
- Seconda esecuzione, suite completa (comprende anche il caso 3.15.16 dei messaggi di sequenza):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 576 | 0 | 5 | 581 |
| WebKit | 576 | 0 | 5 | 581 |

## Oggetti complessi: conversione con le corsie, inspector (2026-12-06)

**Difetto segnalato.** *Converti in disegno* perdeva le linee di vita di una sequenza e i corpi delle corsie di un'attività, perché li disegna il layout e non sono forme.

**Correzione.** Prima della conversione diventano forme del gruppo, dietro alle intestazioni, con lo stesso aspetto:
- corpi delle corsie: rettangoli del colore dell'intestazione schiarito;
- pool: rettangoli senza riempimento;
- linee di vita: linee tratteggiate non collegate.

**Inspector**
- Tolta la scelta dello stile.
- Per un oggetto selezionato intero l'inspector ha:
  - *Oggetto complesso* (Modifica parti, Converti in disegno);
  - *Geometria* dell'oggetto intero: X e Y lo spostano, W e H lo allargano come l'angolo della cornice, e non ci sono rotazione, capovolgimento e proporzioni;
  - *Tratto*, per forme e linee;
  - *Riempimento* e *Ombra*, solo per le forme;
  - *Testo*.
- Non ci sono *Immagine* né *Magneti*.

**Test**
- 3.16.5 riscritto: conversione di gerarchia, attività e sequenza, con ⌘Z, e nessuna scelta dello stile.
- Nuovo 3.16.8: riquadri dell'inspector dell'oggetto.
- Suite completa: 1154 OK, 0 DIFETTO, 10 NON IMPL.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 577 | 0 | 5 | 582 |
| WebKit | 577 | 0 | 5 | 582 |


## Modello ripulito prima del formato .ogclone (2026-12-06)

Cambiamenti di §12 di [FORMATO_OGCLONE.md](FORMATO_OGCLONE.md), approvati dall'utente.

**Tolto**
- Il layout dei livelli: il menu Layout del riquadro Livello e `setLayerLayout` sui livelli. Un diagramma automatico è ora solo un oggetto complesso.
- `canvas.layout`, cioè il layout automatico dell'area per lo strumento Diagramma: il riquadro *Diagram Layout*, i comandi *Lay Out Now* e `App.layout()`. Lo strumento Diagramma mette il nuovo nodo sotto, come i figli di una gerarchia.
- *Format* e *Compress* dal riquadro Documento.

**Cambiato**
- *Link e azioni*: *Vai all'area* e *Mostra/nascondi livello* si scelgono da un menu e il link conserva l'id. Rinominare l'area o il livello non rompe più il collegamento.

**Test**
- 3.11–3.15 riscritti sugli oggetti complessi: la scena diventa un oggetto con `App.diagramFrom`.
- 3.11.1 riscritto: il riquadro Livello non ha il layout; la barra compare con l'oggetto selezionato; la conversione la toglie.
- 3.5.9: l'area non ha il riquadro Layout.
- 3.6.5: il Documento non ha Format né Compress.
- Nuovo 3.2.8b: menu delle aree e dei livelli, id salvato, link che regge alla rinomina, azioni eseguite.
- Suite completa: 1156 OK, 0 DIFETTO, 10 NON IMPL.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 578 | 0 | 5 | 583 |
| WebKit | 578 | 0 | 5 | 583 |

## Unità con scala, ereditarietà verso il Documento, barre in alto (2026-12-06)

**Richieste**
- *Layout globale* nelle proprietà dell'Area: già tolto nel giro precedente con `canvas.layout`, verificato.
- Unità: si sceglieva l'unità ma non c'era una conversione px → unità.
- Ereditarietà: si poteva solo tornare ai valori del Documento, non trasferirli al Documento.
- Gerarchico: togliere *Promuovi* e *Retrocedi*.
- Barre di *Linee guida* e *Copia multipla* in alto, come quella degli oggetti complessi.
- Formato: la vista si salva nel file (decisione D2, registrata nella specifica; si implementa con il formato).

**Unità e scala**
- Il riquadro *Unità* ha la *Scala*: «1 cm = 5 px». Senza scala vale la misura vera (1 cm = 28,35 px).
- La scala si eredita dal Documento come l'unità. Cambiare unità conserva la scala: 5 px = 1 cm diventa 0,5 px = 1 mm.
- Usano l'unità e la scala:
  - righelli, didascalia dell'area, dimensioni dell'area, coordinate e misure durante il disegno;
  - Geometria (X, Y, W, H), anche degli oggetti complessi;
  - passo della griglia, arrotondamento degli spigoli (forme e linee ortogonali), margini del Documento;
  - posizioni delle linee guida;
  - distanze della barra del layout (Tra livelli, Tra nodi, Raggio, Griglia, Distanza, Corsia);
  - passi ↔ ↕ della copia multipla.
- Restano in punti tipografici: dimensione del font, spessore del tratto, sfocature e spostamenti delle ombre, margini interni del testo.

**Ereditarietà**
- Nel badge *Personalizzato* di ogni sezione c'è ↑ *Trasferisci al Documento*, accanto a ↻ *Ripristina dal Documento*. I valori dell'area diventano quelli del Documento e di tutte le aree che li ereditano, e la sezione torna *Ereditato*. Si annulla con ⌘Z.
- Il riquadro *Ereditarietà* ha anche *Trasferisci tutto al Documento*.

**Gerarchico**
- Tolti *Promuovi* e *Retrocedi*, con il campo `layoutRankShift`. Un valore rimasto in un vecchio documento non conta più.

**Barre in alto**
- *Linee guida* e *Copia multipla* sono ora in alto al centro del disegno, con lo stesso aspetto della barra degli oggetti complessi. C'è una sola barra alla volta: con una delle due aperta, quella del layout si nasconde.

**Correzione durante il lavoro**
- Un commento finito in mezzo alla riga di `layoutBar` disattivava il controllo della barra nascosta e dava errori JavaScript in modalità guide. Trovato dai test 2.12 e corretto.

**Test**
- Nuovi:
  - 3.5.14: scala, geometria, griglia, arrotondamento, cambio d'unità, barra del layout;
  - 3.5.15: margini nell'unità del Documento;
  - 3.5.16: trasferire una sezione al Documento, con ⌘Z;
  - 3.5.17: *Trasferisci tutto*, con unità e scala;
  - 2.12.9b: barra delle guide in alto al centro;
  - 4.13.9b: passi della copia multipla nell'unità.
- Riscritti:
  - 3.11.10: niente Promuovi e Retrocedi;
  - 3.11.15: ordine dei pulsanti senza di loro;
  - 4.13.9: barra in alto.
- Suite completa: 1168 OK, 0 DIFETTO, 10 NON IMPL.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 584 | 0 | 5 | 589 |
| WebKit | 584 | 0 | 5 | 589 |

## Ogni misura con la sua unità; lunghezza e angolo delle linee; giro dell'interfaccia (2026-12-06)

**Richieste**
- Ogni misura deve riportare l'unità scelta: mancava in Geometria.
- Disegnando una linea non compariva il popup con lunghezza e angolo.
- Fare un giro nell'interfaccia per allineare il resto.
- Spessore del tratto e misure tipografiche restano in pt (confermato dall'utente).

**Unità nei campi**
- Geometria (X, Y, W, H): la lettera dell'asse sta prima del valore e l'unità dell'area dopo (es. «X 3,53 cm»). Vale anche per gli oggetti complessi.
- Il riepilogo della sezione Geometria riporta l'unità.
- Ombra e Ombra del testo: *Distanza* ha «X … pt» e «Y … pt», come la *Sfocatura*.
- I cursori senza numero mostrano il valore in %: opacità dell'ombra, dell'ombra del testo, dell'immagine e dello sfondo; scala dell'immagine.
- La didascalia dell'area è «Area 1 · 20,3 × 25,9 cm» (prima «20 × 26 · cm»).

**Linee**
- Mentre si disegna una linea compare il badge «lunghezza unità · angolo°», come la dimensione delle forme.
- Lo stesso badge compare trascinando un punto di una linea, per il segmento che si muove.
- L'angolo va in senso orario dall'orizzontale, come gli altri angoli dell'app.
- Con lo strumento Linea, l'inspector mostra i tasti della linea: ⇧ retta, ⌥ fino al bordo senza collegare, ⌘ ignora aggancio, Esc. Prima mostrava quelli delle forme (proporzioni, dal centro).

**Giro dell'interfaccia: testi rimasti in inglese, ora in italiano**
- Nomi delle sagome: titolo dell'inspector, Livelli, suggerimenti della scelta della sagoma, riepilogo. Le chiavi nel file restano quelle di sempre.
- Nomi delle unità (Centimetri, Millimetri…).
- Spiegazioni:
  - area flessibile;
  - Percorso: punti intermedi, aiuto della modifica dei punti;
  - Link e azioni;
  - Impostazioni predefinite.
- Segnaposto: Dati oggetto (Nome, Chiave, Valore), Note, Descrizione.
- Caselle della griglia: *Linee principali*, *Griglia davanti*.
- Riepiloghi delle sezioni: *Nessuno*, *Attiva*, *Retto*, *Flessibile*, *n pagine*, *Visibile*/*Nascosta*.

**Test**
- Nuovi:
  - 1.4.1b: badge di lunghezza e angolo disegnando e trascinando un estremo, con la scala dell'area; tasti della linea e delle forme nell'inspector;
  - 3.1.units: unità di Geometria e Ombra, valori in % dei cursori, nome italiano della sagoma.
- Aggiornati ai nomi italiani: 2.1.1, 2.11.16, 3.5.5 e 3.5.14.

**Esecuzione**
- La prima suite completa ha dato 1168 OK e 4 DIFETTO: erano 2.1.1 e 2.11.16, che cercavano ancora «Rectangle» e «Circle», su entrambi i browser. Corretti i due test, i loro file passano (164 OK).
- Suite completa finale: 1172 OK, 0 DIFETTO, 10 NON IMPL.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 586 | 0 | 5 | 591 |
| WebKit | 586 | 0 | 5 | 591 |

## Oggetto complesso Classi UML (2026-12-06)

**Richiesta**
- Nuovo oggetto complesso *Classi UML*, derivato da Ortogonale.
- I nodi sono classi UML e le loro varianti; le frecce sono le sei relazioni standard.
- Come vincolare le relazioni a queste categorie.

**Modello**
- È un oggetto Ortogonale con `layout.kind = "class"`: stessa griglia, stesso instradamento, stessa barra.
- **Classe:** forma con `uml = { kind, name, stereotype?, attrs, ops, showAttrs? }`.
  - `kind`: `class`, `abstract`, `interface`, `enum`.
  - `attrs` e `ops`: un membro per riga.
  - Il testo libero della forma non si usa.
- **Relazione:** linea con `umlRel`: `association`, `aggregation`, `composition`, `generalization`, `realization`, `dependency`.

**Disegno della classe**
- Tre compartimenti impilati, senza spazi, larghi quanto la classe; margini interni 8 orizzontale e 6 verticale.
- Intestazione:
  - lo stereotipo piccolo e normale;
  - il nome in grassetto, centrato; grassetto corsivo se la classe è astratta.
- Attributi e operazioni allineati a sinistra.
- `{static}` sottolinea il membro, `{abstract}` lo mette in corsivo; i marcatori non si vedono.
- **Interfaccia:** «interface», bordo tratteggiato, operazioni in corsivo; niente attributi, salvo *Mostra gli attributi*.
- **Astratta:** «abstract».
- **Enumerazione:** «enumeration» e i valori; le operazioni compaiono solo se ce ne sono.
- La dimensione segue il contenuto ed è arrotondata alla griglia di 10. Un ridimensionamento a mano viene riportato alla dimensione del contenuto.

**Relazioni: come sono vincolate**
- Il tipo è una proprietà della linea. L'aspetto (punta, tratteggio, dimensione del simbolo) segue sempre il tipo e viene rimesso a ogni aggiornamento. Il riquadro Punte non c'è.
- Il simbolo sta sempre sulla destinazione: A → B si legge «A è parte di / specializza / realizza / dipende da B».
- Una linea disegnata tra due classi parte con il tipo più probabile:
  - verso un'interfaccia: realizzazione (generalizzazione se anche la sorgente è un'interfaccia);
  - altrimenti: associazione.
- Riquadro *Relazione UML*: sei pulsanti con l'icona del simbolo. I tipi che le due classi non ammettono sono disattivati e il motivo compare passando sopra:
  - generalizzazione solo nella stessa famiglia (classe → classe, interfaccia → interfaccia), mai con enumerazioni, mai verso se stessa;
  - realizzazione solo da una classe verso un'interfaccia;
  - aggregazione e composizione solo con una classe come intero;
  - niente ereditarietà circolare (generalizzazione o realizzazione).
- Se una relazione diventa non ammessa dopo, per esempio perché cambia il tipo di una classe, la linea non viene cambiata: si disegna in rosso e il riquadro mostra l'avviso con il motivo. Il rosso non compare in esportazione.
- *Inverti verso* scambia sorgente e destinazione.

**Modifica**
- Inspector *Classe UML*: Tipo, Nome, Stereotipo, Attributi (Valori per un'enumerazione), Operazioni, Mostra gli attributi (solo interfaccia). Ogni modifica è un passo di ⌘Z. Cambiando tipo, lo stereotipo predefinito segue, a meno che l'utente ne abbia scritto un altro.
- Doppio clic su un compartimento: lo modifica sul disegno. Il nome sta su una riga; i membri uno per riga, e le righe vuote si tolgono. ⌘Invio conferma.
- *＋ Classe* nella barra aggiunge una classe accanto a quella selezionata, associata a lei.
- Una forma disegnata dentro l'oggetto diventa una classe.
- *Converti in disegno* tiene l'aspetto delle classi.

**Difetto trovato e corretto**
- Il doppio clic apriva sempre il nome: l'involucro di `beginTextEdit` in `js/modern.js` non passava il compartimento. Ora lo passa.

**Test** — `43-classi-uml.spec.mjs`, sezione 3.17, 10 casi:
- 3.17.1–3.17.4: inserimento, i tre compartimenti, le varianti, la dimensione che segue il contenuto.
- 3.17.5–3.17.6: modifica dall'inspector e sul disegno.
- 3.17.7–3.17.9: relazioni predefinite, aspetto per tipo, tipi disattivati, relazioni non più ammesse, ereditarietà circolare, Inverti verso.
- 3.17.10: ＋ Classe e Converti in disegno.
- Aggiornato 3.16.1: il sottomenu Oggetto ha sei tipi.

**Esecuzione**
- Suite completa: 1192 OK, 0 DIFETTO, 10 NON IMPL.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 596 | 0 | 5 | 601 |
| WebKit | 596 | 0 | 5 | 601 |

**Limiti noti**
- La dimensione delle classi è sempre automatica.
- Molteplicità e nomi dei ruoli alle estremità delle associazioni non ci sono ancora.

## Classi UML: molteplicità e ruoli alle estremità (2026-12-06)

**Richiesta**
- Aggiungere molteplicità e nomi dei ruoli alle estremità delle associazioni, come elementi facoltativi.

**Comportamento**
- Si scrivono solo per associazione, aggregazione e composizione: le relazioni che in UML li ammettono.
- Ogni estremità ha due campi facoltativi, *molteplicità* e *ruolo*. Un campo vuoto non disegna nulla.
- Posizione: accanto alla classe di quell'estremità, sul primo tratto del percorso.
  - La molteplicità sta su un lato della linea, il ruolo sull'altro.
  - Se c'è un simbolo (rombo), i testi stanno fuori dal simbolo.
  - Seguono il tratto: sopra e sotto se è orizzontale, a sinistra e a destra se è verticale.
  - Testo in tondo, un punto più piccolo del font della linea.
- Inspector, riquadro *Relazione UML*:
  - righe *Sorgente* e *Destinazione*, ciascuna con molteplicità e ruolo;
  - la molteplicità suggerisce 1, 0..1, *, 0..*, 1..*, ma accetta qualsiasi testo (es. 2..5);
  - passando sull'etichetta compare il nome della classe;
  - ogni modifica è un passo di ⌘Z.
- Passando a generalizzazione, realizzazione o dipendenza, i valori restano salvati ma non si disegnano, e le righe si nascondono. Tornando a un'associazione ricompaiono.
- *Inverti verso* scambia anche le estremità: ogni molteplicità resta accanto alla sua classe.
- Nell'esempio inserito, Cliente → Ordine ha «1» dal lato di Cliente e «0..* ordini» dal lato di Ordine.
- Nel file: `umlEnds = { from: { mult, role }, to: { mult, role } }` sulla linea. Esiste solo se almeno un valore è scritto.

**Test**
- 3.17.11: valori dell'esempio, suggerimenti, aggiunta e rimozione, il campo che sparisce quando è tutto vuoto, ⌘Z.
- 3.17.12: visibili solo per i tipi che li ammettono; Inverti verso; posizione ai due lati della linea, vicino alla classe.

**Esecuzione**
- Suite completa: 1196 OK, 0 DIFETTO, 10 NON IMPL.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 598 | 0 | 5 | 603 |
| WebKit | 598 | 0 | 5 | 603 |

## Ombre delle forme: esterna e interna (2026-12-06)

**Richiesta**
- Ombra esterna e ombra interna (in Moltiplica), anche insieme.
- Controlli fini, con cursori o rotelle: Raggio, Distanza, Angolo, Intensità, Opacità.

**Comportamento**
- La sezione *Ombra* ha due parti, *Esterna* e *Interna*, ciascuna con il suo menu e gli stessi controlli:
  - *Colore*;
  - *Opacità*: cursore, in %;
  - *Raggio*: cursore da 0 a 40 e campo, in pt;
  - *Distanza*: cursore da 0 a 40 e campo, in pt;
  - *Angolo*: rotella e campo, in gradi;
  - *Intensità*: cursore, in %.
- *Esterna*: Nessuna, Dietro gli oggetti, Davanti agli oggetti.
- *Interna*: Nessuna, Dentro la forma (Moltiplica). Si disegna sopra riempimento e tratto, il testo resta pulito. Per le linee non c'è.
- **Angolo:** la direzione da cui viene la luce. Va in senso orario dalla destra, come gli altri angoli dell'app: 270° = luce dall'alto, ombra in basso. La rotella punta verso la luce; con ⇧ va a scatti di 15°.
- **La luce è della pagina:** ruotando una forma la sua ombra cade sempre dallo stesso lato. Prima girava con la forma.
- **Intensità:** la parte del raggio che resta piena prima di sfumare. 0% = sfumatura su tutto il raggio; 100% = ombra netta, grande quanto il raggio. L'estensione dell'ombra resta quella del raggio.
- Riepilogo della sezione: Nessuna, Esterna, Interna, Esterna e interna.
- Le ombre dei documenti aperti, delle impostazioni predefinite salvate e degli stili (dx, dy) diventano distanza e angolo. L'ombra del testo non cambia.

**Limite**
- Il PDF vettoriale non disegna le ombre delle forme, né prima né ora. PNG, JPEG e SVG sì.

**Test**
- Nuovo `44-ombre.spec.mjs`, sezione 3.18, 6 casi:
  - 3.18.1: la sezione;
  - 3.18.2: ombra esterna;
  - 3.18.3: ombra interna, anche insieme all'esterna, con ⌘Z;
  - 3.18.4: rotella dell'angolo;
  - 3.18.5: luce della pagina con la forma ruotata;
  - 3.18.6: linea e documenti con l'ombra vecchia.
- Aggiornati a distanza e angolo: 3.1.units e 3.2.2 (`30-inspector-forma`), 2.11.4 (`24-operazioni-forme`).

**Esecuzione**
- Suite completa: 1208 OK, 0 DIFETTO, 10 NON IMPL.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 604 | 0 | 5 | 609 |
| WebKit | 604 | 0 | 5 | 609 |

## Formato .ogclone 1.0: archivio ZIP (2026-12-06)

**Richiesta**
- Implementare il formato nativo secondo `docs/FORMATO_OGCLONE.md`.

**Comportamento**
- **Salva e Salva con nome** scrivono un archivio ZIP:
  - `mimetype` per primo, non compresso;
  - `manifest.json` e `document.json`, compressi;
  - le immagini in `assets/<sha256>.<ext>`, una copia per contenuto;
  - `preview.png`, la prima area con lato lungo 512 px.
  - Nel documento le immagini sono riferimenti `asset:` e i dati calcolati dal layout stanno nella `cache` dell'oggetto (le giunzioni in quella del gruppo).
  - Lo ZIP è scritto a mano (`CompressionStream`); `unzip -t` lo dà corretto.
- **Apri** riconosce il file dai byte, non dall'estensione.
  - Rifiuta con un messaggio: il vecchio JSON («formato JSON delle versioni precedenti…»), un file che non è un documento OmniClone, un archivio danneggiato o senza `document.json`, una versione maggiore più alta. Il documento aperto non cambia.
  - Una versione minore più alta si apre con un avviso; i campi sconosciuti si conservano.
- **Riparazioni in apertura** (§10): id doppi, estremi di linea verso oggetti inesistenti, gruppi inesistenti o circolari, membri di un gruppo su più livelli, layout sconosciuto, valori e colori non validi, aree senza livelli, oggetti illeggibili, cache incoerente, immagine mancante.
  - Le correzioni compaiono in un riepilogo e il documento risulta modificato.
  - Un'immagine mancante si disegna come segnaposto grigio «immagine mancante» e il riferimento resta per il salvataggio successivo.
- **Vista (D2):** il file ricorda l'area attiva e, per ogni area, zoom e scorrimento. Anche passando da un'area all'altra ognuna ritrova la sua vista. La vista non rende il documento modificato.
- **Data di creazione:** `created` resta quella del primo salvataggio, `modified` cambia.
- **Esporta** non offre più «OmniClone document»: il documento si salva con Salva.
- **Carica da file** nel pannello Stili legge lo stile anche da un `.ogclone` ZIP.
- **App Tauri:**
  - Apri legge i byte (base64 verso la pagina);
  - Salva e Salva con nome ricevono i byte come corpo grezzo (`save_document`, `write_document`; tolto `write_file`);
  - il pannello Apri propone solo `.ogclone`.
  - `cargo check` passa. L'autotest dell'app (`OMNICLONE_TEST=1 npx tauri dev`) non è partito in questo ambiente: resta da provare sul Mac.

**Test**
- Nuovo `60-formato-ogclone.spec.mjs`, sezione 6, casi 6.1–6.8.
- Nuova fixture `senza-titolo-3.ogclone` in ZIP. Quella vecchia diventa `vecchio-formato-json.ogclone`, usata per il messaggio di formato superato.
- I test che salvavano e riaprivano passando dal JSON ora passano dal file ZIP, con i nuovi aiuti `omni.reopen`, `omni.openDoc` e `omni.fileBytes`.
- 5.12 non controlla più il Formato del documento, che è stato tolto.

**Esecuzione**
- Suite completa: 1224 OK, 0 DIFETTO, 10 NON IMPL.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 612 | 0 | 5 | 617 |
| WebKit | 612 | 0 | 5 | 617 |

## Rifiniture: ombre, palette, barra strumenti, zoom, estensione .oc, pulizia dell'interfaccia (2026-12-06)

**Richiesta**
- Correggere l'ombra delle sagome, che aveva i vertici più scuri.
- Togliere il semaforo disegnato in alto a sinistra.
- Dare ai colori delle ombre (forma e testo) la stessa palette degli altri colori.
- Aggiungere Porta in primo piano / Porta sullo sfondo nella barra strumenti.
- Aggiungere Righelli e Adatta alla finestra al menu dello zoom.
- Salvare con estensione `.oc`.
- Togliere il pulsante e il pannello Impostazioni.
- Ripulire il pannello Comandi.

**Comportamento**
- **Ombra:** la proietta la sagoma intera, anche senza riempimento, e non si disegna dentro la forma. Così non ci sono più due ombre sovrapposte agli spigoli.
- **Palette:** Colore delle Ombre e delle Ombre del testo hanno pozzetto più campioni; l'opacità del testo ha una riga sua.
- **Barra strumenti:** «Primo piano» e «Sfondo» stanno tra Editor punti e Linee guida e si vedono solo con un oggetto non bloccato selezionato.
- **Menu dello zoom:** contiene Adatta alla finestra, Adatta alla selezione e Righelli (con spunta).
- **Estensione `.oc`:**
  - Salva propone `.oc`;
  - un `.ogclone` si apre ancora;
  - l'app desktop associa entrambe le estensioni.
- **Interfaccia:**
  - nessun semaforo disegnato nel browser; nell'app resta uno spazio invisibile per i pulsanti nativi;
  - niente Impostazioni né Preferenze;
  - Comandi ha solo comandi implementati, con le categorie File, Modifica, Seleziona, Strumenti avanzati, Documento e Aiuto.

**Test**
- 0.5.4–0.5.5 (menu zoom).
- 0.7.1–0.7.5 (pulizia dell'interfaccia; prima erano NON IMPL).
- 0.9.1–0.9.3 (pulsanti di ordine).
- 3.18.7–3.18.9 (ombre e palette).
- 6.9 (`.oc`).
- 2.12.1 aggiornato al nuovo ordine della barra.

## OmniGraffle: importazione ed esportazione (2026-12-06)

**Richiesta**
- Importatore ed esportatore OmniGraffle.
- L'importatore deve reggere tutte le varianti dell'archivio di prova: 87 file dal 2009 al 2026.

**Studio dei file.** Le varianti trovate:
- GraphDocumentVersion da 5 a 16;
- plist XML semplice;
- XML compresso gzip;
- pacchetti a cartella (`data.plist` più `imageN.*`, a volte compresso);
- ZIP con `data.plist` XML (OmniGraffle 7.18) o binario `bplist00` (7.19 e successivi), più `preview.jpeg` e immagini;
- immagini PNG, JPEG, GIF, TIFF, BMP e PDF, incorporate nel plist (vecchi file) o in file separati.

La corrispondenza è descritta in `docs/FORMATO_OGCLONE.md` §13.1.

**Comportamento**
- **Apri** riconosce un `.graffle` dai byte e lo apre come documento nuovo, senza percorso: Salva scrive un `.oc` e il file originale non cambia.
  - Un resoconto dice quante aree e quanti oggetti sono stati importati e, con il numero di casi, cosa è stato approssimato: testi con più stili, sagome di stencil senza descrizione, tabelle, immagini che il browser non legge, etichette con riquadro.
  - Un file rotto dà un messaggio e il documento aperto non cambia.
- **App desktop:**
  - `.graffle` entra nel pannello Apri e nelle associazioni (ruolo Viewer, rango Alternate, per non sostituire OmniGraffle);
  - un pacchetto a cartella viene impacchettato in uno ZIP non compresso (`zip_folder` in `main.rs`, con test `cargo test zips_a_package_folder`).
- **Esporta ▸ OmniGraffle** (anche Comandi ▸ File ▸ «Esporta per OmniGraffle…»):
  - scrive uno ZIP OmniGraffle 7 con `data.plist` (GraphDocumentVersion 16), immagini e `preview.jpeg`;
  - la finestra mostra l'anteprima e gli avvisi (per esempio l'immagine di sfondo dell'area, che non viene esportata).
- **Fedeltà verificata a vista** sulle anteprime salvate da OmniGraffle in 41 file. Correzioni nate dal confronto:
  - il triangolo verticale di OmniGraffle punta in basso;
  - le linee ortogonali tengono i loro gomiti e gli estremi sulle forme, ed escono dal lato giusto della forma di partenza;
  - le etichette con il riempimento bianco predefinito diventano testo della linea e restano diritte;
  - il tratteggio 1 è fine.

**Verifiche fuori dalla suite**
- I 87 file si importano senza errori in Chromium e WebKit (il più grande, 145 MB con immagini di 7460×5270 px, in circa 2,6 s, con le immagini ridotte a 4096 px).
- Andata e ritorno (importa → esporta → reimporta) su tutti gli 87: stesso numero di oggetti per area, stessi collegamenti, stessi testi.
- Ogni `data.plist` esportato è letto senza errori dal `plistlib` di Python.
- **Non verificato:** l'apertura dei file esportati in OmniGraffle stesso, che non è disponibile in questo ambiente.

**Test**
- Nuovo `61-omnigraffle.spec.mjs`, sezione 7, casi 7.1–7.8 (7.1 per sei varianti di file).
- Fixture in `tests/gui/fixtures/graffle/`: sette file piccoli presi dall'archivio, un esempio per ogni contenitore e versione.

**Esecuzione** (una suite completa per le due sezioni)
- 1278 OK, 0 DIFETTO, 4 NON IMPL.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 639 | 0 | 2 | 641 |
| WebKit | 639 | 0 | 2 | 641 |

## OmniGraffle: correzioni dal confronto con i file originali (2026-12-06)

**Segnalazioni** (confronto a vista tra OmniGraffle e la nostra importazione)
- «circuito equivalente»: fili attaccati al centro della resistenza invece che al punto toccato; griglia sbagliata.
- «4 tipi di Adaptation»: il nome sotto le icone dei documenti era dentro l'icona e allineato a sinistra.
- «28 [davide] Il Sindaco individua…»: mancava la punta della freccia tra Sindaco e Decide.
- «Architettura_workflow_adattivo_JANOT»: uno sfondo blu che in OmniGraffle non c'è, in entrambe le aree.

**Correzioni**
- Linea che finisce su un'altra linea: resta sul punto toccato se è uno dei punti di quella linea; altrove resta libera dove era.
- Griglia: `GridSpacing` è il passo, `MajorGridSpacing` il numero di passi per linea principale, `DrawMajorGrid` le linee principali (lettura e scrittura).
- Area del testo (`TextRelativeArea`):
  - fuori dalla forma il testo diventa un oggetto a sé, raggruppato con la forma;
  - dentro diventa margine;
  - un testo senza a capo ora resta centrato anche quando è più largo della sua forma.
- Curve salvate da centro a centro: i punti intermedi che cadono dentro la forma di partenza o di arrivo vengono scartati. Prima la curva rientrava nella forma e la punta restava nascosta sotto di essa.
- Griglia troppo fitta: le righe più vicine di 4 px sullo schermo non si disegnano, in qualsiasi documento. JANOT ha una griglia visibile di 1 pt, che prima colorava di blu tutta l'area. Il passo resta, per l'aggancio.

**Verifiche fuori dalla suite**
- Andata e ritorno su tutti gli 87 file: 87 uguali.
- I quattro file segnalati sono stati riaperti e confrontati a vista con le immagini di OmniGraffle.

**Test**
- Nuovi casi 7.9–7.12 in `61-omnigraffle.spec.mjs`.
- 7.2 aggiornato: il pacchetto di prova ha due testi sotto le icone, quindi la prima area ha 57 oggetti invece di 55.

**Esecuzione** (suite completa)
- 1286 OK, 0 DIFETTO, 4 NON IMPL.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 643 | 0 | 2 | 645 |
| WebKit | 643 | 0 | 2 | 645 |

**Ancora aperto:** testi con stili misti, per esempio «R» con il pedice «max» o una parte colorata in blu. Il modello ha un solo stile per testo, quindi ogni testo prende lo stile del primo carattere. Per supportarli serve il testo ricco, che cambia il formato nativo. Deciso il 2026-12-06: è il primo punto della versione 2.0 del modello e di `.oc` (`docs/FORMATO_OGCLONE.md` §15).

## OmniGraffle: esportazione provata in OmniGraffle (2026-12-07)

**Segnalazioni dell'utente** («Figure Digital Practices», esportato e aperto in OmniGraffle)
- Gli oggetti escono corretti.
- La finestra Esporta non permette di scegliere cosa esportare (Export Area), come invece gli altri formati.
- Il file esportato ha uno sfondo grigio che l'originale non ha.

**Causa dello sfondo grigio.** I fogli erano scritti nella modalità 2 di OmniGraffle 7 (la tela senza bordi), con lo sfondo dalle 0, 0. Nei 76 fogli originali in quella modalità lo sfondo ha invece un'origine propria, più ampia del disegno. Lo sfondo scritto da qui non veniva usato e restava il grigio del vuoto. I fogli a pagine dei file originali (modalità 0 e 1, 15 fogli) hanno lo sfondo dalle 0, 0 e niente `CanvasSize`.

**Correzioni**
- Ogni foglio esportato è a pagine:
  - modalità 1, oppure 0 per un'area a dimensione fissa;
  - `HPages` × `VPages` pagine da 576 × 733 pt;
  - lo sfondo copre tutte le pagine;
  - niente `CanvasSize`.
- **Export Area** anche per OmniGraffle:
  - tutto il documento;
  - l'area corrente;
  - gli oggetti selezionati: le linee verso oggetti non selezionati restano libere a quell'estremo.
  
  La voce «whole page» non c'è, perché un foglio è sempre l'area intera.
- Finestra Esporta, per tutti i formati: un Export premuto subito dopo aver cambiato un'opzione poteva salvare il file calcolato per l'opzione precedente. Ora prima si calcolano i file per l'opzione nuova. Il difetto è stato trovato dal test 7.13.

**Verifiche fuori dalla suite**
- Andata e ritorno su tutti gli 87 file: 87 uguali.
- **Da riprovare in OmniGraffle:** il file esportato, per confermare che lo sfondo ora è bianco.

**Test**
- 7.5 aggiornato: c'è Export Area; il foglio è a pagine, senza `CanvasSize`, con lo sfondo bianco dalle 0, 0.
- Nuovo 7.13: le tre scelte di Export Area.

**Esecuzione** (suite completa)
- 1286 OK, 2 DIFETTO, 4 NON IMPL.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 644 | 0 | 2 | 646 |
| WebKit | 642 | 2 | 2 | 646 |

I due DIFETTO sono 3.7.3 e 3.7.4 (`33-inspector-sezioni.spec.mjs`, memoria delle sezioni dell'inspector), solo in WebKit. Rieseguiti da soli tre volte: 8 su 8 OK ogni volta. Sono instabili sotto il carico della suite completa e non toccano il codice cambiato qui. Restano da rendere stabili.

## Barra delle aree in basso a destra (2026-12-07)

**Richiesta.** La pillola dello zoom in basso a destra mostrava solo «− % +». Ora serve anche per passare da un'area all'altra senza aprire il pannello Livelli.

**Cosa c'è ora**, da sinistra a destra:
- **Elenco delle aree** del documento, solo testo; l'area attiva è evidenziata.
  - Al passaggio del mouse su una voce compare, sopra la barra, la miniatura dell'area con il suo nome. L'immagine è quella di `Exporter.previewPNG`, la stessa dell'anteprima del file .oc. Resta in memoria finché l'area non cambia.
  - Il clic su una voce passa a quell'area (`App.switchCanvas`).
  - Se le voci non ci stanno (al massimo 320 px, o il 40% della finestra), compaiono le frecce ‹ ›. Ognuna si spegne al suo estremo; anche la rotella scorre l'elenco. L'area attiva viene sempre portata in vista.
- **Righelli**: mostra e nasconde i righelli; acceso quando sono visibili, anche se cambiati dal menu o con ⌘R.
- **Zoom** − % +, come prima. Il menu della percentuale resta invariato.
- **Adatta alla larghezza** (`App.zoomFitWidth`): la larghezza dell'area occupa lo spazio visibile, con 12 px di grigio per lato. Se l'area è più alta della finestra, ne resta in vista l'inizio, con la didascalia.

**File:** `js/ui.js` (barra, elenco, miniatura), `js/app.js` (`zoomFitWidth`), `js/modern.js` (aggiorna l'elenco a ogni refresh), `css/app.css`, `css/modern.css`.

**Test.** Nuovo `01-barra-aree.spec.mjs`, sezione 0.10, 7 casi per browser:
- elenco;
- miniatura al passaggio;
- cambio area;
- frecce di scorrimento;
- Righelli;
- Adatta alla larghezza.

I test 0.5.x esistenti sullo zoom passano senza modifiche.

**Esecuzione** (suite completa, `npx playwright test`): 1306 casi, 1302 OK, 0 DIFETTO, 4 NON IMPL.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 651 | 0 | 2 | 653 |
| WebKit | 651 | 0 | 2 | 653 |

In questa esecuzione sono passati anche 3.7.3 e 3.7.4 in WebKit, noti come instabili sotto carico. I numeri per browser sono ricavati dal totale: 0 falliti e 2 NON IMPL per browser, come nelle esecuzioni precedenti. `test-results/gui-esiti.md` era stato intanto riscritto da un'altra esecuzione parziale.

## Importazione da SVG, DXF/DWG, DOT e Mermaid (2026-12-07)

**Richiesta.** Importare da SVG, DWG/DXF, DOT (Graphviz) e Mermaid. Un pannello unico con una scheda per formato, come Esporta, aperto da Comandi ▸ File.

**Scelte dell'utente**
- Pannello unico.
- Anche il DWG, con LibreDWG (GPL-3.0).
- Per DOT e Mermaid solo i layout dell'app, senza Graphviz.
- Mermaid: solo i diagrammi di flusso, con un lettore proprio.

**Cosa c'è ora**
- Comandi ▸ File ▸ «Importa…», e una voce per formato.
- Opzioni comuni:
  - destinazione: area corrente, nuova area, nuovo documento;
  - livello: corrente, nuovo, o i livelli del file;
  - anteprima con conteggio, dimensioni e avvisi.
- SVG: scala (1 px = 1 pt, dimensioni reali, adatta al foglio) e «Separa gruppi nidificati».
- DXF/DWG:
  - vista: Model Space o un layout di Paper Space;
  - unità;
  - «Scala automaticamente per adattare al foglio»;
  - quote, testi, tratteggi e blocchi da includere o no.
- DOT/Mermaid:
  - oggetto complesso con layout, oppure forme indipendenti;
  - layout gerarchico (con la direzione) o radiale;
  - frecce come connettori o linee semplici.

Le corrispondenze sono descritte in `FORMATO_OGCLONE.md` §13.2.

**File**
- `js/importer.js` (nuovo);
- `js/vendor/dxf.js`, `js/vendor/dotparser.min.js`, `js/vendor/libredwg/` (nuovi, con le licenze);
- `index.html`, `js/modern.js`, `css/app.css`, `js/vendor/README.md`.

**Licenza.** Con LibreDWG incluso, il programma distribuito ricade sotto la GPL-3.0. Senza `js/vendor/libredwg/`, il DWG dà un errore e tutto il resto funziona.

**Test.** Nuovo `62-importazione.spec.mjs`, sezione 8, 16 casi per browser. File di prova in `tests/gui/fixtures/import/`. Il tracciamento di Playwright è spento in questo file. Inietta script nell'iframe isolato dove si legge l'SVG, e il browser lo segnala come errore in console.

| Caso | Contenuto | Chromium | WebKit |
|---|---|:-:|:-:|
| 8.1.1 | Voci in Comandi ▸ File, quattro schede, opzioni comuni | OK | OK |
| 8.1.2 | Voci per formato; Esc e Annulla | OK | OK |
| 8.2.1 | SVG: forme, sfumatura, tracciati, testo, immagine; script non eseguiti; un Annulla | OK | OK |
| 8.2.2 | SVG: tre scale, gruppi nidificati, livelli Inkscape | OK | OK |
| 8.2.3 | SVG non valido: errore | OK | OK |
| 8.3.1 | DXF adattato al foglio, nuova area in mm con scala, livelli del file | OK | OK |
| 8.3.2 | DXF: unità, dimensioni reali, opzioni quote/testi/tratteggi/blocchi | OK | OK |
| 8.3.3 | DXF Paper Space: foglio, cartiglio, finestra in scala | OK | OK |
| 8.3.4 | DWG convertito con LibreDWG, layout del file | OK | OK |
| 8.3.5 | DXF non valido: errore | OK | OK |
| 8.4.1 | DOT: oggetto complesso gerarchico, connettori | OK | OK |
| 8.4.2 | DOT: radiale, forme indipendenti, linee semplici | OK | OK |
| 8.4.3 | DOT con errore di sintassi: riga indicata | OK | OK |
| 8.5.1 | Mermaid: forme, etichette, stili, frecce, documento nuovo | OK | OK |
| 8.5.2 | Mermaid incollato; diagramma non di flusso: errore | OK | OK |
| 8.6.1 | File nella scheda sbagliata: cambio di scheda | OK | OK |

**Test aggiornato.** 0.7.4 controllava che «Importa…» non fosse tra i comandi, perché non era implementato. Ora controlla che ci sia. Nella prima esecuzione completa era l'unico difetto, in entrambi i browser: 1332 OK, 2 DIFETTO, 4 NON IMPL.

**Esecuzione** (suite completa, `npx playwright test`, dopo la correzione di 0.7.4): 1338 casi, 1334 OK, 0 DIFETTO, 4 NON IMPL.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 667 | 0 | 2 | 669 |
| WebKit | 667 | 0 | 2 | 669 |

I numeri per browser sono ricavati dal totale: 0 falliti e 2 NON IMPL per browser, come nelle esecuzioni precedenti. Anche 3.7.3 e 3.7.4, instabili in WebKit sotto carico, sono passati.

**Fuori dalla suite**
- Apri non manda i file SVG, DXF, DWG, DOT o Mermaid all'importazione.
- Il trascinamento di questi file sulla finestra non è gestito.

## Comandi ripuliti, palette del secondo colore, cancellazione nei complessi, Livelli senza ricerca (2026-12-07)

**Richieste dell'utente**

1. **Comandi ▸ File:** restano solo i generici «Importa…» ed «Esporta…». Tolte le voci Importa SVG…, Importa DXF / DWG…, Importa DOT (Graphviz)…, Importa Mermaid… ed Esporta per OmniGraffle…; il formato si sceglie dalle schede delle due finestre.
2. **Comandi non implementati:** tolti Diagramma, Pennello stile, Timbro, Magneti, Scala, Mano, Azioni, Guide, Outline, Stili e predefiniti.
   - Strumenti avanzati ha solo Editor punti.
   - La categoria Documento non c'è più.
   - Gli strumenti restano nell'app; sono tolti solo dal pannello Comandi.
3. **Riempimento a gradiente:** il secondo colore ha la stessa palette del primo, con i colori dello stile (`StyleKit`). Il pulsante di scambio sta sotto il colore, così le due palette hanno la stessa larghezza.
4. **Oggetti complessi:** cancellando una forma si cancellano anche le linee collegate che fanno parte di un oggetto complesso. Vale per tutti i tipi (gerarchia, radiale, ortogonale, classi, attività, sequenza). Un solo ⌘Z rimette tutto.
   - Fuori dagli oggetti complessi resta il comportamento di prima: la linea rimane, libera a quell'estremo.
5. **Pannello Livelli:** niente ricerca, né la lente nell'intestazione né la casella in fondo. Stencil e Comandi tengono la loro.

**File:** `js/modern.js`, `js/ui.js`, `js/stylekit.js`, `js/app.js` (`deleteSelection`), `css/modern.css`.

**Test**

| Caso | Contenuto | Chromium | WebKit |
|---|---|:-:|:-:|
| 0.7.4 (aggiornato) | Comandi: solo i comandi implementati; senza la categoria Documento | OK | OK |
| 0.7.6 (nuovo) | Livelli senza ricerca; Stencil e Comandi con la loro | OK | OK |
| 3.1.fill-6 (nuovo) | Secondo colore: stessa palette del primo, il clic imposta `color2` | OK | OK |
| 3.16.9 (nuovo) | Gerarchia: cancellata una foglia, sparisce la sua linea, ⌘Z; fuori dall'oggetto la linea resta libera | OK | OK |
| 7.8 (aggiornato) | Solo «Esporta…»; OmniGraffle dalla scheda | OK | OK |
| 8.1.1, 8.1.2 (aggiornati) | Solo «Importa…»; i formati dalle schede (le altre prove della sezione 8 aprono la scheda così) | OK | OK |

**Esecuzione** (suite completa, `npx playwright test`): 1344 casi, 1340 OK, 0 DIFETTO, 4 NON IMPL.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 670 | 0 | 2 | 672 |
| WebKit | 670 | 0 | 2 | 672 |

I numeri per browser sono ricavati dal totale: 0 falliti e 2 NON IMPL per browser, come nelle esecuzioni precedenti.

## Selezione estesa: oggetti simili e oggetti connessi (2026-12-07)

**Richiesta.** Due funzioni mancanti, ognuna con una barra in alto per affinare la selezione.
- **Oggetti simili** confronta gli attributi di stile dell'oggetto scelto e seleziona gli elementi che li condividono. Nella barra si scelgono le proprietà da considerare.
- **Oggetti connessi** segue le linee agganciate. Un cursore regola l'estensione a catena; ci sono anche Antenati e Discendenti.

**Oggetti simili** (Comandi ▸ Seleziona ▸ Oggetti simili, e menu Modifica ▸ Seleziona)
- Criteri:
  - Tipo (forma, linea, testo, immagine);
  - Sagoma;
  - Riempimento (tipo e colori);
  - Colore, spessore e tipo del bordo;
  - Ombra (esterna e interna);
  - Stile del testo (carattere, dimensione, grassetto, corsivo, sottolineato, colore);
  - per le linee: Tipo di linea e Punte;
  - Dimensioni.
- Tutti i criteri sono accesi all'inizio, tranne Dimensioni. Quelli che non valgono per gli oggetti di partenza sono spenti e grigi, per esempio le punte per una forma.
- «Cerca in»: il livello degli oggetti di partenza (la richiesta: «cerca nel layer»), oppure tutta l'area. I livelli nascosti o bloccati sono esclusi.
- Con più oggetti di partenza, entra ciò che somiglia ad almeno uno di essi. Nei gruppi si confrontano gli oggetti selezionabili a quel livello: fuori dai gruppi, o dentro il gruppo in modifica.
- Prima era un confronto fisso: tipo, sagoma e colore di riempimento.

**Oggetti connessi** (Comandi ▸ Seleziona ▸ Oggetti connessi, «Seleziona connessi», più i nuovi comandi Antenati e Discendenti)
- Segue le linee agganciate agli oggetti (ai magneti o al centro). Una linea va dall'oggetto da cui parte a quello in cui arriva.
- Direzione:
  - Tutti: ogni direzione;
  - Antenati: risale le frecce verso la radice;
  - Discendenti: le segue verso i rami.
- **Estensione**: il numero di passi lungo le connessioni. Il massimo del cursore è la lunghezza della catena nella direzione scelta, e lì la barra scrive «tutta».
  - Tutti parte dai vicini diretti, come prima.
  - Antenati e Discendenti partono dalla catena intera.
- Si selezionano gli oggetti raggiunti, le linee percorse e quelle che uniscono due oggetti raggiunti. Partendo da una linea si parte dai suoi due estremi.
- Dentro un oggetto complesso si resta nell'oggetto.

**Barra.** Sta in alto al centro, come la Copia multipla, sotto la barra dell'oggetto complesso se c'è. Mostra il conteggio. Si chiude con Fine, Esc, un clic sul disegno o un cambio di selezione fatto in altro modo; la selezione resta.

**File:**
- `js/selectmore.js` (nuovo);
- `index.html`;
- `js/ui.js`: Seleziona ▸ Oggetti simili, Oggetti connessi, Antenati, Discendenti;
- `js/modern.js`: comandi e traduzioni;
- `css/modern.css`.

**Test.** Nuovo `26-selezione-estesa.spec.mjs`, sezione 2.13, 4 casi per browser. 0.6.4 («Seleziona connessi» prende i vicini diretti) passa senza modifiche.

| Caso | Contenuto | Chromium | WebKit |
|---|---|:-:|:-:|
| 2.13.1 | Simili: sagoma e stile; criteri ignorati (riempimento, sagoma); criteri delle linee spenti; Fine | OK | OK |
| 2.13.2 | Simili: livello o area; linee e punte; Esc e clic chiudono | OK | OK |
| 2.13.3 | Connessi: vicini, catena intera col cursore, antenati, discendenti, comando Antenati | OK | OK |
| 2.13.4 | Gerarchia: antenati di una foglia, discendenti della radice, niente sopra la radice | OK | OK |

**Esecuzione** (suite completa, `npx playwright test`): 1352 casi, 1348 OK, 0 DIFETTO, 4 NON IMPL.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| Chromium | 674 | 0 | 2 | 676 |
| WebKit | 674 | 0 | 2 | 676 |

I numeri per browser sono ricavati dal totale: 0 falliti e 2 NON IMPL per browser, come nelle esecuzioni precedenti.

## Difetti rilevati nella prima esecuzione

| # | Caso | Browser | Comportamento osservato | Causa |
|---|---|---|---|---|
| D1 | 4.7.1 Blocco | entrambi | Trascinare un oggetto bloccato genera errori JS a ogni movimento (l'oggetto non si sposta). | `onPointerMove`, caso `move` (`js/app.js:1066`): con soli oggetti bloccati `drag.objs` è vuoto, `M.bbox([])` restituisce `null` e `bb.x` fallisce. Il controllo sui bloccati che precede lo `switch` non intercetta l'elenco vuoto. |
| D2 | 1.6.1 Testo su linea · 1.7.7 Testo su forma | WebKit | Con lo strumento Testo, il clic su una linea o una forma esistente apre l'editor e lo chiude subito: non si può scrivere. | Subito dopo `beginTextEdit` l'editor riceve un `blur` e il gestore in `js/app.js:1463` chiama `commitTextEdit`. In Chromium non accade. Da verificare nell'app Tauri, che usa WebKit. |
| D3 | 3.3.arrows-kbd | entrambi | Nella combo Punte, con un'opzione evidenziata, Invio apre l'editor dell'etichetta della linea invece di scegliere la punta. | La scorciatoia globale Invio (`onKeyDown`, `js/app.js`) non esclude i `button` (tra i campi esclusi ci sono solo input/textarea/select/contenteditable) e chiama `preventDefault`, per cui il clic del pulsante non arriva. |
| D4 | 3.3.arrows-kbd-2 | entrambi | Spazio su un'opzione della combo non la sceglie. | Lo Spazio globale attiva la mano/panoramica e chiama `preventDefault`. È la stessa causa di D3. |
| D5 | 4.5.6 Annulla testo | entrambi | Dopo aver creato un testo libero, il primo ⌘Z lascia un testo vuoto; ne serve un secondo. | La creazione (`checkpoint` + `addObject`) e la conferma della digitazione sono due passi separati nella cronologia. |
| D6 | 4.9.5 Menu contestuale | entrambi | Esc non chiude il menu contestuale. | `closeMenus()` (`js/ui.js:20`) non viene mai chiamata su Escape. |

## Non implementato (NON IMPL)

Come previsto in [DECISIONI_E_BACKLOG.md](redesign/DECISIONI_E_BACKLOG.md): Layout della selezione (Raggruppa e Unione/Intersezione/Sottrai: implementati, vedi sopra);
Impostazioni; Importa; semafori della finestra nel browser. (Ereditarietà Documento → Aree: implementata, vedi sopra.)
Fuori dal backlog: **Connessioni ▸ "Consenti etichette"**. L'opzione viene salvata (`labelLines`), ma trascinare la forma
su una linea non la aggancia come etichetta.

## Comportamenti annotati (non difetti)

- ⌘ premuto *prima* del clic su un oggetto selezionato lo toglie dalla selezione, e su una maniglia d'angolo ruota.
  Per spostare o ridimensionare senza aggancio, ⌘ va premuto a trascinamento iniziato.
- Nell'inspector moderno le frecce ▴▾ dei campi numerici sono nascoste; restano le frecce della tastiera.

## Come leggere un DIFETTO

La colonna "Causa" di `gui-esiti.md` riporta il messaggio dell'asserzione violata. Gli errori JavaScript della pagina
riportano anche file e riga (es. `@ onPointerMove (js/app.js:1066:20)`). Screenshot e trace di ogni caso fallito
sono in `test-results/gui/`; si aprono con `npm run test:gui:report`.

## Pulizia dopo la release 1.0 ed esecuzione completa della suite (2026-12-09)

**Modifiche** (nessun cambiamento al comportamento dell'app):
- `scripts/package-web.py`: la miniatura del video del README (`assets/segmento-promo-thumbnail.jpg`) non entra più nel pacchetto web né in GitHub Pages. Lo ZIP ricostruito ha 43 file, come alla release.
- Rimosso il runner funzionale obsoleto: `npm run test:functional`, `scripts/test-functional.mjs`, `scripts/tests/functional.js`, `scripts/tests/redesign.js`. Resta `scripts/tests/validate-exports.py`.
- Variabile dell'autotest nativo: `OMNICLONE_TEST` → `SEGMENTO_TEST` (anche `window.__SEGMENTO_TEST__` e il file temporaneo `segmento-selftest-*.oc`). `cargo check` superato; l'autotest nativo non è stato eseguito.
- Non cambiati di proposito, perché toccano file e preferenze già distribuiti: il mimetype `application/vnd.omniclone+zip` dei `.oc`, le chiavi `omniclone.*` in localStorage e l'identificativo `local.omniclone.app`.

**Suite completa** (la prima dopo la release; lanciata sul codice della 1.0.0, le modifiche sopra non toccano i casi falliti):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 671 | 6 | 2 | 679 |
| webkit | 671 | 6 | 2 | 679 |

Gli stessi 6 casi falliscono in entrambi i browser:

| Caso | Causa | Valutazione |
|---|---|---|
| 6.1 Salva scrive un archivio ZIP | anteprima di 1024 px invece di 512 | test non aggiornato: l'anteprima è passata a 1024 px il 2026-12-07 (REPORT_OC_OMBRE_QUICKLOOK) |
| 7.5 Esporta ▸ .graffle | la finestra Esporta mostra "Documento .graffle" invece di "Graffle (.graffle)" | probabilmente test non aggiornato; da confermare |
| 3.11.17 trascinare un nodo su un altro lo rende suo figlio | la relazione genitore-figlio non viene creata | da analizzare |
| 3.14.4 forme nuove nel layout ortogonale | geometria del nodo aggiunto diversa dall'attesa | da analizzare |
| 3.16.7 ortogonale dentro un oggetto complesso | le linee disegnate non entrano nell'oggetto | da analizzare |
| 3.17.7 linea tra due classi UML diventa relazione | manca una relazione (3 invece di 4) | da analizzare |

## Localizzazione: inglese e italiano, Impostazioni ▸ Generale ▸ Lingua (2026-12-09)

**Modifiche**
- Nuovo `js/i18n.js` con le tabelle `js/locales/en.js` e `js/locales/it.js`: 1387 chiavi ciascuna, con gli stessi segnaposto `{…}`. Se una chiave manca in italiano si usa l'inglese.
- La lingua è salvata in localStorage (`segmento.lang`). Al primo avvio è l'inglese.
- Il cambio è immediato, senza riavvio. Si aggiornano barra, rail, pannelli, inspector, barra delle aree, finestre (Esporta, Importa, Scorciatoie, Informazioni), Stili, selezione estesa, messaggi e avvisi.
- Nell'app desktop si aggiornano anche menu e dialoghi nativi: il nuovo comando Tauri `set_strings` riceve le chiavi `native.*`.
- La mappa di traduzione `words` di `js/modern.js` è stata tolta.
- Torna **Impostazioni**: un pulsante nella barra, ⌘, e la voce Segmento ▸ Impostazioni…. Ha la scheda **Generale** con **Lingua** (English, Italiano).
- Seguono la lingua anche:
  - i nomi dati ai nuovi oggetti (Untitled / Senza titolo, Area N, Layer N / Livello N);
  - i nomi e i testi di stencil e modelli, il diagramma di esempio e gli oggetti complessi (UML).
- I documenti esistenti tengono i nomi che hanno. Fanno eccezione i vecchi nomi interni "Canvas N" e "Layer N", che vengono mostrati nella lingua corrente.
- Corretto durante i test: in `js/render.js` e in `js/app.js` alcune variabili locali di nome `tr` (trasformazioni SVG) nascondevano la funzione di traduzione. In `render.js` questo bloccava le maniglie delle linee selezionate. Sono state rinominate in `xf`.

**Test**
- Nuovo `tests/gui/70-localizzazione.spec.mjs`, casi 9.1–9.8. La fixture comune fissa l'italiano, perché gli altri file descrivono l'interfaccia italiana.
- Il caso 0.7.1 ora verifica che Impostazioni ci sia: un solo pulsante e la voce di menu, niente vecchie Preferenze.
- 6.9 e 7.8 si aspettano "Senza titolo.oc" e "Senza titolo.graffle": in italiano anche il titolo del documento nuovo è "Senza titolo".
- Un controllo della tabella inglese non trova parole italiane, testi degli stencil compresi.

| Caso | Esito |
|---|---|
| 9.1 al primo avvio interfaccia e nomi dei nuovi oggetti in inglese | OK |
| 9.2 Impostazioni dal pulsante e con ⌘,; scheda Generale; lingua corrente | OK |
| 9.3 cambio immediato senza riavvio e ritorno all'italiano | OK |
| 9.4 la lingua resta dopo il riavvio | OK |
| 9.5 tabelle con le stesse chiavi, nessun testo vuoto, stessi segnaposto | OK |
| 9.6 nessuna chiave mancante nelle due lingue | OK |
| 9.7 nessuna parola italiana nell'interfaccia inglese | OK |
| 9.8 nuovi livelli e aree e testi degli stencil nella lingua scelta | OK |

**Suite completa** (dopo la localizzazione):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 679 | 6 | 2 | 687 |
| webkit | 679 | 6 | 2 | 687 |

I 6 DIFETTO sono gli stessi della sezione precedente: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1 e 7.5. La localizzazione non ne aggiunge altri.

## Computed shape, fase 1: forma disegnata da uno script Lua (2026-12-10)

**Modifiche**
- Nuovo `js/computed.js` (`window.Computed`):
  - motore wasmoon (Lua 5.4 in WebAssembly, `js/vendor/wasmoon/`, licenza MIT), caricato solo alla prima esecuzione;
  - preludio Lua: ambiente isolato, generatore casuale con seme, formato dei numeri nella lingua, tempo massimo;
  - limiti: 200 ms, 20 000 primitive, 32 MB di memoria, script fino a 256 KB, dati fino a 10 000 righe;
  - impronta degli ingressi (cyrb53) e coda delle esecuzioni; il disegno parte dal risultato salvato e lo script riparte solo quando cambiano gli ingressi;
  - colori come ruoli (`fill`, `stroke`, `text`, `series.N`, `muted`, `axis`); segnaposto e segnale d'errore senza bloccare il documento;
  - preset **Grafico a torta**.
- `js/model.js`: sagoma `Computed` (rettangolo per collegamenti e selezione), esclusa dall'elenco delle sagome; i magneti vengono dallo script.
- `js/render.js`: una Computed shape si disegna con `Computed.svg`; le miniature (barra laterale, Stencil) non eseguono lo script.
- `js/app.js`: niente modifica del testo sulle Computed shape.
- `js/modern.js`: sezione **Computed shape** nell'inspector (preset, stato, errore).
- `js/ui.js`: sezione Computed shape nello Stencil.
- `js/ogclone.js`: formato 1.1 scritto solo se il documento ha Computed shape; risultato in `cache.computed`; riparazioni di `FORMATO_OGCLONE.md` §16.4.
- `js/export.js`: prima di esportare le Computed shape si aggiornano.
- 28 chiavi nuove in `js/locales/en.js` e `it.js`.
- Completata la localizzazione: 11 messaggi d'errore di apertura in `js/ogclone.js` (file vuoto, ZIP64, cifrato, `document.json` mancante o illeggibile) e `js/graffle.js` (`data.plist` illeggibile, dati compressi, file che non è un `.graffle` o senza disegni) erano in italiano fisso; ora usano le tabelle (`oc.err.*`, `og.err.*`). Testi italiani invariati. Dopo la correzione i file 60, 61, 62, 70 e 80 danno 122 OK e i soli DIFETTO già noti 6.1 e 7.5.

**Verifica di compatibilità con la 1.0.0 rilasciata** (tag `v1.0.0`, Chromium, prova manuale):
- un file 1.1 con una torta si apre nella 1.0 con l'avviso di versione più recente;
- la torta compare come rettangolo bianco con posizione e misura giuste;
- `computed` e `cache.computed` restano e vengono riscritti al salvataggio;
- riaperto nella 1.1, il grafico ha la stessa impronta, 4 spicchi, e si disegna senza caricare il motore.

**Test**: nuovo `tests/gui/80-computed.spec.mjs`, casi 10.1–10.12.

| Caso | Esito |
|---|---|
| 10.1 Grafico a torta dallo Stencil: spicchi, etichette, colori, inspector | OK |
| 10.2 niente modifica del testo; ⌘Z toglie la forma | OK |
| 10.3 ridimensionare riesegue lo script; ⌘Z ritrova il risultato | OK |
| 10.4 magneti dello script, seguono lo spostamento | OK |
| 10.5 cambiando lingua cambia il formato dei numeri | OK |
| 10.6 Salva in formato 1.1 con ricetta e risultato; riapre senza motore | OK |
| 10.7 senza Computed shape il formato resta 1.0 | OK |
| 10.8 riparazioni in apertura e resoconto | OK |
| 10.9 script isolato | OK |
| 10.10 errori con la riga, ciclo infinito, troppe primitive | OK |
| 10.11 esportazione SVG | OK |
| 10.12 limiti di dimensione dello script e dei dati | OK |
| 10.13 motore caricato anche con index.html aperto come file | OK |

**Suite completa** (prima di aggiungere 10.12, che è stato poi eseguito da solo nei due browser):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 690 | 6 | 2 | 698 |
| webkit | 690 | 6 | 2 | 698 |

I 6 DIFETTO sono gli stessi delle sezioni precedenti: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1 e 7.5. La fase 1 non ne aggiunge altri.

**Difetto trovato dall'utente (2026-12-10).** Con `index.html` aperto direttamente (`file://`), la torta inserita dallo Stencil restava in errore con `Aborted([object XMLHttpRequestProgressEvent])`: il browser non lascia leggere `glue.wasm` a una pagina aperta da file. I test non lo vedevano perché girano su un server HTTP.
- Correzione: in una pagina `file://` il wasm arriva da `js/vendor/wasmoon/glue.wasm.js` (gli stessi byte in base64, caricati come script) attraverso un indirizzo `blob:`. Su http(s) e nell'app desktop si usa sempre `glue.wasm`.
- Se il motore non si carica comunque, l'inspector dice «Non è stato possibile caricare il motore degli script» e non più il messaggio interno.
- Nuovo caso 10.13, OK in Chromium e WebKit. Riprodotto prima della correzione in entrambi i browser.

## Computed shape, fasi 2 e 4: proprietà, dati, script personali ed editor (2026-12-10)

**Modifiche**
- **Schema nello script.** Uno script dichiara `shape.props` (lista `{ name, type, default, label, … }`; tipi number, integer, angle, boolean, enum, color, text) e `shape.data.columns`; `label` e `name` possono essere `{ en = …, it = … }`.
  - Il preludio Lua legge lo schema (`__schema`, in JSON) e, prima di ogni esecuzione, completa le proprietà mancanti con il predefinito e riporta nei limiti quelle fuori schema.
  - Le etichette dei preset vengono dalle tabelle della lingua (`computed.prop.*`, `computed.col.*`).
- **Inspector** (nuovo `js/computed-ui.js`):
  - i campi generati dallo schema: cursore e numero, angolo, menu, casella, colore, testo;
  - la tabella dei dati: celle modificabili, aggiungi/togli righe e (per gli script senza colonne dichiarate) colonne, incolla da foglio di calcolo o CSV;
  - il pulsante «Modifica script…»;
  - ogni modifica è un passo di annullamento; un movimento del cursore è un passo solo.
- **Editor degli script:**
  - CodeMirror 6 con il modo Lua, in `js/vendor/codemirror/codemirror.js` (MIT, 131 KB compressi), caricato all'apertura e costruito da `scripts/vendor/codemirror`;
  - una finestra che copre l'app, pannelli compresi: codice a sinistra; anteprima dal vivo con i magneti, proprietà, dati e guida al contratto a destra;
  - un errore mostra il messaggio con la riga e la segna nell'editor;
  - Applica (anche ⌘Invio o ⌘S) è un passo di annullamento; Esc con modifiche chiede conferma;
  - su un preset un avviso dice che, cambiando il testo, la forma diventa script personale;
  - i tasti non arrivano al disegno dietro l'editor, nemmeno con il fuoco fuori dai campi; i comandi dei menu nativi aspettano la chiusura.
- **Stencil:** la voce «Script personale» crea una stella con uno script di partenza commentato nella lingua dell'interfaccia e apre l'editor.
- 37 chiavi nuove in `js/locales/en.js` e `it.js`.
- **Corretti durante i test:**
  - una proprietà booleana `false` tornava al predefinito (`and v or nil` in Lua);
  - la fine del trascinamento del cursore registrava un secondo passo di annullamento;
  - una variabile locale `body` nascondeva la nuova funzione di disegno.
- **Nota sui test:** il dispositivo «Desktop Chrome» dei test dichiara Windows nello user agent. I casi dell'editor usano il tasto modificatore che CodeMirror si aspetta dalla piattaforma della pagina, e aspettano che la selezione arrivi all'editor.

| Caso | Esito |
|---|---|
| 10.14 proprietà dallo schema, etichette nella lingua, limiti, un passo per modifica | OK |
| 10.15 un solo passo di annullamento per il movimento del cursore | OK |
| 10.16 tabella dati: modifica, righe, incolla da foglio di calcolo, ⌘Z | OK |
| 10.17 Script personale dallo Stencil, editor a tutta finestra con anteprima | OK |
| 10.18 scrittura, errore con la riga, Applica in un passo | OK |
| 10.19 editor su un preset; diventa script personale solo cambiando il testo; Esc chiede conferma | OK |
| 10.20 i tasti dell'editor non arrivano al disegno | OK |
| 10.21 proprietà fuori schema nel file | OK |

I casi 10.14–10.20 sono stati ripetuti tre volte nei due browser, sempre OK.

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 700 | 6 | 2 | 708 |
| webkit | 700 | 6 | 2 | 708 |

I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1 e 7.5. La suite è stata eseguita prima dell'ultima protezione dei tasti (fuoco fuori dai campi) e della nuova verifica in 10.20; dopo, le sezioni 9 e 10 sono state rieseguite nei due browser: 58 OK.

## Computed shape, fase 3: gli altri preset e la libreria dei grafici (2026-12-10)

**Modifiche**
- **Libreria degli script**, scritta in Lua nel preludio e quindi uguale per preset e script personali. Contiene:
  - `chart.ticks`, `chart.nice`, `chart.decimals`, `chart.scale`, `chart.band`, `chart.extent`;
  - `chart.arc`, `chart.line` (dritta o smussata);
  - `chart.axis`, `chart.labelWidth`, `chart.legend`;
  - `chart.formula`;
  - `path()`, `geom.polygon`, `geom.star`.

  Il riferimento completo è in `docs/ANALISI_COMPUTED_SHAPE.md` §5; la guida dell'editor la elenca.
- **Ingresso degli script:** si aggiungono `ctx.columns`, le colonne in ordine, e `ctx.lang`. Uno script può dichiarare `data.extra = "number"`: l'utente aggiunge allora altre serie con «Aggiungi serie», dando un nome a ciascuna; il tipo non si sceglie.
- **Preset nuovi**, con dati d'esempio nella lingua dell'interfaccia:
  - **Grafico ad anello:** la torta con il foro al 55%;
  - **Grafico a barre:** verticali o orizzontali, affiancate o impilate, spazio tra le barre, assi, griglia, valori sulle barre, legenda; i valori negativi scendono sotto lo zero;
  - **Grafico a linee:** punti, area, curve smussate, spessore; la x è numerica o a categorie;
  - **Grafico a dispersione:** dimensione dei punti, colonna Dimensione, un colore per gruppo, linea di tendenza;
  - **Grafico di funzione:** formula in `x` con le funzioni di `math` anche senza prefisso, intervallo, campioni; la curva si interrompe sugli asintoti e una formula sbagliata dà un errore leggibile;
  - **Poligono:** lati, stella, raggio interno, rotazione, un magnete per vertice.
- **Stencil:** la sezione Computed shape ha 8 voci, nell'ordine torta, anello, barre, linee, dispersione, funzione, poligono, script personale.
- **Testi:** 61 chiavi nuove in inglese e italiano.
- **Specifica:** in `docs/FORMATO_OGCLONE.md` §16.4 ci sono gli identificativi dei preset.
- **Corretti guardando il disegno:**
  - nel grafico a linee con categorie, la prima e l'ultima etichetta della x uscivano dalla forma;
  - nelle barre impilate i valori finivano nel pezzo successivo: ora stanno al centro del proprio pezzo;
  - `tan(x)` tracciava una riga verticale sugli asintoti.

| Caso | Esito |
|---|---|
| 10.22 tutti i preset nello Stencil, in ordine; ognuno si disegna e ha il suo nome | OK |
| 10.23 barre: impilate, orizzontali, valori, «Aggiungi serie», ⌘Z | OK |
| 10.24 barre con valori negativi | OK |
| 10.25 linee: serie, punti, area, curve smussate, etichette dentro la forma | OK |
| 10.26 dispersione: gruppi, legenda, tendenza, dimensione | OK |
| 10.27 funzione: formula, errore, asintoti, isolamento della formula | OK |
| 10.28 poligono e stella, magneti | OK |
| 10.29 libreria degli script, numeri in italiano | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 708 | 6 | 2 | 716 |
| webkit | 708 | 6 | 2 | 716 |

I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1 e 7.5.

## Strumento Computed e script di esempio (2026-12-10)

**Modifiche**
- **Strumento Computed** nella barra a sinistra, subito dopo «Oggetto». L'icona è un foglio con `< >`, disegnata in SVG perché il font delle icone contiene solo quelle già usate.
  - Un clic o un trascinamento sul disegno crea una Computed shape con lo **script modello**: la tabella `shape` e la funzione `render` vuote, con esempi commentati nella lingua dell'interfaccia. Poi si apre l'editor.
  - Il clic usa la misura 200 × 160; il trascinamento la misura tracciata.
  - Finché lo script non disegna nulla, sul disegno compare un riquadro tratteggiato con «Lo script non disegna ancora nulla», che non finisce nelle esportazioni.
  - Il cursore è a croce e lo strumento è anche nella palette classica.
- **Script di esempio** in `docs/scripts`: 14 file Lua di difficoltà crescente, con i commenti che spiegano cosa introducono, e un README con le istruzioni per provarli e i dati da incollare. Vanno dal rettangolo al componente con porte, passando per proprietà, cicli, trigonometria, `path()`, ricorsione (fiocco di Koch con una tartaruga), caso ripetibile, tabella dati, libreria dei grafici, Gantt e mappa di calore.
- **Difetto corretto:** una proprietà `seed` dichiarata dallo script contava solo dopo essere stata modificata; prima il caso dipendeva dall'identificativo della forma. Ora vale anche con il valore predefinito.
- **Ordine della barra:** i test 2.9.1 e 3.16.1, che fissavano l'ordine (Editor punti subito dopo Oggetto), ora si aspettano Oggetto, Computed, Editor punti.

| Caso | Esito |
|---|---|
| 10.30 strumento Computed: posizione, trascinamento, clic, script modello, editor, riquadro vuoto, ⌘Z | OK |
| 10.31 i 14 esempi di `docs/scripts` girano, hanno il nome nelle due lingue e disegnano; il seme predefinito vale su ogni forma | OK |
| 2.9.1, 3.16.1 ordine della barra aggiornato | OK |

**Suite completa:** l'esecuzione completa ha dato 1416 OK, 16 DIFETTO e 4 NON IMPL. Dei DIFETTO, 4 erano 2.9.1 e 3.16.1 nei due browser, falliti perché fissavano il vecchio ordine della barra. Dopo averli aggiornati ho rieseguito i tre file della barra (`22`, `25`, `42`) nei due browser: 74 OK, più il DIFETTO noto 3.16.7. Il risultato per browser è quindi:

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 710 | 6 | 2 | 718 |
| webkit | 710 | 6 | 2 | 718 |

I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1 e 7.5.

## Computed shape: Converti in disegno (2026-12-10)

**Modifiche**
- **Pulsante «Converti in disegno»** nel riquadro Computed shape, accanto a «Modifica script…», come per gli oggetti complessi. La forma viene sostituita dal suo disegno attuale fatto di oggetti normali:
  - i rettangoli restano rettangoli, le ellissi diventano cerchi;
  - tracciati e polilinee chiusi diventano forme libere (`Compound` se hanno più contorni, come l'anello);
  - i segmenti aperti (assi, tacche, griglia) diventano linee senza frecce, le curve aperte forme libere aperte;
  - i testi diventano oggetti testo, con font, stile, colore, allineamento e rotazione.
- **Fedeltà del disegno:**
  - le curve si spezzano in segmenti brevi e i punti allineati si tolgono;
  - i colori-ruolo diventano colori veri; l'opacità si mescola col bianco, perché i riempimenti di Segmento non ne hanno;
  - rotazione, ribaltamenti e stiramento della forma si applicano.
- **Gruppo:** più oggetti formano un gruppo con il nome della forma; un oggetto solo no.
- **Cosa resta e cosa si perde:**
  - note, dati dell'oggetto e azione passano al primo oggetto;
  - le linee collegate restano al loro posto ma si staccano;
  - la conversione è un solo passo di annullamento.
- **Pulsante disattivato** se la forma è bloccata o lo script non disegna nulla.
- **Verifica visiva:** convertendo tutti i preset, compresa una forma ruotata, il disegno resta praticamente identico. Unica differenza: nel grafico ad aree, l'area davanti copre quella dietro invece di lasciarla intravedere.
- **Salvataggio e apertura nel `.oc`:** erano già fatti nella fase 1 (formato 1.1, test 10.6–10.8). Il test 10.32 verifica inoltre che dopo la conversione il file torni al formato 1.0.

| Caso | Esito |
|---|---|
| 10.32 torta → gruppo di 4 forme e 4 testi, stessi colori, nome del gruppo, linea staccata al suo posto, formato 1.0, ⌘Z | OK |
| 10.33 forma ruotata e ridimensionata, un oggetto senza gruppo, barre con assi come linee, pulsante disattivato se bloccata o vuota | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 712 | 6 | 2 | 720 |
| webkit | 712 | 6 | 2 | 720 |

I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1 e 7.5.

## Computed shape, fase 5: esportazione .graffle (2026-12-10)

**Modifiche**
- **Esporta ▸ .graffle:** ogni Computed shape esce come gruppo, con il nome della forma, di forme, linee e testi. Prima usciva come un rettangolo vuoto, senza avviso.
  - La trasformazione è la stessa di «Converti in disegno», condivisa in `Computed.asDrawing`, ed è applicata a una copia dell'area: il documento non cambia.
  - Le linee collegate alla forma tengono il loro percorso ma nel file non sono agganciate.
  - Una Computed shape senza disegno resta un rettangolo vuoto.
- **Resoconto dell'esportazione:** due avvisi nuovi, uno per le forme convertite (script, proprietà e dati non passano) e uno per quelle senza disegno.
- **Specifica e analisi:** `FORMATO_OGCLONE.md` §16.5 e `ANALISI_COMPUTED_SHAPE.md` §6.6 aggiornati; con questa fase sono fatte tutte le fasi della Computed shape.

| Caso | Esito |
|---|---|
| 10.34 torta → gruppo «Grafico a torta» di 4 forme e 4 testi, linea non agganciata, forma vuota → rettangolo, i due avvisi, documento invariato, il file riaperto dà lo stesso gruppo | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 713 | 6 | 2 | 721 |
| webkit | 713 | 6 | 2 | 721 |

I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1 e 7.5.

## Converti in disegno: le curve aperte diventano linee (2026-12-10)

**Modifiche**
- Un tracciato o una polilinea **aperti e senza riempimento** diventano una linea senza frecce e non agganciata; prima, sopra i due punti, diventavano forme libere aperte. Scelta dell'utente.
  - **Curva della funzione, spirale:** linea dritta con molti punti, senza quelli allineati.
  - **Linee smussate:** linea Bézier con le maniglie del tracciato, un punto per dato, quindi identica all'originale.
  - **Assi, tacche, griglia:** linee di due punti, come prima.
  - I contorni chiusi o riempiti (spicchi, aree, poligoni) restano forme.
- La stessa regola vale per l'esportazione `.graffle`, dove le curve sono linee e, dove serve, linee Bézier.
- Verifica a occhio, prima e dopo la conversione: funzione, linee smussate (anche ruotate), aree, barre, spirale. Il disegno è identico, salvo le aree semitrasparenti, che diventano colori pieni come già prima.

| Caso | Esito |
|---|---|
| 10.35 curva della funzione → linea dritta (più di 30 punti, nessuna forma libera); linee smussate → 2 linee Bézier di 6 punti con maniglie; spessore conservato; in .graffle linee, 2 Bézier | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 714 | 6 | 2 | 722 |
| webkit | 714 | 6 | 2 | 722 |

I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1 e 7.5.

## Opacità del riempimento (2026-12-10)

**Modifiche**
- **Inspector ▸ Riempimento:** nuovo cursore **Opacità**, da 0 a 100 %, per ogni tipo di riempimento, gradienti compresi. Compare solo se la forma ha un riempimento.
  - Una forma che non ha il valore, come quelle dei file di prima, è opaca e il cursore parte da 100 %.
  - L'opacità vale solo per il riempimento: tratto, immagine e testo restano pieni. L'immagine ha già il suo cursore Opacità.
  - L'ombra si schiarisce insieme al riempimento.
- **Modello e disegno:** `fill.opacity` diventa l'attributo SVG `fill-opacity`. Le esportazioni lo seguono perché partono dal disegno: PNG, JPG, SVG e PDF con la trasparenza vera, EPS come immagine, come già per le altre trasparenze.
- **`.oc`:** un file con almeno un riempimento sotto il 100 % è 1.1; la 1.0 lo apre e lo disegna opaco. In apertura un valore sbagliato si ripara.
- **`.graffle`:** l'opacità è il canale alfa del colore di riempimento, in lettura e in scrittura, gradienti compresi.
- **Converti in disegno ed esportazione `.graffle` delle Computed shape:** le aree semitrasparenti restano semitrasparenti, con il colore della serie, invece di diventare colori pieni schiariti. Nel grafico ad aree quella davanti non copre più quella dietro.
- Specifica (§5.4 e registro), analisi (§6.5) e PIANO aggiornati.

| Caso | Esito |
|---|---|
| 3.1.fill-7 cursore a 100 % senza valore; 40 % → `fill-opacity` 0,4 solo sul riempimento, anche con gradiente; nascosto senza riempimento; ⌘Z | OK |
| 3.1.fill-8 rosso al 50 % sopra blu: metà e metà dove si sovrappongono; ombra con la stessa opacità | OK |
| 6.10 `.oc`: 1.0 con riempimenti opachi, 1.1 con uno al 35 %, riletto uguale; valore 7 riparato a 1 con resoconto | OK |
| 7.14 `.graffle`: alfa 0,25 e 0,5 (anche nel secondo colore del gradiente); riaperto torna opacità con il colore pieno | OK |
| 10.36 grafico ad aree convertito: due forme con il colore della serie e opacità 25 % | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 719 | 6 | 2 | 727 |
| webkit | 719 | 6 | 2 | 727 |

I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1 e 7.5.

## Profilo di dominio, fase 0: linguaggio e oggetto Script (2026-12-10)

**Modifiche**
- **Linguaggio:** specifica completa in `docs/PROFILO_LINGUAGGIO.md` (nodi, relazioni, attributi, regole, layout, temi, messaggi).
- **Lettura e validazione** in `js/profile.js`, con la libreria `yaml` 2.9.1 (`js/vendor/yaml`, licenza ISC), caricata alla prima lettura, anche aprendo `index.html` come file.
  - Ogni errore ha riga e colonna e, quando c'è, il nome più simile («Forse «Service»?»).
  - YAML 1.2: `no` resta testo; chiavi doppie sono errori; ancore ammesse; `check` (Lua) accettato con un avviso.
  - Ereditarietà dei tipi di nodo, estremi astratti espansi nei tipi concreti, vincoli controllati sul soggetto giusto, parametri di layout del layout esteso.
- **Oggetto complesso Script** nel menu Oggetto, dopo Sequenza. Nasce con il profilo dell'architettura a servizi e il layout che il profilo estende.
  - L'inspector mostra nome, id e versione del profilo, lo stato e i primi errori con riga e colonna.
  - `App.setScriptProfile` cambia profilo in un passo di annullamento; un profilo con errori si conserva ma lo Script tiene il layout dell'ultimo valido.
  - Uno Script che estende le corsie non ha il cambio Attività/Sequenza nella barra.
- **`.oc`:** §17 della specifica; con uno Script il file è 1.1; uno Script con il profilo illeggibile torna oggetto complesso normale. Verificato a mano con la build del tag `v1.0.0`: apre il file come gerarchia e salvando conserva il profilo, che la 1.1 rilegge uguale.
- 3.16.1 aggiornato: il menu Oggetto ha anche Script.

| Caso | Esito |
|---|---|
| 11.1 profilo di partenza valido, con ereditarietà, ruoli, porte, regole, layout e temi | OK |
| 11.2 errori di significato con riga, colonna e suggerimento | OK |
| 11.3 sintassi YAML, chiavi doppie, `no`, ancore, avviso per `check` | OK |
| 11.4 regole su liste, `where`, messaggi, `same_attribute`, `when` nei temi | OK |
| 11.5 Script dal menu Oggetto, inspector, ⌘Z | OK |
| 11.6 profilo con errori, cambio di layout (ortogonale, corsie), annullamento | OK |
| 11.7 `.oc` 1.1, rilettura, riparazione con resoconto | OK |
| 11.8 interfaccia inglese | OK |
| 11.9 apertura da `file://` | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 728 | 6 | 2 | 736 |
| webkit | 728 | 6 | 2 | 736 |

Nella prima esecuzione cadeva anche 3.16.1, che si aspettava sei tipi nel menu Oggetto; aggiornato e rieseguito con la sezione 11 nei due browser. I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1 e 7.5.

## Editor del profilo di uno Script (2026-12-10)

**Modifiche**
- **Inspector ▸ «Modifica profilo…»** (`js/profile-ui.js`): apre il profilo dello Script in una finestra grande come quella degli script delle Computed shape.
  - A sinistra il testo YAML con CodeMirror, ora con la colorazione YAML (bundle rigenerato con il modo `yaml` di legacy-modes).
  - A destra i problemi con riga e colonna (un clic porta al punto) e il riepilogo di cosa il profilo definisce: layout, tipi di nodo con attributi e porte, relazioni, regole, temi.
  - Ogni problema è segnato anche nel testo; la lettura si aggiorna mentre si scrive.
  - **Applica** (⌘S) dà il testo allo Script in un passo di annullamento; **Annulla** chiede conferma se il testo è cambiato; **Profilo di partenza** rimette quello dell'architettura a servizi.
  - Con il livello bloccato l'editor è in sola lettura e senza Applica.
  - Mentre è aperto, i tasti e i menu dell'app desktop non agiscono sul disegno dietro.
- PIANO (11.10–11.12), analisi e README delle librerie aggiornati.

| Caso | Esito |
|---|---|
| 11.10 testo del profilo colorato, riepilogo, tasti nell'editor | OK |
| 11.11 problemi con riga e colonna, segno nel testo, clic che porta al punto, Annulla con conferma | OK |
| 11.12 Applica in un passo di annullamento; parametro di un altro layout segnalato; sola lettura con il livello bloccato | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 731 | 6 | 2 | 739 |
| webkit | 731 | 6 | 2 | 739 |

I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1 e 7.5.

## Profilo di dominio, fase 1: tipi e attributi (2026-12-10)

**Modifiche**
- **Parti tipizzate:** le forme e le linee di uno Script hanno `ptype` (tipo del profilo) e `pattrs` (valori degli attributi). Formato §17, verificato a mano con la build `v1.0.0`, che li conserva salvando.
- **Script nuovo:** nasce con nodi e relazioni dei tipi del profilo (Servizio 1 → Servizio 2, Coda 1 con `calls`), con la sagoma del tema.
- **Palette:** in cima allo Stencil, la sezione «Script: <profilo>» con i tipi di nodo dello Script selezionato o in modifica; doppio clic o trascinamento aggiunge un nodo di quel tipo, numerato («Database 1»).
- **Comandi del layout:** «+ Nodo», «+ Figlio», «+ Fratello» danno al nodo nuovo il tipo del fratello, oppure quello a cui porta la relazione del genitore.
- **Linee:** una linea tra due nodi tipizzati prende il primo tipo di relazione che il profilo ammette tra loro; se non ce n'è nessuno resta senza tipo.
- **Inspector (Modifica parti):** sezione **Tipo e attributi**, con il menu dei tipi ammessi (e «Non tipizzato») e i campi dello schema: testo, numeri con limiti, enum, booleani, colori, date; le liste come tabelle. Ogni modifica è un passo di annullamento.
- **Testi:** testi ed etichette vengono dai modelli del profilo; con un modello di un solo attributo (`"{name}"`) scrivere nella forma cambia l'attributo.
- **Correzione durante i test:** «+ Fratello» di una Coda creava un Servizio; ora il fratello ha lo stesso tipo quando il genitore può collegarsi a esso.

| Caso | Esito |
|---|---|
| 11.13 Script nuovo con nodi e relazioni tipizzati | OK |
| 11.14 palette dei tipi nello Stencil, doppio clic, ⌘Z | OK |
| 11.15 inspector di un nodo: attributi, nome ↔ testo, limiti, annullamento | OK |
| 11.16 cambio di tipo e «Non tipizzato» | OK |
| 11.17 linee tipizzate da sole, menu dei tipi ammessi, etichetta, linea senza tipo | OK |
| 11.18 + Figlio e + Fratello tipizzati | OK |
| 11.19 `.oc`: salvataggio, rilettura, riparazione | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 738 | 6 | 2 | 746 |
| webkit | 738 | 6 | 2 | 746 |

I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1 e 7.5.

## Profilo di dominio, fase 2: regole (2026-12-10)

**Modifiche**
- **Verifica delle regole** (`Profile.problems`): tutto il catalogo del linguaggio (§6) si controlla sul diagramma dello Script.
  - Sulle relazioni: quante per nodo, `no_self`, `unique`, `acyclic`, `same_family`, `same_attribute`, `compare`.
  - Sui nodi: `max_count`/`min_count`, attributo unico, righe di una lista, relazioni in entrata e in uscita, filtri `where` e `when`.
  - In più i controlli impliciti: parti senza tipo (avviso), tipi sconosciuti o astratti, attributi obbligatori vuoti, estremi non ammessi o liberi.
- **Segni:** le parti in difetto hanno il contorno rosso (errore) o arancione (avviso), solo a schermo: non nelle esportazioni né nel `.oc`.
- **Elenco Problemi** nell'inspector dello Script, con il conteggio; un clic entra in «Modifica parti» e seleziona le parti. L'inspector di una parte mostra i suoi problemi.
- **Mentre si disegna:** una linea non si aggancia a un nodo se ne nascerebbe un errore, e il motivo compare accanto al cursore (es. «Il profilo non ha relazioni da Database a Servizio»).
- **Correzione nel validatore:** i messaggi delle regole su più tipi di relazione (`edges:`) non accettavano `{from.x}` e `{to.x}`.

| Caso | Esito |
|---|---|
| 11.20 catalogo delle regole e controlli impliciti, con i messaggi | OK |
| 11.21 segni rosso/arancione, elenco con conteggio, niente segni in SVG e `.oc`, ⌘Z | OK |
| 11.22 clic su un problema, problemi nell'inspector della parte | OK |
| 11.23 linea rifiutata mentre si disegna, con il motivo; `max_per_source` | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 742 | 6 | 2 | 750 |
| webkit | 742 | 6 | 2 | 750 |

I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1 e 7.5.

## Profilo di dominio, fase 3: temi (2026-12-10)

**Modifiche**
- **Tema sulle parti:** il tema del profilo dà a nodi e relazioni sagoma, colori, tratto, testo e punte.
  - Vale l'ereditarietà tra temi (`extends`) e tra tipi.
  - Gli stili `when` cambiano con gli attributi e tornano indietro quando l'attributo cambia.
  - I colori possono essere ruoli dello stile del documento (`fill`, `stroke`, `text`, `series.N`).
- **Menu Tema** nell'inspector dello Script, se il profilo ha più temi: cambia l'aspetto senza toccare le regole (`layout.theme`).
- **Stile a mano:** una chiave di stile cambiata a mano resta dell'utente (`pown` nel file) finché non si preme **Stile del tema**, nella parte o nello Script.
- **Scomparti:** un nodo con `compartments` diventa una Computed shape con lo script interno `compartments`, con le righe prese dagli attributi e la misura calcolata dalle righe. `computed` nel tema passa gli attributi a una Computed shape.
- **Punte ER:** quattro punte nuove (`one`, `zeroOrOne`, `oneOrMany`, `zeroOrMany`), anche nel menu delle punte di ogni linea; in `.graffle` diventano la punta più vicina.
- **Segni dei problemi:** ora compaiono anche sulle parti disegnate da uno script.
- **Profilo di partenza:** usa colori chiari espliciti.
- **Profilo di prova:** `docs/profili/er.yaml`.
- **Caso aggiornato:** 3.3.arrows-1 ora si aspetta 15 punte nel menu invece di 11.

| Caso | Esito |
|---|---|
| 11.24 stile dal tema, `when`, palette, profilo senza temi | OK |
| 11.25 menu Tema, nessun problema nuovo, ⌘Z | OK |
| 11.26 stile a mano, `pown` nel file, «Stile del tema», ⌘Z | OK |
| 11.27 profilo ER: scomparti, misura, punte dalla cardinalità, segno rosso | OK |
| 11.28 punte ER disegnate e nel menu; errori dei temi con la riga | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 746 | 7 | 2 | 755 |
| webkit | 746 | 7 | 2 | 755 |

Il DIFETTO in più era 3.3.arrows-1, che contava 11 punte invece di 15. Dopo averlo aggiornato ho rieseguito la sezione (`31-inspector-linea`) nei due browser: 82 OK su 82. Restano quindi i 6 DIFETTO già noti: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1 e 7.5.

## Profilo di dominio, fase 4: layout (2026-12-10)

**Modifiche**
- **Ruoli delle relazioni nel motore dei layout:** nel gerarchico e nel radiale una relazione `cross-link` non fa livelli né albero (vale anche per «+ Figlio», «Comprimi» e simili) e va diritta da nodo a nodo dopo il layout. Una relazione `ignore` resta fuori dal layout. Nell'ortogonale e nelle corsie le relazioni `cross-link` si instradano come prima.
- **Porte del tema:** nel gerarchico e nel radiale diventano i magneti dei lati; un magnete cambiato a mano resta dell'utente. Nell'ortogonale fissano il lato da cui l'estremo esce o entra.
- **Giunzioni:** lo stile `join: true` unisce le relazioni verso lo stesso nodo in un punto con un pallino, per i raffinamenti AND del goal model. I punti finiscono nella cache del `.oc`; ruoli, lati e giunzioni non si salvano sulle linee.
- **Correzione della fase 2:** il verso di `when: leaf`/`root` era invertito rispetto alla specifica. Ora una foglia è un nodo senza relazioni `tree` in arrivo.
- **Profilo di prova:** `docs/profili/goal-model.yaml`.

| Caso | Esito |
|---|---|
| 11.29 `cross-link` fuori dai livelli e dall'albero, `ignore` fermo | OK |
| 11.30 porte come magneti nel gerarchico; magnete a mano | OK |
| 11.31 porte che fissano il lato nell'ortogonale | OK |
| 11.32 goal model: giunzione AND, OR senza, regole | OK |
| 11.33 `.oc`: niente dati derivati sulle linee, giunzioni in cache | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 752 | 6 | 2 | 760 |
| webkit | 752 | 6 | 2 | 760 |

I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1 e 7.5.

## Profilo di dominio, fase 5: contenimento e tempo (2026-12-10)

**Modifiche**
- **Contenimento** (ortogonale): un nodo di tipo `container` contiene i nodi il cui centro sta dentro la sua sagoma (`pparent`, salvato nel `.oc`). Il contenitore cresce attorno ai figli, sta dietro di loro, ha il nome in alto e li porta con sé quando lo si sposta; le linee entrano ed escono dal suo bordo.
- **Regole `per: container`:** `max_count`, `min_count` e `unique` contano a parte il livello più alto e ogni contenitore.
- **Disposizione dai dati:** `order_by` (ordine dei fratelli), `rank_by` (stesso livello del gerarchico), `lane_by` (corsia dal valore, creata se manca), `place` (posizione e lunghezza dalle date). Le mosse a mano tornano negli attributi: data, durata, fase.
- **Righello del tempo** sopra le corsie orizzontali (`timescale`), con `layout.timeOrigin` salvato e il righello rifatto a ogni layout.
- **Trascinamento nel gerarchico:** in uno Script si rifiuta un padre senza una relazione del profilo che formi l'albero, o che romperebbe una regola `error`; il riquadro diventa rosso col motivo. Se il tipo della linea non vale per la nuova coppia, prende quello ammesso.
- **Localizzazione:** «diventa figlio» e «diventa fratello» del trascinamento erano in italiano fisso; ora si traducono.
- **Profili di prova:** `docs/profili/statechart.yaml`, `docs/profili/gantt.yaml`.

| Caso | Esito |
|---|---|
| 11.34 statechart: contenimento con trascinamento, crescita, ordine, spostamento | OK |
| 11.35 regole `per: container` | OK |
| 11.36 Gantt: corsie, posizione e lunghezza dalle date, righello | OK |
| 11.37 Gantt: data, durata e fase dalle mosse a mano | OK |
| 11.38 `rank_by` e `order_by` | OK |
| 11.39 gerarchico: trascinamento rifiutato col motivo, poi ammesso | OK |
| 11.40 `.oc`: `pparent` salvato, dati derivati no | OK |
| 11.41 `.oc` del Gantt: origine del tempo salvata, righello rifatto | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 760 | 6 | 2 | 768 |
| webkit | 760 | 6 | 2 | 768 |

I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1 e 7.5.

## Correzioni varie, connessione multipart, goal model come grafo (2026-12-11)

**Modifiche**
- **Oggetti complessi:** in *Modifica parti*, un clic su uno spazio vuoto dentro la cornice, o sulla maniglia in alto a sinistra senza trascinare, torna all'oggetto intero e alle proprietà del layout.
- **Script:** con un profilo nuovo, o incollando parti da un altro Script, i tipi che il profilo non ammette si azzerano (nodi con un tipo che non c'è; linee con un tipo che non c'è o con estremi non ammessi).
- **Sequenza:** un messaggio disegnato tra due attivazioni nasce con la freccia piena.
- **Tabelle dell'inspector** (attributi lista, dati delle Computed shape): Tab passa alla cella successiva anche quando la cella appena scritta ridisegna la tabella.
- **Disegno libero:** ⇧ trascinando una forma collegata da una linea spezzata porta il segmento verso il primo vertice in orizzontale o in verticale (la posizione più vicina al puntatore).
- **Connessione multipart** (nuova): nodo centrale (pallino scuro, o pillola con l'etichetta) e rami che sono linee normali. *Collega (multipart)* sulle forme selezionate, *Aggiungi derivazione* nell'inspector, ⌥+trascinamento dal nodo centrale. Formato `.oc` 1.1, §18.
- **Profili:** base `graph` (nodi liberi, linee dritte) e relazioni `multipart: true` (§8.4 del linguaggio). Il goal model ora è un grafo: decomposizioni AND/OR multipart con l'etichetta, `realizes`, `impact` (++, +, -, --), `uses`. Il goal model gerarchico della fase 4 resta come file dei test 11.32–11.33.
- **Messaggio di validazione:** un parametro di layout dice il nome del layout una volta sola (`graph` è l'ortogonale).

| Caso | Esito |
|---|---|
| 3.15.17 sequenza: freccia sui messaggi tra attivazioni | OK |
| 3.16.10 ritorno all'oggetto con un clic vuoto o sulla maniglia | OK |
| 3.19.1 *Collega (multipart)*, un ⌘Z | OK |
| 3.19.2 etichetta, punta, origine | OK |
| 3.19.3 *Aggiungi derivazione* e ⌥+trascinamento | OK |
| 3.19.4 spostamento ed eliminazione del nodo centrale | OK |
| 3.19.5 `.oc`: salvataggio e riparazioni | OK |
| 4.13.22 ⇧: segmento ortogonale | OK |
| 11.42 Tab nelle tabelle dopo una modifica | OK |
| 11.43 tipi azzerati con un profilo nuovo o incollando | OK |
| 11.44 goal model come grafo | OK |
| 11.45 decomposizione multipart AND/OR | OK |
| 11.46 impatti, task senza goal, tipo tolto al nodo centrale | OK |
| 11.47 `.oc` del nodo centrale tipizzato | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 774 | 6 | 2 | 782 |
| webkit | 774 | 6 | 2 | 782 |

La suite aveva trovato 11.2 (il messaggio diceva «orthogonal, graph»); dopo la correzione la sezione 11 dà 47 OK su 47 per browser. I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1 e 7.5.

## Profilo di dominio, fasi 6 e 7: libreria dei profili e regole in Lua (2026-12-11)

**Modifiche**
- **Libreria dei profili:** i cinque profili inclusi (architettura a servizi, statechart, ER, Gantt, goal model; `js/profile-builtin.js` generato da `docs/profili/` con `scripts/build-profiles.mjs`) e quelli dell'utente, salvati nel browser o nell'app.
- **Stencil ▸ Profili di Script:** uno Script nuovo per ogni profilo, «Profilo personale» (profilo di partenza nell'editor), «Importa…», × per togliere un profilo dell'utente.
- **Inspector dello Script:** menu *Profilo* (un altro profilo della libreria, con conferma), avviso di versione più nuova con «Aggiorna», «Salva nella libreria», «Esporta…» e «Importa…» (file `.ocprofile`, il testo YAML).
- **Regole in Lua (`check:`):** una funzione `check(graph)` nel motore delle Computed shape, con gli stessi limiti; gira in sottofondo e i suoi problemi entrano nell'elenco; gli errori dicono la riga del profilo. Tolto l'avviso «check non ancora usato».
- **Avvisi brevi** in basso nella finestra (`App.toast`) per salvataggio e importazione.
- 11.3 aggiornato (check accettato senza avviso, riga di partenza); 1.3.1 e 1.3.2 prendono una forma di base, perché la prima sezione dello Stencil ora è quella dei profili.

| Caso | Esito |
|---|---|
| 11.48 Stencil: profili inclusi, Script da un profilo, «Profilo personale» | OK |
| 11.49 «Salva nella libreria», profilo con errori, × | OK |
| 11.50 versione più nuova e «Aggiorna», ⌘Z | OK |
| 11.51 menu *Profilo* con conferma | OK |
| 11.52 `.ocprofile`: esporta, importa, file non valido | OK |
| 11.53 regole in Lua: avvisi, errori, parti segnate, ricalcolo | OK |
| 11.54 regole in Lua sbagliate: riga, tempo, funzione mancante, niente `os` | OK |
| 11.55 profili inclusi aggiornati e validi | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 782 | 6 | 2 | 790 |
| webkit | 782 | 6 | 2 | 790 |

La suite aveva trovato 1.3.2 (trascinava la prima tessera, ora un profilo); corretto il test, la sezione 1.3 dà 4 OK su 4 per browser. I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1 e 7.5.

## Pannello Stili riorganizzato, fasi 1 e 2 (2026-12-11)

Riferimento: docs/ANALISI_PANNELLO_STILI.md §2 e il mockup «Turno 7 · pannello Stili» (schede 7a–7e).

**Modifiche**
- **Scheda dello stile** in cima: nome e «Stile predefinito» / «Stile di questo documento»; il menu elenca Predefinito, gli stili inclusi (Blueprint, Pastello, Monocromo) e i recenti, poi Rinomina…, Salva su file…, Carica da file…, Ripristina lo stile predefinito. Un clic altrove lo chiude.
- **Sezioni richiudibili** Colori, Font, Sagome preferite, con riepilogo da chiuse (pallini e «+N», nomi dei font, icone); lo stato si ricorda.
- **Colori:** interruttore «Colori diversi per riempimento, tratto e testo» con le schede Riempimento/Tratto/Testo; colore selezionato con nome, codice, cestino, «Usato da N oggetti» e Seleziona; il nome compare anche nei campioni dell'inspector. «+» apre «Nuovo colore»: colori standard, quadrato saturazione/luminosità, tinta, codice, «Selettore di sistema…».
- **Font:** elenco con «in uso», × al passaggio, «Aggiungi font» con ricerca tra i font installati e «già presente».
- **Sagome:** griglia con × e «+» dalla libreria; «Importa sagome…» resta disattivato (fase 3).
- **Riordino** di colori, font e sagome trascinandoli; l'inspector segue l'ordine (anche le sagome del selettore Forma).
- Ogni modifica è un passo di ⌘Z; aprire e chiudere sezioni e menu non lo è.
- I casi 5.1–5.13 sono stati riscritti sui comandi nuovi.

| Caso | Esito |
|---|---|
| 5.1–5.13 casi esistenti sul pannello nuovo | OK |
| 5.14 menu dello stile: inclusi, recenti, ⌘Z, clic altrove | OK |
| 5.15 colore selezionato: uso, Seleziona, nome e codice | OK |
| 5.16 Nuovo colore: standard, selettore, Aggiungi, Annulla | OK |
| 5.17 riordino di colori, font e sagome e ordine nell'inspector | OK |
| 5.18 sezioni richiudibili con riepilogo, ricordate | OK |
| 5.19 Aggiungi font: ricerca, «già presente», nome scritto, Esc | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 788 | 6 | 2 | 796 |
| webkit | 788 | 6 | 2 | 796 |

I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1, 7.5.

## Sagome personali semplici, fase 3 del pannello Stili (2026-12-11)

Riferimento: docs/ANALISI_PANNELLO_STILI.md §3 e §9; formato in docs/FORMATO_OGCLONE.md §19.

**Modifiche**
- **`js/shapelib.js`:** definizione delle sagome personali (una parte: sagoma inclusa, `Custom` o `Compound`; magneti propri), validazione, creazione da una forma e da un SVG, file `.ocshapes`, unione nel documento con id nuovi in caso di conflitto.
- **Pannello Stili ▸ Sagome:** «Salva come sagoma…» (una forma selezionata; con un nome esistente diventa Sostituisci e le forme collegate seguono), «Importa…» (`.ocshapes`, `.ocstyle` 2, `.oc`, SVG con avviso di ciò che si perde), «Esporta…» (`.ocshapes`), sagome personali in blu nella griglia e in «+»; × toglie dal documento solo le sagome non usate.
- **Inspector:** le sagome personali nel selettore Forma; sceglierne una dà contorno e collegamento (`o.sagoma`), una sagoma inclusa lo toglie; il titolo è il nome della sagoma. I magneti della sagoma valgono per le linee.
- **`.oc`:** `doc.shapes` e `o.sagoma`, formato 1.1; riparazioni in apertura per definizioni illeggibili e collegamenti orfani.
- **`.ocstyle` versione 2** con `customShapes`; anche gli stili recenti portano le loro sagome.
- 5.5 aggiornato (Importa… ora è attivo); tolte 16 voci di lingua del pannello vecchio non più usate.

**Verifica di compatibilità con la 1.0.0 rilasciata** (tag `v1.0.0`, Chromium, prova manuale): un file con una sagoma personale si apre con l'avviso di versione più recente e la forma è disegnata col suo contorno; salvando, `doc.shapes` e `sagoma` restano e la 1.1 li rilegge (anche i magneti della sagoma). La 1.0 toglie però `sagoma:<id>` dall'elenco delle sagome dello stile; si rimette con «+» (scritto nella §19).

| Caso | Esito |
|---|---|
| 5.20 Salva come sagoma, selettore Forma, collegamento, ⌘Z | OK |
| 5.21 stesso nome: Sostituisci, le forme collegate seguono | OK |
| 5.22 Importa SVG: Compound con buco, proporzioni, avvisi, niente script | OK |
| 5.23 `.ocshapes`: Esporta, Importa, più parti saltate, magneti | OK |
| 5.24 × e sagome usate o libere | OK |
| 5.25 `.oc` 1.1, rilettura e riparazioni | OK |
| 5.26 `.ocstyle` 2, id in conflitto, ⌘Z, versione 1 senza sagome | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 795 | 6 | 2 | 803 |
| webkit | 795 | 6 | 2 | 803 |

I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1, 7.5.

## Copia o riferimento, fase 4 del pannello Stili (2026-12-11)

Riferimento: docs/ANALISI_PANNELLO_STILI.md §6 (S1–S3) e §10.

**Modifiche**
- **Inserire una sagoma** dal pannello Stili: doppio clic (al centro del disegno visibile) o trascinamento sul disegno; vale anche per le sagome incluse.
- **Popup Copia | Riferimento** in alto dopo l'inserimento di una sagoma personale e dopo la scelta nel selettore Forma: l'ultima scelta è accesa e ricordata; cambiarla modifica le forme appena inserite nello stesso passo di ⌘Z; si chiude con un clic altrove o Esc.
- **Riferimento:** niente Editor punti; nell'inspector «Riferimento a «…»» e **Rendi copia**. **Copia:** forma normale senza collegamento. Sostituisci aggiorna solo i riferimenti.
- La forma da cui si salva una sagoma resta libera (prima diventava collegata); 5.20, 5.24 e 5.25 aggiornati.

| Caso | Esito |
|---|---|
| 5.27 doppio clic, popup, scelta ricordata, ⌘Z, clic altrove ed Esc | OK |
| 5.28 trascinamento dal pannello sul disegno | OK |
| 5.29 riferimento senza Editor punti, «Rendi copia» | OK |
| 5.30 Sostituisci: riferimenti sì, copie no | OK |
| 5.31 selettore Forma con la scelta ricordata e il popup | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 800 | 6 | 2 | 808 |
| webkit | 800 | 6 | 2 | 808 |

I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1, 7.5.

## Sagome a più parti, fase 5 del pannello Stili (2026-12-11)

Riferimento: docs/ANALISI_PANNELLO_STILI.md §3.3, §6 e §11; docs/FORMATO_OGCLONE.md §19.

**Modifiche**
- **Salva come sagoma** da un gruppo intero: una sagoma a più parti con contorno, colori e testo di ogni parte; linee, Computed shape e immagini restano fuori, con un avviso.
- **Copia:** un gruppo normale, modificabile. **Riferimento:** un gruppo chiuso (`group.sagoma`) che non si apre, non si ricolora e non si deforma dentro; l'inspector mostra la nota e «Rendi copia».
- **Sostituisci** rifà le parti dei riferimenti al loro posto; sagome semplici e a più parti non si sostituiscono a vicenda.
- `.oc` 1.1 con `group.sagoma` e riparazione dei riferimenti senza sagoma; `.ocshapes` e `.ocstyle` portano le sagome a più parti (5.23 aggiornato).
- **Prova con la 1.0.0** (a mano, build del tag `v1.0.0`): apre il file con l'avviso di versione più recente, disegna il gruppo e, salvando, conserva `group.sagoma`; riaperto qui, il gruppo è ancora un riferimento.

| Caso | Esito |
|---|---|
| 5.32 Salva come sagoma da un gruppo | OK |
| 5.33 riferimento a più parti: gruppo chiuso | OK |
| 5.34 copia a più parti; «Rendi copia» | OK |
| 5.35 Sostituisci con un gruppo; tipi non scambiabili | OK |
| 5.36 `.oc` 1.1, riparazione, `.ocshapes` | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 805 | 6 | 2 | 813 |
| webkit | 805 | 6 | 2 | 813 |

I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1, 7.5.

## Esportazioni delle sagome personali, fase 6 del pannello Stili (2026-12-11)

Riferimento: docs/ANALISI_PANNELLO_STILI.md §12; docs/FORMATO_OGCLONE.md §19.

**Modifiche**
- **Verifica:** SVG, PDF, EPS e PNG disegnano già correttamente copie e riferimenti (sono forme e gruppi normali), fori compresi.
- **`.graffle`:** i riferimenti diventano forme e gruppi normali; nuovo avviso nel resoconto dell'esportazione. Il limite già noto delle forme `Compound` (in `.graffle` resta il contorno principale) vale anche per le sagome.

| Caso | Esito |
|---|---|
| 5.37 SVG, PDF, EPS, `.graffle` con un riferimento a più parti e una sagoma semplice con il foro | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 806 | 6 | 2 | 814 |
| webkit | 806 | 6 | 2 | 814 |

I 6 DIFETTO sono gli stessi di prima: 3.11.17, 3.14.4, 3.16.7, 3.17.7, 6.1, 7.5.

## Eliminazione dei 6 difetti noti (2026-12-11)

I sei casi DIFETTO che la suite si portava dietro (tabella della sezione «Localizzazione») sono stati analizzati uno per uno. Cinque erano test rimasti indietro rispetto a modifiche volute dell'app; uno era una funzione mancante.

| Caso | Causa | Soluzione |
|---|---|---|
| 6.1 anteprima del `.oc` | dal 2026-12-07 l'anteprima è di 1024 px; il test e la specifica (§11) dicevano 512 | test e `FORMATO_OGCLONE.md` §11 portati a 1024 px |
| 7.5 Esporta ▸ .graffle | l'interfaccia mostra «Documento .graffle», il test cercava un vecchio nome | testo atteso aggiornato |
| 3.17.7 forma nel diagramma delle classi | il test disegnava fuori dalla cornice (una forma fuori resta libera, 3.16.8) | il test disegna dentro la cornice |
| 3.14.4 forma nuova nel layout ortogonale | stessa causa: forma a x 817, cornice fino a x 700 | la forma è dentro la cornice; il resto del caso passa invariato |
| 3.16.7 linea instradata nell'oggetto ortogonale | la cornice d'esempio è alta quanto i nodi, quindi basta un tratto orizzontale; il test voleva più di due punti | il test accetta un tratto ortogonale e poi sposta la forma per verificare la linea piegata ad angolo retto |
| 3.11.17 forma libera su un nodo | **funzione mancante**: una forma fuori dall'oggetto lasciata su un nodo restava sovrapposta | **nuova funzione**: mentre la si trascina compare «diventa figlio»; lasciata, entra nell'oggetto come ultima figlia del nodo, con la linea e il layout rifatto, in un solo passo di ⌘Z (gerarchico e radiale; in uno Script il nodo prende il tipo dal profilo) |

**Miglioramento** (richiesto insieme): mentre si disegna dentro un oggetto complesso, la cornice si evidenzia (tratto pieno di colore, fondo leggero) con la scritta «Disegna dentro la cornice per aggiungere a «…»». Una forma creata fuori resta libera, come prima, e un avviso lo dice. Verificato in 3.16.8.

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 812 | 0 | 2 | 814 |
| webkit | 812 | 0 | 2 | 814 |

Nessun DIFETTO. I 2 NON IMPL per browser sono casi dichiarati non ancora realizzati, non difetti.

## Refactoring C1 – Registro dei tipi (2026-12-11, branch `refactoring`)

Nuovo modulo `js/kinds.js` (docs/ANALISI_REFACTORING.md §7.1 e §10, diagrammi in `docs/refactoring/`). Ogni oggetto ha un **tipo** (uno, decide le sezioni dell'inspector) e dei **tratti** (più d'uno, tolgono capacità). I moduli li dichiarano all'avvio: `kinds.js` (linea, testo, forma, compound, bloccato, in un gruppo), `computed.js` (Computed shape), `shapelib.js` (sagome), `app.js` (multipart, UML, parti di Script, fino a C6).

Controlli migrati al registro: modifica del testo, Editor punti, operazioni con le forme, entrata nei gruppi, forma libera su un nodo, cosa l'inspector può modificare, Salva come sagoma, scelta delle sezioni dell'inspector, disegno e magneti delle Computed shape.

| Controllo sparso | Prima | Dopo |
|---|---|---|
| `shape === 'Computed'` | 18 in 8 file | 12 in 4 file (modulo Computed, formati, tema degli Script) |
| `refGroup(` | 8 in 5 file | 4 in 2 file (modulo sagome) |
| `canOperate(` | 2 in 2 file | 0 (capacità `operand`) |

Emerso dalla tabella delle capacità, comportamento invariato e da decidere: l'Editor punti è disponibile anche su Computed shape, classi UML e centri multipart.

| Caso | Chromium | WebKit |
|---|---|---|
| 12.1 tipi, tratti, capacità, gruppi | OK | OK |
| 12.2 oggetto bloccato | OK | OK |

**Suite completa** (prima dei casi 12.x), con i test delle sezioni 0–11 **non modificati**:

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 812 | 0 | 2 | 814 |
| webkit | 812 | 0 | 2 | 814 |

## Correzione: niente Editor punti su Computed shape, classi UML e centri multipart (2026-12-11, branch `refactoring`)

La tabella delle capacità di C1 ha mostrato che l'Editor punti si apriva anche su tre oggetti che non hanno punti propri. Provato a mano: il primo spostamento di un punto trasformava la sagoma in un tracciato libero e rovinava l'oggetto (la torta spariva lasciando un quadrilatero vuoto; la classe UML diventava un contorno storto sopra gli scomparti; il centro della multipart una macchia staccata dai rami). Correzione: `pointEdit: false` nei tratti `computed` (`js/computed.js`), `uml` e `hub` (`js/app.js`).

| Caso | Chromium | WebKit |
|---|---|---|
| 12.1 (aggiornato: `pointEdit` tolto ai tre tratti) | OK | OK |
| 12.3 niente Editor punti (pulsante e tasto F) sui tre oggetti, sagoma invariata; su una forma normale sì | OK | OK |

**Suite completa**, test delle sezioni 0–11 non modificati:

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 815 | 0 | 2 | 817 |
| webkit | 815 | 0 | 2 | 817 |

## Refactoring C2: registro dei comandi (2026-12-11, branch `refactoring`)

`js/commands.js`: ogni azione dell'interfaccia ha un id ed è eseguita con `Commands.run(id)`, che controlla `applies` ed `enabled`. Le voci di `MENUS` sono registrate così come sono (`Commands.adoptMenus`); passano dal registro scorciatoie, menu nativo, menu a comparsa, i 27 pulsanti `data-modern-action` e i 18 `data-cmd` dell'inspector, i pulsanti della barra a sinistra, la barra del layout e il pannello Comandi. I comandi di dominio li dichiarano i loro moduli (`computed-ui.js`, `profile-ui.js`; `app.js` fino a C6). Diagrammi: `docs/refactoring/C2-*`.

| Caso | Chromium | WebKit |
|---|---|---|
| 12.4 le voci dei menu sono comandi; `run` rifiuta sconosciuti e non abilitati | OK | OK |
| 12.5 ogni pulsante d'azione ha il suo comando; «Converti in disegno» e il pannello Comandi passano dal registro | OK | OK |

**Suite completa** (test delle sezioni 0–11 non modificati): un primo giro, a metà del lavoro, 1634 OK su 1634. Il giro finale sul codice completo: 1633 OK e un fallimento in Chromium, 6.5 (timeout di 30 s in attesa della finestra di scelta del file). Rieseguito da solo tre volte e con i file 00 e 60 insieme a 8 processi: sempre OK; in WebKit è passato. Lo considero un caso intermittente sotto carico, non legato a C2 (6.5 apre un file senza passare dai comandi).

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 816 (+1 intermittente, poi OK) | 0 | 2 | 819 |
| webkit | 817 | 0 | 2 | 819 |

## Refactoring C3: catalogo dei campi (2026-12-11, branch `refactoring`)

`js/fields.js`: un solo costruttore per ogni campo ripetuto. Il selettore di colore (prima in quattro punti di tre file), i campioni della tavolozza (prima in sei) e il cursore (prima in nove) sono ora scritti solo lì; numero, lunghezza, quadrante, menu e casella sono passati da `ui.js` al catalogo. Il modulo delle proprietà dichiarate e la tabella dei dati (`Fields.form`, `Fields.table`, prima `ComputedUI.propsForm`/`dataTable`) servono le Computed shape e gli attributi dei profili. Diagramma: `docs/refactoring/C3-catalogo-campi`.

| Caso | Chromium | WebKit |
|---|---|---|
| 12.6 un solo costruttore di selettore di colore, tavolozza e cursore; le API del catalogo; gli alias di ComputedUI; il markup del pozzetto | OK | OK |

**Suite completa**, test delle sezioni 0–11 non modificati:

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 818 | 0 | 2 | 820 |
| webkit | 818 | 0 | 2 | 820 |

## Refactoring C4: inspector descritto (2026-12-11, branch `refactoring`)

Ogni sezione dell'inspector è una descrizione nel registro `js/inspector.js` (titolo, campi, `update`, eventi propri); le quattro pagine classiche si costruiscono dal registro. Le disposizioni (quali sezioni, in che ordine, con quale intestazione) sono nel registro dei tipi (`Kinds.layout`): `INSPECTOR_LAYOUT` è sparito e `modern.js` (da 656 a 484 righe) non conosce più nessun tipo di oggetto. Le sezioni speciali stanno nei moduli che le portano: `computed-ui.js`, `profile-ui.js`, e `inspector-sections.js` per i domini ancora in `app.js` (fino a C6).

| Caso | Chromium | WebKit |
|---|---|---|
| 12.7 ogni sezione è descritta, ogni tipo ha disposizione e intestazione, niente markup speciale in `modern.js`/`ui.js`; torta → `computed`, gruppo → `group` | OK | OK |

**Suite completa**, test delle sezioni 0–11 non modificati:

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 819 | 0 | 2 | 821 |
| webkit | 819 | 0 | 2 | 821 |

## 2026-12-12 — Refactoring C5: interazione a gestori (branch `refactoring`)

- **Cosa cambia nel codice:** i trascinamenti sul disegno passano da un grande `switch` in `js/app.js` a 24 gestori in `js/interact/` (`view.js`, `create.js`, `edit.js`, `layout.js`), registrati in `js/interact/interact.js`. `onPointerMove` e `onPointerUp` passano solo il puntatore al gestore; `app.js` scende da 4011 a 3514 righe.
- **Tasti modificatori:** letti una volta da `Interact.intents(e)` e diventati intenzioni (`constrain` ⇧, `alternate` ⌥, `free` ⌘/Ctrl, `special` ⇧⌥, più `meta` per i punti che leggono ⌘ senza Ctrl), con la mappa di oggi. Ogni gestore dichiara i suggerimenti dei tasti (chiavi `hint.*`, italiano e inglese) per la barra dei Comandi di U1.
- **Nessun comportamento visibile cambiato.** Durante il lavoro due errori trovati dai test e corretti: i gestori caricati prima di `render.js` e uno strumento di `app.js` (`smartSnap`) non passato al gestore dello spostamento.
- **Caso nuovo:** 12.8 (gestori completi, suggerimenti tradotti, mappa delle intenzioni, niente `switch` né letture dirette dei tasti, ridimensionamento con ⇧ che mantiene le proporzioni): OK in Chromium e WebKit.
- **Suite completa:** 1640 OK, DIFETTO 0, NON IMPL 4 (820 OK per browser). Test delle sezioni 0–11 non modificati.

## 2026-12-12 — Refactoring C6, prima tappa: `app.js` diviso per dominio (branch `refactoring`)

- **Cosa cambia nel codice:** da `js/app.js` escono 11 moduli in `js/app/` (guide, punti e magneti, operazioni con le forme, copie su griglia, linee, multipart, testo, UML, oggetti complessi, Script, file), ciascuno con i suoi metodi dell'oggetto App, i suoi tipi (registro dei tipi), i suoi comandi e, per UML, multipart, oggetti complessi e Script, le sue sezioni dell'inspector (prima in `js/inspector-sections.js`, che ora tiene solo i gruppi). `app.js` scende da 3514 a 1446 righe.
- **Nessun comportamento cambiato; test non modificati.**
- **Suite completa** dopo la divisione dei metodi: 1640 OK, DIFETTO 0, NON IMPL 4 (820 OK per browser). Dopo lo spostamento delle sezioni dell'inspector: file 43, 45, 90, 91, 95 e 00 (238 casi) tutti OK; la suite completa si ripete alla fine di C6.

## 2026-12-12 — Refactoring C6, seconda tappa: una sola interfaccia, `ui.js` e `computed.js` divisi (branch `refactoring`)

- **Vecchio percorso tolto:** niente più `ModernUI.legacy` né `callLegacy`; le funzioni di `ui.js` con due rami tengono solo quello dell'interfaccia, e `modern.js` chiama direttamente `showLayers` e `refreshInspectorValues`.
- **File divisi:** `ui.js` 2319 → 1321 righe (inspector classico in `js/ui-inspector.js`, stencil in `js/ui-stencils.js`, collegati da `UI.kit` e da funzioni di inoltro con gli stessi nomi); `computed.js` 1615 → 1012 (preset Lua in `js/computed-presets.js`). Nessun file caricato supera 1500 righe.
- **Test:** nessun caso delle sezioni 0–11 modificato. Nei casi 12.6 e 12.7 (miei, sezione 12) ho aggiunto i due file nuovi all'elenco dei sorgenti controllati, perché i controlli restino validi. Caso nuovo 12.9 (niente percorso legacy, nessun file oltre 1500 righe, metodi dei domini nei loro moduli, `UI.kit` completo, pannello Livelli funzionante): OK in Chromium e WebKit.
- **Suite completa:** 1640 OK, DIFETTO 0, NON IMPL 4; con 12.9, sezione 12 18 su 18. Totale 821 OK per browser.
- **Non fatto, di proposito:** il passo di ⌘Z aperto dal registro dei comandi (motivi nell'analisi, fase C6).

## 2026-12-12 — Refactoring U1: barra dei Comandi (branch `refactoring`)

- **Cosa cambia per l'utente:** in alto al centro dell'area di disegno c'è una sola barra, per ogni selezione e per gli strumenti di disegno. Contiene i comandi della selezione (quelli in vista, poi «Altro ▾»), la sezione dell'oggetto complesso (la vecchia barra del layout) e cosa fanno ⇧, ⌥, ⌘ e ⇧⌥; durante un trascinamento il tasto premuto si accende. Dentro un gruppo o un oggetto complesso il primo comando è «Esci».
- **Tolti:** la barra contestuale spenta (`#object-contextbar`) e i suggerimenti dei tasti in fondo all'inspector (`#creation-help`).
- **Spazio sopra il foglio:** il foglio parte 72 pt più in basso (`.modern .stage` padding-top 108 px), così la barra a due righe non copre né il foglio né la didascalia dell'area. Il primo giro della suite l'aveva mostrato: in 3.5.14 la barra di una forma selezionata copriva la didascalia dell'area.
- **Codice:** nuovo `js/commandbar.js`; `Kinds.bar(layout, { shown, more })` dichiarato da ogni dominio; nuovo comando `sagoma.unlink`; `applies`/`enabled` e etichette tradotte per i comandi che non li avevano.
- **Test aggiornati (fase U):** 1.4.1b e 0.2.6 leggono i tasti in `#command-hints`; 2.2.14 verifica che la barra contestuale non esista più.
- **Casi nuovi 13.1–13.8** (`96-barra-comandi.spec.mjs`):

| Caso | chromium | webkit |
|---|---|---|
| 13.1 strumenti di disegno: solo i tasti; niente `#creation-help` | OK | OK |
| 13.2 forma, testo, linea: comandi in vista, coda in «Altro», tasti | OK | OK |
| 13.3 più forme: Raggruppa/Separa dalla barra; «Altro» ▸ Bordi sinistri | OK | OK |
| 13.4 Computed shape, centro multipart (+ Ramo), riferimento a sagoma (Rendi copia) | OK | OK |
| 13.5 oggetto complesso: comandi, barra del layout dentro, Modifica parti / Esci | OK | OK |
| 13.6 il tasto premuto si accende; ⇧⌥ solo «speciale» | OK | OK |
| 13.7 niente barra contestuale; la barra sparisce scrivendo e con le linee guida | OK | OK |
| 13.8 ogni tipo di selezione ha la sua barra; ogni comando è nel registro | OK | OK |

**Suite completa** (secondo giro, dopo lo spazio sopra il foglio):

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 829 | 0 | 2 | 831 |
| webkit | 829 | 0 | 2 | 831 |

## 2026-12-12 — Refactoring U2: strumenti statici (branch `refactoring`)

- **Barra a sinistra fissa:** solo Seleziona, Forma, Linea, Testo, Penna, Oggetto, Computed e i pannelli. Editor punti (ora interruttore della barra dei Comandi), Primo piano, Sfondo, Oggetti simili e connessi sono nella barra dei Comandi; le Linee guida nella barra in basso, accanto ai righelli.
- **Gruppo Linea:** il segno nell'angolo del pulsante, o il clic destro, apre Linea e Multipart; il pulsante mostra lo strumento scelto.
- **Strumento Multipart:** clic sull'origine, poi su ogni destinazione (un passo di ⌘Z ciascuna); clic sul vuoto o Esc per finire. «Collega (multipart)» resta come comando.
- **Test aggiornati (fase U):** 0.9.1–0.9.3, 2.9.x, 2.11.15, 2.12.1, 2.13, 3.1.x (30-inspector-forma), 3.16.1, 12.3. La suite completa ha trovato 3.16.1, che cercava l'Editor punti dopo Computed: aggiornato e rieseguito (22 su 22).
- **Casi nuovi 14.1–14.6** (`97-strumenti-statici.spec.mjs`):

| Caso | chromium | webkit |
|---|---|---|
| 14.1 barra a sinistra uguale con o senza selezione | OK | OK |
| 14.2 gruppo Linea: Linea e Multipart, il pulsante ricorda lo strumento | OK | OK |
| 14.3 strumento Multipart: origine, destinazioni, fine, ⌘Z per ramo | OK | OK |
| 14.4 Esc senza destinazioni; doppio clic tiene lo strumento | OK | OK |
| 14.5 «Collega (multipart)» dalla barra dei Comandi | OK | OK |
| 14.6 Linee guida in basso: clic, Esc, G | OK | OK |

**Suite completa:** 1668 OK e 2 DIFETTO (3.16.1, test rimasto indietro), poi 3.16.1 corretto: 42-oggetti-complessi 22 su 22.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 835 | 0 | 2 | 837 |
| webkit | 835 | 0 | 2 | 837 |

## 2026-12-12 — Refactoring U3: inspector con solo proprietà (branch `refactoring`)

- **Usciti dall'inspector** (sono comandi della barra da U1): Raggruppa, Separa, Collega (multipart), Esci dal gruppo, Unione/Intersezione/Sottrai, Ripristina forme originali, Modifica parti, Converti in disegno, Modifica script…, Modifica profilo…, Aggiorna, Salva nella libreria, Esporta, Importa, + Ramo, Inverti (UML), Stacca coda/punta, Rendi copia.
- **Restano le note** (perché un'operazione si può o no fare, riferimento a una sagoma, versione più nuova nella libreria, estremi agganciati) e i pulsanti legati a un campo, ai livelli e all'ereditarietà.
- **Condizioni passate ai comandi:** `computed.convert` ed `computed.editScript` disattivati su una Computed shape bloccata (Converti anche senza disegno); `script.saveToLibrary` solo con un profilo valido e con id; `script.importProfile` disattivato su uno Script bloccato.
- **Errore trovato durante i test:** la sezione Collegamenti della linea aggiornava ancora i pulsanti Stacca tolti (errore JavaScript a ogni linea selezionata): corretto prima del commit.
- **Test aggiornati (fase U):** 2.5.1–2.5.3, 2.8.2, 22, 24, 31, 33, 37, 42, 43, 45, 51, 80, 90, 91 (11.49, 11.50, 11.52), 12.5; nuovi aiuti `omni.barRun(id)` e `omni.barState(id)`.
- **Casi nuovi 15.1–15.4** (`98-inspector-proprieta.spec.mjs`):

| Caso | chromium | webkit |
|---|---|---|
| 15.1 nessun pulsante spostato nei sorgenti delle sezioni | OK | OK |
| 15.2 forme, forma combinata, linea: note nell'inspector, comandi nella barra | OK | OK |
| 15.3 Computed shape, Script, multipart: condizioni nei comandi | OK | OK |
| 15.4 riferimento a una sagoma: nota senza pulsante, Rendi copia dalla barra | OK | OK |

**Suite completa:**

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 839 | 0 | 2 | 841 |
| webkit | 839 | 0 | 2 | 841 |

## 2026-12-12 — Refactoring U4: grammatica dei modificatori (branch `refactoring`)

- **⌘ ignora le regole** (Ctrl negli altri sistemi): niente griglia, guide, magnete, «diventa figlio». L'estremo di una linea libero sul bordo, mentre si disegna o si sposta, ora si ottiene con ⌘ (prima ⌥). ⇧⌥ (o ⇧⌘): retta fino al bordo incrociato. ⌥ resta la variante (duplica, dal centro, fratello, nuovo ramo, angolo ↔ curva).
- **Una sola intenzione per ⌘:** tolta `meta`; sul Mac Ctrl resta al menu contestuale (prima toglieva l'aggancio ma non le guide).
- **Suggerimenti nuovi** nella barra e righe della grammatica nel manuale (Scorciatoie), ricostruito.
- **Difetto trovato dalla suite e corretto:** il popup Copia | Riferimento delle sagome personali compariva sopra la barra dei Comandi (in alto da U1) e ne copriva i pulsanti; ora si apre sotto la barra.
- **Test intermittente corretto:** 2.13.1 (26-selezione-estesa) cercava «Oggetti simili» prima che la barra si aggiornasse e falliva a volte in WebKit; ora usa `omni.barRun`. Ripetuto 5 volte nei due browser: 40 su 40.
- **Test aggiornati (fase U):** 4.13.4, 4.13.5, 4.13.18 (⌥ → ⌘), 12.8 (intenzioni).
- **Casi nuovi 16.1–16.4** (`99-modificatori.spec.mjs`):

| Caso | chromium | webkit |
|---|---|---|
| 16.1 ⌘ su un nodo del layout: niente «diventa figlio» | OK | OK |
| 16.2 forma libera con ⌘ su un nodo: resta libera | OK | OK |
| 16.3 ⌘-clic sulla selezione; Ctrl sul Mac non ignora | OK | OK |
| 16.4 suggerimenti della nuova grammatica | OK | OK |

**Suite completa:** primo giro 1683 OK e 3 DIFETTO (15.4 ×2 per il popup che copriva la barra, 2.13.1 WebKit intermittente), corretti; secondo giro:

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 843 | 0 | 2 | 845 |
| webkit | 843 | 0 | 2 | 845 |

## 2026-12-12 — Correzioni dopo il refactoring (branch `refactoring`)

**Barra dei Comandi**
- I comandi dichiarano, quando si registrano, icona, ordine e importanza (`Commands.decorate`): i più importanti sono pulsanti, gli altri vanno in «Altro». Icone per Editor punti, Primo piano, Sfondo, Elimina, Modifica parti/script, Inverti verso…
- **Elimina** nella barra per forme, linee, gruppi e oggetti.
- I suggerimenti dei tasti compaiono solo durante il trascinamento; fuori dai layout ⌘ dice «ignora aggancio e guide» (niente «diventa figlio»).
- Con i righelli la barra sta sotto il righello.

**Inspector**
- Giunzioni: funzionavano già (si vedono con tratti spessi); ora c'è un test.
- Forme combinate: Testo, Ombra, Magneti, Link e azioni, Dati, Note come le altre forme.
- Parametri del layout (direzione, spazi, corsie…) in una sezione dell'inspector; la barra tiene le operazioni.
- «Inverti verso» è solo nella barra dei Comandi.

**Barra in basso:** «+» aggiunge un'area; doppio clic su un'area la rinomina (Invio conferma, Esc annulla).

**Multipart:** il nodo centrale non si ridimensiona; i rami restano attaccati al centro, si sposta solo l'altro estremo.

**Incolla stile:** una barra di scelta (riempimento, tratto, ombra, testo, sagoma, frecce, dimensioni) come per la copia su griglia; la scelta è ricordata e cambiarla non aggiunge passi di ⌘Z.

**Diagrammi**
- Ortogonale: Nodo A, Nodo B. UML: Classe A e Classe B con `-id : Integer` e `+ operation() : void`, collegate da un'associazione.
- Sequenza: messaggi con freccia aperta. Sequenza e attività: l'estremo di un messaggio si stacca e si riaggancia a un'altra attivazione.
- Profili: nuova chiave `sample` (PROFILO_LINGUAGGIO §2.1); statechart, ER, Gantt e goal model partono senza problemi.
- Cambiare tipo a un nodo prende sagoma e misura del nuovo tipo (attorno al centro).
- «Inverti verso» nella barra delle relazioni di un metamodello: le regole si ricontrollano.
- Gantt orizzontale, traguardo senza testo, barre che si allungano solo lungo il tempo.
- Goal model: + Sottogoal, + Task, + Softgoal, + Risorsa dal nodo selezionato (dalle relazioni del profilo).

**Metamodello e Computed**
- Oggetto ▸ Script diventa **Metamodello**. La barra dei Comandi mostra il menu dei metamodelli (con «Metamodello vuoto»), «Importa…», «Togli dalla libreria» e «Apri gli stencil» (ricordato); il suggerimento dice dove cliccare.
- Gli stencil non hanno più la sezione «Profili di Script»; mostrano i tipi di nodo del metamodello su cui si lavora.
- Computed: la barra sceglie lo script da inserire (vuoto, preset, personale), ricordato; l'editor si apre solo per gli script vuoti o personali.
- Torta: incollare da foglio di calcolo o CSV funziona già (test 17.15). L'importazione CSV con scelta delle colonne è un TODO (ANALISI_COMPUTED_SHAPE §11).

**Test aggiornati (fase di correzione):** vedi PIANO §17. **Casi nuovi 17.1–17.15** (`A0-dopo-refactoring.spec.mjs`): tutti OK in chromium e webkit.

**Suite completa:**
- primo giro: 1708 OK, 10 DIFETTO, tutti test che usavano la vecchia sezione degli stencil o la voce «Script»: aggiornati;
- secondo giro: 1717 OK, 1 DIFETTO, cioè 10.13 in WebKit, «Page crashed» durante il caricamento della pagina, un guasto del browser. Rieseguito 3 volte da solo: sempre OK.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 859 | 0 | 2 | 861 |
| webkit | 859 | 0 | 2 | 861 |

## 2026-12-15 — Selezione per parole nel testo e linee curve ortogonali (branch `refactoring`)

**Testo: ⇧⌥← / ⇧⌥→.** Mentre si scriveva, ⌥←/⌥→ con il cursore tra due caratteri regolavano la crenatura di quella coppia (⇧ a passi di 50): per questo ⇧⌥→ non selezionava la parola e sembrava aggiungere spazi. La crenatura passa a **⌃⌥← / ⌃⌥→** (⇧ per i passi grandi); ⌥ e ⇧⌥ restano al sistema: salto e selezione per parole come in ogni campo di testo del Mac. Aggiornati il suggerimento nel riquadro Tipografia (it/en) e il caso 3.9.6.

**Linee curve ortogonali al contorno.** Prima la maniglia di un'estremità curva seguiva l'asse dominante fra le due forme (o puntava al punto vicino), così la punta poteva arrivare obliqua. Ora, per una linea Curva (e per una Bézier senza maniglia propria su quell'estremità), la maniglia di partenza e quella d'arrivo su una forma seguono la **normale uscente del contorno** nel punto d'aggancio (`Model.outlineNormal`): vale per qualunque sagoma (anche ruotata o riflessa), su qualunque lato, con aggancio libero, su magnete o su porta. La lunghezza resta metà della distanza (due punti) o un terzo (più punti). Le linee rette, ortogonali e le estremità su un'altra linea non cambiano.

**Casi nuovi 18.1–18.4** (`B0-correzioni-testo-curve.spec.mjs`): tutti OK in chromium e webkit.

**Suite completa:** 1736 OK, 2 DIFETTO (18.4: il test trascinava la forma prima che fosse disegnata; corretto con `App.changed()`, poi la sezione 18 rieseguita: 20/20 OK).

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 869 | 0 | 2 | 871 |
| webkit | 869 | 0 | 2 | 871 |

## 2026-12-15 — Strumento Modello, scelta di Computed con anteprime, sfondo per pagina, unità tradotte (branch `refactoring`)

**Barra degli strumenti.** Linea e Multipart tornano due pulsanti separati (niente più gruppo con il segno nell'angolo o il clic destro). Sotto Oggetto c'è il nuovo pulsante **Modello**; Oggetto non ha più la voce Metamodello. Ordine: Selezione, Forma, Linea, Multipart, Testo, Penna, Oggetto, Modello, Computed.

**Modello e Computed: elenco con anteprime.** Il clic sul pulsante attiva lo strumento con l'ultima scelta e apre accanto un elenco a due colonne con un'anteprima di ogni scelta. Per Modello l'anteprima è il diagramma di partenza del profilo (`sample`), costruito e disposto in un documento di appoggio (`App.diagramPreview`): il documento aperto non cambia (⌘Z, stato modificato e titolo restano com'erano). Per Computed l'anteprima è il disegno dello script con i suoi valori di esempio. **Vuoto** è l'ultima voce e non ha anteprima. Le anteprime si fanno una volta per lingua e profilo, una alla volta. La barra dei Comandi ripete la scelta; per i metamodelli tiene anche Importa…, Togli dalla libreria e Apri gli stencil.

**Stella.** «Script personale» (lo script di partenza che disegna una stella) si chiama **Stella / Star**, negli stencil e nell'elenco di Computed. Come le altre forme, disegna subito: non apre più l'editor, che si apre da «Modifica script…» nella barra dei Comandi. Solo «Vuoto» apre l'editor, perché non disegna ancora nulla.

**Immagine di sfondo.** In un'area fissa di più pagine, il riquadro Immagine di sfondo ha «Più pagine»: **Unica su tutta l'area** (come prima) o **Ripetuta in ogni pagina**. È salvata in `background.repeat` (FORMATO_OGCLONE §2) e vale anche nell'esportazione. Cambiando immagine, la scelta resta.

**Unità di misura.** I nomi delle unità (Punti/Points, Pollici/Inches, …) vengono dalle tabelle delle lingue, nell'inspector dell'area e nel menu.

**Test aggiornati:** vedi PIANO §19. **Casi nuovi 19.1–19.5** (`B1-modello-computed-sfondo.spec.mjs`): tutti OK in chromium e webkit.

**Suite completa:** 1744 OK, 4 DIFETTO: 0.9.1 e 3.16.1 in entrambi i browser, che si aspettavano la barra di prima (Metamodello dentro Oggetto, Computed subito dopo Oggetto). Aggiornati e rieseguiti: OK.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 874 | 0 | 2 | 876 |
| webkit | 874 | 0 | 2 | 876 |

## 2026-12-15 — Uno Script tiene il suo profilo; analisi della barra dei Comandi (branch `refactoring`)

**Niente cambio di profilo dopo l'inserimento.** Uno Script già nel disegno non può più passare a un altro profilo. Ho tolto il menu «Profilo» nell'inspector dello Script e il comando «Importa…» dello Script, che sostituiva il profilo con un file `.ocprofile`. «Importa…» resta nella barra dello strumento Modello e mette il profilo solo nella libreria. Restano «Aggiorna», per una versione più nuova dello stesso profilo, e «Modifica profilo…», per chi vuole cambiare il testo a suo rischio.

**Analisi.** docs/ANALISI_BARRA_COMANDI.md spiega come si costruisce la barra dei Comandi. Sopra stanno i comandi del tipo di selezione; sotto, le operazioni del tipo di layout. I «+ Task / + Sottogoal» vengono dalle relazioni del profilo. «Esci (Esc)» esce da «Modifica parti». L'analisi propone tre riorganizzazioni, ancora da decidere.

**Test aggiornati:** 11.51, 11.52, 15.x (PIANO §20).

**Suite completa:** tutto OK al primo giro.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 874 | 0 | 2 | 876 |
| webkit | 874 | 0 | 2 | 876 |

## 2026-12-15 — Niente pulsante «Esci (Esc)» nella barra dei Comandi (branch `refactoring`)

Il pulsante «Esci (Esc)» non è più nella barra: né in testa ai comandi quando si è in «Modifica parti», né fra i comandi delle parti di uno Script, del suo centro multipart e delle sue relazioni. Al suo posto, la riga dei tasti mostra **Esc — torna all'oggetto intero** finché si è dentro l'oggetto. Esc, o un clic fuori dall'oggetto, esce come prima. Il comando resta nei menu e nel pannello Comandi (ANALISI_BARRA_COMANDI, opzione C).

**Test aggiornati:** 13.5 (PIANO §21). **Suite completa:** tutto OK al primo giro.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 874 | 0 | 2 | 876 |
| webkit | 874 | 0 | 2 | 876 |

## 2026-12-15 — «+ Tipo» del profilo nella riga del diagramma (opzione A) e un pulsante per tipo (branch `refactoring`)

**Opzione A** (ANALISI_BARRA_COMANDI §4.1). In uno Script i «+ Tipo» del profilo stanno nella riga del diagramma, al posto di + Nodo, + Figlio e + Fratello generici. La riga di sopra tiene solo i comandi sulla selezione.
- Con un nodo scelto la riga mostra cosa può crescere da quel nodo (es. Goal: «+ Sottogoal, + Task, + Softgoal, + Risorsa», poi Compatta).
- Con lo Script intero mostra un «+ Tipo» per ciascun tipo concreto (es. servizi: «+ Servizio, + Database, + Coda»). Il nodo nasce a destra del diagramma, senza collegamenti, e si annulla con un passo di ⌘Z.
- I diagrammi che non sono Script non cambiano.

**Un pulsante per tipo.** Nell'architettura a servizi la Coda mostrava due «+ Servizio»: uno per la relazione `calls`, entrante, e uno per `consumes`, uscente. Ora c'è un pulsante per tipo, nell'ordine delle relazioni del profilo. Se il tipo può stare all'altro capo in entrambi i versi vince quello uscente, così il nuovo nodo va sotto.

**Test nuovi:** 22.1–22.4 (`B2-barra-tipi-profilo`); aggiornato 17.12 (PIANO §22). **Suite completa:** tutto OK al primo giro.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 878 | 0 | 2 | 880 |
| webkit | 878 | 0 | 2 | 880 |

## 2026-12-15 — Barra dei Comandi a tessere, larghezza fissa, «Altro» come seconda fila; Penna → Polilinea (branch `refactoring`)

**Barra dei Comandi** (ANALISI_BARRA_COMANDI §6):
- Ogni comando è una tessera come quelle della barra degli strumenti: icona grande sopra, nome corto sotto, nome intero nel suggerimento. Ci sono icone nuove per tutti i comandi che non l'avevano.
- La barra ha larghezza fissa (640 px). Mostra tante tessere quante ne entrano, prima le importanti: «Altro» compare solo se i comandi non stanno in una riga, e contiene meno comandi.
- «Altro» apre una seconda fila di tessere nello stesso stile, al posto del menu a tendina.
- Nella riga del diagramma, i «+ Tipo» degli Script e le operazioni del layout sono tessere anche loro.
- Il suggerimento Esc dentro «Modifica parti» non c'è più.

**Polilinea.** Lo strumento Penna disegna una polilinea: un clic per vertice; un clic sul primo punto la chiude, Invio o doppio clic la lasciano aperta. Si chiama ora Polilinea / Polyline e ha un'icona a vertici. Il comportamento non cambia.

**Test nuovi:** 23.1–23.3 (`B3-barra-tessere-polilinea`). **Aggiornati:** 0.9.1, 2.9.1, 3.15.14, 3.16.1, 3.17.1, 10.32, 13.2–13.5, 17.12, 22.1–22.3 (PIANO §23).

**Suite completa:** al primo giro 28 difetti, tutti test che si aspettavano la barra di prima (nomi lunghi, «＋» nel testo, menu «Altro», suggerimento Esc). Dopo averli aggiornati, nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 881 | 0 | 2 | 883 |
| webkit | 881 | 0 | 2 | 883 |

## 2026-12-15 — Polilinea: doppio clic, suggerimenti, polilinea aperta come linea, posto e icone (branch `refactoring`)

- **Doppio clic.** Non lasciava aperta la polilinea, perché il browser non mandava l'evento: fra i due clic l'anteprima sotto il puntatore veniva ridisegnata. Ora lo riconosce il clic stesso: un secondo clic rapido (meno di 450 ms) e vicino (meno di 6 px) all'ultimo chiude la polilinea aperta. Il doppio clic che la chiude non apre più il testo dell'oggetto appena creato.
- **Aperta = linea.** La polilinea aperta (Invio o doppio clic) diventa una linea con i vertici come punti, tratti dritti e lo stile delle linee. Prima era una forma senza riempimento. Chiusa (clic sul primo vertice) resta una forma piena.
- **Suggerimenti.** Appena si sceglie lo strumento, la barra dei Comandi spiega passo per passo:
  - prima: «Clic primo vertice»;
  - dopo il primo vertice: «Clic un altro vertice», «Esc annulla»;
  - da due vertici: «↩ o doppio clic: la lascia aperta»;
  - da tre vertici: «Clic sul primo vertice (blu): la chiude».
- **Posto e icone.** Polilinea sta subito sotto Linea, prima di Multipart; i numeri da tastiera non cambiano. Linea ha una nuova icona: una retta con la freccia.

**Test nuovi:** 23.4–23.6. **Aggiornati:** 1.4.3, 0.9.1, 3.16.1, 10.x, 14.1 (ordine della barra) (PIANO §24). **Suite completa:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 884 | 0 | 2 | 886 |
| webkit | 884 | 0 | 2 | 886 |

## 2026-12-15 — Testo v2, fase 1: tipo di testo nel riquadro Testo e nel formato (branch `refactoring`)

Decisioni in ANALISI_TESTO_V2 (§2–3); questa è la fase 1 (§4).

- **Modello.** Ogni testo ha `textMode`: `simple` (assente), `markdown` o `latex`, anche le etichette delle linee.
  - `App.textModeOf(o)` dà il tipo con cui il testo va disegnato.
  - `App.textModeFixed(o)` riconosce i testi generati (parti di uno Script, classi UML, forme Computed), che restano sempre semplici.
- **Riquadro Testo.** In testa c'è il segmento **Semplice · Markdown · LaTeX**. Sotto restano le voci del tipo scelto:
  - LaTeX nasconde font, B/I/U, distorsione, interlinea e a capo;
  - Markdown nasconde B/I/U, distorsione e il riquadro Tipografia.
  - Per i testi generati il segmento non compare. Per un'etichetta lungo il percorso Markdown e LaTeX sono disattivati.
  - Si annulla con ⌘Z.
- **Formato 1.2** (FORMATO_OGCLONE §15).
  - Un testo Markdown o LaTeX, o Adatta alla forma, rende il file 1.2. La versione è 1.2 e non 2.0 perché Segmento 1.x apra ancora il file mostrando il sorgente.
  - `simple` non si scrive; un tipo sconosciuto diventa semplice all'apertura, con il resoconto.
- **Ancora da fare.** Markdown e LaTeX si disegnano ancora come testo semplice, cioè si vede il sorgente: arrivano nelle fasi 2 e 3.

**Test nuovi:** 25.1–25.4 (`B4-testo-modi`), 6.11 (PIANO §25). **Suite completa:** nessun difetto. Dopo la suite ho tolto `textMode: "simple"` dal file scritto e riverificato la sezione 6 (22 su 22).

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 889 | 0 | 2 | 891 |
| webkit | 889 | 0 | 2 | 891 |

## 2026-12-15 — Testo v2, fase 2: LaTeX con MathJax (branch `refactoring`)

- **Motore.** MathJax 3.2.2 (`tex-svg-full`, Apache-2.0) è in `js/vendor/mathjax` e si carica al primo testo LaTeX (`js/math.js`, circa 0,3 s in locale). Ogni formula si converte una volta sola e resta in cache. Le formule escono come tracciati, senza font.
- **Disegno.** La formula sta nella forma rispettando allineamento, margini, dimensione, colore, ombra del testo e «Ritaglia». Funziona anche nell'etichetta di una linea.
  - Prima che il motore sia caricato si vede il sorgente; poi la formula si ridisegna da sola.
  - Se la formula ha un errore, il sorgente appare in rosso e il riquadro Testo mostra il messaggio.
- **Modifica.** Il sorgente si scrive in monospazio, con sotto un'anteprima che segue la scrittura. Un testo libero prende la misura della formula.
- **Esportazioni.** SVG, PDF, EPS, PNG e l'anteprima del file aspettano il motore e contengono i tracciati. Il PDF è stato controllato a vista: formula nella forma e nell'etichetta, nel colore del testo.
- **Difetto trovato e corretto durante il giro.** Una virgoletta in più nell'etichetta di linea rendeva malformato l'SVG esportato con le etichette semplici. Se ne sono accorti i test di importazione (8.4.1, 8.5.1, 8.6.1), perché senza un SVG valido l'anteprima non si disegnava. Il caso 26.9 lo controlla direttamente.

**Test nuovi:** 26.1–26.9 (`B5-latex`, PIANO §26).
**Suite completa:** primo giro con 6 difetti, cioè i tre test di importazione nei due browser. Dopo la correzione:

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 898 | 0 | 2 | 900 |
| webkit | 898 | 0 | 2 | 900 |

## 2026-12-15 — Testo v2, fase 3: Markdown (branch `refactoring`)

- **Lettura.** `js/markdown.js` riconosce:
  - titoli `#`–`###`, elenchi puntati e numerati (rientro di 2 spazi per livello), paragrafi separati da una riga vuota;
  - grassetto, corsivo, `++sottolineato++`, codice, formule `$…$` e `$$…$$`, e `\` per tenere un segno.
  - Ogni a capo resta un a capo.
- **Disegno.** Il testo è impaginato riga per riga e disegnato come testo SVG più i tracciati delle formule, quindi lo schermo e le esportazioni coincidono. Valgono margini, allineamento, a capo, posizione verticale, ritaglio e ombra.
  - Titoli più grandi in grassetto, codice in Menlo con un fondo leggero (Courier nel PDF).
  - Un testo libero prende la misura del testo impaginato; nelle etichette di linea le righe sono centrate.
  - Una formula sbagliata appare come sorgente in rosso. MathJax si carica solo se il testo contiene una formula.
- **Verifica a vista** sullo schermo e nel PDF, convertito in immagine: titolo, grassetto, corsivo, sottolineato, codice, elenchi e formule sono giusti.
- **Non ancora fatto:** la scrittura WYSIWYG arriva con la fase 4; per ora si modifica il sorgente nel solito editor.

**Test nuovi:** 27.1–27.9 (`B6-markdown`, PIANO §27). **Suite completa:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 907 | 0 | 2 | 909 |
| webkit | 907 | 0 | 2 | 909 |

## 2026-12-15 — Testo v2, fase 4: editor WYSIWYG del Markdown (branch `refactoring`)

- **Editor.** `js/md-editor.js` mostra il Markdown formattato, un blocco per riga: titoli, elenchi (anche rientrati), elenchi numerati, grassetto, corsivo, sottolineato, barrato, codice e formule. Alla conferma ricostruisce il sorgente; se il testo non è cambiato, torna identico.
- **Scorciatoie.** ⌘B grassetto, ⌘I corsivo, ⌘U sottolineato, ⌘E codice, ⌘⇧X barrato. Il barrato (`~~x~~`) è nuovo nel Markdown: si disegna anche nel PDF.
- **Trasformazioni mentre si scrive.**
  - A inizio riga: `# `, `- `, `1. `.
  - Dentro la riga: `**x**`, `*x*`, `++x++`, `~~x~~`, `` `x` ``, `$x$`, `$$x$$`.
  - Invio continua l'elenco; Invio su una voce vuota la rende paragrafo; Tab e ⇧Tab cambiano il rientro; Backspace all'inizio di un titolo o di una voce la rende paragrafo.
- **Formule.** Si scrive `$…$` e alla chiusura diventa formula; un clic la riapre come sorgente.
- **Segni come lettere.** I segni scritti come lettere (`2*3`, `a_b`) si salvano protetti con `\`; incollare inserisce solo testo.
- **Test corretti al primo giro.** Due attese dei test erano sbagliate, non il codice:
  - dopo ⌘B il testo scritto in coda resta in grassetto, come in ogni editor;
  - Invio su una voce vuota la trasforma nel paragrafo in cui si continua a scrivere.

**Test nuovi:** 28.1–28.8 (`B7-markdown-editor`), 27.10 (barrato) (PIANO §27–28). **Suite completa:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 916 | 0 | 2 | 918 |
| webkit | 916 | 0 | 2 | 918 |

## 2026-12-15 — Correzione: formule rovinate dall'editor Markdown (branch `refactoring`)

**Segnalazione.** La formula `\int_{-\infty}^{+\infty} e^{-x^2} \, dx = \sqrt{\pi}` in LaTeX si vedeva con il trattino basso e i limiti accanto, mentre in Markdown (`$$…$$`) era giusta.

**Causa.** Il testo salvato conteneva `\int\_{-\infty}`, cioè un `\` davanti al `_`. Lo aggiungeva l'editor Markdown alla conferma, quando una formula era ancora testo nell'editor e non formula disegnata. Succede in tre casi: la formula riaperta con un clic, la formula incollata, il motore delle formule non ancora caricato all'apertura. In quel caso l'editor proteggeva `_` e `*` come se fossero testo normale. Se poi il testo passava a LaTeX, `\_` veniva disegnato come trattino basso.

**Correzione.** Dentro `$…$` e `$$…$$`, riconosciuti con le stesse regole del lettore, l'editor non protegge più niente. Il motore LaTeX non aveva difetti: con il sorgente giusto le due modalità danno la stessa formula.

**Test nuovo:** 28.9 (PIANO §28). **Suite completa:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 917 | 0 | 2 | 919 |
| webkit | 917 | 0 | 2 | 919 |

## 2026-12-15 — Testo v2, fase 5: Adatta alla forma (branch `refactoring`)

- **La voce.** «Adatta alla forma» è la quarta scelta di «Testo» nella Posizione del testo (`textFit: "size"`).
- **La misura.** Il testo prende la misura di serie più grande con cui sta nei margini: 6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 42, 48, 60, 72, 96, 120, 144.
  - Va a capo senza spezzare le parole. Senza «A capo» tiene una riga per ogni a capo del testo.
  - Se non ci sta nemmeno a 6, resta a 6.
- **Quando si calcola.** La misura si calcola quando il testo si disegna, con una cache, quindi segue la forma quando la ridimensioni. La misura propria del testo resta nel file.
- **Dove vale.** Per il testo semplice, il Markdown e il LaTeX; non con la distorsione.
- **Nel riquadro e nell'uso.** Il campo dimensione è bloccato e mostra la misura scelta. La modifica avviene alla stessa misura, e le esportazioni usano la misura scelta.
- **Verifica a vista** di cinque forme: testo semplice a capo, parola breve, Markdown con titolo, frazione LaTeX, frase lunga in una forma bassa.

**Test nuovi:** 29.1–29.5 (`B8-adatta-alla-forma`, PIANO §29). **Suite completa:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 922 | 0 | 2 | 924 |
| webkit | 922 | 0 | 2 | 924 |

## 2026-12-15 — Testo v2, fase 6: etichette delle linee con Markdown e LaTeX (branch `refactoring`)

- **Lungo il percorso.** Vale solo per il testo semplice, in entrambi i versi.
  - Con un'etichetta Markdown o LaTeX la voce è spenta, e un suggerimento ne spiega il motivo.
  - Se un file chiede «lungo il percorso» per un testo non semplice, l'etichetta si disegna come semplice e le voci del percorso restano nascoste.
- **Modi dell'etichetta.** Verificati sia a vista sia con i test:
  - fissata: la formula ruota con la linea inclinata;
  - con richiamo: il Markdown, con grassetto e formula, sta al suo posto con la riga di richiamo.
- **Modifica e selezione.** Ogni etichetta si modifica con l'editor del suo tipo: formattato per il Markdown, sorgente più anteprima per il LaTeX. Il riquadro dell'etichetta, con cui la si seleziona e la si trascina, ha la misura della formula.
- **Test corretto al primo giro.** Il caso 30.5 confrontava misure in unità diverse: `getBBox` dà le unità interne della formula, prima della scala.

**Test nuovi:** 30.1–30.5 (`B9-etichette-testo`, PIANO §30). **Suite completa:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 927 | 0 | 2 | 929 |
| webkit | 927 | 0 | 2 | 929 |

## 2026-12-15 — Testo: comportamento, tipi Semplice · Ricco · Formula, sorgente del Ricco, etichetta nella barra (branch `refactoring`)

- **«Ritaglia alla forma».** Sullo schermo tagliava al riquadro della forma, e con un rettangolo sembrava uguale a «Fuori dalla forma». Ora taglia al contorno, come le esportazioni.
- **«Comportamento».** È il nuovo nome di «Testo» e ha cinque voci: la quinta è «Distorci nella forma», che prima era una casella. Nel file resta `textEnvelope`.
- **Nomi dei tipi.** Semplice · Ricco · Formula.
- **Cambio di tipo.** Converte il testo secondo le regole dell'ANALISI_TESTO_V2 §5:
  - verso Ricco, i segni restano lettere;
  - da Ricco a Semplice si tiene il testo letto, e uno stile su tutto il testo torna stile del blocco;
  - fra Ricco e Formula passa la formula.
- **Sorgente del Ricco.** ⇧⌘M o il pulsante sopra l'editor mostrano il sorgente Markdown durante la modifica.
- **Etichetta lungo il percorso.** La rende Semplice e toglie la scelta del tipo. Un file con un'etichetta Ricca o Formula lungo il percorso si apre con l'etichetta semplice e lo segnala nel resoconto.
- **Etichetta nella barra.** «Aggiungi/Modifica etichetta» è passata dall'inspector alla barra dei Comandi, come primo comando della linea.
- **Primo giro sui file toccati: 4 fallimenti, tutti nei test.**
  - 3.9.1 cercava la distorsione nel riquadro Testo.
  - 30.2 si aspettava le voci del percorso nascoste con il modo ancora «percorso»: ora il modo si corregge all'apertura del file.
  - Entrambi aggiornati.

**Test nuovi:** 31.1–31.7 (`BA-testo-comportamento-tipi`, PIANO §31). **Suite completa:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 934 | 0 | 2 | 936 |
| webkit | 934 | 0 | 2 | 936 |

## 2026-12-15 — Modello con i diagrammi UML e icona script; spostamento dei diagrammi liberi; testo v2 fase 7, .graffle (branch `refactoring`)

**Modello e icona script**
- Lo strumento Modello elenca prima Classi, Attività e Sequenza, con le loro anteprime, poi i metamodelli e Vuoto.
- Oggetto tiene solo Gerarchia, Radiale e Ortogonale.
- Senza una scelta salvata, Modello parte dal primo metamodello, come prima.
- L'icona script segna i modelli disegnati da uno Script e tutte le voci di Computed.

**Spostamento di un diagramma ortogonale (statechart)**
- Insieme alle forme si spostano anche gli angoli delle linee e le etichette con richiamo.
- Il caso segnalato (transizioni che restano indietro) non si è riprodotto: con trascinamento, frecce e inspector le transizioni vengono ricalcolate e seguono. Serve il file.

**Fase 7: .graffle**
- Il testo Ricco diventa RTF con gli stili.
- Le formule (testi Formula, testi Ricchi con formule, etichette Formula) diventano immagini PNG.
- «Adatta il testo alla forma» scrive la misura del disegno.

**Primo giro: 4 difetti, tutti nei test.** 11.48 e 11.49 si aspettavano l'elenco di Modello senza i tre UML. Aggiornati.

**Test nuovi:** 32.1–32.4 (`BB-modello-uml-script`) e 33.1–33.5 (`BC-graffle-testo-v2`); PIANO §32–33. **Suite completa:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 943 | 0 | 2 | 945 |
| webkit | 943 | 0 | 2 | 945 |

## 2026-12-15 — Computed: cursori, griglia e assi; Sequenza: tipi di messaggio (branch `refactoring`)

**Cursori delle forme Computed**
- Causa: a ogni passo del cursore il pannello Computed si ridisegnava e sostituiva il cursore sotto il puntatore, così il trascinamento si fermava. Il controllo che doveva impedirlo guardava il fuoco, ma in WebKit (Safari) un cursore non prende il fuoco al clic. Valeva per tutti i cursori (Spazio, Foro, Spessore, Punti, Campioni…).
- Ora il pannello non si ridisegna mentre un cursore si muove; si aggiorna al rilascio. Il test 34.1 fallisce in WebKit senza la correzione (verificato).

**Griglia, Assi e Area**
- Griglia non dipende più da Assi: senza Assi spariscono solo i due assi e le loro etichette (linee, dispersione, funzione, barre). Nuova funzione `chart.grid` nell'API degli script; `chart.axis` resta com'era.
- Area nel grafico a linee non allarga più l'intervallo fino a 0, quindi la griglia resta dov'è; l'area scende fino al fondo del grafico.

**Sequenza: tipi di messaggio** (`seqMsg` sulle linee, FORMATO §5)
- Sincrono (punta piena), asincrono (punta aperta), ritorno (tratteggio, punta aperta), distruzione («destroy», la linea di vita finisce su una X): si scelgono nel nuovo pannello «Messaggio» dell'inspector.
- Creazione: una linea verso la testa di un oggetto; la testa scende all'altezza del messaggio, che arriva orizzontale; tratteggio e «create».
- Automessaggio: una linea fra due attivazioni della stessa linea di vita (o da un'attivazione a sé stessa, che crea l'attivazione annidata): l'attivazione chiamata è annidata mezza larghezza a destra, la linea è una U ortogonale con punta aperta. Fra attivazioni della stessa corsia non c'è altro messaggio possibile.
- L'aspetto segue il tipo (come le relazioni UML). Un file senza `seqMsg` prende il tipo dalla punta.

**Primo giro: 4 difetti, tutti nei test** (3.15.6 e 3.15.17, in entrambi i browser): si aspettavano Prepara centrata sulla linea di vita (ora annidata, perché chiamata da Ricevi) e un messaggio nuovo con punta aperta che si toglie a mano (ora nasce sincrono e la punta la decide il tipo). Aggiornati.

**Test nuovi:** 34.1–34.11 (`BD-computed-sequenza`); PIANO §34. **Suite completa rilanciata:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 954 | 0 | 2 | 956 |
| webkit | 954 | 0 | 2 | 956 |

## 2026-12-15 — Gantt predefinito, fase 1: modello, layout e disegno (branch `refactoring`)

**Cosa c'è** (`js/gantt.js`, `docs/ANALISI_GANTT.md`)
- Nuovo diagramma predefinito **Gantt** in Modello, dopo Classi, Attività e Sequenza, con l'anteprima. Si crea con un riepilogo («Progetto»), due task e un traguardo.
- Elementi: forme con `gantt: { kind, start, duration, progress, order, parent, collapsed }`. La fine non si salva mai.
- Una riga per elemento nell'ordine dell'albero. Task: barra da `start` a `start + duration` (almeno 1 unità) con l'avanzamento come banda più scura. Riepilogo: più alto e più scuro, con inizio, fine e avanzamento (media pesata sulle durate) ricavati dai figli. Traguardo: rombo centrato sul tick.
- Colonna dei nomi a sinistra, rientrata per livello, riepiloghi in grassetto con il triangolo; un riepilogo chiuso nasconde le righe dei figli.
- Intestazione con 0, 1, 2… o, con la data d'avvio facoltativa, le date (giorno, settimana, mese), diradate quando non ci stanno.
- Parametri del layout: Unità, Colonna, Riga, Nomi, Avvio.
- Per ora le barre non si trascinano (fase 2) e le dipendenze sono linee normali (fase 3).

**Primo giro: 6 difetti, tutti nei test.** 11.48, 11.49 e 19.1 (in entrambi i browser) elencavano Modello senza la voce Gantt; 35.6 si aspettava una data per colonna con colonne troppo strette. Aggiornati.

**Test nuovi:** 35.1–35.9 (`BE-gantt-fase1`); PIANO §35. **Suite completa rilanciata:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 963 | 0 | 2 | 965 |
| webkit | 963 | 0 | 2 | 965 |

## 2026-12-15 — Gantt predefinito, fase 2: interazioni (branch `refactoring`)

**Cosa c'è**
- Trascinando un task in orizzontale, si sposta a scatti di un'unità: cambia l'inizio, la durata resta; non va prima dell'avvio. Il traguardo si sposta con il centro sul tick.
- Un task ha solo le maniglie delle due estremità: la destra cambia la durata, la sinistra l'inizio, a scatti e mai sotto 1 unità. Riepilogo e traguardo non si ridimensionano.
- Trascinando un riepilogo si sposta tutto ciò che contiene, anche le righe nascoste di un riepilogo chiuso.
- In verticale un elemento (con ciò che contiene) cambia riga a scatti: cambiano l'ordine e il riepilogo di appartenenza, non i tempi. Sotto un riepilogo aperto ci entra; sopra il riepilogo ne esce.
- Le frecce fanno lo stesso: un'unità, una riga.
- Come funziona: il trascinamento sposta le forme come sempre; il layout legge lo spostamento (`Gantt.readBack`), lo traduce in `start`, `duration`, `order` e `parent` e rimette tutto sulla griglia. Un solo ⌘Z annulla.

**Test nuovi:** 36.1–36.8 (`BF-gantt-fase2`); PIANO §36. **Suite completa al primo giro:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 971 | 0 | 2 | 973 |
| webkit | 971 | 0 | 2 | 973 |

## 2026-12-15 — Gantt predefinito, fase 3: dipendenze (branch `refactoring`)

**Cosa c'è**
- Una linea fra due elementi di un Gantt è una dipendenza, FS se non si sceglie altro; l'esempio ne ha due (Analisi → Sviluppo → Rilascio).
- Percorso ortogonale deciso dal Gantt, con un tratto orizzontale di 12 pt all'uscita e all'entrata. FS: dalla destra di A alla sinistra di B, a tre segmenti, o a cinque passando a metà fra le due righe quando B comincia prima o proprio alla fine di A. SS: «C» a sinistra. FF: «C» rovesciata a destra. SF: dalla sinistra di A alla destra di B. Sul traguardo si aggancia ai vertici sinistro e destro.
- Punta piena; il percorso segue gli elementi quando si spostano.
- Riquadro «Dipendenza» nell'inspector con FS, SS, FF, SF e la spiegazione; ⌘Z annulla il cambio.
- Un riepilogo chiuso nasconde ancora le dipendenze dei figli (la fase 4 le aggancerà ai suoi bordi).

**Test nuovi:** 37.1–37.7 (`BG-gantt-fase3`); PIANO §37. **Suite completa al primo giro:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 978 | 0 | 2 | 980 |
| webkit | 978 | 0 | 2 | 980 |

## 2026-12-16 — Gantt predefinito, fase 4: collasso, comandi, inspector (branch `refactoring`)

**Cosa c'è**
- Il triangolo di un riepilogo nella colonna dei nomi si clicca: chiude e riapre il riepilogo. Lo stesso fa «Chiudi/Apri» nella barra dei Comandi, attivo su un riepilogo con elementi.
- Chiuso un riepilogo, le dipendenze fra un suo elemento e uno di fuori si agganciano ai bordi del riepilogo (gli elementi nascosti prendono il riquadro del riepilogo); quelle fra due elementi interni si nascondono.
- Barra dei Comandi: + Task, + Riepilogo, + Traguardo. L'elemento nuovo va dopo quello selezionato, nello stesso riepilogo, dove quello finisce; con un riepilogo aperto selezionato va in fondo al gruppo; senza selezione in fondo al Gantt. Il nuovo resta selezionato.
- Riquadro «Elemento del Gantt» nell'inspector: tipo, inizio, durata e avanzamento (decisione §8.4: l'avanzamento solo dall'inspector). Di un riepilogo sono ricavati e bloccati; un traguardo ha solo l'inizio.

**Primo giro: 1 difetto vero, mio.** 12.7 (entrambi i browser): il riquadro dell'elemento indicava la sezione Testo con un nome che non esiste (`text` invece di `text-group`), e la sezione mancava. Corretto.

**Secondo giro:** 6.5 (`60-formato-ogclone`, solo Chromium) è andato in timeout; la sua sezione, rilanciata tre volte, passa (66 su 66). Non tocca il Gantt.

**Test nuovi:** 38.1–38.6 (`BH-gantt-fase4`); PIANO §38.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 983 | 1 (6.5, timeout, poi passa) | 2 | 986 |
| webkit | 984 | 0 | 2 | 986 |

## 2026-12-16 — Gantt predefinito, fase 5: formato, esportazioni, profilo ritirato (branch `refactoring`)

**Cosa c'è**
- Un documento con un Gantt si salva come `.oc` 1.2 (un lettore 1.1 tiene le barre dove sono, senza griglia). FORMATO aggiornato.
- Dati non validi in un file (tipo sconosciuto, numeri non interi o negativi, avanzamento fuori da 0–100) sono sistemati al primo layout (`Gantt.tidy`); una dipendenza di tipo sconosciuto diventa FS.
- Esportazioni: SVG e PNG avevano già griglia e nomi; nel PDF nomi e numeri erano qualche punto troppo in alto (il PDF ignora `dominant-baseline`): ora la linea di base è esplicita. Controllato a vista il PDF convertito in immagine.
- `.graffle`: griglia, intestazione, numeri e colonna dei nomi diventano forme e linee del gruppo del Gantt, dietro le barre (`App.ganttAsShapes`). Lo stesso per «Converti in disegno». L'anteprima JPEG dentro il `.graffle` non mostra la griglia (come già per le corsie). Da controllare in OmniGraffle.
- Il profilo «Diagramma di Gantt» non è più fra i modelli inclusi (`scripts/build-profiles.mjs`, `RETIRED`); il file resta in `docs/profili` come esempio del linguaggio e gli Script che lo usano si aprono come prima.

**Test nuovi:** 39.1–39.6 (`BI-gantt-fase5`); aggiornati 11.48, 11.49, 11.55, 17.9, 17.11, 17.13, 19.1 per il profilo ritirato. Prima della suite, nei test della sezione, 39.2 ha trovato che i dati non validi restavano nel modello: aggiunto `Gantt.tidy`. PIANO §39. **Suite completa al primo giro:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 990 | 0 | 2 | 992 |
| webkit | 990 | 0 | 2 | 992 |

## 2026-12-16 — Gantt: nome, risorse, linea scura, nomi nelle barre (branch `refactoring`)

**Cosa c'è**
- Nome: campo «Nome» nel riquadro Elemento del Gantt; nella colonna dei nomi un clic seleziona e il doppio clic modifica il nome nella sua cella, su una riga (Invio conferma). Il browser non manda il `dblclick` (il primo clic ridisegna la colonna): il secondo clic vicino nel tempo apre la modifica. Celle dei nomi con un'area di clic fuori dal ritaglio, perché WebKit non colpiva il testo ritagliato.
- Risorse: `gantt.resources`, elenco nel riquadro (Invio aggiunge, × toglie, proposte quelle già usate); colonna facoltativa «Risorse» fra nomi e barre.
- Linea scura dei periodi (`majorOn`, `major`), sul calendario con la data d'avvio, a lunghezze fisse senza.
- Nomi nelle barre (`barLabels`): la colonna dei nomi sparisce; nomi dentro la barra o dopo; anche in `.graffle` e Converti in disegno, davanti alle barre.
- Caselle di scelta fra i parametri del layout. PDF controllato a vista. FORMATO e ANALISI_GANTT §9 aggiornati.

**Test nuovi:** 40.1–40.7 (`BJ-gantt-nomi-risorse`); PIANO §40. Nei test della sezione: 40.5 usava una data che metteva l'inizio del mese fuori dal Gantt (errore del test). Nella suite completa 40.3 in Chromium leggeva le proposte prima che l'inspector si aggiornasse: il test ora aspetta; rieseguita la sezione 3 volte × 2, passa.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 996 | 1 (40.3, attesa del test, corretto) | 2 | 999 |
| webkit | 997 | 0 | 2 | 999 |

## 2026-12-16 — Gantt: risorse solo sui task (branch `refactoring`)

- Le risorse appartengono ai task: riepilogo e traguardo non mostrano la lista, la colonna e le proposte considerano solo i task.
- Un nome scritto nel campo si aggiunge anche uscendo dal campo, non solo con Invio (prima andava perso).

**Test nuovi:** 40.8; PIANO §40. **Suite completa al primo giro:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 998 | 0 | 2 | 1000 |
| webkit | 998 | 0 | 2 | 1000 |

## 2026-12-16 — Gantt: colonne, intestazione a due righe, Excel (branch `refactoring`)

**Cosa c'è**
- Triangolo del riepilogo dentro la sua barra; «Colonna Attività» separata da «Nomi nelle barre»; «Durata progetto».
- Colonne facoltative Inizio · Fine · Durata (insieme) e %; date con la data d'avvio, numeri di unità senza.
- Intestazione a due righe: periodi sopra (settimane, mesi, anni), unità sotto (lettere dei giorni con la data), fine settimana in grigio.
- `Gantt.picture`: un'unica descrizione di griglia, intestazione e colonne per schermo, esportazioni, Converti in disegno e `.graffle`.
- «Esporta come Excel» nella barra dei Comandi (`js/gantt-xlsx.js`): `.xlsx` con ID gerarchico, dati, barre colorate, livelli di struttura, riquadri bloccati. Controllato: XML valido e anteprima Quick Look di macOS con intestazioni, date, percentuali, barre e ◆.

**Test nuovi:** 41.1–41.7 (`BK-gantt-colonne-excel`); aggiornati 35.2, 35.6, 35.7, 40.6, 40.7 per la nuova intestazione e i nomi nelle barre. PIANO §41. **Suite completa al primo giro:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1005 | 0 | 2 | 1007 |
| webkit | 1005 | 0 | 2 | 1007 |

## 2026-12-16 — Gantt: selezione dallo sfondo, area flessibile (branch `refactoring`)

Segnalati dall'utente con un file d'esempio (Gantt a mesi, 36 unità, colonne risorse e date, in un'area flessibile di 2 pagine).
- **Selezione:** la griglia del Gantt non riceveva i clic: un clic sull'intestazione, sulle colonne o su una cella vuota finiva sul foglio e toglieva la selezione. Ora il fondo del Gantt vale come l'oggetto intero (dentro «Modifica parti» un clic lì esce dalle parti e seleziona il Gantt).
- **Area flessibile:** contava solo le barre (e le corsie), non la griglia del Gantt: colonne e unità vuote restavano fuori. Ora conta tutta la griglia; il file d'esempio passa da 2 a 3 pagine.
- Il clic sui nomi del Gantt è passato da `app.js` a `js/app/diagrams.js` (`ganttNameClick`), perché `app.js` aveva superato le 1500 righe (regola 12.9).

**Test nuovi:** 42.1–42.3 (`BL-gantt-selezione-area`); PIANO §42. **Suite completa:** 2 difetti, tutti e due 12.9 (`app.js` a 1501 righe), corretto spostando il codice; 12.9 e le sezioni 40 e 42 rieseguite, passano.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1007 | 1 (12.9, corretto) | 2 | 1010 |
| webkit | 1007 | 1 (12.9, corretto) | 2 | 1010 |

## 2026-12-16 — Zoom iniziale nelle Impostazioni; analisi Mermaid (branch `refactoring`)

**Cosa c'è**
- Impostazioni ▸ Generale ▸ **Zoom iniziale**: Adatta alla finestra (predefinito), Pagina intera, 100%, Ricorda l'ultimo zoom. Salvato per l'utente (`localStorage`), vale per ogni documento e sessione. Si applica all'avvio, ai documenti nuovi (anche nuove schede) e ai file salvati senza la loro vista; un file con la sua vista la tiene.
- `docs/ANALISI_MERMAID.md`: importazione di nove tipi Mermaid e esportazione di sette oggetti complessi, con le decisioni prese; nessun codice.

**Durante il lavoro:** la prima suite ha trovato due difetti miei (4 esiti, due per browser). 6.4: aprendo un file si crea prima una scheda vuota, il cui zoom differito arrivava dopo il file e ne cancellava la vista; ora lo zoom vale solo se il documento è ancora quello. 3.11.17: con 100% portavo l'inizio dell'area sotto la barra dei Comandi, che copriva la forma trascinata; ora la vista parte dall'alto e si centra solo in orizzontale.

**Test nuovi:** 43.1–43.4 (`BM-zoom-iniziale`); PIANO §43. **Suite completa rilanciata:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1012 | 0 | 2 | 1014 |
| webkit | 1012 | 0 | 2 | 1014 |

## 2026-12-16 — Mermaid, fase 1: diagrammi di flusso e di sequenza (branch `refactoring`)

**Cosa c'è**
- `js/mermaid.js` (nuovo): riconoscimento del tipo, parser dei diagrammi di flusso (spostato da `js/importer.js`, con i sottografi) e di sequenza.
- Diagramma di flusso come oggetto complesso, scelto da solo: con sottografi Attività (una corsia per sottografo), un albero Gerarchico, altrimenti Ortogonale. Il pannello chiede solo la direzione; la riga sotto il nome dice cosa diventa.
- Diagramma di sequenza → oggetto Sequenza: partecipanti, attivazioni (esplicite e implicite), messaggi sincroni, asincroni, di ritorno, automessaggi, creazione, distruzione.
- Gli altri tipi danno un messaggio: per ora si importano solo i diagrammi di flusso e di sequenza.

**Test nuovi:** 44.1–44.5 (`BN-mermaid-fase1`); PIANO §44. **Aggiornati:** 8.1.1 (in Mermaid non si sceglie il layout), 8.5.1 (il flusso con un ciclo diventa Ortogonale), 8.5.2 (l'errore ora con un tipo non importato).

**Durante il lavoro:** la prima suite ha trovato un difetto mio (8.1.1, nei due browser): con la scheda Mermaid vuota non c'erano opzioni; ora un testo vuoto mostra quelle del diagramma di flusso. Nella suite rilanciata il solo esito negativo è 6.5 in Chromium (tempo scaduto, apertura di un file nel vecchio formato, non tocca l'importazione): rilanciato da solo tre volte passa.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1016 | 1 (6.5, tempo scaduto; da solo passa) | 2 | 1019 |
| webkit | 1017 | 0 | 2 | 1019 |

## 2026-12-16 — Mermaid, fase 2: classi, stati, entità-relazione (branch `refactoring`)

**Cosa c'è**
- `classDiagram` → Classi UML (membri, stereotipi, sei relazioni nei due versi, molteplicità).
- `stateDiagram` → Statechart, `erDiagram` → Entità-relazione: Script dei profili della libreria, costruiti dall'app in un documento di prova (`App.inScratch`, nuovo) senza toccare il documento vero né la sua cronologia.
- Il pannello dice cosa diventa ogni tipo; l'errore per i tipi non importati elenca i cinque tipi letti.

**Test nuovi:** 45.1–45.4 (`BO-mermaid-fase2`); PIANO §45. **Aggiornato:** 8.5.2 (testo dell'errore). **Suite completa al primo giro:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1021 | 0 | 2 | 1023 |
| webkit | 1021 | 0 | 2 | 1023 |

## 2026-12-16 — Mermaid, fase 3: Gantt, mappa mentale, torta, grafico XY (branch `refactoring`)

**Cosa c'è**
- `gantt` → Gantt: sezioni come riepiloghi, `after` come dipendenze FS, `done`/`active` come avanzamento, traguardi; l'unità (giorni, settimane, mesi) segue la durata del progetto, la data d'avvio è la prima data.
- `mindmap` → Radiale, con le forme dei nodi.
- `pie` → Computed «Torta»; `xychart-beta` → Computed «Barre» (o «Linee»); il titolo diventa un testo sopra.
- L'errore per i tipi non importati ora nomina il tipo («timeline», «journey»…).

**Test nuovi:** 46.1–46.4 (`BP-mermaid-fase3`); PIANO §46. **Aggiornati:** 8.5.2 e 45.4 (testo dell'errore). **Suite completa al primo giro:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1025 | 0 | 2 | 1027 |
| webkit | 1025 | 0 | 2 | 1027 |

## 2026-12-16 — Mermaid, fase 4: esportazione e pulsante Importa (branch `refactoring`)

**Cosa c'è**
- «Mermaid» nella barra dei Comandi per Gerarchico, Radiale, Classi UML, Attività, Sequenza, Statechart, Entità-relazione: scarica `<nome>.mmd` (`js/mermaid-export.js`).
- «Importa» nella barra in alto, accanto a «Esporta».
- Il lettore delle sequenze non sposta più un messaggio arrivato su un'attivazione già aperta.

**Test nuovi:** 47.1–47.9 (`BQ-mermaid-fase4`), con andata e ritorno per i sette oggetti; PIANO §47. **Suite completa:** 3 difetti al primo giro.
- 3.11.15 (in entrambi i browser) si aspettava la riga delle operazioni senza «Mermaid»: aggiornato.
- 3.7.3 (WebKit): passa rilanciato da solo tre volte; non tocca questo lavoro.

Dopo la correzione: 3.11.15 e 3.7.3 rilanciati passano in entrambi i browser; la suite completa non è stata rilanciata.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1033 | 1 | 2 | 1036 |
| webkit | 1032 | 2 | 2 | 1036 |

## 2026-12-16 — Correzioni di dicembre (branch `refactoring`)

**Cosa c'è**
- Stencil senza il gruppo Computed; «Modifica script…» primo comando dello Script.
- Gantt: durata del progetto 10 di partenza, numerazione da 1 (intestazione, inizio nell'inspector, Excel).
- Tratto senza giunzioni (sempre ad angolo vivo); file vecchi: `join` ignorato.
- Tipografia offerta solo per il testo Semplice.
- Immagine: zoom logaritmico, nascosto in «Stira»; «Adatta» e adattamento automatico uscendo da «Stira».
- Magneti: «Quattro lati» mostrato di partenza, nuovo «Fitti su tutti i lati», niente «Misti».
- Importazione Mermaid e DOT: l'oggetto complesso è previsto e nominato («Oggetto complesso: Gerarchia»); la direzione solo per l'oggetto complesso; le forme indipendenti senza opzioni. Icone dei formati come in Esporta.
- «Trasforma in sagoma» per una linea chiusa; Allinea tratta gruppi e oggetti complessi come una forma sola.
- Multipart: stile del nodo centrale (punto, cerchio, quadrato, triangolo, etichetta con contorno e font); niente punta e origine; la coda dei rami disattivata.
- Gerarchico e Radiale: una sola radice (niente «＋ Nodo», la radice senza fratelli, anche trascinando).
- Sequenza: niente messaggio fra attivazioni della stessa linea di vita; un messaggio sulla linea di vita di un altro oggetto è una distruzione con la X in fondo.
- Linee vincolate: una relazione di uno Script con modello d'etichetta (transizione) senza etichetta modificabile; nessuna relazione di Script ha la sezione Punte. Nota sugli elementi liberi/vincolati in `ANALISI_BARRA_COMANDI.md` §7.

**Test nuovi:** 48.1–48.8 (`BR-correzioni-dicembre`); PIANO §48. Aggiornati i test toccati (3.2.5, 3.11.x, 3.19.x, 8.1.1, 8.4.x, 17.3, 35–41, 44.1, 44.4, 6.x). **Suite completa:** 4 difetti al primo giro, in entrambi i browser, tutti test che si aspettavano il comportamento di prima:
- 2.10.1 (elenco dei magneti senza «Fitti su tutti i lati»), 12.7 (relazione di Script con la sezione Punte), 15.3 (etichetta del nodo centrale sempre visibile), 22.4 («＋ Nodo» nel Gerarchico): aggiornati, rilanciati passano in entrambi i browser.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1036 | 4 | 2 | 1042 |
| webkit | 1036 | 4 | 2 | 1042 |

## 2026-12-16 — Libreria Computed e impostazioni della tastiera (branch `refactoring`)

**Cosa c'è**
- «Salva in libreria» per le forme Computed (barra dei Comandi, «Altro»): la forma, con script, proprietà, dati e aspetto, entra nell'elenco di Computed con l'anteprima; «Rimuovi» nella barra la toglie (`ComputedLib`, `js/chooser.js`).
- Impostazioni ▸ Generale: «Righelli nei documenti nuovi».
- Impostazioni ▸ Tastiera (`js/keymap.js`, `js/settings-keys.js`): tasti di Vincola, Variante, Ignora, Speciale; scorciatoie degli strumenti (una lettera) e dei comandi dei menu, cambiate premendo i nuovi tasti, con ricerca, ↺ per riga e «Ripristina tutti». Valgono anche nel menu dell'app, nell'elenco delle scorciatoie e negli aiuti della barra dei Comandi.

**Test nuovi:** 49.1–49.5 (`BS-impostazioni-tasti`); PIANO §49. **Suite completa:** nessun difetto al primo giro.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1045 | 0 | 2 | 1047 |
| webkit | 1045 | 0 | 2 | 1047 |

## 2026-12-16 — Correzioni di dicembre (2): Estremità, pan dell'immagine, oggetto perno, ER, Gantt, alberi, distruzione (branch `refactoring`)

**Cosa c'è**
- Tratto: tolte le «Estremità» (riquadro, disegno, `.graffle`); le estremità sono sempre piatte, un `stroke.cap` vecchio si toglie all'apertura.
- Immagine: «Sposta» nel riquadro Immagine e «Sposta immagine» nella barra dei Comandi (`js/app/imagepan.js`): trascinando dentro la forma l'immagine si sposta (`image.ox/oy`), il contorno tratteggiato mostra l'immagine intera; Esc finisce; «Adatta» la ricentra.
- Oggetto perno: contorno viola tratteggiato sul primo selezionato; un clic su un altro oggetto della selezione lo fa perno; «Allinea» lo tiene fermo, la differenza toglie gli altri da lui.
- ER Mermaid: un'entità senza PK prende come chiave il primo attributo (lo dice il resoconto).
- Gantt: l'intestazione resta numerata (1, 2, 3…, «Sett. 1») anche con la data d'avvio; le date sono nelle colonne Inizio e Fine (anche nell'Excel).
- Gerarchico e Radiale: una forma disegnata dentro l'oggetto diventa figlia del nodo più vicino.
- Sequenza: l'estremo di un messaggio trascinato sulla linea di vita di un altro oggetto lo distrugge (anche una distruzione già fatta si sposta).

**Test nuovi:** 50.1–50.7 (`BT-correzioni-pan-perno`); PIANO §50. Aggiornati: 3.1 Estremità (tolta), 35.6 e 41.5–41.6 (intestazione del Gantt). **Suite completa:** al primo giro 2 difetti in entrambi i browser, tutti e due miei: 12.5 (il pulsante «Sposta» non passava dal registro dei comandi) e 17.8 (un messaggio lasciato su un'attivazione di un'altra linea di vita diventava una distruzione). Corretti; la suite rilanciata non ha difetti.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1051 | 0 | 2 | 1053 |
| webkit | 1051 | 0 | 2 | 1053 |

## 2026-12-16 — Gantt: fine settimana anche senza data (branch `refactoring`)

**Cosa c'è:** nella vista in giorni le colonne del sabato e della domenica sono un po' più scure anche senza data d'avvio (giorni 6 e 7 di ogni settimana, come le settimane dell'intestazione); con la data d'avvio sono quelli del calendario. Il grigio è un po' più scuro di prima, anche nell'Excel.

**Test nuovi:** 50.8 (`BT-correzioni-pan-perno`); PIANO §50. **Suite completa:** nessun difetto al primo giro.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1052 | 0 | 2 | 1054 |
| webkit | 1052 | 0 | 2 | 1054 |

## 2026-12-17 — Aggiornamenti e versione 2.0.0 (branch `refactoring`)

**Cosa c'è**
- Versione unica 2.0.0: la fonte è `package.json`; `scripts/sync-version.mjs` la scrive in `js/version.js` e `Cargo.toml`, `tauri.conf.json` la legge da sé. Il formato dei file resta `.oc` 1.2.
- `latest.json` scritto da `build-pages.mjs` (`scripts/latest-json.mjs`): versione, note in inglese e italiano (`docs/release-notes/`), indirizzi della release, della web e del manuale, e il pacchetto firmato per macOS arm64 quando c'è.
- Avviso (`js/updater.js`): controllo 3 s dopo l'avvio e al massimo una volta al giorno, errori ignorati; pillola «2.1 disponibile» accanto a Impostazioni, mai una finestra da sola; foglio con le note, «Più tardi», «Salta questa versione»; Impostazioni ▸ Generale («Controlla gli aggiornamenti», «Controlla adesso»); Segmento ▸ «Controlla aggiornamenti…». Nella web solo per una versione minore o maggiore nuova, con «Apri Segmento x.y».
- Installazione dall'app (`src-tauri/src/update.rs`, `tauri-plugin-updater`): «Installa e riavvia» scarica il pacchetto, ne verifica la firma, lo installa e riavvia passando dalle domande sui documenti non salvati; senza pacchetto «Scarica» apre la release nel browser. Chiave di firma in `~/.tauri/segmento-updater.key`; `npm run dist` (`scripts/dist.mjs`) la usa da sola.

**Prova con due build vere:** una 1.9.9 di prova ha trovato la 2.0.1 su un server locale, l'ha installata al suo posto e si è riavviata in 6 s; con il pacchetto manomesso l'ha rifiutato ed è rimasta 1.9.9.

**Test nuovi:** 51.1–51.9 (`BU-aggiornamenti`); PIANO §51. **Suite completa:** nessun difetto al primo giro.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1061 | 0 | 2 | 1063 |
| webkit | 1061 | 0 | 2 | 1063 |

## 2026-12-18 — Inspector secondo il catalogo dei componenti, fronte 1 (branch `refactoring`)

**Cosa c'è**
- Catalogo (`js/fields.js`) con i nomi della specifica: `color` (palette riempimento, tratto, testo, documento), `number/single+slider` (con limiti propri del cursore), `number/range+group`, `number/pair`, `number/pair+link` e `+slider` (errore senza etichetta del collegamento), `buttons/one`, `toggles` (`aria-pressed`, stato misto), `tags`; estensione `buttons/grid` per Allinea. Tolti `select`, `color/palette`, `color/well`, `number/slider`, `number`, `number/value`, `segmented`, `button`, `button/group`, `unit-equation`.
- Id dei riquadri della specifica: `path`, `arrowheads`, `text`, `typography`, `textPosition`, `textShadow` (codice, CSS, chip, riepiloghi, test). Ordine e stato iniziale dei riquadri invariati.
- La linea ha il riquadro Testo (dopo Etichetta); le linee della selezione multipla anche.
- Valori: interlinea in % a passi di 5; spaziatura con cursore −100…300 (campo fino a 500); tratto a passi di 0,5; punte 0–400 %; colore di ombra e ombra del testo dalla palette del documento; Rifletti come `toggles`.
- Esc in un campo numerico riporta il valore che aveva; un secondo Esc torna al disegno.
- Gantt: Colonna, Riga e Nomi in un `number/range+group`; Durata progetto vuota = automatica, un numero minore di 1 viene rifiutato con «Serve un numero maggiore di 0.», − sotto 1 torna ad automatica; Risorse come `tags` (virgola, Invio, uscita dal campo, doppione rifiutato, ⌫ due volte, ×, il focus passa all'etichetta vicina).
- Relazione UML: tipo come `select/preview` con l'anteprima di ogni relazione; le scelte non ammesse restano disattivate con il motivo.
- Area e Documento (provvisorio, il resto nel fronte 3): colore dalla palette del documento, pagine e margini come campi singoli con l'unità del disegno, −/+ funzionanti.
- Specifica copiata in `docs/SPECIFICA_INSPECTOR_COMPONENTI.md` con le scelte di Segmento (§9).

**Test nuovi:** 52.1–52.8 (`BV-inspector-catalogo`); PIANO §52. Aggiornati per i nuovi nomi e componenti i casi di 2.x, 3.1, 3.3, 3.5–3.7, 3.9.4a, 3.17, 12.6, 40.3, 40.8, 41.3, 41.3b.

**Suite completa:** al primo giro 4 difetti, tutti test del Gantt che usavano la vecchia lista Risorse e lo 0 della Durata; adeguati, la seconda suite è pulita.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1089 | 0 | 2 | 1091 |
| webkit | 1089 | 0 | 2 | 1091 |

## 2026-12-18 — Inspector dichiarativo, fronte 2 (branch `refactoring`)

**Cosa c'è**
- **Visibile e attivo nelle dichiarazioni:** ogni riga o pulsante condizionale dichiara `visible` e `active` con una condizione con nome (`gradient`, `shadowOn`, `singleLine`, `corners`, `fixedArea`…, «!» per la negazione, un elenco per «tutte»), con `reason` per il suggerimento di un controllo spento. Le condizioni sono registrate una volta (`Inspector.condition`, in `inspector-schema.js`) e applicate da `Inspector.rules`; sono sparite le classi `when-*`, `shape-only`, `single-line`, `multi-only`, `tm-*` e il loro codice in `ui-inspector.js`.
- **Regole di lettura e scrittura:** `params.bind` con `read`, `write` e `clamp` per i valori che non sono una proprietà così com'è (interlinea in %, dimensione a passi di serie, angolo normalizzato, comportamento del testo con l'involucro); il minimo dichiarato di un campo numerico vale per ogni scrittura.
- **Nome del passo di annulla:** ogni modifica dall'inspector è un passo con il nome della proprietà (l'etichetta della riga, o `undo`), mostrato nel menu Modifica e sui pulsanti («Annulla Spessore (⌘Z)»); Ripeti lo conserva.
- **Sezioni con `target`:** la sezione dichiara l'oggetto che modifica; i controlli `binding: 'model'` leggono, scrivono, si mostrano e si attivano attraverso le loro regole, anche − e +. Convertite: Classe UML, Relazione UML (tipo ed estremità), Elemento del Gantt (nome, inizio contato da 1, durata, avanzamento; nel riepilogo spenti con il motivo). Gli attributi e le operazioni UML restano un `textarea`, eccezione temporanea.

**Test nuovi:** 53.1–53.6 (`BW-inspector-dichiarazioni`); PIANO §53. Aggiornati per i nuovi selettori (`data-visible`, `data-model`) i casi di 3.1, 3.17, 3.18, 38.6, 40.x, B9.

**Suite completa:** un difetto, nel test nuovo 53.1 (apriva il riquadro Riempimento di una forma senza riempimento, prima che l'inspector lo mostrasse); corretto il test, la sezione 53 rilanciata tre volte passa sempre.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1094 | 1 | 2 | 1097 |
| webkit | 1095 | 0 | 2 | 1097 |

## 2026-12-18 — Inspector, fronte 3 (branch `refactoring`)

**Cosa c'è**
- **Testo (§4.18):** `text`, `text+format` (URL, email, identificatore, data: il valore sbagliato non si applica e il messaggio ha l'esempio; un URL senza protocollo prende `https://` e ha il pulsante per aprirlo), `text/multi` (3–10 righe, cresce), `text/multi+wide` (titolo sopra, nessuno se è l'unico campo del box), `text/multi+wide+mono` (membri UML: controllo riga per riga con la riga segnata e il messaggio, le righe giuste si applicano; «Sintassi» apre il promemoria). «Misto» come segnaposto, Esc ripristina, Invio (⌘Invio su più righe) conferma. Convertiti: Note, URL dell'azione, note dell'Area, descrizione del Documento, attributi e operazioni UML.
- **Area:** immagine di sfondo con il componente File (nome, anteprima, Rimuovi); opacità e ripetizione solo con un'immagine (condizione `hasBackground`); la griglia è un gruppo di caselle. Il Livello: gruppo di caselle.
- **Dati (§4.17):** nell'inspector solo «Dati…» con il conteggio e l'aiuto (vuoto, più grafici). Il foglio dati (`js/datasheet.js`) è agganciato all'inspector sopra la tela, largo 420 px, si allarga dal bordo e ricorda la larghezza; ha Scambia righe e colonne, Importa CSV, Incolla (sostituisce tutta la tabella), Fine, il conteggio in fondo; segue la selezione e si chiude con Esc, Fine o un oggetto senza dati. Ogni modifica è un passo «Dati».
- **Proprietà delle forme Computed e degli Script:** il numero del catalogo (cursore nel popover), il colore con la tavolozza del documento, la data come `text+format`; niente più `<input type="color">` né cursori grezzi nell'inspector (nell'editor dello script restano i campi semplici).
- **Gruppo e Composta:** dichiarati, senza `update()`: letture della selezione con la loro visibilità. Le regole dichiarate valgono ora anche per i campi senza riga.
- **Segnaposto:** tolti tutti (profilo, diagnostica dello Script, Computed). **Vecchi costruttori:** non più nell'API di `Fields`; restano dentro il catalogo come parti.
- **Specifica:** `docs/SPECIFICA_INSPECTOR_COMPONENTI.md` aggiornata con la nuova versione (§4.18, §4.17 col solo pulsante) e le note di Segmento al §9.

**Non ancora fatto nel foglio dati:** collegamento con la tela (evidenziare l'elemento della cella, scegliere la cella con un clic), scelta di un rettangolo di celle, ⌘C, azioni della serie (colore, ordina, sposta).

**Test nuovi:** 54.1–54.9 (`BX-inspector-fronte3`); PIANO §54.

**Suite completa:** tre difetti. Due nel 3.9.5 (Chromium e WebKit): nella riga per aggiungere una coppia di crenatura il nuovo campo testo prendeva tutta la larghezza e il segno ‰ copriva il pulsante «+» (corretto nel CSS della lista). Uno nel test nuovo 54.2 (Chromium): l'inspector ridisegnava il campo prima della verifica di «Misto» (corretto il test). Rilanciati 3.x tipografia e sezione 54: 46 su 46.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1102 | 2 | 2 | 1106 |
| webkit | 1103 | 1 | 2 | 1106 |

## 2026-12-18 — Inspector, la lista dopo i tre fronti (branch `refactoring`)

**Cosa c'è**
- **Gruppi di cursori (`number/range+group`):** le quattro voci dell'ombra esterna e di quella interna, con il valore letto in % o pt; nella barra del layout «Spaziatura» per Gerarchia (fra livelli, fra nodi) e Radiale (raggio, separazione), «Percorsi delle linee» per Ortogonale e Classi UML (griglia, distanza, pieghe).
- **Gruppi di caselle:** le due caselle «Permetti» delle Connessioni; i sì/no consecutivi delle forme Computed sotto «Opzioni», col nome accanto. Il passo di annulla di una casella di un gruppo ha il nome della casella.
- **Menu con l'anteprima (`select/preview`), dichiarati con `target`:** stile del nodo centrale del Multipart (punto, cerchio, quadrato, triangolo, etichetta; etichetta e contorno solo per «Etichetta»), tipo del messaggio di sequenza, tipo della dipendenza del Gantt. Le tre sezioni non hanno più `update()`.
- **Box del profilo** («Profilo», prima «Oggetto complesso») solo per uno Script: per gli altri oggetti complessi era un box con il solo testo d'aiuto.
- **Attività:** tolta «Intestazioni» (ripetute su ogni pagina), dalla barra e dal codice (layout e disegno); nei file vecchi il valore viene ignorato.
- **Area e Documento:** Ereditarietà e Impostazioni predefinite con un pulsante a tutta larghezza per riga (prima il testo usciva dai pulsanti, e quelli delle impostazioni erano rientrati); Sfondo con l'etichetta «Tipo». Link e azioni, Connessioni, Documento e Livello erano già col catalogo.
- **Crenatura delle coppie:** funziona (la coppia si salva e si disegna); il pulsante «+» era coperto dal segno ‰, corretto nel CSS con il fronte 3.

**Verificati senza modifiche:** ombra delle linee (solo l'esterna, quella interna è per le forme: funziona); classi, corsie, attivazioni e task nascono rettangoli sia coi comandi della barra sia disegnando con lo strumento Forma dentro il diagramma; il pannello Stencil si apre da solo solo per gli Script (la tavolozza viene dal profilo), i diagrammi UML e il Gantt non ne hanno mai avuta una.

**Test nuovi:** 55.1–55.9 (`BY-inspector-lista`); PIANO §55.

**Suite completa:** otto difetti, quattro per browser, tutti test vecchi che si aspettavano il comportamento di prima: 3.18.1–3.18.3 cercavano le voci dell'ombra come righe singole (ora sono nel gruppo di cursori) e 3.15.1 il parametro `header` delle corsie (tolto). Aggiornati e rilanciati 3.15 e 3.18: 56 su 56.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1109 | 4 | 2 | 1115 |
| webkit | 1109 | 4 | 2 | 1115 |

## 2026-12-19 — Cappio, ombre e selezione multipla (branch `refactoring`)

**Cosa c'è**
- **Cappio:** una linea da una forma alla stessa forma riceveva due punti fissi a destra mentre le estremità restavano sui magneti scelti, e il percorso attraversava la forma (era il file `self-loop.oc`). Ora è un cappio calcolato fuori da un lato della forma (`loop`: destra, sinistra, sopra, sotto), dritto o curvo, che segue la forma. Il menu «Cappio» nel riquadro Percorso sceglie il lato; «Libero» tiene i punti dell'utente. I file vecchi con i punti restano liberi finché non si sceglie un lato.
- **Angolo dell'ombra:** nel file resta la direzione della luce; l'inspector (campo e rotella) mostra dove cade l'ombra, sul lato opposto, come una bussola (0 su, 90 destra, 180 giù). Prima la rotella puntava alla luce e l'ombra cadeva dal lato opposto all'angolo scelto (`outer-shadow.oc`).
- **Ombra interna:** si vede anche su una forma senza riempimento, disegnata da sola dentro il contorno (prima non c'era niente su cui moltiplicarla).
- **Aiuto dell'ombra:** sotto i quattro cursori, una riga che spiega opacità, raggio, distanza e intensità.
- **«Consenti etichette»:** tolta, perché salvava solo un valore senza effetto.
- **Selezione multipla:** tolti i riquadri Allinea e Gruppo (i comandi sono nella barra dei Comandi). Il riquadro Gruppo di un gruppo vero resta, senza le note delle operazioni con le forme; il perché di un'operazione spenta («le forme non si toccano») è ora nel suggerimento del suo pulsante. «Allinea a: Area» con più oggetti non c'è più (un oggetto solo si allinea ancora all'area).
- **Trascinamento:** un oggetto complesso selezionato intero insieme ad altri oggetti si sposta con loro (prima i suoi nodi restavano fermi perché li mette il layout); un passo di annulla.

**Test nuovi:** 56.1–56.8 (`BZ-cappio-ombre-multipla`); PIANO §56.

**Suite completa:** due difetti, lo stesso test 3.7.1c in entrambi i browser, che si aspettava i riquadri Allinea e Gruppo nella selezione multipla: aggiornato e rilanciato con il file 33 e la sezione 56 (32 su 32).

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1120 | 1 | 1 | 1122 |
| webkit | 1120 | 1 | 1 | 1122 |

## 2026-12-19 — Barra dei Comandi a minipannelli (branch `refactoring`)

**Cosa c'è**
- **Minipannelli:** i comandi collegati stanno in un riquadro con il titolo sopra e le icone dentro, ognuna col suo nome breve: **Seleziona** (Simili, Collegati), **Porta** (Davanti, Avanti, Indietro, Dietro), **Combina** (Unione, Interseca, Sottrai), **Allinea** (Sinistra, Centro O, Destra, Alto, Centro V, Basso), **Distribuisci** (In colonna, In riga), **Rendi uguale** (Larghezza, Altezza). Un pannello è un'unità: sta tutto nella riga o tutto in «Altro»; il nome intero del comando resta nel suggerimento.
- **Posto nella riga:** prima Elimina e Duplica, poi i comandi importanti, poi gli altri; la prima unità che non entra manda in «Altro» anche le successive (un comando minore non prende il posto di un pannello).
- **Coppie esclusive:** Blocca o Sblocca (Sblocca quando tutto è bloccato), Raggruppa o Separa (Separa quando la selezione è un gruppo).
- **Duplica e Elimina:** Elimina è sempre l'ultima icona, Duplica la penultima. Duplica nella barra fa una copia accanto alla selezione e apre le copie in griglia (righe, colonne, passi), come dopo un trascinamento con ⇧⌥; Annulla tiene la sola copia. ⌘D resta la copia veloce.

**Test nuovi:** 57.1–57.4 (`C0-barra-minipannelli`); PIANO §57.

**Suite completa:** quattro difetti, due per browser, test vecchi che si aspettavano il comportamento di prima: 0.9.1 (i nomi «Primo piano» e «Sfondo», ora «Davanti» e «Dietro» nel pannello Porta) e 17.1 (l'ordine di Elimina, ora 999). Aggiornati e rilanciati con i file 00, A0 e C0 (118 su 118).

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1123 | 2 | 1 | 1126 |
| webkit | 1123 | 2 | 1 | 1126 |

## 2026-12-19 — Barra dei Comandi: priorità per tipo, minipannelli dei layout, larghezze fisse (branch `refactoring`)

**Cosa c'è**
- **Ordine di priorità per tipo di selezione:** forma (Modifica punti, Seleziona, Ordine nel livello, Stile), linea (Etichetta, Inverti, Seleziona, Ordine, Stile; Stacca in «Altro»), multipart (+ Ramo, Ordine, Stile), testo (Adatta al testo, Ordine, Seleziona, Stile), più forme (Raggruppa/Separa, Allinea, Distribuisci, Combina, Ordine, Rendi uguale, Stile, Collega). In fondo sempre Duplica, Blocca o Sblocca, Elimina; quando il primo pannello non ci sta cedono il posto Blocca, poi Duplica.
- **Minipannelli nuovi:** «Ordine nel livello» (era «Porta»), «Stile» (Copia, Incolla), «Oggetto Computed» (Script, In libreria, In disegno).
- **Oggetti complessi:** le operazioni del layout sono un minipannello col nome dell'oggetto (Gerarchia, Radiale, Ortogonale, Classi UML, Sequenza, Attività, Gantt), primo nella riga, con In disegno; divisore fra le aggiunte e le altre operazioni in Sequenza, Attività e Gantt. Tolti «Modifica parti» (si entra con un secondo clic) e la scritta viola. Negli Script il pannello ha le varianti «+ Tipo» del profilo; poi Modifica profilo. Le operazioni dei layout sono comandi del registro (applicabilità, abilitazione, nome che cambia come Collassa/Espandi, icona).
- **Radiale:** tolta la scelta della radice; è sempre automatica (una radice scelta nei file vecchi non conta).
- **Mermaid ed Excel:** l'icona del formato più piccola con la freccia di esportazione.
- **Stile:** tessere larghe quanto il nome, su una riga sola (in italiano e in inglese); le icone fuori dai pannelli allineate a quelle dentro; pannelli più bassi.
- **Larghezze fisse:** 1000, 820, 620 o 480 px, la più grande che il disegno contiene.
- **Finestre strette:** sotto i 900 px l'inspector resta accanto al disegno, subito sotto la barra in alto (prima si sovrapponeva alla barra dei Comandi, 77 px più in basso, per una regola della vecchia interfaccia).

**Test nuovi:** 58.1–58.5 (`C1-barra-ordine-pannelli-layout`); PIANO §58.

**Suite completa:** un difetto per browser, il 14.5, che cliccava Collega nella riga mentre ora, ultimo nella priorità, sta in «Altro»: usa `barRun`. Rilanciati 97 e C1 (22 su 22).

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1129 | 1 | 1 | 1131 |
| webkit | 1129 | 1 | 1 | 1131 |

## 2026-12-19 — Barra dei Comandi: pannello del layout come gli altri, Script col nome del metamodello, suggerimenti sempre visibili (branch `refactoring`)

**Cosa c'è**
- **Pannello del layout:** le vecchie regole di `#layout-bar` (bordo viola della barra, stile della vecchia riga del layout) valgono ora solo per il costruttore nascosto dei parametri (`#layout-build`); il minipannello del layout ha lo stesso aspetto degli altri.
- **Script:** il minipannello porta il nome del metamodello nella lingua dell'interfaccia (es. «Goal model», «Architettura a servizi») e finisce con Script, In libreria, In disegno.
- **Suggerimenti dei tasti sempre visibili:** con la selezione, dopo «Trascinando la selezione, premi:», i tasti dello spostamento; con uno strumento di disegno «Disegnando, premi:»; con lo strumento Linea «Tracciando la linea, premi:». Durante un trascinamento (spostamento, ridimensionamento, rotazione…) quelli di quel gesto, senza frase iniziale, e il tasto premuto si accende. Su una riga sola: se non c'è posto (barra a 620 px con cinque tasti) la frase iniziale lascia il posto ai tasti.
- **Barra più compatta:** margini e riga dei tasti più bassi, così con la riga dei tasti sempre presente la barra non copre la didascalia dell'area in cima al foglio.

**Test nuovi:** 58.6–58.8; aggiornati 0.2.6, 13.1, 13.2, 13.5, 16.4 (i tasti sempre visibili) e 11.5 (titolo del pannello di uno Script).

**Suite completa:** al primo giro 2 difetti per browser (11.5, che si aspettava «Gerarchia» invece del nome del profilo; 3.5.14, dove la barra, più alta con i tasti, copriva la didascalia dell'area). Un secondo giro con più spazio sopra il foglio spostava le coordinate di molti test: tolto, e resa più compatta la barra. Terzo giro: un difetto per browser (23.1, icone dei pannelli 3 px più in alto), corretto e rilanciati B3, C0, C1 e 32 (110 su 110).

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1132 | 1 | 1 | 1134 |
| webkit | 1132 | 1 | 1 | 1134 |

## 2026-12-22 — Pannelli dentro la barra dei Comandi, stili dell'app, «Importa da…», niente riferimenti alle sagome (branch `refactoring`)

**Cosa c'è**
- **Pannelli dentro la barra:** Incolla stile, Copia multipla, Oggetti simili, Oggetti collegati e Salva sagoma si aprono fra le icone e i suggerimenti, uno alla volta. Simili e Collegati hanno Annulla, che riporta la selezione di partenza (anche Esc). La riga dei suggerimenti non è più tagliata in basso.
- **SVG come sagoma:** il rettangolo di sfondo che copre la pagina non è più un contorno.
- **Sagome:** «Salva sagoma» nella barra dei Comandi, dopo Stile. Tolti dal pannello Stili Esporta, il trascinamento e il doppio clic; tolti i riferimenti («Rendi copia»), rimandati alla 3.0. I file che ne hanno si aprono con forme normali e un avviso.
- **Stili:** quello scelto è nel documento; gli altri in «I miei stili», nell'app, senza il limite di sei.
- **Importa da…:** Design Tokens (W3C, Tokens Studio), Adobe Swatch Exchange, link di Coolors, Typespiration (dal link nell'app, dal testo incollato nel browser), codici colore e CSS.

**Test nuovi:** 59.1–59.9, 5.27–5.30; aggiornati 5.20–5.26, 4.13.9, 12.1, 12.6, 13.4, 57.4; tolto 15.4 e i casi sui riferimenti. Nativo: `cargo test` 2 su 2 (indirizzi accettati da `fetch_style_page`).

**Suite completa** (Chromium e WebKit in due processi paralleli, `ESITI_OUT` per avere un rapporto ciascuno): 0 difetti.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1134 | 0 | 1 | 1135 |
| webkit | 1134 | 0 | 1 | 1135 |

## 2026-12-22 — Linee ortogonali con le maniglie, «Angoli», «Incroci», «Specchia», parametri del layout (branch `refactoring`)

**Cosa c'è**
- **Linee ortogonali libere:** una maniglia per ogni tratto, tranne quello che arriva a una forma, dove decide il magnete. Il tratto si sposta di traverso, con l'aggancio alla griglia, alle guide e ai tratti vicini; doppio clic lo divide in due. La linea regolata a mano resta ortogonale quando le forme si spostano (campo `ortho`).
- **Percorso:** «Angoli» (0–40 pt) per le linee ortogonali, 1 pt in una linea nuova (prima 8). Tolti Elimina punto, Punto ad angolo e Rimuovi tutti: i punti si tolgono con ⌫ e dal menu contestuale.
- **Parametri del layout:** stessa griglia di etichette e controlli dell'inspector, etichette allineate a sinistra come dice la specifica, «Livelli» e «Nodi» al posto di «Tra livelli» e «Tra nodi», che si tagliavano. «Incroci» è un menu con quattro disegni. Tolto Allinea dal Gerarchico; nei file che lo usano vale ancora.
- **Specchia:** dalla Geometria alla barra dei Comandi, fra Seleziona e Ordine nel livello; con più forme o una Computed è in «Altro».

**Test nuovi:** 60.1–60.9; aggiornati i casi elencati nel PIANO §60.

**Suite completa:** 0 difetti.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1143 | 0 | 1 | 1144 |
| webkit | 1143 | 0 | 1 | 1144 |

## 2026-12-22 — Pannello «Importa da…», orientamento della pagina, agganci nell'editor punti, maniglie Bézier (branch `refactoring`)

**Cosa c'è**
- **Importa da… (Stili):** un pannello come quello di Importa, con le schede Design Tokens, Adobe ASE, Coolors e, solo nell'app, Typespiration. Anteprima di colori e font, nome dello stile, scelta fra tutto, solo i colori, solo i font.
- **Orientamento:** verticale o orizzontale nel box Dimensioni di Documento e Area (campo `orientation`). Nei `.graffle` diventa `Orientation` 1: verificato nel giro di andata e ritorno di Segmento, non in OmniGraffle.
- **Editor punti:** ⇧ in linea retta da dove il punto era; guide intelligenti con le altre forme e gli altri punti della sagoma, griglia e linee guida; ⌘ le ignora; suggerimenti dei tasti propri.
- **Maniglie Bézier:** ⌥ separa le maniglie di un punto liscio e riallinea quelle di un punto ad angolo. Prima separava soltanto, e dal secondo trascinamento in poi non cambiava più niente.

**Test nuovi:** 61.1–61.8; aggiornati 59.5–59.9.

**Suite completa:** 0 difetti.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1151 | 0 | 1 | 1152 |
| webkit | 1151 | 0 | 1 | 1152 |

## 2026-12-22 — «Importa da…» e Importa: alone del riquadro di testo (branch `refactoring`)

- **Alone:** quello del riquadro di testo era tagliato a destra e toccava il pulsante sopra, in tutti e due i pannelli. Ora la colonna gli lascia posto. Due punti anche in «Importa:», «Nome:», «Link:».
- **Test:** nuovo 59.10. Il 59.9, che finge di essere l'app, faceva partire il controllo degli aggiornamenti e ogni tanto falliva per il 404 di `latest.json`, non ancora pubblicato: ora resta fuori dalla rete.

**Suite completa:** 0 difetti.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1152 | 0 | 1 | 1153 |
| webkit | 1152 | 0 | 1 | 1153 |

## 2026-12-22 — Ordine dei box dell'inspector, box uniti, punto piccolo del Multipart (branch `refactoring`)

- **Ordine e stato iniziale** dei box per forma, connettore, Multipart e testo, come richiesti. La memoria di aperti e chiusi riparte una volta da zero.
- **Box uniti** (`Inspector.box`): Posizione del testo e tipografia, Ombra e ombra del testo, Magneti e connessioni, Sagoma riempimento e tratto (testo), Multipart con riempimento e tratto.
- **Punto piccolo:** 7 pt per quelli nuovi.
- **Difetti trovati:** il menu «Tipo» dell'ombra del testo non faceva niente se l'ombra non c'era mai stata; l'icona del Multipart nell'intestazione era la scritta «hub» tagliata.

**Test:** nuovi 62.1–62.6; aggiornati quelli che usavano i box di prima.

**Suite completa:** un difetto per browser, tutti e due nei test.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1157 | 1 | 1 | 1159 |
| webkit | 1157 | 1 | 1 | 1159 |

- 6.5 (chromium): oltre il tempo massimo, instabile da prima; rilanciato passa 4 volte su 4.
- 62.5 (webkit): il test leggeva l'inspector prima che si ridisegnasse. Corretto: la sezione 62 ripetuta 5 volte passa sempre.

## 2026-12-22 — Selezione multipla nello stesso ordine, ritocchi al pannello Stili (branch `refactoring`)

- **Selezione multipla:** ordine e box uniti della forma, poi Percorso ed Etichetta; con sole linee l'ordine del connettore.
- **Stili:** il link del selettore di sistema è coperto dal campo colore vero (prima il campo era nascosto e alcuni browser non lo aprivano); «Importa SVG…» con la freccia verso il basso; Coolors con descrizione e link, senza «Importa:»; in ogni scheda «Nuovo stile» o «Sostituisci in «…»».
- **Non verificato dai test:** la finestra dei colori del sistema, che i test non vedono.

**Test:** nuovo 59.11; aggiornati 2.3.1–2.3.4, 3.7.1c, 5.16, 59.6, 59.9, 62.5.

**Suite completa:** un difetto per browser, lo stesso.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1158 | 1 | 1 | 1160 |
| webkit | 1158 | 1 | 1 | 1160 |

- 3.7.1c si aspettava i box di prima nella selezione multipla: aggiornato, la sezione 33 passa nei due browser.

## 2026-12-22 — Segni diversi per i colori di riempimento, tratto e testo (branch `refactoring`)

- **Campo e palette:** rettangolo pieno per il riempimento, linea per il tratto, «Aa» per il testo; la palette ha nel titolo il segno e il nome. I colori molto chiari di linee e testi hanno un contorno sottile.
- **Interruttore:** Impostazioni ▸ Generale, acceso in partenza; spento, i campi tornano come prima.

**Test:** nuovi 63.1–63.3.

**Suite completa:** 15 test oltre il tempo massimo, nessun controllo fallito.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1155 | 7 | 1 | 1163 |
| webkit | 1154 | 8 | 1 | 1163 |

- Chromium 34.8–34.10 e 52.2–52.5, WebKit 3.17.7–3.17.10 e 6.4–6.7: 30 secondi scaduti, quasi sempre già all'apertura della pagina, in gruppi vicini. Probabile rallentamento del computer.
- Rilanciate per intero le sezioni toccate (chromium 34 e 52, webkit 3.17 e 6): 42 test, tutti passati. La suite completa non è stata ripetuta.

## 2026-12-22 — Pannelli dei campi che si richiudono, Tastiera a schede (branch `refactoring`)

- **Campi con pannello** (colori, forma, carattere, tratteggio): il secondo clic chiude il pannello; prima lo chiudeva e lo riapriva subito.
- **Impostazioni ▸ Tastiera:** sette schede per concetto, due colonne, senza scorrimento; la ricerca guarda in tutte.
- **Tasti del trascinamento:** tolta la sezione e la possibilità di cambiarli; valgono sempre quelli di partenza, anche per chi li aveva cambiati.

**Test:** nuovo 63.4; riscritto 49.3, aggiornato 49.4.

**Suite completa:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1163 | 0 | 1 | 1164 |
| webkit | 1163 | 0 | 1 | 1164 |

## 2026-12-22 — Pannelli che si ritirano, Comandi più asciutto, Crediti, icona nuova (branch `refactoring`)

- **Pannelli di sinistra:** un pulsante in alto a destra li ritira; si riaprono dalla barra.
- **Comandi:** tolti ricerca, comandi rapidi e sezione Aiuto; «Crediti» è la prima voce.
- **Crediti:** icona, versione, autore e ruoli, agenti di sviluppo, GitHub, licenza.
- **Icona:** la versione chiara nuova per app, favicon e Crediti, uguale con tema chiaro e scuro; tolte le icone scure.
- **Non verificato:** l'icona nell'app costruita (controllata solo la compilazione, `cargo check`).

**Test:** riscritti 0.6.1, 0.7.5, 0.7.6; aggiornati 0.6.2–0.6.4, 0.7.4, 4.4.9, 4.4.11 e i test che usavano la ricerca dei comandi.

**Suite completa:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1163 | 0 | 1 | 1164 |
| webkit | 1163 | 0 | 1 | 1164 |

## 2026-12-22 — Icona scura per app, favicon e Crediti (branch `refactoring`)

- La versione scura della nuova icona sostituisce quella chiara ovunque: a 16 pixel è la sola in cui le barre si distinguono.
- App ricompilata (2.0.0): il pacchetto contiene la nuova icona e si avvia.

**Suite completa:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1163 | 0 | 1 | 1164 |
| webkit | 1163 | 0 | 1 | 1164 |

## 2026-12-22 — Windows e Linux, versione 2.0.0-beta.1 (branch `refactoring`)

- Tasti scritti Ctrl/Alt/Shift fuori dal Mac; su Windows e Linux niente menu nativo: comandi e scorciatoie nella pagina, con «Apri recente» e «Salva col nome» nei Comandi.
- App: niente console su Windows, chiusura con l'ultima finestra, aggiornamento dopo le domande sui documenti, icona `.ico`, macOS 12 come minimo.
- Pacchetti compilati e provati su GitHub Actions (`.github/workflows/release.yml`). La prima prova su Windows ha mostrato una finestra più grande di uno schermo piccolo: corretta.
- Nuovi test: 64.1–64.5. Nella 51 la versione attesa viene da `package.json`.

**Suite completa:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1168 | 0 | 1 | 1169 |
| webkit | 1168 | 0 | 1 | 1169 |

**Dopo le prove su GitHub:** scorciatoie riconosciute anche quando il sistema non dà la posizione del tasto (64.6). Suite completa: 1169 OK e nessun difetto in Chromium e in WebKit. Quarta prova dei pacchetti riuscita su macOS (Apple e Intel), Windows e Linux; il pacchetto per Apple silicon, compilato su Intel, è stato avviato sul Mac di sviluppo.

## 2026-12-22 — Manuale e README della 2.0; due difetti trovati facendo le immagini

- **Linee ortogonali da un magnete o una porta di un lato:** se le forme erano più distanti nell'altra direzione, la linea correva lungo il bordo. Ora esce e arriva ad angolo retto (`orthoRoute`, `sideAxis` in `js/model.js`); fra lati di direzione diversa fa un angolo solo. Test 60.10.
- **Proprietà da aggiungere:** per una linea compariva l'identificatore «line-connections»; ora «Connessioni». Test 62.7.
- Manuale inglese riscritto (15 capitoli, 10 immagini nuove): link, ancore, ricerca e larghezza su telefono controllati con uno script; l'esempio Lua è stato eseguito nell'app.
- Non provato: associazione dei file `.oc` su Linux con AppImage e `.deb`.

**Suite completa:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1171 | 0 | 1 | 1172 |
| webkit | 1171 | 0 | 1 | 1172 |

## 2026-12-26 — Versione 2.0.0

- Versione portata a 2.0.0; note della release completate, con una pagina separata per GitHub (`docs/release-notes/2.0.0.release.md`) e lo zip del manuale (`scripts/package-manual.py`).
- Pagina del sito: pulsanti in alto, novità della 2.0, anteprima per i social. Vista a larghezza da computer e da telefono; manuale e web app 1.0 invariati.

**Suite completa:** nessun difetto.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1171 | 0 | 1 | 1172 |
| webkit | 1171 | 0 | 1 | 1172 |

**Dopo la pubblicazione:** aggiornamento dall'app dalla 2.0.0-beta.1 alla 2.0.0 riuscito sul Mac di Luca. Immagini ed esempi del README (`assets/readme`) restano fuori dall'app e dallo zip web; zip web identico a quello pubblicato. I tre esempi `.oc` del README si aprono senza errori.

## 2026-12-26 — Annulla dopo un documento di prova (branch `refactoring`)

- **Difetto della 2.0.0:** con la storia di Annulla piena (200 passi), aprire l'elenco dello strumento Modello o importare da Mermaid un diagramma ER lasciava nella storia un passo del documento di prova; ⌘Z mostrava quello al posto del disegno, che restava fra i passi di Ripeti.
- **Causa:** `inScratch` e `diagramPreview` ripristinavano la lunghezza della storia e non il contenuto; a 200 passi la lunghezza non cambia.
- **Correzione** in `js/app/diagrams.js`: si conserva una copia della storia; `diagramPreview` passa da `inScratch`, senza più codice doppio.
- **Test 65.1 e 65.2** (nuovi): i casi a storia piena falliscono sul codice precedente e passano con la correzione, in Chromium e WebKit.

**Suite completa**, con i due browser in parallelo:

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1173 | 1 | 1 | 1175 |
| webkit | 1174 | 0 | 1 | 1175 |

Il DIFETTO in Chromium è il caso 7.7, che ha superato i 30 secondi con il computer molto carico. Ripetuto da solo passa 5 volte su 5 in circa un secondo, e passa l'intero file `61-omnigraffle` (19 casi): nessun difetto del codice.

## 2026-12-26 — F1, transazioni e avvisi (branch `ottimizzazione`)

- **Nuovo modulo** `js/app/edit.js`: `App.edit`, `App.begin`, `App.on(canale)`, `App.notify`, `App.dropStep`; vi si spostano `checkpoint`, `undo`, `redo` e `changed`.
- **Convertiti** inspector, livelli, stili, sagome, parametri dei layout, Computed e tabella dei dati. Le chiamate a `checkpoint()` rimaste sono 128.
- **Cambia per chi usa l'app:** un'azione dell'inspector senza effetto non crea più un passo di Annulla; un clic su una maniglia senza trascinare non svuota più Ripeti.
- **Difetto introdotto e corretto durante la fase:** il pannello di un Computed si ricostruiva mentre si trascinava un suo cursore (`computed-ui.js`, confronto con `gesture`). Trovato dal caso 34.1.
- **Test 66.1–66.10** (nuovi).

**Suite completa**, quattro parti in parallelo:

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1184 | 0 | 1 | 1185 |
| webkit | 1184 | 0 | 1 | 1185 |

**Nota sul metodo:** la suite va eseguita con le tracce della configurazione (`retain-on-failure`). Con `--trace=off` alcuni casi (3.1.geo-8, quadrante del gradiente, 34.2, 62.4 e altri) diventano instabili, anche sul codice precedente a F1.

## 2026-12-26 — F2, immagini condivise e ridisegno parziale (branch `ottimizzazione`)

- **Moduli nuovi:** `js/images.js` (una copia di ogni immagine; passi di Annulla senza immagini) e `js/scene.js` (si sostituiscono solo gli oggetti il cui disegno è cambiato). Formato dei file ed esportazione invariati.
- **Misure** prima e dopo in `ANALISI_DUE_PRODOTTI.md` §5, ripetibili con `node scripts/misura-disegno.mjs`. Con 200 oggetti e la stessa texture, un cambio di colore passa da 351 a 25 ms in Chromium e da 1 214 a 17 ms in WebKit; un passo di Annulla da 57–82 MB a 140 KB. Il ridisegno completo di 10 000 forme in Chromium peggiora da 125 a 146 ms.
- **Verifica estesa** (`SCENE_CHECK=1`, tutti i casi in Chromium): dopo ogni disegno lo schermo è uguale a un ridisegno completo, nessuna differenza. Con questa opzione 8.2.1 e 8.2.2 falliscono per l'avviso dell'iframe protetto, che rifiuta anche lo script della verifica; senza, passano.
- **Test esistente modificato:** 0.5.3 (pinch) contava le riscritture di `#content` e ne voleva una alla fine del gesto. Ora un disegno senza differenze non riscrive nulla: il caso conta le chiamate a `App.render()`, con lo stesso intento (nessuna durante il gesto, una alla fine).
- **Test 67.1–67.10** (nuovi).

**Suite completa**, quattro parti in parallelo:

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1194 | 0 | 1 | 1195 |
| webkit | 1194 | 0 | 1 | 1195 |

Non provata nell'app impacchettata (Tauri), dove le immagini sullo schermo usano ora indirizzi `blob:`.

## 2026-12-26 — F3, strumenti e menu in un registro (branch `ottimizzazione`)

- **Strumenti:** `js/tools/tools.js` (registro `Tools`) e nove file, che descrivono i 17 strumenti. `app.js`, `modern.js`, `commandbar.js`, `chooser.js`, `render.js` e `documents.js` non ne nominano più nessuno. `app.js` scende da 1 432 a 1 104 righe.
- **Menu:** `js/menus.js` (registro `Menus`) e `js/menu-layout.js` (disposizione, per id); in `ui.js` restano le voci.
- **Confronto prima e dopo:** menu, scorciatoie, elenco degli strumenti, id dei comandi e pulsanti della barra, estratti dall'app in Chromium, sono identici.
- **`checkpoint()`:** da 128 a 112. Le azioni convertite che non cambiano nulla non lasciano più un passo di Annulla (pennello sullo stesso stile, nome uguale).
- **Test esistente modificato:** solo il limite del 66.10, abbassato da 128 a 112.
- **Test 68.1–68.7** (nuovi).

**Suite completa**, quattro parti in parallelo:

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1201 | 0 | 1 | 1202 |
| webkit | 1201 | 0 | 1 | 1202 |

Non provata nell'app impacchettata (Tauri), menu nativo compreso.

## 2026-12-26 — F4, layout, tipi e moduli (branch `ottimizzazione`)

- **Layout:** `Layout.define` in `js/layout.js`; i quattro del motore e il Gantt si registrano allo stesso modo.
- **Tipi:** `Kinds.diagram` e `Kinds.drawing` in `js/kinds.js`. Gantt (`js/gantt-app.js`), UML e sequenze (`js/uml.js`, `js/app/uml.js`), profili (`js/app/script.js`) e Mermaid (`js/mermaid*.js`) sono moduli: tolti dalla pagina, l'app parte e disegna.
- **Factory:** `js/objects.js`; nessun altro file crea forme, testi o linee da sé.
- **Confronto prima e dopo:** documento, SVG, schermo, barra e inspector degli otto tipi, in più momenti, sono identici in Chromium; cambia solo l'ordine interno di registrazione di comandi e tipi.
- **`checkpoint()`:** da 112 a 103.
- **Test esistente modificato:** solo il limite del 66.10, abbassato da 112 a 103.
- **Test 69.1–69.8** (nuovi, 11 casi: il 69.2 ne ha uno per modulo).

**Suite completa**, quattro parti in parallelo:

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1212 | 0 | 1 | 1213 |
| webkit | 1212 | 0 | 1 | 1213 |

Non provata nell'app impacchettata (Tauri).

## 2026-12-26 — Versione 2.0.1

- **Contenuto:** correzione di Annulla (F0), fasi F1–F4, gruppo in modifica conservato cambiando scheda (`js/documents.js`).
- **Test 70.1** (nuovo). **Test esistenti modificati:** 51.1 e 51.9, che contenevano il numero di versione 2.0.0 e 2.0.1.
- **App impacchettata:** l'autoverifica (`js/selftest.js`) controlla ora anche un'immagine: indirizzo `blob:` sullo schermo, Annulla e Ripeti, file salvato e riaperto, PNG esportato. Su macOS (Apple silicon) riesce, con il menu nativo completo.

**Suite completa**, quattro parti in parallelo:

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1213 | 0 | 1 | 1214 |
| webkit | 1213 | 0 | 1 | 1214 |

## 2026-12-26 — F6, il core senza interfaccia (branch `core`)

- **Contenuto:** `core.json`, `js/shell.js`, `js/segmento-shell.js`, `js/inspector-objects.js`, `css/core.css`.
- **Test 71.1–71.7** (nuovi). Il 71.6 è stato provato anche al contrario: una chiamata a `CommandBar` aggiunta in un file del core lo fa fallire. Nessun test esistente modificato.
- **Stili:** quelli calcolati di 970 elementi dell'area di disegno, in chiaro e in scuro, identici prima e dopo.
- **Corretto:** «= N oggetti» nel riquadro delle misure era in italiano anche con l'interfaccia in inglese.
- **Non provata** l'app impacchettata.

**Suite completa**, quattro parti in parallelo:

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1220 | 0 | 1 | 1221 |
| webkit | 1220 | 0 | 1 | 1221 |

## 2026-12-26 — Identità dell'app e scelta dei file (branch `core`)

- **Contenuto:** `js/product.js` (nome, estensione, prefisso delle preferenze), `App.pickFile`, licenze in `core.json`, `CLAUDE.md`.
- **Test 71.8 e 71.9** (nuovi). Nessun test esistente modificato.
- **Difetto corretto:** nel browser senza `showOpenFilePicker`, «Apri» a volte non apriva la finestra di scelta. Il caso 6.10 falliva 8 volte su 48 (anche sul codice precedente), dopo la correzione 0 su 60.
- **Suite completa:** 1221 OK, 1 DIFETTO, 1 NON IMPL su 1223 in ciascun browser. Il difetto era il 5.11: `pickFile` metteva un attributo `accept` vuoto. Corretto; rilanciati i 10 file di test che scelgono un file, 231 su 231 in Chromium e in WebKit. La suite intera non è stata ripetuta dopo questa correzione di una riga.

## 2026-12-26 — Fondali generati dagli oggetti di un livello (branch `core`)

- **Contenuto:** `Kinds.backdrop` (js/kinds.js): disegno sotto e sopra un livello, calcolato dai suoi oggetti anche durante il trascinamento, mai salvato nel file. Lo usa SegmentoMap per muri e tratteggi; Segmento non ne registra.
- **Test 71.10** (nuovo). Nessun test esistente modificato.
- **Non provata** l'app installata.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1223 | 0 | 1 | 1224 |
| webkit | 1223 | 0 | 1 | 1224 |

## 2026-12-27 — Riempimento a reticolo (branch `core`)

- **Contenuto:** `js/patterns.js` (undici motivi), `fill.type: "pattern"` nel disegno, nell'inspector, in «Seleziona simili», in PDF ed EPS come linee vettoriali. Formato 1.3 per i documenti che lo usano.
- **Test 72.1–72.5** (nuovi). **Test esistente modificato:** il 6.6 usava 1.3 come versione futura; ora usa 1.4.
- **Controllo visivo:** gli undici motivi in Chromium, WebKit e nel PDF.
- **Non provata** l'app installata.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1228 | 0 | 1 | 1229 |
| webkit | 1228 | 0 | 1 | 1229 |

## 2026-12-27 — Aggancio dal centro (branch `core`)

- **Contenuto:** capacità `snapEdges` in `js/kinds.js`. Un tipo che la ritira, quando viene trascinato, si aggancia alla griglia dal centro e non dal bordo. In Segmento nessun tipo la ritira: il comportamento non cambia. Serve ai simboli di SegmentoMap.
- **Test 71.11** (nuovo). Nessun test esistente modificato.
- **Non provata** l'app installata.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1229 | 0 | 1 | 1230 |
| webkit | 1229 | 0 | 1 | 1230 |

## 2026-12-28 — File aperto dal Finder con l'app chiusa (Mac)

- **Difetto:** avviando Segmento da un documento si aprivano due finestre, e quella vuota copriva il documento. macOS consegna il file prima della fine dell'avvio, che poi creava comunque una finestra vuota.
- **Correzione:** `src-tauri/src/main.rs`: la finestra vuota si crea solo se non ce n'è già una.
- **Prova sull'app costruita** (la suite GUI non copre l'avvio nativo): 2.0.0 dal file, 2 finestre; corretta dal file, 1 finestra con il documento (tre volte); corretta senza file, 1 finestra vuota.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1229 | 0 | 1 | 1230 |
| webkit | 1229 | 0 | 1 | 1230 |

## 2026-12-29 — Puntatore sulle maniglie di un oggetto ruotato (core)

- **Difetto:** le maniglie di un oggetto ruotato mostravano il puntatore della posizione non ruotata; a un quarto di giro le frecce erano invertite. Trovato lavorando a SegmentoMap.
- **Correzione:** `js/render.js`: con una rotazione il puntatore segue la direzione della maniglia sulla pagina, a passi di 45°. Senza rotazione vale ancora `css/core.css`.
- **Test 71.12** (nuovo). Nessun test esistente modificato.
- **Non provata** l'app installata.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1230 | 0 | 1 | 1231 |
| webkit | 1230 | 0 | 1 | 1231 |

## 2026-12-30 — Zoom sotto il 10% per le pagine molto grandi (core)

- **Difetto:** lo zoom si fermava al 10%, quindi una pagina molto grande non si vedeva mai intera. Trovato lavorando alle metropoli di SegmentoMap.
- **Correzione:** `js/app.js` (`minZoom`): il minimo resta il 10%, o meno quando serve per vedere tutta la pagina; `js/app/files.js` salva e ritrova anche questi valori.
- **Test 71.13** (nuovo). Nessun test esistente modificato.
- **Non provata** l'app installata.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1231 | 0 | 1 | 1232 |
| webkit | 1231 | 0 | 1 | 1232 |

## 2026-12-30 — Puntatore della rotazione su un oggetto ruotato (core)

- **Difetto:** con ⌘ premuto gli angoli di un oggetto ruotato giravano l'oggetto, ma mostravano ancora le frecce del ridimensionamento. Nato con la correzione del 71.12: il puntatore scritto sulla maniglia vinceva sulla regola di `css/core.css`. Trovato lavorando a SegmentoMap.
- **Correzione:** `css/core.css`: con ⌘ premuto vale il puntatore della rotazione, qualunque sia l'angolo.
- **Test 71.14** (nuovo). Nessun test esistente modificato.
- **Non provata** l'app installata.

| Browser | OK | DIFETTO | NON IMPL | Totale |
|---|---:|---:|---:|---:|
| chromium | 1232 | 0 | 1 | 1233 |
| webkit | 1232 | 0 | 1 | 1233 |

## 2026-12-31 — Versione 2.1.0, pubblicata

- **Contenuto:** numero di versione, note (`docs/release-notes/2.1.0*.md`), manuale e README. I test 51.x sugli aggiornamenti seguono la versione corrente invece di numeri fissi.
- **Difetto del sito:** pubblicando la 2.0.1, `scripts/build-pages.mjs` aveva tolto dalla web app la riga che carica gli esempi della home (`example.js`). Ora la rimette. Nella copia locale del sito 2.1 si aprono 17 esempi, compresi due delle mappe.
- **Pacchetti:** prova su GitHub 52948512652 riuscita su macOS (Apple e Intel), Windows e Linux; firme valide.
- **App per Apple silicon, provata sul Mac:** aperta da un documento, una sola finestra; senza documento, una sola finestra; preferenze conservate. Non provati a mano salvataggio ed esportazione nell'app.
- **Suite completa** in quattro parti, con i test di SegmentoMap in corso sullo stesso computer: 2435 OK, 29 tempi scaduti, 2 NON IMPL. Rilanciati per intero gli 8 file coinvolti: resta un tempo scaduto (1.2.1 in WebKit), che da solo passa 3 volte su 3 in 10–13 s. Nessun risultato sbagliato.
- **Pubblicazione:** release `v2.1.0`, sito con web app e manuale 2.1, link della home e `latest.json`; 1.0 e 2.0 conservati. Riparati anche gli esempi nella web app 2.0 online.
