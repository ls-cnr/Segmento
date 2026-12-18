# Specifica Inspector · componenti, registrazione, gestione

> **Copia di lavoro di Segmento** (2026-12-18). Rispetto all'originale di Claude Design ci sono le scelte prese
> dopo la verifica del codice; sono segnate con «*Segmento:*» e riassunte nel §9.

Istruzioni per implementare l'inspector dell'editor di diagrammi. Il documento descrive cosa fare e come deve comportarsi l'interfaccia; non contiene codice. Le scelte di implementazione (framework, nomi interni, strutture dati) restano a chi sviluppa, purché il risultato rispetti queste regole.

Riferimenti visivi, nel design «OmniGraffle per Tauri», pagina «Editor Diagrammi Redesign»:

- **Turno 9 · catalogo per l'implementazione**: una tessera per ogni variante di ogni componente, con il suo nome. I nomi delle tessere sono quelli usati in questo documento. I numeri «§4.x» delle tessere rimandano alle sezioni qui sotto.
- **Turno 8 · parte 3, «Box ricostruiti»**: sei inspector completi (forma, testo libero, linea, immagine, Gantt, radiale) costruiti solo con questi componenti.
- **Specifica UI - Editor Diagrammi.md**: struttura della finestra, token generali, comportamento della selezione. Questo documento la completa per la parte inspector e, dove le due cose non coincidono, prevale questo.

Come leggere i nomi delle varianti: `tipo/variante+opzione:stato`. Il **tipo** è il componente (number, color…). La **variante** cambia l'aspetto o la struttura (single, pair…). L'**opzione** aggiunge un elemento (slider, link). Lo **stato** dipende dai dati o dall'interazione e non si richiede (focus, mixed, error, disabled, open). Esempio: `number/pair+link:off` è il campo numerico, variante coppia, con collegamento, in questo momento scollegato.

---

## 1. Come funziona l'inspector dinamico

### 1.1 Chi fa cosa

L'inspector non conosce gli oggetti del diagramma. Sono gli elementi grafici dell'app (forma, linea, testo libero, immagine, oggetti complessi come Gantt e Radiale, area, documento) a dire cosa mostrare, attraverso una **richiesta** (o «descrittore»). L'inspector riceve le richieste, le unisce quando la selezione contiene più oggetti, disegna i componenti e applica le modifiche agli oggetti.

Gli elementi grafici **non disegnano mai controlli propri**: chiedono componenti del catalogo per nome di tipo e variante. Non scelgono colori, misure, ordine dei box o posizione dei popup: queste cose le decide l'inspector secondo questo documento. Se un elemento ha bisogno di un controllo che il catalogo non ha, si aggiunge un nuovo componente al catalogo (con varianti nominate, campione nel design e una sezione come quelle del §4), e poi lo si richiede; non si fanno eccezioni locali.

### 1.2 I tre livelli di registrazione

1. **Catalogo dei componenti** (fornito dall'inspector). I diciotto tipi del §4: header, box, layout, number, color, font, shape, select, segmented, toggles, checkbox, buttons, list, date, file, tags, data, text. Ognuno sa disegnarsi, gestire gli eventi e leggere e scrivere il proprio valore.
2. **Box condivisi** (registrati una volta, all'avvio). Ogni box ha un identificatore fisso (per esempio «stroke» per Tratto) e contiene le richieste dei suoi componenti, nell'ordine in cui compaiono. Lo stesso box è usato da tutti gli elementi che hanno quella proprietà: così il Tratto di una forma e quello di una linea sono identici. L'elenco e il contenuto sono nel §5.
3. **Richiesta dell'elemento** (registrata per ogni tipo di elemento). Dice: quale intestazione mostrare, quali box condivisi sono presenti, quali proprietà facoltative si possono aggiungere, ed eventuali box propri dell'elemento (per esempio «Parametri di layout» del Gantt). L'elenco è nel §6.

L'elemento registra la sua richiesta una volta, all'avvio, associata al suo tipo. L'inspector la interroga ogni volta che cambia la selezione o cambia un oggetto selezionato; la richiesta può quindi dipendere dallo stato dell'oggetto (per esempio il box Immagine c'è solo se l'oggetto ha un'immagine).

### 1.3 Il ciclo

1. Cambia la selezione (o un oggetto selezionato viene modificato, anche da altri canali: canvas, annulla, pannello Stili).
2. Per ogni oggetto selezionato l'inspector ottiene la richiesta del suo tipo.
3. Unisce le richieste (§1.4) e legge i valori di ogni componente da ogni oggetto.
4. Disegna intestazione, box e componenti. Lo stato aperto o chiuso dei box è quello ricordato (§1.9).
5. L'utente cambia un valore. Il componente produce una modifica che l'inspector applica a tutti gli oggetti selezionati come **un solo passo di annulla** (§1.6).
6. Gli oggetti cambiano, il canvas si aggiorna e l'inspector rilegge i valori (punto 3), senza perdere il focus del controllo in uso.

### 1.4 Selezione multipla: come si uniscono le richieste

- **Box**: compare solo se è presente nella richiesta di tutti gli oggetti selezionati. Un box facoltativo (Ombra, Immagine…) compare se tutti gli oggetti hanno quella proprietà; se manca anche a uno solo, compare il chip «+ Ombra» e un clic aggiunge la proprietà agli oggetti che non l'hanno.
- **Componente dentro un box**: compare se tutti gli oggetti lo richiedono con lo stesso identificatore, lo stesso tipo e la stessa variante. Se i vincoli differiscono (minimi, massimi, opzioni), vale il più restrittivo: intersezione degli intervalli, intersezione delle opzioni.
- **Valore**: si legge da ogni oggetto. Se tutti i valori sono uguali, il componente mostra quel valore; altrimenti è nello stato `:mixed` (§1.11). Due numeri sono «uguali» se differiscono meno di metà dell'ultimo decimale mostrato.
- **Attivo/disattivo**: se anche un solo oggetto dichiara il componente non modificabile, il componente è `:disabled`.
- **Scrittura**: una modifica vale per tutti gli oggetti selezionati, in un solo passo di annulla. I cambiamenti relativi (pulsanti − e +, frecce della tastiera) si applicano a ogni oggetto partendo dal suo valore; quelli assoluti (valore scritto, cursore, scelta da palette o elenco) impostano lo stesso valore su tutti.
- **Intestazione**: con più oggetti la costruisce l'inspector (icona `select_all`, «N oggetti», «Proprietà comuni», chip dei tipi), come nella Specifica UI §2.1.

### 1.5 Collegamento ai dati

Ogni componente con un valore indica la **proprietà collegata**: il percorso della proprietà nel modello dell'oggetto (per esempio «stile.tratto.spessore»). Quando il valore non corrisponde a una sola proprietà (per esempio la dimensione di un oggetto ruotato, o il colore di tutte le parti di un oggetto complesso), l'elemento fornisce invece una **regola di lettura** e una **regola di scrittura**; l'inspector le usa al posto del percorso.

Unità:

- Il modello conserva le misure in un'unità sola, la stessa per tutto il documento (si consiglia il punto tipografico, pt).
- Un campo con unità «lunghezza» mostra e accetta i valori nell'unità del documento (pt o mm, come scelto nell'Area o nel Documento) e converte in lettura e in scrittura.
- Percentuali, gradi e millesimi (‰) non si convertono. Per ogni proprietà va stabilito una volta se il modello conserva la percentuale da 0 a 1 o da 0 a 100: la conversione la fa la regola di lettura e scrittura, non il componente.

### 1.6 Modifiche e annulla

- Ogni modifica passa dal sistema di comandi dell'app: niente scritture dirette sugli oggetti.
- **Un gesto = un passo di annulla**, con il nome della proprietà («Spessore», «Colore del riempimento»), così il menu Modifica può dire «Annulla Spessore».
- Gesti continui (trascinare un cursore, la maniglia del quadrante, il prefisso di un campo; tenere premuto − o +): durante il gesto gli oggetti si aggiornano dal vivo come anteprima; alla fine diventano un solo passo. **Esc durante il gesto** annulla l'anteprima e riporta il valore di partenza.
- Pressioni ripetute delle frecce sullo stesso campo si uniscono in un solo passo finché il campo non perde il focus.
- Un valore non valido non produce nessuna modifica (§4.4, «Errore»).

### 1.7 Ordine dei box

L'ordine è fisso e non dipende dall'elemento. Un box assente non cambia l'ordine degli altri.

| Posizione | Identificatore | Titolo |
|---|---|---|
| 1 | parameters | Parametri di layout (solo oggetti complessi) |
| 2 | geometry | Geometria |
| 3 | shape | Sagoma |
| 4 | fill | Riempimento |
| 5 | stroke | Tratto |
| 6 | path | Percorso |
| 7 | arrowheads | Punte |
| 8 | label | Etichetta |
| 9 | connections | Connessioni |
| 10 | text | Testo |
| 11 | typography | Tipografia |
| 12 | textPosition | Posizione testo |
| 13 | image | Immagine |
| 14 | tableData | Dati (tabella di un grafico, §4.17) |
| 15 | shadow | Ombra |
| 16 | textShadow | Ombra testo |
| 17 | magnets | Magneti |
| 18 | data | Dati oggetto |

Un box proprio di un elemento che non è «parameters» va dichiarato con la posizione rispetto a questo elenco (per esempio «dopo Testo»).

### 1.8 Proprietà facoltative

Ombra, Ombra testo, Immagine, Etichetta, Magneti, Dati oggetto (e Riempimento e Tratto per i tipi dove la Specifica UI li indica tra quelli da aggiungere) sono **facoltative**: un oggetto può non averle.

- Se l'oggetto non ce l'ha, non compare il box ma il chip «+ Nome» nell'area «Aggiungi proprietà» in fondo all'inspector (`addProperty`, §4.3).
- Il clic sul chip aggiunge la proprietà con i valori predefiniti (dallo stile del documento), apre il box e porta il focus sul suo primo controllo. È un passo di annulla.
- **Come si toglie: da definire.** Il menu ⋯ dei box è stato eliminato, e con lui la voce «Rimuovi». Finché non si decide un modo nuovo, l'inspector non offre un comando per togliere una proprietà facoltativa.
- Non esiste un'opzione «Nessuna» nei menu Tipo per spegnere una proprietà facoltativa: si toglie la proprietà.

### 1.9 Box aperti e chiusi

- Ogni box ricorda se è aperto o chiuso, per identificatore di box, per tutta l'app (preferenza dell'utente), non per oggetto.
- Alla prima apertura di un tipo di box vale l'indicazione «aperto all'inizio» della sua registrazione (§4.2); il box «Parametri di layout» è aperto all'inizio.
- ⌥-clic sull'intestazione di un box apre o chiude tutti i box.
- Più box possono essere aperti insieme; l'inspector scorre in verticale.

### 1.10 Popup: regole comuni

Valgono per palette dei colori, elenco dei font, sagome, menu a tendina, cursore del campo numerico, quadrante dell'angolo, suggerimenti delle etichette e aiuto dell'oggetto. Il foglio dati (§4.17) non è un popup e ha regole proprie.

- Uno solo aperto alla volta: aprirne uno chiude l'altro.
- Si apre sotto la riga del controllo e **si sovrappone** all'inspector, senza spingere giù le righe. Se sotto non c'è spazio nella parte visibile dell'inspector, si apre sopra.
- Larghezza: quella del contenuto del box (264 px, allineato al margine sinistro di 14 px), tranne il quadrante dell'angolo (184 px, allineato alla colonna dei controlli).
- Aspetto: fondo bianco, angoli 8–10 px, ombra `0 0 0 1px rgba(0,0,0,.08), 0 10px 28px rgba(0,0,0,.16)`.
- Il controllo che lo ha aperto mostra lo stato `:open` (anello blu di 2 px).
- Si chiude con: Esc (il focus torna al controllo), clic fuori, scelta di una voce (per le scelte singole), cambio di selezione, scorrimento dell'inspector.
- All'apertura il focus va alla voce scelta (o alla prima). Tab chiude il popup e passa al controllo successivo.
- Animazione facoltativa di apertura in dissolvenza (al massimo 120 ms); nessuna animazione se il sistema chiede movimento ridotto.

### 1.11 Stati comuni

| Stato | Quando | Come appare |
|---|---|---|
| `:focus` | Il controllo è attivo da tastiera o si sta scrivendo | Campi: fondo bianco e anello blu di 2 px. Pulsanti, caselle, tessere: anello bianco di 2 px e blu di 2 px intorno. Intestazione di box: anello blu interno di 2 px. |
| `:mixed` | Gli oggetti selezionati hanno valori diversi | Numeri, font, sagoma, menu: la parola «Misto» in grigio #55555A. Colore: tratteggio diagonale. Cursore: binario vuoto senza maniglia. Segmentato: nessun segmento attivo. Casella: trattino. Pulsante attivabile: punto blu sotto l'icona. |
| `:error` | Il valore scritto non rispetta i vincoli | Anello rosso #B42318 di 2 px e messaggio rosso sotto la riga (§4.4). |
| `:disabled` | Il valore non si può cambiare per questa selezione | Tutto il controllo all'opacità 45 %, senza effetti al passaggio del mouse; l'etichetta resta normale. Se la richiesta dà un motivo, compare come suggerimento. |
| `:open` | Il popup del controllo è aperto | Anello blu di 2 px intorno al controllo; per la sagoma anche il fondo azzurro tenue. |

### 1.12 Accessibilità (vale per tutti i componenti)

- Ogni controllo ha un nome accessibile: l'etichetta di riga collegata al controllo, o il testo della casella, o il nome dato nella richiesta per pulsanti a icona, prefissi e segmenti a icona.
- Il focus da tastiera è sempre visibile (stati del §1.11). L'ordine di Tab segue l'ordine visivo, dall'alto in basso e da sinistra a destra.
- Bersagli di almeno 24 × 24 px: tutti i controlli sono alti 28 o 36 px.
- Contrasto: testi almeno 4,5:1 (etichette #6E6E73 su bianco 5,0:1, su #F7F7F9 4,7:1); bordi dei controlli almeno 3:1 (#8E8E93 per caselle e chip).
- Le informazioni non dipendono solo dal colore: il colore ha il codice per gli screen reader, le scelte attive hanno anche un cambio di forma (bordo, spunta, fondo bianco).
- Pulsanti come veri pulsanti, campi come veri campi; stati premuti, espansi, misti dichiarati agli screen reader.
- Movimento ridotto rispettato (§1.10).

### 1.13 Misure e colori

| Elemento | Valore |
|---|---|
| Larghezza inspector | 292 px; margini interni 14 → contenuto 264 px |
| Colonne della riga | Etichetta 72 px, spazio 8, controllo 184 px (o due metà da 88 con spazio 8) |
| Altezza dei controlli | 28 px; 36 px per colore, font e sagoma |
| Spazio tra le righe | 8 px; 14 px prima di un sottogruppo |
| Fondo inspector / box aperto | #F7F7F9 / #FFFFFF |
| Bordi tra i box | #E6E6EA |
| Fondo dei campi | #ECECF0 (passaggio del mouse #E4E4E9, premuto #DCDCE1) |
| Riquadri bianchi (colore, sagoma) | bordo interno 1 px #D6D6DB |
| Testo / secondario / etichette | #1D1D1F / #55555A / #6E6E73 |
| Accento | `oklch(0.56 0.16 255)` |
| Accento per testi e icone | `oklch(0.45 0.16 255)` |
| Accento tenue (fondi) | `oklch(0.95 0.03 255)` |
| Errore | #B42318 |
| Raggi | 6 campi e pulsanti a icona, 7 pulsanti e segmentati, 8 riquadri e popup piccoli, 10 popup grandi |
| Testi | 12 px base, 11 px etichette e aiuti, 13 px titolo oggetto; cifre tabellari nei numeri |
| Icone | Material Symbols Rounded, 16–18 px nei controlli |

---

## 2. Come si scrive una richiesta

Una richiesta è una descrizione, non codice di disegno. Per ogni componente si indicano i parametri elencati nella sua sezione del §4. Questi parametri valgono per tutti i componenti con un valore:

| Parametro | Obbligatorio | Significato |
|---|---|---|
| tipo | sì | Uno dei tipi del catalogo (number, color, …). |
| variante e opzioni | dove previsto | Sceglie la variante con nome (§4.x, tabella «Varianti»). |
| identificatore | sì | Unico nel box (per esempio «stroke.width»). Serve per unire le richieste di oggetti diversi e per ricordare lo stato. |
| etichetta | sì, salvo casella e pulsanti | Testo della colonna a sinistra: una parola, con l'iniziale maiuscola, sempre lo stesso nome per la stessa proprietà in tutta l'app. |
| proprietà collegata | sì | Percorso nel modello, oppure regola di lettura e regola di scrittura (§1.5). |
| attivo | no (predefinito: sì) | Sì, no, oppure una condizione sullo stato dell'oggetto. Con «no» il componente è `:disabled`. Si può aggiungere un motivo breve, mostrato come suggerimento. |
| visibile | no (predefinito: sì) | Condizione per mostrare il componente (per esempio Sfocatura solo se il tipo d'ombra la prevede). |
| aiuto | no | Una riga di testo mostrata sotto il controllo (`help`, §4.3). Al massimo una frase. |
| nome per l'annulla | no | Testo per «Annulla …»; se manca si usa l'etichetta. |

Esempio a parole, per lo Spessore del tratto: tipo number, variante single con opzione slider; identificatore «stroke.width»; etichetta «Spessore»; unità lunghezza; minimo 0; passo 0,5; cursore da 0 a 20; proprietà collegata «stile.tratto.spessore»; nome per l'annulla «Spessore del tratto».

---

## 3. Nomi delle varianti, in breve

| Componente | Varianti e stati (nomi del catalogo) |
|---|---|
| header (§4.1) | `header`, `header+info`, `header+info:open` |
| box (§4.2) | `box:closed`, `box:closed:mixed`, `box:closed:focus`, `box:open`, `box/parameters:open`, `box/optional:menu` |
| layout (§4.3) | `row`, `row/halves`, `row/nolabel`, `subgroup`, `help`, `addProperty` |
| number (§4.4) | `number/single` (+ `:focus`, `:mixed`, `:error`, `:disabled`), `number/single+slider`, `number/single+slider:open`, `number/range` (+ `:focus`, `:mixed`), `number/range+group`, `number/range+group:mixed`, `number/angle`, `number/angle:open`, `number/pair`, `number/pair+link`, `number/pair+link:off`, `number/pair+link+slider`, `number/pair+link+slider:off` |
| color (§4.5) | `color`, `color:open`, `color:mixed`, `color:disabled` |
| font (§4.6) | `font`, `font:open`, `font:mixed` |
| shape (§4.7) | `shape`, `shape:open`, `shape:mixed` |
| select (§4.8) | `select/text`, `select/preview`, `select:open` |
| segmented (§4.9) | `segmented/text`, `segmented/icons`, `segmented:focus`, `segmented:mixed` |
| toggles (§4.10) | `toggles`, `toggles:mixed`, `toggles:focus` |
| checkbox (§4.11) | `checkbox`, `checkbox:checked`, `checkbox:mixed`, `checkbox:focus`, `checkbox:disabled`, `checkbox/group`, `checkbox/group+label` |
| buttons (§4.12) | `buttons/one`, `buttons/two`, `buttons:focus` |
| list (§4.13) | `list` |
| date (§4.14) | `date`, `date:focus`, `date:open`, `date:empty`, `date:error`, `date:mixed`, `date:disabled` |
| file (§4.15) | `file`, `file:empty` |
| tags (§4.16) | `tags`, `tags:empty`, `tags:focus`, `tags:open`, `tags:chipFocus`, `tags:error`, `tags:mixed`, `tags:disabled` |
| data (§4.17) | `data`, `data:empty`, `data:mixed`, `data:sheet` |
| text (§4.18) | `text`, `text:empty`, `text:focus`, `text+format`, `text+format:error`, `text:mixed`, `text:disabled`, `text/multi`, `text/multi+wide`, `text/multi+wide+mono`, `text/multi+mono:error`, `text/multi+mono:open` |

Gli stati elencati per un componente esistono anche per gli altri dove ha senso, con l'aspetto del §1.11 (per esempio `select:mixed`, `date:error`, `font:disabled`), anche se il catalogo non ha una tessera per ognuno.

---

## 4. I componenti

Ogni sezione ha tre parti: **A. Varianti** (cosa si vede nel catalogo e come si ottiene), **B. Richiesta** (i parametri da dichiarare), **C. Rappresentazione e gestione** (come disegnarlo e come reagire all'utente).

### 4.1 Intestazione dell'oggetto · `header`

**A. Varianti**

| Nome | Quando | Nella richiesta |
|---|---|---|
| `header` | Ogni oggetto | Icona, titolo, sottotitolo |
| `header+info` | L'oggetto ha bisogno di spiegazioni lunghe (oggetti complessi) | In più: testo d'aiuto |
| `header+info:open` | Stato: l'utente ha aperto l'aiuto | — |

**B. Richiesta** (fa parte della richiesta dell'elemento, non di un box)

| Parametro | Obbligatorio | Significato |
|---|---|---|
| icona | sì | Nome di un'icona Material Symbols Rounded (crop_square forma, title testo, conversion_path linea, image immagine, account_tree Gantt, hub radiale). |
| titolo | sì | Nome dell'oggetto; per un testo, l'inizio del testo. |
| sottotitolo | sì | «Tipo · dettaglio», per esempio «Forma · rettangolo arrotondato», «Oggetto complesso · 6 oggetti». |
| aiuto | no | Testo lungo (fino a 3–4 frasi). Se c'è, compare il pulsante (i). |

**C. Rappresentazione e gestione**

- Riga con margini 14 px e spazio 10 px tra gli elementi. Riquadro dell'icona 32 × 32, angoli 8, fondo accento tenue, icona 19 px color accento per testi.
- Titolo 13 px semibold, sottotitolo 11 px #6E6E73, entrambi su una riga con i puntini se troppo lunghi (il testo completo nel suggerimento).
- Pulsante (i): 26 × 26, angoli 6, icona `info` 18 px #6E6E73; aperto: fondo accento tenue e icona accento. Dichiara agli screen reader se è espanso.
- Aiuto aperto: riquadro bianco sotto l'intestazione e sopra il primo box (margini 0 14 12 px, interno 10 × 12 px, angoli 8, ombra), testo 11,5 px #3A3A3E, interlinea 1,45. Si chiude con Esc, con un clic fuori o con un nuovo clic su (i). Non sposta il focus.
- Con più oggetti selezionati l'intestazione la costruisce l'inspector (§1.4).

### 4.2 Box · `box`

**A. Varianti**

| Nome | Quando | Nella richiesta |
|---|---|---|
| `box:closed` | Stato: chiuso, con il riepilogo | — |
| `box:closed:mixed` | Stato: chiuso, valori diversi tra gli oggetti | — |
| `box:closed:focus` | Stato: raggiunto con la tastiera | — |
| `box:open` | Stato: aperto | Tipo di box «normale» |
| `box/parameters:open` | Parametri di un oggetto complesso | Tipo di box «parametri» |

**B. Richiesta** (registrazione dei box condivisi del §5, o box propri di un elemento)

| Parametro | Obbligatorio | Significato |
|---|---|---|
| identificatore | sì | Uno di quelli del §1.7, o uno nuovo per un box proprio. |
| titolo | sì | Sostantivo, iniziale maiuscola. |
| tipo di box | sì | «normale», «parametri» (sempre primo) o «facoltativo» (§1.8). |
| posizione | solo per box propri | Rispetto all'elenco del §1.7. |
| contenuto | sì | Elenco ordinato di richieste di componenti e di elementi di impaginazione (sottogruppi, aiuti, righe doppie). |
| riepilogo | sì | Quali valori mostrare a box chiuso, in ordine: al massimo un colore (campione) e due valori. Per esempio Tratto: campione del colore, spessore, motivo. |
| aperto all'inizio | no (predefinito: no) | Stato alla prima apertura (§1.9). |
| presenza | solo facoltativi | Condizione che dice se l'oggetto ha la proprietà. |
| valori predefiniti | solo facoltativi | Da dove prendere i valori quando la proprietà viene aggiunta (di norma lo stile del documento). |

**C. Rappresentazione e gestione**

- Box chiuso: riga con filetto superiore 1 px #E6E6EA, interno 11 × 14 px (altezza 40). A sinistra `chevron_right` 16 px #8A8A8F e titolo 12 px peso 500; a destra il riepilogo in #55555A, con spazio 6 px tra le parti.
- Riepilogo: campione 12 × 12, angoli 3, bordo interno sottile; poi «valore principale · valore secondario» (per esempio «1 pt · continuo», «Helvetica · 12 pt»). Valori diversi tra gli oggetti: campione tratteggiato e «Misto». Proprietà facoltativa assente in un riepilogo di oggetto complesso: «Nessuna». Il riepilogo si aggiorna dal vivo.
- Box aperto: fondo bianco, interno 10 14 14 px, 8 px tra le righe. Intestazione alta 24: `expand_more` 16 px e titolo 12 px semibold. Nessun pulsante di azioni: il menu ⋯ non c'è più.
- Box «parametri»: sta subito sotto l'intestazione dell'oggetto.
- Intestazione del box: è un titolo con dentro un pulsante che dichiara se il box è aperto. Invio o Spazio apre e chiude, ⌥-clic apre o chiude tutti. Focus: anello blu interno di 2 px su tutta la riga. Passaggio del mouse a box chiuso: fondo leggermente più scuro (#F0F0F3).

### 4.3 Righe e aiuti · `layout`

**A. Varianti**

| Nome | Quando | Nella richiesta |
|---|---|---|
| `row` | Ogni componente con etichetta | Automatica: deriva dall'etichetta del componente |
| `row/halves` | Due componenti piccoli sulla stessa riga | «Riga doppia» con due richieste |
| `row/nolabel` | Casella, pulsanti, voci successive di un elenco | Componente senza etichetta |
| `subgroup` | Box con più di 7 righe | «Sottogruppo» con titolo |
| `help` | Spiegazione breve di un controllo | Parametro «aiuto» del componente |
| `addProperty` | Proprietà facoltative assenti | Automatica (§1.8) |

**B. Richiesta**

- **Riga**: non si richiede. Ogni componente con etichetta occupa una riga; senza etichetta occupa solo la colonna dei controlli.
- **Riga doppia**: un'etichetta e due componenti da 88 px ciascuno. Ammessa solo per componenti che stanno in 88 px: `number/angle`, `toggles` con al massimo due pulsanti, `color`, `shape`. Esempio: «Rotazione» con l'angolo a sinistra e Rifletti a destra. I componenti che hanno già due metà al loro interno (`number/pair`, `buttons/two`) non sono righe doppie.
- **Sottogruppo**: un titolo (per esempio «Griglia», «Colonne», «Progetto»). Vale fino al sottogruppo successivo. Solo nei box con più di 7 righe.
- **Aiuto**: parametro «aiuto» del componente (§2).
- **Titolo sopra un testo largo**: un testo su più righe a tutta larghezza del box (`text/multi+wide`, §4.18) ha il nome sopra, disegnato come un sottogruppo. È l'unica eccezione alla regola delle etichette a sinistra: il titolo è una sezione del box, non l'etichetta di un campo stretto.
- **Aggiungi proprietà**: generato dall'inspector.

**C. Rappresentazione e gestione**

- Griglia: colonna etichetta 72 px, spazio 8, colonna controlli 184 px. Altezza minima 28 (36 se il controllo è alto 36). 8 px tra le righe.
- Etichetta: 11 px #6E6E73, allineata a sinistra e centrata in verticale, su una riga; se non ci sta, puntini e testo completo nel suggerimento (ma l'etichetta va scelta corta: una parola). Mai sopra il controllo, mai allineata a destra.
- Riga doppia: due metà da 88 px con 8 px in mezzo.
- Sottogruppo: titolo 11 px semibold #55555A seguito da un filetto #EEEEF1 che occupa il resto della riga; 14 px di spazio sopra (6 px più lo spazio tra le righe).
- Aiuto: 11 px #6E6E73, interlinea 1,4, nella colonna dei controlli (rientro 80 px), 2 px più vicino alla riga sopra. In caso di errore la stessa riga mostra il messaggio in rosso.
- Aggiungi proprietà: area con filetto superiore e interno 14 px; titolo «Aggiungi proprietà» 11 px #6E6E73; chip alti 24, angoli 12, bordo 1 px #8E8E93, icona `add` 14 px, testo 12 px #3A3A3E, 6 px tra i chip, su più righe se serve. Comportamento al §1.8.

### 4.4 Campo numerico · `number`

Un solo componente per tutti i valori numerici, con varianti.

**A. Varianti**

| Nome | Aspetto | Quando | Nella richiesta |
|---|---|---|---|
| `number/single` | − campo + | Un valore libero (Angoli, Sfocatura, Distanza, Interlinea, Durata) | variante single |
| `number/single+slider` | − campo + e pulsante del cursore | Valori che si regolano spesso a occhio (Spessore, Dimensione del font, Spaziatura, Raggio) | variante single, opzione slider con l'intervallo del cursore |
| `number/single+slider:open` | Stato: cursore aperto sotto la riga | — | — |
| `number/range` | Solo cursore con il valore a destra | Valori con minimo e massimo fissi (Opacità, Intensità, Zoom, Separazione) | variante range, minimo e massimo obbligatori |
| `number/range+group` | Due o più cursori uno sotto l'altro, ravvicinati, di solito dentro un sottogruppo | Cursori collegati per significato (Colonna, Riga e Nomi del Gantt) | variante range, opzione group con l'elenco dei cursori |
| `number/range+group:mixed` | Stato di una voce del gruppo: valori diversi tra gli oggetti | — | — |
| `number/angle` | Campo in gradi con il quadrante piccolo come prefisso | Rotazione, angolo dell'ombra | variante angle |
| `number/angle:open` | Stato: quadrante grande aperto | — | — |
| `number/pair` | Due campi con prefisso (X, Y) | Due valori legati alla stessa proprietà (Posizione) | variante pair, senza collegamento |
| `number/pair+link` | Due campi e la catena in mezzo, collegati | Dimensioni, Margini, Dimensione di coda e punta, Scostamento | variante pair con collegamento |
| `number/pair+link:off` | Stato: catena aperta | — | — |
| `number/pair+link+slider` | Due campi e catena, con due cursori sempre visibili sotto | Coppie che si regolano spesso a occhio e che a volte vanno vincolate tra loro (per esempio Dimensione di coda e punta) | variante pair con collegamento, opzione slider con l'intervallo del cursore |
| `number/pair+link+slider:off` | Stato: catena aperta, ogni cursore cambia solo il suo valore | — | — |
| stati di ogni variante | `:focus`, `:mixed`, `:error`, `:disabled` | §1.11 e qui sotto | — |

**B. Richiesta**

| Parametro | Obbligatorio | Valori | Significato |
|---|---|---|---|
| variante | no | single (predefinita), range, angle, pair | Struttura del campo. |
| gruppo | no; solo range | Nome del gruppo; elenco dei cursori | Aggiunge l'opzione `+group`: una sola richiesta per 2–6 cursori collegati. Nome del gruppo: quello che lo screen reader legge (di solito il titolo del sottogruppo o un nome come «Dimensioni della griglia»). Per ogni cursore dell'elenco: identificatore, etichetta, unità, minimo, massimo, passo, decimali, proprietà collegata, attivo. In questo caso etichetta, unità, limiti e proprietà non si indicano a livello del gruppo. |
| etichetta | sì | Testo | Colonna a sinistra. |
| unità | no | «lunghezza», «%», «°», «‰», oppure un testo breve (al massimo 6 lettere, per esempio «giorni») | Mostrata in grigio dentro il campo. «lunghezza» = unità del documento con conversione (§1.5). Non usare «×»: si scrive la percentuale. |
| minimo, massimo | no; sì per range | Numeri | Limiti del valore. Per angle valgono 0 e 359 e non si dichiarano. |
| passo | no (1) | Numero | Variazione di − e + e delle frecce. |
| passo grande | no (10 × passo) | Numero | Con ⇧. |
| passo fine | no (passo ÷ 10) | Numero | Con ⌥. |
| decimali | no (2) | 0, 1 o 2 | Decimali mostrati (al massimo 2). 0 per i valori interi. |
| cursore | no; solo single e pair con collegamento | Intervallo (da, a) | Con single aggiunge il pulsante del cursore; con la coppia aggiunge due cursori sempre visibili sotto i campi (`+slider`). Nella coppia l'intervallo vale per entrambi i valori. L'intervallo del cursore può essere più stretto di minimo e massimo: per esempio la Dimensione del font accetta fino a 999 ma il cursore va da 6 a 72. |
| proprietà collegata | sì (single, range, angle) | §1.5 | Il valore. |
| primo valore, secondo valore | sì per pair | Per ciascuno: prefisso, nome completo, proprietà collegata | Prefisso: una lettera (X, Y, L, A), un carattere (↔, ↕) o un'icona piccola (coda, punta). Nome completo: per suggerimento e screen reader («Larghezza»). |
| collegamento | no; solo pair | Modo «in proporzione» o «uguali»; nome del pulsante; dove si conserva lo stato | Aggiunge la catena (`+link`). In proporzione: cambiando un valore l'altro cambia nello stesso rapporto (Dimensioni). Uguali: l'altro prende lo stesso valore (Margini, Coda e punta). Lo stato si conserva nell'oggetto (una proprietà, per esempio «mantieni proporzioni») oppure solo nell'interfaccia, ricordato per box. |
| validazione | no | Vincoli; messaggio; comportamento | Vincoli: minimo, massimo, intero, diverso da zero, oppure una regola dell'elemento che riceve il valore e dice se va bene. Messaggio: frase breve mostrata sotto la riga («Serve un numero maggiore di 0.»). Comportamento: «errore» (predefinito) oppure «riporta nei limiti» (il valore viene corretto senza errore). |
| attivo, visibile, aiuto | no | §2 | — |

**C. Rappresentazione e gestione**

*Anatomia, `number/single`*

- Nella colonna dei controlli, allineati a sinistra: pulsante −, campo, pulsante +, con 4 px tra loro (larghezza totale 152 px).
- Pulsanti 28 × 28, angoli 6, fondo #ECECF0, icone `remove` e `add` 18 px #1D1D1F; passaggio del mouse #E4E4E9, premuto #DCDCE1. Al limite (valore uguale al minimo o al massimo) il pulsante corrispondente è disattivato.
- Campo 88 × 28, angoli 6, fondo #ECECF0, interno 0 6 px. Valore 12 px, centrato, cifre tabellari. Unità 11 px #6E6E73 a destra, dentro il campo, 3 px dopo il valore.

*`number/single+slider`*

- Stessa riga, a tutta larghezza (184): −, campo (88), +, pulsante del cursore, sempre con 4 px tra loro.
- Pulsante del cursore 28 × 28, senza fondo, icona `tune` 18 px #55555A; aperto: fondo accento tenue e icona accento. Dichiara agli screen reader che apre un pannello e se è aperto.
- Popup del cursore (`:open`): sotto la riga, largo quanto il box (264), interno 8 × 12 px, angoli 8, ombra. Contiene solo il cursore: binario alto 4 px #D6D6DB (rientrato 9 px per lato), parte riempita color accento dal bordo sinistro al centro della maniglia, maniglia tonda 18 px bianca con ombra leggera; area attiva alta 28. **Nessun numero nel popup**: il valore si legge nel campo sopra, che si aggiorna mentre si trascina. Nessun pulsante di valori rapidi.
- All'apertura il focus va al cursore (frecce ←→). Si chiude con Esc, con un clic fuori o con un nuovo clic sul pulsante.

*`number/range`*

- Nella colonna dei controlli: cursore che occupa lo spazio disponibile, 8 px di spazio, valore a destra largo almeno 40 px, allineato a destra (numero 12 px, unità 11 px #6E6E73, separati da uno spazio fisso).
- Cursore con lo stesso disegno del popup sopra.
- Trascinare la maniglia o cliccare sul binario cambia il valore. Un clic sul numero lo trasforma in un campo scrivibile della stessa larghezza (fondo bianco, anello blu): Invio conferma, Esc annulla.
- `:focus`: la maniglia ha un anello bianco di 2 px e blu di 2 px.
- `:mixed`: binario senza riempimento e senza maniglia; al posto del numero «Misto» #55555A. Il primo clic o trascinamento imposta quel valore su tutti gli oggetti.
- Agli screen reader è un cursore, con il valore leggibile anche a parole (per esempio «45 %»).

*`number/range+group`*

- Ogni cursore è una riga come `number/range` (etichetta a sinistra, cursore, valore a destra), ma alta **24 px invece di 28** e **senza spazio tra le righe del gruppo**: il passo è 24 px (i cursori separati ne occupano 36: 28 più gli 8 tra le righe). La maniglia resta di 18 px; l'area attiva di ogni cursore è alta quanto la riga (24 px, la misura minima di un bersaglio).
- Prima e dopo il gruppo valgono i normali 8 px tra le righe del box. Il gruppo può stare in un sottogruppo insieme ad altri controlli (per esempio Unità sopra e una casella sotto).
- Il valore scrivibile (clic sul numero) è alto 24 come la riga.
- Ogni cursore ha i suoi stati (`:focus`, `:mixed`, `:disabled`), con l'aspetto di `number/range`.
- Regola: due o più cursori collegati di seguito si richiedono come un solo gruppo. Un altro tipo di controllo in mezzo interrompe il gruppo.
- Agli screen reader è un gruppo con il nome della richiesta; ogni cursore ha la sua etichetta. Tab passa da un cursore all'altro, ← e → cambiano quello con il focus.

*`number/angle`*

- Campo da 88 px (mezza colonna) con fondo #ECECF0, interno 0 6 px; valore allineato a sinistra; unità «°».
- Prefisso: quadrante 16 px (cerchio con bordo 1,5 px #6E6E73 e lancetta 2 × 6 px #1D1D1F ruotata secondo il valore). Il quadrante deve indicare la stessa direzione che l'oggetto assume sul canvas: se il modello usa un'altra convenzione per gli angoli, si converte solo nella visualizzazione.
- Premendo il quadrante piccolo si apre il quadrante grande (`:open`): pannello largo 184 allineato alla colonna dei controlli, 6 px sotto la riga, interno 12, angoli 10, ombra. Contiene un cerchio di 120 px (fondo #F7F7F9, bordo #D6D6DB, tacche a 0°, 90°, 180°, 270°), la lancetta color accento con una maniglia tonda bianca bordata di accento, e sotto quattro pulsanti rapidi 0°, 90°, 180°, 270° (alti 24, fondo #ECECF0, testo 11 px).
- Mentre è aperto il campo ha fondo bianco e anello blu, e il quadrante piccolo è color accento.
- Trascinare la maniglia ruota dal vivo (un passo di annulla); con ⇧ a passi di 15°. Se il trascinamento parte dal quadrante piccolo (premi, trascina, rilascia), il pannello si chiude al rilascio. Altrimenti si chiude con un clic fuori o con Esc (Esc riporta il valore di prima dell'apertura).
- Il valore è sempre tra 0 e 359: 360 diventa 0, i negativi si riportano nell'intervallo.

*`number/pair`*

- Due campi da 88 px con 8 px in mezzo. Ogni campo: prefisso a sinistra (lettera o carattere 11 px #6E6E73, oppure icona 14 × 10 px), valore allineato a sinistra, unità a destra.
- Niente pulsanti − e +: lo spazio non basta. Si usano le frecce della tastiera o il trascinamento del prefisso.
- Il prefisso si trascina in orizzontale per cambiare il valore (puntatore a doppia freccia orizzontale): un passo ogni 2 px, con ⇧ passo grande, con ⌥ passo fine. È un gesto continuo (§1.6).

*`number/pair+link`*

- Campo, pulsante catena, campo: catena larga 20 px, 2 px di spazio per lato, campi di circa 81 px.
- Catena: 20 × 28, angoli 6. Collegata: icona `link` 16 px color accento su fondo accento tenue. Scollegata (`:off`): icona `link_off` #6E6E73 senza fondo. Il nome del pulsante viene dalla richiesta («Mantieni le proporzioni») ed è anche il suggerimento.
- Collegata, in proporzione: cambiando un valore l'altro diventa (altro × nuovo ÷ vecchio); se il vecchio valore è 0 l'altro non cambia. Collegata, uguali: l'altro prende lo stesso valore. Con più oggetti la regola si applica a ogni oggetto.
- Cambiare lo stato della catena è un passo di annulla se lo stato si conserva nell'oggetto.

*`number/pair+link+slider`*

- Prima riga come `number/pair+link` (campo, catena, campo; nessun pulsante del cursore). Si scrive nei campi come in `number/pair+link`.
- Sotto, sempre visibili e senza popup, due righe alte 28 nella colonna dei controlli (rientro 80 px, 4 px più vicine alla riga sopra): a sinistra il prefisso del valore (lo stesso del campo), 8 px, poi il cursore con il disegno di `number/single+slider`. **Nessun numero accanto ai cursori**: i valori si leggono nei campi sopra, che si aggiornano durante il trascinamento.
- Catena collegata: trascinare un cursore muove anche l'altro secondo il modo del collegamento (uguali o in proporzione), dal vivo; tutto il trascinamento è un solo passo di annulla. Catena scollegata (`:off`): ogni cursore cambia solo il suo valore.
- Ordine di Tab: primo campo, catena, secondo campo, primo cursore, secondo cursore; frecce ←→ come nei cursori singoli. I cursori sono un gruppo con il nome dell'etichetta.

*Scrivere un valore (tutte le varianti con campo)*

- Clic nel campo: cursore di testo nel punto. Arrivo con Tab: tutto il valore selezionato.
- Si accettano virgola o punto decimale, e semplici espressioni con + − × * ÷ / e parentesi («120/2»). Si accetta un'unità scritta dopo il numero (mm, cm, pt, in, px, %, °) e la si converte in quella del campo.
- Invio, Tab o uscita dal campo confermano. Esc annulla la scrittura e riporta il valore; un secondo Esc riporta il focus al canvas. Campo vuoto: si riporta il valore precedente.
- Visualizzazione: virgola decimale, fino al numero di decimali della richiesta, senza zeri finali inutili («1,5», «533,86», «12»).

*Pulsanti − e + e tastiera*

- Clic: ± passo; con ⇧ ± passo grande; con ⌥ ± passo fine. Tenendo premuto il valore si ripete dopo 400 ms e poi ogni 80 ms; tutta la pressione è un solo passo di annulla. Nessun valore oltre minimo e massimo.
- Nel campo: ↑ e ↓ ± passo, con ⇧ passo grande, con ⌥ passo fine; Pag↑ e Pag↓ passo grande. Ogni pressione si applica subito (passi uniti nell'annulla, §1.6).

*Stati*

- `:focus`: campo con fondo bianco e anello blu di 2 px; il testo selezionato ha il fondo azzurro.
- `:mixed`: nel campo la parola «Misto» #55555A, senza unità. Scrivere imposta lo stesso valore su tutti; − e + e le frecce cambiano ogni oggetto dal suo valore; cursore e quadrante impostano lo stesso valore su tutti.
- `:error`: alla conferma di un valore che non rispetta la validazione, il campo diventa bianco con anello rosso #B42318 di 2 px, sotto la riga compare il messaggio in rosso (`help` rosso), il valore **non** viene applicato e il focus resta nel campo. Si esce scrivendo un valore valido o con Esc. Agli screen reader il campo risulta non valido e il messaggio è collegato al campo. Con «riporta nei limiti» non c'è errore: il valore viene corretto al limite. Pulsanti, frecce e cursori non possono produrre valori non validi.
- `:disabled`: §1.11; anche pulsanti e campo disattivati.

*Accessibilità*

- L'etichetta di riga è collegata al campo (al primo campo nelle coppie). I pulsanti si chiamano «Diminuisci …» e «Aumenta …» con il nome della proprietà. I prefissi hanno il nome completo nascosto agli occhi ma letto dagli screen reader. La catena dichiara se è premuta.

### 4.5 Campo colore · `color`

**A. Varianti**

| Nome | Quando | Nella richiesta |
|---|---|---|
| `color` | Ogni colore (Riempimento, Tratto, Testo, Ombra, Ombra testo) | Tipo color |
| `color:open` | Stato: palette aperta | — |
| `color:mixed` | Stato: colori diversi tra gli oggetti | — |
| `color:disabled` | Stato: non modificabile | — |

**B. Richiesta**

| Parametro | Obbligatorio | Valori | Significato |
|---|---|---|---|
| etichetta | sì | «Colore» (o il nome della parte, per esempio «Riempimento» in un box che ha più colori) | — |
| palette | sì | «riempimento», «tratto», «testo», «documento» | Quale palette del pannello Stili mostrare. Se lo stile usa una palette unica, tutte le voci mostrano la stessa. |
| proprietà collegata | sì | §1.5 | Il colore (valore esadecimale o riferimento a una voce di palette, come previsto dal modello). |
| attivo, visibile, aiuto | no | §2 | — |

Non si può scrivere un colore a mano e non c'è «Nessun colore»: l'inspector propone solo i colori della palette, e una proprietà facoltativa si toglie (§1.8).

**C. Rappresentazione e gestione**

- Riquadro 88 × 36 (non a tutta larghezza), angoli 8, fondo bianco, bordo interno 1 px #D6D6DB, interno 4 px, allineato a sinistra nella colonna dei controlli.
- Dentro: il colore occupa tutto lo spazio tranne la freccia (angoli 4, bordo interno sottile `rgba(0,0,0,.12)`, più marcato `.16` per i colori molto chiari); a destra l'icona `unfold_more` 16 px #6E6E73.
- Nessun testo visibile: il codice esadecimale (e il nome, se il colore ne ha uno) fa parte del nome accessibile del controllo.
- Passaggio del mouse: bordo #B8B8BE. `:open`: anello blu di 2 px al posto del bordo. `:mixed`: tratteggio diagonale a 45° (strisce di 4 px bianco e #D6D6DB), nome accessibile «Misto». `:disabled`: §1.11.
- Colore dell'oggetto che non è nella palette (per esempio da un file importato): il riquadro lo mostra comunque; nella palette nessun campione risulta scelto.
- Palette (`:open`): sotto la riga, larga quanto il box, interno 10 px, angoli 10, ombra.
  - In cima: a sinistra «Palette del documento» 11 px #6E6E73; a destra un campione 12 px e il codice in carattere monospaziato del colore sotto il puntatore o il focus da tastiera (con il nome prima del codice, se il colore ne ha uno).
  - Griglia di 8 colonne, campioni tondi da 24 px, 8 px tra le righe, nell'ordine della palette.
  - Campione scelto: anello bianco di 2 px e blu di 1,5 px. Campione con il focus da tastiera: anello bianco di 2 px e scuro #1D1D1F di 2 px.
  - All'apertura il focus va al campione scelto (o al primo). Frecce per muoversi (alla fine di una riga si passa alla successiva), Inizio e Fine, Invio o Spazio sceglie e chiude, Esc chiude senza cambiare. Un clic sceglie e chiude. Un passo di annulla.
  - Se la palette cambia nel pannello Stili mentre il popup è aperto, il popup si aggiorna.

### 4.6 Campo font · `font`

**A. Varianti**

| Nome | Quando | Nella richiesta |
|---|---|---|
| `font` | Font del testo | Tipo font |
| `font:open` | Stato: elenco aperto | — |
| `font:mixed` | Stato: font diversi tra gli oggetti | — |

**B. Richiesta**

| Parametro | Obbligatorio | Significato |
|---|---|---|
| etichetta | sì | «Font». |
| proprietà collegata | sì | Il nome della famiglia. |
| attivo, visibile, aiuto | no | §2. |

L'elenco viene dalla palette dei font del documento (pannello Stili), nello stesso ordine. Non si dichiara nella richiesta.

**C. Rappresentazione e gestione**

- Campo a tutta larghezza (184) × 36, angoli 6, fondo #ECECF0, interno 0 6 0 10 px. Nome del font scritto nel font stesso, 13 px, con i puntini se troppo lungo; a destra `unfold_more` 16 px #6E6E73.
- Font non installato sul computer: nome scritto nel font dell'interfaccia, seguito da «(mancante)» in #6E6E73.
- Font dell'oggetto che non è nella palette: il campo lo mostra; nell'elenco nessuna voce risulta scelta.
- `:open`: campo bianco con anello blu di 2 px. Elenco sotto la riga, largo quanto il box, interno 4 px, angoli 10, ombra. In cima «Font del documento» 11 px #6E6E73. Voci alte 32: spunta 15 px color accento sulla voce attuale (spazio vuoto sulle altre), nome nel suo font 14 px, a destra l'anteprima «Aa 123» nel suo font, 13 px #55555A. Voce attuale con fondo accento tenue. Oltre 8 voci l'elenco scorre.
- Tastiera: Spazio, Invio o ↓ apre; frecce per muoversi; digitare le prime lettere salta alla voce; Invio sceglie e chiude; Esc chiude.
- `:mixed`: «Misto» #55555A nel font dell'interfaccia.

### 4.7 Campo sagoma · `shape`

**A. Varianti**

| Nome | Quando | Nella richiesta |
|---|---|---|
| `shape` | Sagoma della forma | Tipo shape |
| `shape:open` | Stato: popup aperto | — |
| `shape:mixed` | Stato: sagome diverse tra gli oggetti | — |

**B. Richiesta**

| Parametro | Obbligatorio | Significato |
|---|---|---|
| etichetta | sì | «Sagoma». |
| proprietà collegata | sì | L'identificatore della sagoma. |
| attivo, visibile, aiuto | no | §2. |

Le sagome proposte sono le «sagome preferite» del pannello Stili, nello stesso ordine. Non si dichiarano nella richiesta.

**C. Rappresentazione e gestione**

- Riquadro 88 × 36, uguale a quello del colore: angoli 8, fondo bianco, bordo interno 1 px #D6D6DB, interno 0 8 px, allineato a sinistra.
- Dentro, allineata a sinistra, solo la sagoma attuale disegnata a 38 × 30 px, riempita di bianco con contorno #3A3A3E di 1,1 px. Nessun nome visibile, nessuna freccia: il nome è nel suggerimento e nel nome accessibile.
- `:open`: fondo accento tenue e anello blu di 2 px. `:mixed`: «Misto» 11 px #55555A centrato nel riquadro.
- Popup: 2 px sotto la riga, largo quanto il box, interno 8, angoli 8, ombra. Griglia di 6 colonne con 4 px di spazio; tessere alte 36, angoli 8, fondo bianco con bordo interno 1 px #E1E1E5 e icona 22 × 18 con contorno #3A3A3E di 1,3 px. Tessera scelta: fondo accento tenue, bordo interno 2 px color accento, icona color accento. Focus da tastiera: anello bianco di 2 px e blu di 2 px. Ogni tessera ha il nome come suggerimento e nome accessibile.
- Frecce nella griglia, Invio o clic applica e chiude, Esc chiude senza cambiare.
- Sagoma dell'oggetto che non è tra le preferite: il riquadro la mostra; nel popup nessuna tessera risulta scelta.

### 4.8 Menu a tendina · `select`

**A. Varianti**

| Nome | Quando | Nella richiesta |
|---|---|---|
| `select/text` | Opzioni solo testuali (Tipo di tratto, Eccedenza, Posizione dell'etichetta) | Opzioni senza anteprima |
| `select/preview` | Opzioni grafiche (Motivo del tratto, Coda e Punta) | Opzioni con anteprima |
| `select:open` | Stato: elenco aperto | — |

**B. Richiesta**

| Parametro | Obbligatorio | Significato |
|---|---|---|
| etichetta | sì | — |
| opzioni | sì | Elenco ordinato; per ogni opzione: valore, nome visibile, anteprima facoltativa. Anteprime ammesse: «motivo del tratto» (con il disegno del tratteggio), «punta» (con il tipo di punta), oppure un'icona. |
| proprietà collegata | sì | — |
| attivo, visibile, aiuto | no | §2. |

Regola di scelta: con 2–4 opzioni brevi (fino a circa 10 lettere) si usa `segmented`; con più opzioni o nomi lunghi `select`.

**C. Rappresentazione e gestione**

- Campo a tutta larghezza (184) × 28, angoli 6, fondo #ECECF0, interno 0 6 0 8 px, 8 px tra gli elementi. Se c'è, l'anteprima (36 × 8 px, disegnata in #1D1D1F) sta prima del nome, mai al suo posto. Nome con i puntini se troppo lungo. A destra `unfold_more` 16 px #6E6E73.
- `:open`: campo bianco con anello blu di 2 px. Elenco sotto la riga, largo quanto il box, interno 4, angoli 10, ombra; voci alte 28 con spunta 15 px color accento sulla voce attuale (spazio vuoto sulle altre), anteprima allineata, nome. Voce attuale con fondo accento tenue.
- Tastiera: Spazio, Invio o ↓ apre; frecce per muoversi; le prime lettere saltano alla voce; Invio sceglie e chiude; Esc chiude.
- `:mixed`: «Misto» #55555A, senza anteprima; nell'elenco nessuna spunta.

### 4.9 Controllo segmentato · `segmented`

**A. Varianti**

| Nome | Quando | Nella richiesta |
|---|---|---|
| `segmented/text` | Scelte brevi a parole (Tipo di testo, Unità, Ampiezza) | Opzioni con testo |
| `segmented/icons` | Scelte che si capiscono da un'icona (Allineamento, Verticale, Disposizione dell'immagine) | Opzioni con icona e nome |
| `segmented:focus` | Stato: segmento raggiunto con la tastiera | — |
| `segmented:mixed` | Stato: valori diversi, nessun segmento attivo | — |

**B. Richiesta**

| Parametro | Obbligatorio | Significato |
|---|---|---|
| etichetta | sì | — |
| opzioni | sì | Da 2 a 4. Per ciascuna: valore e testo breve (fino a circa 10 lettere), oppure valore, icona e nome (il nome è obbligatorio con le icone: serve per suggerimento e screen reader). Tutte a testo o tutte a icone. |
| proprietà collegata | sì | — |
| attivo, visibile, aiuto | no | §2. |

**C. Rappresentazione e gestione**

- Occupa sempre tutta la colonna dei controlli (184 × 28), segmenti di larghezza uguale. Contenitore con fondo #ECECF0, angoli 7, interno 2 px, 2 px tra i segmenti.
- Segmento: angoli 5, testo 11,5 px #3A3A3E o icona 18 px. Attivo: fondo bianco, ombra `0 1px 2px rgba(0,0,0,.14)`, testo #1D1D1F peso 500.
- `:focus`: anello blu di 2 px intorno al segmento. `:mixed`: nessun segmento attivo.
- Clic: applica subito (un passo di annulla). Tastiera: Tab entra nel gruppo sul segmento attivo (sul primo se `:mixed`); ← e → spostano e applicano; Tab esce dal gruppo.
- Agli screen reader è un gruppo con il nome dell'etichetta; ogni segmento dichiara se è scelto.

### 4.10 Pulsanti attivabili · `toggles`

**A. Varianti**

| Nome | Quando | Nella richiesta |
|---|---|---|
| `toggles` | Opzioni indipendenti sì/no rappresentate da icone (Grassetto, Corsivo, Sottolineato; Rifletti in orizzontale e in verticale) | Elenco di pulsanti |
| `toggles:mixed` | Stato: un pulsante acceso solo su alcuni oggetti | — |
| `toggles:focus` | Stato: pulsante raggiunto con la tastiera | — |

**B. Richiesta**

| Parametro | Obbligatorio | Significato |
|---|---|---|
| etichetta | sì | Per esempio «Stile», «Rifletti». |
| pulsanti | sì | Da 1 a 4. Per ciascuno: identificatore, icona, nome (suggerimento e screen reader), scorciatoia da mostrare nel suggerimento (facoltativa), proprietà collegata (sì/no). |
| attivo, visibile | no | §2. |

**C. Rappresentazione e gestione**

- Pulsanti separati, 28 × 28, angoli 6, 4 px tra loro, allineati a sinistra. La separazione li distingue dal segmentato (scelta unica).
- Spento: fondo #ECECF0, icona 18 px #3A3A3E; passaggio del mouse #E4E4E9. Acceso: fondo accento tenue, bordo interno 1 px color accento, icona color accento.
- `:mixed`: aspetto spento con un punto blu di 4 px sotto l'icona; agli screen reader «misto». Un clic accende su tutti.
- `:focus`: anello bianco di 2 px e blu di 2 px.
- Clic o Spazio/Invio inverte lo stato (un passo di annulla). Il suggerimento mostra il nome e la scorciatoia (per esempio «Grassetto ⌘B»); le scorciatoie le gestisce l'app, non l'inspector.

### 4.11 Casella di controllo · `checkbox`

**A. Varianti**

| Nome | Quando | Nella richiesta |
|---|---|---|
| `checkbox` | Opzione sì/no, spenta | Tipo checkbox |
| `checkbox:checked` | Stato: accesa | — |
| `checkbox:mixed` | Stato: accesa solo su alcuni oggetti | — |
| `checkbox:focus` | Stato: raggiunta con la tastiera | — |
| `checkbox:disabled` | Stato: non modificabile | — |
| `checkbox/group` | Tre o più opzioni sì/no collegate tra loro (le colonne visibili del Gantt), di solito sotto un sottogruppo | Variante group, con l'elenco delle voci |
| `checkbox/group+label` | Come sopra, ma con un'etichetta di riga al posto del sottogruppo («Mostra») | Variante group con etichetta |

Gli stati (`:checked`, `:mixed`, `:focus`, `:disabled`) valgono per ogni voce del gruppo, ognuna per conto suo.

**B. Richiesta**

Casella singola:

| Parametro | Obbligatorio | Significato |
|---|---|---|
| testo | sì | Frase breve che dice cosa succede quando è spuntata («A capo dentro la forma», «Crenatura automatica»). Non c'è etichetta di riga. |
| proprietà collegata | sì | Sì/no. |
| attivo, visibile, aiuto | no | §2. |

Gruppo (`checkbox/group`):

| Parametro | Obbligatorio | Significato |
|---|---|---|
| variante | sì | group. |
| nome del gruppo | sì | Il nome che lo screen reader legge per il gruppo. Di solito coincide con il titolo del sottogruppo («Colonne») o con l'etichetta. |
| etichetta | no | Se c'è, compare nella colonna a sinistra, allineata alla prima voce (`checkbox/group+label`). Senza etichetta, il gruppo sta nella colonna dei controlli, di solito subito sotto un sottogruppo. |
| voci | sì | Da 2 a 8, in ordine. Per ciascuna: identificatore, testo, proprietà collegata, attivo (facoltativo). |
| aiuto | no | Una riga sotto l'ultima voce. |

Regola: tre o più caselle collegate di seguito si richiedono come un solo `checkbox/group`, non come caselle separate. Un altro tipo di controllo in mezzo (per esempio un campo numerico) interrompe il gruppo: in quel caso si spostano le caselle prima o dopo il controllo. Se il box supera 7 righe, il gruppo sta sotto un sottogruppo (§4.3).

**C. Rappresentazione e gestione**

- Nella colonna dei controlli (colonna etichetta vuota). Riga alta almeno 28, tutta cliccabile; riquadro 16 px e testo 12 px #1D1D1F con 8 px in mezzo.
- Riquadro: angoli 4. Spenta: fondo bianco, bordo interno 1,5 px #8E8E93. Accesa: fondo color accento con spunta bianca 14 px. Mista: fondo color accento con trattino bianco.
- `:focus`: anello bianco di 2 px e blu di 2 px intorno al riquadro. `:disabled`: §1.11.
- Clic o Spazio: inverte (un passo di annulla); da mista diventa accesa su tutti.
- Usare una vera casella di controllo (nascosta alla vista e sostituita dal riquadro disegnato), che dichiari agli screen reader anche lo stato misto.

*Gruppo (`checkbox/group`)*

- Le voci stanno una sotto l'altra **senza spazio tra loro**: ogni voce ha 4 px sopra e 4 px sotto e il testo è alto 16 px, quindi il passo è 24 px (le caselle separate ne occupano 36: 28 più gli 8 tra le righe). 24 px resta la misura minima di un bersaglio, e tutta la voce è cliccabile per tutta la larghezza.
- Riquadro allineato alla prima riga del testo. Un testo lungo va a capo e la seconda riga si allinea al testo, non al riquadro; la voce diventa alta 40 px.
- Prima e dopo il gruppo valgono i normali 8 px tra le righe del box.
- Con etichetta (`+label`): etichetta 11 px #6E6E73 nella colonna a sinistra, allineata al centro della prima voce; le voci nella colonna dei controlli.
- Agli screen reader è un gruppo con il nome della richiesta; ogni voce è una casella normale. Tab passa da una voce all'altra, Spazio inverte quella con il focus.

### 4.12 Pulsanti · `buttons`

**A. Varianti**

| Nome | Quando | Nella richiesta |
|---|---|---|
| `buttons/one` | Un'azione (Aggiungi coppia) | Un pulsante |
| `buttons/two` | Due azioni affiancate (Adatta/Sposta; Scegli/Rimuovi) | Due pulsanti |
| `buttons:focus` | Stato: raggiunto con la tastiera | — |

**B. Richiesta**

| Parametro | Obbligatorio | Significato |
|---|---|---|
| etichetta | no | Di solito nessuna (riga senza etichetta). |
| pulsanti | sì | Uno o due. Per ciascuno: testo, icona facoltativa, azione (un comando dell'app con il nome per l'annulla), attivo. |

**C. Rappresentazione e gestione**

- Solo pulsanti secondari: alti 28, angoli 7, fondo bianco, bordo interno 1 px #D1D1D6, testo 12 px #1D1D1F, icona facoltativa 16 px #3A3A3E prima del testo con 5 px di spazio, interno 0 10 px. Passaggio del mouse: fondo #F7F7F9; premuto: #ECECF0.
- Uno: tutta la colonna dei controlli. Due: due metà da 88 px.
- `:focus`: anello bianco di 2 px e blu di 2 px.
- Niente pulsanti primari blu nell'inspector; mai un pulsante accanto a un controllo di tipo diverso sulla stessa riga.

### 4.13 Elenco di voci · `list`

**A. Varianti**

| Nome | Quando | Nella richiesta |
|---|---|---|
| `list` | Voci che si aggiungono e si tolgono (coppie di crenatura) | Tipo list |

**B. Richiesta**

| Parametro | Obbligatorio | Significato |
|---|---|---|
| etichetta | sì | Per esempio «Coppie». |
| proprietà collegata | sì | L'elenco delle voci. |
| campi di una voce | sì | Da uno a due campi piccoli. Per ciascuno: tipo (testo o numero), larghezza (per esempio 44 px per due lettere, il resto per il numero), unità, vincoli. Per la crenatura: lettere (testo di esattamente 2 caratteri) e valore (numero in ‰). |
| nome di una voce | sì | Usato nei nomi dei pulsanti («Togli la coppia AV»). |
| testo del pulsante di aggiunta | sì | «Aggiungi coppia». |
| voce nuova | sì | Valori di una voce appena aggiunta. |
| validazione della voce | no | Per esempio: nessuna coppia ripetuta. Messaggio come al §4.4. |

**C. Rappresentazione e gestione**

- La prima voce sta sulla riga dell'etichetta; le altre sotto, nella colonna dei controlli.
- Ogni voce: i campi (alti 28, fondo #ECECF0, senza pulsanti − e +) e a destra un pulsante 24 × 28 con l'icona `close` 16 px #55555A, 4 px tra gli elementi.
- Sotto le voci, `buttons/one` con l'icona `add` e il testo della richiesta.
- Aggiungere inserisce una voce nuova in fondo e porta il focus sul suo primo campo. Togliere elimina la voce e porta il focus sulla voce successiva (o sul pulsante di aggiunta). Ogni aggiunta, modifica e rimozione è un passo di annulla.
- Elenco vuoto: solo il pulsante di aggiunta, sulla riga dell'etichetta.

### 4.14 Campo data · `date`

Il campo è il campo data del sistema operativo: le parti giorno, mese e anno, la loro evidenziazione quando sono attive e il calendario che si apre sono quelli del sistema e **non si ridisegnano**. L'inspector disegna solo il contenitore, nello stile degli altri campi, e il pulsante calendario.

**A. Varianti**

| Nome | Quando | Nella richiesta |
|---|---|---|
| `date` | Una data (Inizio del progetto, Inizio e Scadenza di un'attività) | Tipo date |
| `date:focus` | Stato: si sta scrivendo una parte (giorno, mese o anno) | — |
| `date:open` | Stato: calendario del sistema aperto | — |
| `date:empty` | Stato: data facoltativa non impostata | Parametro facoltativa |
| `date:error` | Stato: data fuori dai limiti o non valida | — |
| `date:mixed` | Stato: date diverse tra gli oggetti selezionati | — |
| `date:disabled` | Stato: non modificabile | — |

**B. Richiesta**

| Parametro | Obbligatorio | Significato |
|---|---|---|
| etichetta | sì | «Inizio», «Scadenza»… |
| proprietà collegata | sì | La data (solo giorno, senza ora). |
| minimo, massimo | no | Date limite fisse, oppure riferite a un'altra proprietà dell'oggetto (per esempio: la Scadenza non può essere prima dell'Inizio). Le date fuori dai limiti risultano non selezionabili nel calendario del sistema. |
| facoltativa | no (predefinito: no) | Se sì, la data può restare vuota; svuotare il campo toglie la data. Se no, svuotarlo riporta il valore precedente. |
| messaggi | no | Testo per la data prima del minimo e dopo il massimo; se mancano: «La data deve essere dal gg/mm/aaaa in poi.» e «La data deve essere entro il gg/mm/aaaa.» |
| attivo, visibile, aiuto | no | §2. |

**C. Rappresentazione e gestione**

*Anatomia*

- Contenitore a tutta larghezza (184) × 28, angoli 6, fondo #ECECF0, interno 0 2 0 8 px, senza bordo: come gli altri campi dell'inspector.
- Dentro, a sinistra, il campo data del sistema con fondo trasparente, senza bordo né anello propri, testo 12 px #1D1D1F a cifre tabellari, nel formato della lingua del sistema (in italiano gg/mm/aaaa).
- A destra il pulsante calendario: 24 × 24, angoli 5, senza fondo, icona `calendar_month` 16 px #55555A; aperto: fondo accento tenue e icona accento. Il suo nome per gli screen reader è «Apri il calendario: » seguito dall'etichetta.

*Interazione*

- Un clic su una parte la attiva (`:focus`): il contenitore diventa bianco con l'anello blu di 2 px e la parte attiva ha l'evidenziazione del sistema. Si scrive il numero e si passa da sola alla parte successiva; ← e → cambiano parte; ↑ e ↓ aumentano o diminuiscono la parte attiva.
- Il calendario del sistema (`:open`) si apre con il pulsante calendario o con ⌥↓ mentre il campo ha il focus; se il sistema lo apre anche con un clic nel campo, va bene così. Si sceglie un giorno e il calendario si chiude; Esc lo chiude senza cambiare.
- Invio, Tab o uscita dal campo confermano la data scritta; Esc riporta la data di prima. Scegliere un giorno dal calendario conferma subito. Ogni conferma è un passo di annulla.

*Stati e validazione*

- `:empty`: al posto della data il segnaposto del sistema (gg/mm/aaaa) in #6E6E73.
- `:error`: data scritta fuori dai limiti, o incompleta in una data non facoltativa: contenitore bianco con anello rosso #B42318, messaggio rosso sotto la riga, data non applicata, focus nel campo; Esc riporta la data di prima. Come al §4.4, il campo risulta non valido agli screen reader con il messaggio collegato.
- `:mixed`: «Misto» #55555A; con il focus il campo si presenta vuoto (gg/mm/aaaa) e la data scritta vale per tutti gli oggetti.
- `:disabled`: §1.11, anche il pulsante calendario.

### 4.15 Campo file · `file`

**A. Varianti**

| Nome | Quando | Nella richiesta |
|---|---|---|
| `file` | L'oggetto ha un file collegato (immagine) | Tipo file |
| `file:empty` | Nessun file | — |

**B. Richiesta**

| Parametro | Obbligatorio | Significato |
|---|---|---|
| etichetta | sì | «File». |
| proprietà collegata | sì | Il riferimento al file incorporato. |
| tipi ammessi | sì | Per esempio PNG, JPEG, SVG, PDF. |
| azioni | no | Predefinite: Scegli… e Rimuovi. |

**C. Rappresentazione e gestione**

- Prima riga, con l'etichetta: anteprima 40 × 28 (angoli 5, bordo interno sottile) e nome del file con i puntini se troppo lungo.
- Seconda riga, senza etichetta: `buttons/two` con «Scegli…» (icona `image`) e «Rimuovi».
- `file:empty`: al posto dell'anteprima «Nessuna immagine» in #6E6E73; sotto solo «Scegli…» a tutta larghezza.
- Scegli apre la finestra di selezione file del sistema (in Tauri, il plugin dialog) filtrata sui tipi ammessi. Trascinare un file sulla riga equivale a sceglierlo. Ogni cambio è un passo di annulla.

### 4.16 Etichette · `tags`

Un elenco di parole libere, per esempio le risorse di un'attività o le parole chiave di un oggetto. Ogni parola diventa un'etichetta con la × per toglierla. Per voci con più campi (come le coppie di crenatura) si usa `list` (§4.13).

**A. Varianti**

| Nome | Quando | Nella richiesta |
|---|---|---|
| `tags` | Elenco di parole (Risorse, Parole chiave) | Tipo tags |
| `tags:empty` | Stato: nessuna etichetta, solo il segnaposto | — |
| `tags:focus` | Stato: si sta scrivendo una nuova etichetta | — |
| `tags:open` | Stato: suggerimenti aperti | Parametro suggerimenti |
| `tags:chipFocus` | Stato: un'etichetta scelta da tastiera, pronta per essere tolta | — |
| `tags:error` | Stato: etichetta non accettata (già presente, troppo lunga, non ammessa) | Parametro validazione |
| `tags:mixed` | Stato: oggetti selezionati con etichette diverse | — |
| `tags:disabled` | Stato: non modificabile | — |

**B. Richiesta**

| Parametro | Obbligatorio | Significato |
|---|---|---|
| etichetta | sì | Testo della colonna a sinistra («Risorse»). |
| proprietà collegata | sì | Un elenco di testi. |
| nome di una voce | sì | Al singolare, per i nomi accessibili e i messaggi («risorsa»: «Togli la risorsa cnr»). |
| segnaposto | no | Testo nel campo vuoto; predefinito «Aggiungi» seguito dal nome di una voce («Aggiungi una risorsa»). Non scrivere istruzioni come «premi Invio». |
| suggerimenti | no | Da dove prenderli: i valori già usati per la stessa proprietà negli altri oggetti del documento (predefinito), oppure un elenco fornito dall'elemento, oppure nessuno. |
| solo suggerimenti | no (predefinito: no) | Se sì, si possono aggiungere solo etichette tra quelle suggerite. |
| maiuscole | no (predefinito: indifferenti) | Se «cnr» e «CNR» sono la stessa etichetta (indifferenti) o due diverse. |
| validazione | no | Lunghezza massima (predefinita 40 caratteri), caratteri ammessi, numero massimo di etichette; messaggi per ciascun caso. I doppioni non sono mai ammessi. |
| ordine | no (predefinito: inserimento) | Ordine di inserimento o alfabetico. |
| attivo, visibile, aiuto | no | §2. |

**C. Rappresentazione e gestione**

*Anatomia*

- Etichetta di riga nella colonna a sinistra, allineata alla prima riga del campo (non sopra il campo, come succede ora).
- Campo a tutta larghezza (184), alto almeno 28, angoli 6, fondo #ECECF0, interno 3 px. Le etichette e lo spazio per scrivere stanno **dentro** il campo, con 4 px tra loro, e vanno a capo: il campo cresce in altezza di 26 px per ogni riga.
- Etichetta: alta 22, angoli 5, fondo bianco con bordo interno 1 px #D6D6DB, testo 12 px #1D1D1F (con i puntini se più lunga del campo), interno 0 2 0 8 px; a destra la × in un pulsante 18 × 18 (angoli 4, icona `close` 14 px #55555A).
- Spazio per scrivere: in fondo, sulla stessa riga dell'ultima etichetta se c'è posto (almeno 64 px), altrimenti a capo; senza fondo né bordo propri; segnaposto in #6E6E73.

*Interazione*

- Clic in un punto vuoto del campo: il cursore va nello spazio per scrivere. Il campo diventa bianco con l'anello blu di 2 px (`:focus`).
- Invio o virgola aggiungono il testo scritto come etichetta (spazi iniziali e finali tolti; testo vuoto ignorato). Incollare un testo con virgole o a capo aggiunge più etichette insieme, in un solo passo di annulla.
- La × toglie l'etichetta. Backspace nello spazio vuoto sceglie l'ultima etichetta (`:chipFocus`: fondo color accento e testo bianco); un secondo Backspace, o Canc, la toglie. ← e → si spostano tra le etichette e lo spazio per scrivere. Esc cancella il testo scritto (o chiude i suggerimenti) senza aggiungere nulla.
- Le etichette non si modificano sul posto: per cambiarne una la si toglie e la si riscrive.
- Ogni aggiunta e ogni rimozione è un passo di annulla.

*Suggerimenti (`:open`)*

- Compaiono dopo il primo carattere scritto, sotto la riga, larghi quanto il box (regole dei popup, §1.10), con al massimo 6 voci. La parte già scritta è in grassetto; a destra «già usata».
- Se il testo scritto non corrisponde esattamente a un suggerimento e sono ammesse etichette nuove, l'ultima voce, dopo un separatore, è «Aggiungi «testo»», con l'icona `add` e il colore accento.
- ↑ e ↓ si muovono tra le voci; Invio aggiunge la voce evidenziata (o il testo scritto, se nessuna è evidenziata); Esc chiude.
- Le etichette già presenti nell'oggetto non compaiono tra i suggerimenti.

*Stati*

- `:empty`: solo il segnaposto.
- `:error`: doppione, testo troppo lungo, carattere non ammesso, limite di etichette raggiunto o (con «solo suggerimenti») testo non tra quelli ammessi. Il campo ha l'anello rosso #B42318, il testo resta nello spazio per scrivere e sotto la riga compare il messaggio rosso (per esempio ««cnr» c'è già.»). L'errore sparisce quando si cambia il testo.
- `:mixed`: con più oggetti selezionati il campo mostra tutte le etichette presenti in almeno un oggetto. Quelle che hanno tutti hanno l'aspetto normale; quelle che hanno solo alcuni hanno fondo #F7F7F9 e bordo tratteggiato #8E8E93, con il suggerimento «In 2 oggetti su 3». La × toglie l'etichetta da tutti gli oggetti; scrivere un'etichetta la aggiunge a tutti quelli che non l'hanno (anche a quelli che l'avevano solo in parte).
- `:disabled`: §1.11.

*Accessibilità*

- Il campo è un elenco con il nome dell'etichetta di riga; lo spazio per scrivere ha il nome «Risorse: aggiungi». Ogni × ha il nome «Togli» seguito dall'etichetta. Con i suggerimenti, lo spazio per scrivere funziona come una casella combinata con il suo elenco.
- Aggiunte e rimozioni vengono annunciate agli screen reader («Aggiunta la risorsa cnr», «Tolta la risorsa icar»).

### 4.17 Dati · `data`

Per gli oggetti che contengono una tabella di dati, come i grafici. **La tabella non sta nell'inspector**: in 264 px una griglia di celle è scomoda e cresce senza limiti. L'inspector mostra **solo il pulsante «Dati…»** con il conteggio; valori, serie, righe e incolla stanno nel **foglio dati**, una superficie che si apre agganciata al bordo sinistro dell'inspector, sopra il canvas, larga quanto serve e collegata all'oggetto sul canvas.

**A. Varianti**

| Nome | Quando | Nella richiesta |
|---|---|---|
| `data` | Oggetto con dati: solo il pulsante «Dati…» con il conteggio | Tipo data |
| `data:empty` | Stato: l'oggetto non ha ancora dati | — |
| `data:mixed` | Stato: più oggetti con dati selezionati insieme | — |
| `data:sheet` | Stato: foglio dati aperto | — |

**B. Richiesta**

Il componente `data` occupa da solo il box «Dati» (identificatore «tableData», dopo Immagine nell'ordine del §1.7), che non è facoltativo per gli oggetti che lo chiedono. Non va confuso con «Dati oggetto» (identificatore «data»), che resta un box a parte.

| Parametro | Obbligatorio | Significato |
|---|---|---|
| proprietà collegata | sì | La tabella: categorie (le righe), serie (le colonne) e valori. |
| nomi | sì | Come si chiamano righe e colonne per questo oggetto: per esempio «Categoria» e «serie». Servono per le intestazioni e i messaggi («Aggiungi serie»). |
| tipo dei valori | sì | Numeri (predefinito) oppure testo, per colonna se l'oggetto lo prevede. |
| colore delle serie | no | Se l'oggetto ha un colore per serie: da quale palette sceglierlo (§4.5). Il colore si sceglie nel foglio dati, dalle azioni della colonna della serie. |
| limiti | no | Numero massimo di righe e di serie, valori ammessi (per esempio solo positivi), con i messaggi. |
| collegamento al canvas | sì | Una regola che, dato un valore (riga, serie), indica l'elemento disegnato sul canvas, e l'inverso. Serve per evidenziare la barra di una cella e per portare alla cella con un clic su una barra. |
| attivo, visibile | no | §2. |

**C. Rappresentazione e gestione**

*Nell'inspector (`data`)*

- Una sola riga: etichetta «Tabella» e il pulsante «Dati…» a tutta larghezza (184 × 28, stile dei pulsanti §4.12): icona `table_chart` 16 px, testo «Dati…», e a destra il conteggio «4 righe · 2 serie» in 11 px #6E6E73. Sotto, l'aiuto «Apre il foglio dati: valori, serie, righe e incolla.»
- Il pulsante apre e chiude il foglio dati; con il foglio aperto resta premuto (fondo accento tenue, bordo e testo accento). Il suo nome per gli screen reader comprende il conteggio.
- Nell'inspector non ci sono anteprime, elenchi di serie né pulsanti per incollare o aggiungere: tutto sta nel foglio.
- `data:empty`: il conteggio diventa «Nessun dato»; l'aiuto «Apre il foglio dati vuoto, dove scrivere o incollare.»
- `data:mixed`: il conteggio diventa «N grafici»; il pulsante è disattivato e l'aiuto dice «Per vedere e modificare i dati seleziona un solo grafico.»

*Il foglio dati (`data:sheet`)*

- **Dove**: agganciato al bordo sinistro dell'inspector, sopra il canvas, alto quanto l'inspector meno 14 px sopra e sotto. Largo 420 px all'apertura; si allarga o si stringe trascinando il bordo sinistro (da 320 px a metà della finestra) e ricorda la larghezza. Fondo bianco, angoli 10 a sinistra e diritti dalla parte dell'inspector, ombra verso il canvas `-10px 0 28px rgba(0,0,0,.14)`. Il canvas sotto resta visibile e utilizzabile.
- **Intestazione** (filetto sotto): titolo «Dati» 13 px semibold e, sotto, il nome dell'oggetto 11 px #6E6E73; a destra due pulsanti a icona 28 × 28 («Scambia righe e colonne» `swap_horiz`, «Importa CSV…» `upload_file`), il pulsante «Incolla» (icona `content_paste`) e il pulsante «Fine».
- **Griglia**: una vera tabella, con la riga delle intestazioni e la prima colonna sempre visibili mentre si scorre. Celle alte 28, bordi 1 px #E6E6EA. Intestazioni: fondo #F7F7F9, 11 px semibold #55555A; l'intestazione di una serie ha il campione 9 px, il nome e un piccolo pulsante `expand_more` per le sue azioni (Rinomina, Colore, Sposta a sinistra/destra, Ordina, Elimina serie). Intestazioni di riga 12 px #1D1D1F, con le stesse azioni per le righe dal clic destro. Numeri allineati a destra, cifre tabellari, nel formato della lingua (virgola decimale).
- **Incolla** (nell'intestazione): prende gli appunti (testo separato da tabulazioni, come lo copiano i fogli di calcolo, oppure CSV con virgola o punto e virgola) e sostituisce tutta la tabella; prima riga e prima colonna diventano intestazioni se contengono testo. Se gli appunti non contengono una tabella, compare un messaggio e non cambia nulla. Un passo di annulla. Per incollare a partire da una cella si usa ⌘V.
- In fondo alla tabella una colonna «+ Serie» e una riga «+ Riga» (testo 11 px color accento, celle con fondo #FBFBFC): un clic aggiunge e porta il cursore nella nuova intestazione.
- **Cella scelta**: bordo interno 2 px color accento; la sua intestazione di colonna e di riga hanno fondo accento tenue e testo accento.
- **Collegamento con il canvas**: la cella scelta (o sotto il puntatore) evidenzia sul canvas il suo elemento (per esempio la barra) con un anello bianco di 2 px e blu di 2 px e un'etichetta blu con il valore. Con il foglio aperto, un clic su una barra del grafico sceglie la sua cella. È il modo più rapido per trovare «quel numero lì».
- **Piè**: filetto sopra, 11 px #6E6E73: a sinistra «4 righe · 2 serie», a destra «⌘V incolla da un foglio di calcolo o da un CSV».

*Foglio dati: tastiera e modifica*

- Frecce: cella vicina. Tab / ⇧Tab: cella a destra / a sinistra. Invio / ⇧Invio: conferma e cella sotto / sopra. Scrivere su una cella scelta la sostituisce; Invio o F2 la modificano tenendo il testo. Esc annulla la modifica della cella; un secondo Esc chiude il foglio.
- Canc o Backspace su celle scelte le svuota (una cella vuota è un valore mancante, non zero). ⇧ + frecce o trascinamento scelgono un rettangolo di celle.
- ⌘C copia le celle scelte come testo separato da tabulazioni; ⌘V incolla a partire dalla cella scelta, aggiungendo righe e serie se servono.
- «Scambia righe e colonne» inverte la tabella (le serie diventano categorie e viceversa).
- Ogni conferma di cella è un passo di annulla; incolla, scambia ed elimina riga/serie sono un passo ciascuno. Il grafico sul canvas si aggiorna a ogni conferma.
- Un valore non valido (testo in una colonna di numeri, fuori dai limiti) non viene applicato: la cella resta in modifica con il bordo rosso #B42318 e il messaggio come suggerimento sulla cella.

*Foglio dati: apertura e chiusura*

- Si apre con il pulsante «Dati…», oppure con un doppio clic sull'oggetto quando si sta già lavorando sui dati (a discrezione dell'app).
- Resta aperto mentre si lavora; non è modale. Si chiude con «Fine», con Esc fuori da una modifica, con un nuovo clic su «Dati…», o se la selezione cambia verso un oggetto senza dati. Se si seleziona un altro grafico, il foglio mostra i suoi dati.
- Alla chiusura il focus torna sul pulsante «Dati…».
- Agli screen reader è una finestra non modale con il nome «Foglio dati», che contiene una griglia di dati; le intestazioni sono dichiarate come tali.

### 4.18 Testo · `text`

Testo libero o con un formato: su una riga (nome, URL, stereotipo) o su più righe (note, attributi e operazioni UML).

**A. Varianti**

| Nome | Quando | Nella richiesta |
|---|---|---|
| `text` | Testo breve su una riga (Nome, Stereotipo) | Tipo text |
| `text:empty` | Stato: vuoto, con il segnaposto | Parametro segnaposto |
| `text:focus` | Stato: si sta scrivendo; con lunghezza massima compare il conteggio | — |
| `text+format` | Testo con un formato da rispettare (URL, email, identificatore) | Parametro formato |
| `text+format:error` | Stato: formato non rispettato | — |
| `text:mixed` | Stato: testi diversi tra gli oggetti | — |
| `text:disabled` | Stato: non modificabile | — |
| `text/multi` | Testo su più righe nella colonna dei controlli (Descrizione) | Righe: più |
| `text/multi+wide` | Testo su più righe a tutta larghezza del box (Note) | Righe: più; larghezza: box |
| `text/multi+wide+mono` | Testo strutturato, una voce per riga, carattere monospaziato (attributi e operazioni UML) | In più: carattere monospaziato |
| `text/multi+mono:error` | Stato: una riga non rispetta la sintassi | Parametro validazione per riga |
| `text/multi+mono:open` | Stato: promemoria della sintassi aperto | Parametro sintassi |

**B. Richiesta**

| Parametro | Obbligatorio | Significato |
|---|---|---|
| etichetta | sì, salvo un testo largo che è l'unico campo del box | Su una riga e in `text/multi`: colonna a sinistra. In `text/multi+wide`: titolo sopra, come un sottogruppo (§4.3). Se il testo largo è l'unico contenuto del box (Note), nessuna etichetta: vale il titolo del box. |
| proprietà collegata | sì | Il testo. |
| righe | no (predefinito: una) | «una» oppure «più». Con «più»: righe minime (predefinite 3) e massime (predefinite 10) dell'altezza automatica. |
| larghezza | no (predefinito: colonna) | Solo per «più»: «colonna» (184) o «box» (264). Il testo largo si usa quando le righe sono lunghe (codice, membri UML) o il campo è l'unico del box. |
| carattere | no (predefinito: normale) | «normale» o «monospaziato» (per testo strutturato, dove allineare i caratteri aiuta). |
| segnaposto | no | Cosa scrivere, in breve («nessuno», «https://», «Una nota su questo oggetto»). Mai istruzioni lunghe. |
| formato | no (predefinito: libero) | «libero», «URL», «email», «identificatore» (lettere, cifre, trattino basso, senza spazi), oppure una regola dell'elemento che riceve il testo e dice se va bene, con il messaggio. |
| lunghezza massima | no | Numero di caratteri. Oltre l'80 % compare il conteggio «32/40». |
| validazione per riga | no; solo «più» | Una regola che riceve una riga e restituisce niente oppure il messaggio dell'errore (per esempio la sintassi di un attributo UML). |
| sintassi | no; solo «più» | Il promemoria della sintassi: righe «nome — esempio», mostrate dal pulsante «Sintassi» al posto di un paragrafo d'aiuto. |
| aggiornamento | no (predefinito: alla conferma) | «alla conferma» o «dal vivo». Dal vivo: il canvas si aggiorna dopo 250 ms di pausa nello scrivere (utile per vedere la classe UML mentre la si compone). |
| attivo, visibile, aiuto | no | §2. |

**C. Rappresentazione e gestione**

*Una riga (`text`)*

- Campo nella colonna dei controlli, a tutta larghezza (184 × 28), angoli 6, fondo #ECECF0, interno 0 8 px, testo 12 px #1D1D1F. Segnaposto in #636368 (5,1:1 sul fondo grigio).
- Invio, Tab o uscita dal campo confermano; Esc riporta il testo di prima. Un passo di annulla per conferma (non per tasto).
- `:focus`: fondo bianco e anello blu di 2 px. Con lunghezza massima, oltre l'80 % compare a destra il conteggio «32/40» (11 px #6E6E73, cifre tabellari); al limite non si scrivono altri caratteri e lo screen reader lo annuncia.
- `text+format` con formato URL: se manca il protocollo si aggiunge «https://» alla conferma. Se l'indirizzo è valido, a destra compare un pulsante 22 × 22 con l'icona `open_in_new` 15 px che lo apre nel browser di sistema («Apri il link nel browser»).
- `text+format:error`: alla conferma di un testo che non rispetta il formato, anello rosso #B42318, messaggio rosso sotto la riga con un esempio corretto («Indirizzo non valido. Esempio: https://esempio.it»), testo non applicato, focus nel campo; Esc riporta il testo di prima.
- `:mixed`: «Misto» in #55555A; con il focus il campo si svuota e il testo scritto vale per tutti gli oggetti.
- `:disabled`: §1.11.

*Più righe (`text/multi`)*

- Nella colonna dei controlli (184), con l'etichetta a sinistra allineata alla prima riga. Fondo #ECECF0, angoli 6, interno 6 8 px, interlinea 16 px. Nessuna maniglia per ridimensionare: l'altezza **cresce da sola** con il testo, dalle righe minime alle massime (predefinite 3–10, cioè 60–172 px); oltre, il campo scorre.
- Invio va a capo. Conferma: uscita dal campo o ⌘Invio. Esc riporta il testo di prima. Tab passa al controllo successivo (non inserisce tabulazioni).

*Più righe, larghe (`text/multi+wide`)*

- A tutta larghezza del box (264). Il nome sta sopra come un sottogruppo (titolo 11 px semibold #55555A con filetto), oppure manca se il testo è l'unico campo del box (Note): in questo caso il campo è collegato al titolo del box per gli screen reader.
- Con `+mono`: carattere monospaziato 11,5 px, interlinea 16 px.

*Sintassi e validazione per riga (`text/multi+mono:open`, `:error`)*

- Sotto l'ultimo campo che la usa, la riga d'aiuto «Una voce per riga.» seguita dal pulsante «Sintassi» (icona `info` 13 px, testo 11 px accento). Il pulsante apre un piccolo riquadro (popup del §1.10, largo quanto il box) con il promemoria: a sinistra il nome (11,5 px #6E6E73), a destra l'esempio con le parti in carattere monospaziato su fondo #F2F2F5. Sostituisce i paragrafi d'aiuto lunghi.
- La validazione per riga si applica alla conferma (o, con l'aggiornamento dal vivo, dopo la pausa). Per la prima riga sbagliata: anello rosso sul campo, la riga ha un fondo rosato e una barretta rossa di 3 px a sinistra, e sotto il campo il messaggio rosso con il numero di riga («Riga 2: manca il tipo dopo «:».»). Se le righe sbagliate sono più d'una, il messaggio aggiunge «e altre N». Le righe valide si applicano comunque; quelle sbagliate restano nel testo, non nel disegno.

*Accessibilità*

- Ogni campo ha il nome dell'etichetta, del titolo sopra o del titolo del box. Errori: campo non valido con il messaggio collegato. Il pulsante «Sintassi» dichiara se il promemoria è aperto. Il conteggio dei caratteri viene annunciato solo al limite.

---

## 5. Box condivisi: contenuto

Ogni riga indica: etichetta, variante del componente e parametri principali. I valori numerici segnati «suggeriti» sono proposte da verificare con il modello dell'app.

**geometry · Geometria** (normale)
- Posizione: `number/pair`, prefissi X e Y, unità lunghezza.
- Dimensioni: `number/pair+link`, prefissi L (Larghezza) e A (Altezza), unità lunghezza, minimo 0, collegamento in proporzione, nome «Mantieni le proporzioni», stato conservato nell'oggetto.
- Rotazione: riga doppia con `number/angle` e `toggles` (Rifletti in orizzontale, Rifletti in verticale).
- Riepilogo: «L × A» con l'unità (per esempio «319,87 × 270,32 pt»).

**shape · Sagoma** (normale)
- Sagoma: `shape`.
- Angoli: `number/single`, unità lunghezza, minimo 0 (arrotondamento degli angoli).
- Riepilogo: nome della sagoma.

**fill · Riempimento** (normale; facoltativo per i tipi indicati nella Specifica UI)
- Tipo: `select/text` con i tipi di riempimento gestiti dall'app (per esempio «Tinta unita»).
- Colore: `color`, palette riempimento.
- Opacità: `number/range`, 0–100 %.
- Riepilogo: campione del colore, poi il tipo; l'opacità solo se è sotto il 100 %.

**stroke · Tratto** (normale)
- Tipo: `select/text` (per esempio «Tratto singolo»).
- Colore: `color`, palette tratto.
- Spessore: `number/single+slider`, unità lunghezza, minimo 0, passo 0,5, cursore 0–20 (suggeriti).
- Motivo: `select/preview` con anteprima del tratteggio (Continuo, Tratteggio, Punteggiato, Tratto e punto…).
- Estremità: `segmented/icons` (Piatta, Arrotondata, Quadrata). **Da confermare**: includerla solo se l'app gestisce le estremità delle linee. Le giunzioni non esistono più e non vanno mostrate.
- Riepilogo: campione, spessore, motivo («1 pt · continuo»).

**path · Percorso** (normale, linee) — non ridisegnato in dettaglio. Il tipo di percorso con `select/text` (riepilogo «Diritto»), gli altri controlli con i componenti di questo catalogo secondo la tabella del §7.

**arrowheads · Punte** (normale, linee)
- Coda: `select/preview` con anteprima della punta (Nessuna, Freccia piena, …).
- Punta: `select/preview`, stesse opzioni.
- Dimensione: `number/pair+link+slider`, prefissi a icona coda e punta, unità %, collegamento «uguali», nome «Stessa dimensione per coda e punta», cursore 0–400 % (suggerito).
- Riepilogo: «coda → punta» (per esempio «Nessuna → Freccia piena»).

**label · Etichetta** (facoltativo, linee)
- Posizione: `select/text` (per esempio «Al centro della linea»).

**connections · Connessioni** — non ridisegnato in dettaglio: rifarlo con i componenti di questo catalogo secondo la tabella del §7.

**text · Testo** (normale)
- Tipo: `segmented/text` (Semplice, Ricco, Formula).
- Font: `font`.
- Dimensione: `number/single+slider`, pt, minimo 1, cursore 6–72.
- Colore: `color`, palette testo.
- Stile: `toggles` (Grassetto ⌘B, Corsivo ⌘I, Sottolineato ⌘U).
- Interlinea: `number/single`, %, passo 5 (suggerito).
- Riepilogo: «font · dimensione» («Helvetica · 12 pt»).

**typography · Tipografia** (normale)
- Spaziatura: `number/single+slider`, ‰, cursore da −100 a +300 (suggeriti).
- Casella «Crenatura automatica».
- Coppie: `list` (lettere e valore in ‰), pulsante «Aggiungi coppia».
- Aiuto: «Mentre scrivi: ⌃⌥← e ⌃⌥→ avvicinano o allontanano due lettere; con ⇧ a passi più grandi.»

**textPosition · Posizione testo** (normale)
- Allineamento: `segmented/icons` (A sinistra, Al centro, A destra, Giustificato).
- Verticale: `segmented/icons` (In alto, Al centro, In basso).
- Eccedenza: `select/text` (per esempio «Esce dalla forma»).
- Casella «A capo dentro la forma».
- Margini: `number/pair+link`, prefissi ↔ e ↕, unità lunghezza, collegamento «uguali», nome «Stesso margine sui due lati».
- Riepilogo: allineamento e a capo («Centrato · a capo»).

**image · Immagine** (facoltativo)
- File: `file`.
- Disposizione: `segmented/icons` (Al centro, dimensione originale; Adatta alla forma; Affianca).
- Opacità: `number/range`, 0–100 %.
- Zoom: `number/range`, % (intervallo da stabilire).
- Inquadratura: `buttons/two` (Adatta, Sposta).

**shadow · Ombra** (facoltativo)
- Tipo: `select/text` (per esempio «Dietro gli oggetti»).
- Colore: `color`, palette documento.
- Opacità: `number/range`, 0–100 %.
- Sfocatura: `number/single`, unità lunghezza, minimo 0.
- Distanza: `number/single`, unità lunghezza, minimo 0.
- Angolo: `number/angle`.
- Intensità: `number/range`, 0–100 %.
- Riepilogo: campione, opacità, sfocatura («45 % · 4 pt»).

**textShadow · Ombra testo** (facoltativo)
- Tipo: `select/text` (per esempio «Sotto il testo»).
- Colore: `color`, palette documento.
- Opacità: `number/range`, 0–100 %.
- Sfocatura: `number/single`, unità lunghezza, minimo 0.
- Scostamento: `number/pair+link`, prefissi X e Y, unità lunghezza, collegamento «uguali» (scollegato all'inizio).

**magnets · Magneti**, **data · Dati oggetto** (facoltativi) — non ridisegnati: contenuto dell'app attuale, rifatto con i componenti di questo catalogo.

---

## 6. Richieste degli elementi

Ogni elemento dichiara: intestazione, box presenti, box facoltativi aggiungibili, eventuali box propri. L'ordine di disegno è sempre quello del §1.7.

| Elemento | Intestazione | Box presenti | Facoltativi |
|---|---|---|---|
| Forma | `header`: crop_square, nome, «Forma · nome della sagoma» | geometry, shape, fill, stroke, text, textPosition | shadow, image, magnets, data |
| Testo libero | `header`: title, inizio del testo, «Testo · libero» | geometry, text, typography, textPosition | fill, stroke, shadow, textShadow, data (e il collegamento ipertestuale, se l'app lo gestisce) |
| Linea | `header`: conversion_path, nome, «Linea · origine → destinazione» | stroke, path, arrowheads, connections, text | label, shadow, data (*Segmento:* i salti sono una riga del box Percorso, non un box) |
| Immagine | `header`: image, nome, «Forma · nome della sagoma» | geometry, shape, stroke, image | fill, shadow, data |
| Gantt | `header+info`: account_tree, «Gantt», «Oggetto complesso · N oggetti», aiuto | parameters (proprio), geometry, stroke, fill, text | shadow, data |
| Radiale | `header+info`: hub, «Radiale», «Oggetto complesso · N oggetti», aiuto | parameters (proprio), geometry, stroke, fill, text | shadow, data |

Negli oggetti complessi Tratto, Riempimento, Testo e Ombra valgono per tutte le parti: si leggono e si scrivono con regole di lettura e scrittura che percorrono le parti, e mostrano spesso «Misto».

Testo dell'aiuto (Gantt e Radiale): «Trascina l'oggetto per spostarlo; l'angolo in basso a destra della cornice viola lo ingrandisce. La barra in alto ha i comandi di stile. Tratto, riempimento, testo e ombra valgono per tutte le parti (riempimento e ombra solo per le forme).»

**Box proprio del Gantt · Parametri di layout** (tipo parametri, aperto all'inizio)
- Sottogruppo «Griglia»: Unità `segmented/text` (Giorno, Settimana, Mese); `number/range+group` «Dimensioni della griglia» con Colonna (pt, 10–100), Riga (pt, 10–100) e Nomi (larghezza della colonna dei nomi, pt, 40–340) (limiti suggeriti); casella «Linee più marcate».
- Sottogruppo «Colonne»: `checkbox/group` con le voci «Attività», «Nomi dentro le barre», «Risorse», «Inizio, scadenza e durata», «Percentuale completata».
- Sottogruppo «Progetto»: Durata `number/single`, unità «giorni», intero, validazione «maggiore di 0» con messaggio «Serve un numero maggiore di 0.»; Inizio `date`. *Segmento:* il campo vuoto (segnaposto «auto») vuol dire durata automatica, lunga quanto le attività; la validazione vale per un numero scritto. Il gruppo di cursori ha anche la larghezza della colonna Risorse quando la colonna è visibile.

**Box proprio del Radiale · Parametri di layout** (tipo parametri, aperto all'inizio)
- Ampiezza: `segmented/text` (360°, 180°, 90°).
- Testo: `segmented/text` (Orizzontale, Radiale).
- Raggio: `number/single+slider`, unità lunghezza.
- Separazione: `number/range`, °, 0–36.
- Rotazione: `number/angle`.

Area e Documento (pannello Livelli) mantengono il loro inspector della Specifica UI, con i badge Ereditato/Personalizzato; i loro controlli vanno rifatti con i componenti di questo catalogo.

---

## 7. Stessa proprietà, stesso componente

| Proprietà | Componente |
|---|---|
| Colore (ogni parte) | `color` |
| Font | `font` |
| Sagoma | `shape` |
| Opacità, Intensità, Zoom, altri valori con minimo e massimo fissi | `number/range` |
| Due o più cursori collegati (Colonna, Riga, Nomi del Gantt) | `number/range+group` |
| Spessore, Dimensione del font, Spaziatura, Raggio | `number/single+slider` |
| Altre misure singole (Angoli, Sfocatura, Distanza, Interlinea, Durata) | `number/single` |
| Rotazione, Angolo | `number/angle` |
| Posizione | `number/pair` |
| Dimensioni, Margini, Scostamento | `number/pair+link` |
| Coppie da regolare a occhio (Coda e punta) | `number/pair+link+slider` |
| Tipo / variante di una proprietà (prima riga del box) | `select/text` (o `segmented/text` se 2–4 scelte brevi) |
| Allineamenti, Disposizione | `segmented/icons` |
| Grassetto, Corsivo, Sottolineato, Rifletti | `toggles` |
| Opzioni sì/no | `checkbox` |
| Tre o più opzioni sì/no collegate | `checkbox/group` |
| Date | `date` |
| Azioni | `buttons` |
| Elenchi di parole libere (risorse, parole chiave) | `tags` |
| Tabella di dati di un grafico | `data` (foglio dati fuori dall'inspector) |
| Testo breve, anche con formato (Nome, URL, Stereotipo) | `text`, `text+format` |
| Testo su più righe (Note, attributi e operazioni UML) | `text/multi`, `text/multi+wide`, `+mono` per il testo strutturato |

Regole dei box: prima riga il Tipo, se la proprietà ha varianti; dopo un colore, la sua opacità; un nome solo per ogni proprietà e mai lo stesso nome per due cose diverse; sottogruppi solo oltre 7 righe; aiuti di una riga, testi lunghi nel pulsante (i) dell'intestazione.

---

## 8. Controlli prima di considerare finito

1. Nessun elemento grafico disegna controlli propri: ogni controllo viene dal catalogo.
2. Ogni variante del catalogo (Turno 9) è riprodotta con misure, colori e stati di questo documento.
3. Selezione multipla: box e componenti in comune, «Misto» dove i valori differiscono, cambi relativi applicati a ogni oggetto.
4. Ogni gesto è un passo di annulla con il nome della proprietà; Esc durante un trascinamento riporta il valore iniziale.
5. Unità del documento rispettate (pt o mm) nei campi con unità «lunghezza».
6. Un solo popup aperto alla volta; Esc riporta il focus al controllo; i popup non spingono giù le righe.
7. Tutto si usa da tastiera, con il focus sempre visibile e i nomi accessibili corretti.
8. Lo stato aperto/chiuso dei box viene ricordato.
9. Le proprietà facoltative si aggiungono dai chip; nessun menu ⋯ nei box (come toglierle è da definire, §1.8).
10. Nessuna riga «Giunzioni»; la riga «Estremità» solo dopo conferma.

---

## 9. Scelte di Segmento rispetto all'originale

- **Id dei box**: quelli di questo documento (`path`, `arrowheads`, `text`, `typography`, `textPosition`, `textShadow`). L'ordine dei box e il loro stato iniziale (aperto, chiuso, facoltativo) restano quelli che Segmento aveva prima del nuovo stile.
- **Salti**: riga «Incroci» in coda al box Percorso, non un box facoltativo.
- **Selezione multipla**: il box Percorso compare se almeno un oggetto è una linea (`anyLine`), non solo se lo sono tutti.
- **Cursori invece di campi singoli**: Sfocatura e Distanza delle ombre restano `number/range`; il Raggio del Radiale resta `number/range`; la Dimensione del font usa i passi delle misure di serie.
- **`buttons/grid`**: estensione per la griglia di Allinea e distribuisci (pulsanti con sola icona, quattro per riga). Non è nel catalogo originale.
- **Membri UML**: attributi e operazioni sono `text/multi+wide+mono` (§4.18) con il controllo riga per riga e il promemoria «Sintassi».
- **Tipo di relazione UML**: `select/preview` (sei scelte, oltre la soglia di quattro del §4.8).
- **Dati (§4.17)**: il pulsante «Dati…» e il foglio dati agganciato all'inspector ci sono, con Incolla, Importa CSV, Scambia righe e colonne, Fine e la larghezza ricordata. La griglia è quella di prima (celle, Tab, Invio, ⌘V da una cella, + riga, + serie). Mancano ancora: il collegamento con il canvas (evidenziare l'elemento della cella, scegliere la cella con un clic sull'elemento), la scelta di un rettangolo di celle, ⌘C, le azioni della serie (colore, ordina, sposta) e Invio/F2 come nel foglio di calcolo.
- **Icone**: il sottoinsieme del font Material Symbols dell'app non ha `table_chart`, `swap_horiz` e `upload_file`; al loro posto le icone dell'app (`pData`, `swap`) e `upload`.
- **Date dei profili**: un attributo `date` di un profilo è `text+format` con il formato data (AAAA-MM-GG).
