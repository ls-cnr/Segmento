# Formato `.oc` 1.0 — specifica

Stato: **implementato** (`js/ogclone.js`, 2026-12-06), versione del formato **1.0**. Finché l'applicazione non viene rilasciata la versione resta 1.0, anche se il formato cambia per seguire nuove funzioni (vedi §9).

Data: 2026-12-06.

---

## 1. Scopo e principi

`.oc` è il formato nativo di Segmento: Salva e Apri leggono e scrivono solo questo. Tutto il resto (.graffle, gli altri formati da definire, PNG/JPG/GIF/BMP/TIFF/PSD/PDF/EPS/SVG) passa per importatori ed esportatori separati (§13), che convertono da e verso il modello interno senza toccare il formato nativo.

Il file deve conservare tutto quello che l'utente ha costruito:

- le aree di disegno;
- i livelli;
- gli oggetti: forme, testi, linee, forme combinate, immagini;
- i gruppi e gli **oggetti complessi**, cioè i diagrammi a layout automatico;
- le linee guida;
- lo stile del documento (colori, font, forme preferite);
- i valori master del Documento ereditati dalle aree;
- le proprietà che .graffle non ha.

**Principi**

1. **Un solo file**, compresso: un archivio ZIP con estensione `.oc` (§2).
2. **Testo leggibile dentro**: il documento è JSON UTF-8, ispezionabile scompattando l'archivio.
3. **Dati dell'utente separati dai calcoli.** Ciò che decide l'utente è la fonte di verità. Ciò che calcola il programma (percorsi instradati dal layout, posizioni dei nodi disposti, giunzioni) sta in una cache per oggetto (§7), che si può buttare e ricalcolare.
4. **Risorse binarie fuori dal JSON**: le immagini sono file dell'archivio, una sola copia per contenuto (§6).
5. **Versione dichiarata e controllata** a ogni apertura (§9).
6. **Apertura robusta**: un file danneggiato in parte si apre comunque; i difetti vengono riparati e riferiti all'utente (§10).
7. **Nessuna compatibilità con il JSON precedente.** I file `.ogclone` di prima (JSON semplice, `format: "omniclone", version: 1`) non vengono letti: aprendoli compare un messaggio che li dichiara di un formato superato. Decisione presa il 2026-12-06: quasi nessun diagramma esiste in quel formato.

---

## 2. Contenitore

Un archivio **ZIP** (APPNOTE 6.3, senza ZIP64 né cifratura), estensione `.oc`. Si aprono anche i file con l'estensione `.ogclone`, il primo nome del formato: il contenuto si riconosce dai byte, non dall'estensione; Salva con nome li propone come `.oc`.

| Voce | Obbligatoria | Compressione | Contenuto |
|---|---|---|---|
| `mimetype` | sì, **prima voce** | nessuna (stored) | il testo ASCII `application/vnd.omniclone+zip`, senza a capo |
| `manifest.json` | sì | deflate | descrizione del pacchetto (§3) |
| `document.json` | sì | deflate | il documento (§4–§8) |
| `assets/<sha256>.<ext>` | se usate | stored per PNG/JPG/GIF/WebP, deflate per gli altri | immagini e altre risorse (§6) |
| `preview.png` | consigliata | stored | miniatura della prima area (§11) |

**Regole**

- `mimetype` è la prima voce e non è compressa. Così il tipo si riconosce leggendo i primi byte del file (`PK…mimetype application/vnd.omniclone+zip`), come in EPUB e ODF.
- **Nomi delle voci:** UTF-8, separatore `/`, niente percorsi assoluti né `..`. Un lettore ignora le voci che non conosce.
- **Riconoscimento:** il lettore riconosce il file dalla firma ZIP e dal contenuto di `mimetype`, non dall'estensione.
- **Errori:**
  - firma ZIP corretta ma `mimetype` diverso → "non è un documento Segmento";
  - JSON semplice (il vecchio formato) → messaggio di formato superato (§1.7).
- **Dimensioni:** nessun limite nel formato. L'applicazione avvisa oltre i 200 MB.

---

## 3. `manifest.json`

```json
{
  "format": "segmento",
  "formatVersion": "1.0",
  "generator": { "app": "Segmento", "version": "1.0.0", "platform": "macos" },
  "created": "2026-12-06T10:15:00Z",
  "modified": "2026-12-06T11:02:41Z",
  "document": "document.json",
  "preview": "preview.png",
  "assets": [
    { "path": "assets/9f2c…e1.png", "type": "image/png", "bytes": 48213, "width": 640, "height": 480 }
  ]
}
```

| Campo | Significato |
|---|---|
| `format` | sempre `"omniclone"` |
| `formatVersion` | `"MAGGIORE.MINORE"` (§9) |
| `generator` | chi ha scritto il file: informativo, per diagnosi |
| `created`, `modified` | ISO 8601 UTC |
| `document`, `preview` | voci dell'archivio |
| `assets` | elenco delle risorse con tipo e dimensioni. Serve a controllare l'archivio senza leggere il documento; il riferimento vero è nel documento (§6) |

---

## 4. `document.json`: struttura generale

```json
{
  "title": "Architettura",
  "settings": { … },
  "info": { … },
  "master": { … },
  "styleKit": { … },
  "canvases": [ { … }, … ]
}
```

Unità: **punti tipografici** (1 pt = 1/72 di pollice) per tutte le misure e le coordinate. L'origine è l'angolo in alto a sinistra dell'area, con y verso il basso. Angoli in gradi, in senso orario. Colori `#rrggbb` (minuscolo).

Identificatori: stringhe opache, uniche **in tutto il documento** (non solo nell'area), conservate tra un salvataggio e l'altro. Sono id le aree (`c…`), i livelli (`l…`), gli oggetti e i gruppi.

### 4.1 Documento

| Campo | Tipo | Note |
|---|---|---|
| `title` | stringa | Nome mostrato. Aprendo un file, l'applicazione usa il nome del file. |
| `margins` | `{ usePrinter, top, right, bottom, left }` | margini di stampa |
| `settings.navigation`, `settings.defaults` | oggetti | come nel pannello Documento |
| `info` | `{ subject, copyright, version, description, authors }` | dati del documento |
| `master` | oggetto | valori del Documento ereditati dalle aree: `mode`, `orientation`, `minPagesX`, `minPagesY`, `pagesX`, `pagesY`, `showPageBreaks`, `units`, `scale`, `grid`, `fill` |
| `view` | oggetto, facoltativo | dove si era rimasti: `{ canvas: "c…" }`, l'area attiva (D2). Se manca o l'id non esiste si apre la prima area. |
| `styleKit` | oggetto | stile del documento (§8) |
| `canvases` | array, almeno 1 | aree di disegno, nell'ordine delle schede |

**Non entrano più nel file** le impostazioni `format` (Automatico / File singolo / Pacchetto) e `compress` del pannello Documento. Sono un retaggio di .graffle: il formato è sempre lo stesso ZIP compresso. Vanno tolte anche dal pannello (§12).

### 4.2 Area di disegno

```json
{
  "id": "c…", "name": "Area 1",
  "mode": "flexible", "pagesX": 2, "pagesY": 1, "minPagesX": 1, "minPagesY": 1,
  "width": 1152, "height": 733, "showPageBreaks": true,
  "units": "cm", "scale": 5,
  "grid": { "major": 72, "minor": 8, "snap": false, "show": false, "showMajor": true, "front": false, "print": false },
  "fill": { "type": "solid", "color": "#ffffff" },
  "background": { "src": "asset:9f2c…e1.png", "opacity": 1, "mode": "fit" },
  "inherit": { "csize": true, "units": true, "grid": true, "cfill": true },
  "notes": "",
  "view": { "zoom": 1.25, "scrollX": 40, "scrollY": 0 },
  "guides": [ { "axis": "v", "pos": 144 }, { "axis": "h", "pos": 300 } ],
  "groups": [ … ],
  "layers": [ … ]
}
```

`orientation`: `"landscape"` quando le pagine sono orizzontali (733 × 576 pt invece di 576 × 733); se manca sono verticali. `width` e `height` ne tengono già conto. Un valore diverso si toglie in apertura.

- `mode`: `"flexible"` (il foglio cresce col disegno; `minPages*` è il minimo) oppure `"fixed"` (`pagesX` × `pagesY` pagine).
- `width` e `height` sono **derivati** da pagine e modo. Si scrivono per comodità di chi legge e si ricalcolano in apertura.
- `inherit[sezione] = true`: l'area usa i valori di `document.master` per quella sezione. I valori sono copiati anche nell'area, che resta leggibile da sola.
- `guides`: linee guida dell'area. `axis` è `"h"` (orizzontale, `pos` = y) oppure `"v"` (verticale, `pos` = x).
- `background`: immagine di sfondo facoltativa, con riferimento a una risorsa (§6). `repeat` facoltativo: `"area"` (predefinito, un'immagine su tutta l'area) o `"page"` (in un'area fissa di più pagine, la stessa immagine in ogni pagina).
- **Livelli:** `layers[0]` è il livello in cima (davanti), l'ultimo è quello in fondo. È l'ordine del pannello Livelli.
- **Gruppi:** sono dell'area (§5.2), non dei livelli.

### 4.3 Livello

```json
{ "id": "l…", "name": "Livello 1", "visible": true, "printable": true, "locked": false, "objects": [ … ] }
```

- `objects`: dal più indietro al più avanti (ordine di disegno).
- **I livelli non hanno più un layout automatico.** Il layout vive solo negli oggetti complessi (§5.3). Decisione del 2026-12-06: si tengono gli oggetti complessi e si tolgono gli stili di layout dai livelli, per non avere due modi di fare la stessa cosa (§12).

---

## 5. Oggetti

### 5.1 Campi comuni

| Campo | Tipo | Note |
|---|---|---|
| `id` | stringa | unico nel documento |
| `type` | `"shape"` \| `"line"` | Un testo è una `shape` con `isText: true`; una forma combinata è una `shape` con `combined`. |
| `group` | id | gruppo che contiene direttamente l'oggetto (§5.2) |
| `locked` | bool | |
| `shadow` | ombra esterna: `{ type: "none"\|"drop"\|"front", color, opacity, blur, distance, angle, spread }` | `blur` è il raggio (pt), `distance` in pt, `angle` è la direzione da cui viene la luce (gradi in senso orario dalla destra: 270 = dall'alto); l'inspector mostra invece dove cade l'ombra, sul lato opposto, `spread` è l'intensità (0–1: la parte del raggio che resta piena). La luce è quella della pagina: non ruota con l'oggetto. |
| `innerShadow` | ombra interna, solo forme e testi: `{ type: "none"\|"inner", color, opacity, blur, distance, angle, spread }` | come `shadow`; si disegna dentro la forma, in Moltiplica sopra riempimento e tratto |
| `action` | `{ type: "none"\|"url"\|"canvas"\|"next"\|"prev"\|"layer", url?, canvas?, layer? }` | Link e azioni. Oggi `canvas` e `layer` sono **nomi**: nel formato diventano id (§12). |
| `data` | `[ { k, v } ]` | dati dell'oggetto, coppie chiave/valore in ordine |
| `notes` | stringa | note |
| `cache` | oggetto | dati derivati (§7) |

### 5.2 Gruppi

I gruppi sono elencati in `canvas.groups`; gli oggetti restano piatti nei livelli e dichiarano il loro gruppo con `group`.

```json
{ "id": "g…", "parent": null, "name": "Gruppo" }
```

- `parent`: il gruppo che contiene questo gruppo, oppure `null`.
- Tutti i membri di un gruppo stanno nello **stesso livello**.
- Un gruppo ha almeno due elementi diretti, tra oggetti e sottogruppi. Fa eccezione un oggetto complesso, a cui ne basta uno.

### 5.3 Oggetti complessi

Un oggetto complesso è un gruppo con un `layout`:

```json
{
  "id": "g…", "parent": null, "name": "Gerarchia",
  "layout": { "type": "hierarchical", "direction": "TB", "rankSep": 60, "nodeSep": 40, "align": "center",
              "origin": { "x": 200, "y": 150 } }
}
```

**`type` e parametri** (i valori predefiniti sono quelli di `Layout.defaultsFor` alla versione del file):

| `type` | Tipo nell'interfaccia | Parametri principali |
|---|---|---|
| `hierarchical` | Gerarchia | `direction` (`"TB"\|"BT"\|"LR"\|"RL"`), `rankSep`, `nodeSep`, `ranking`, `align`, `cycles`, `origin` |
| `radial` | Radiale | `root`, `radius`, `span`, `gap`, `rotation`, `text`, `origin`, `center` |
| `orthogonal` | Ortogonale | `direction`, `grid`, `minDist`, `bendPenalty`, `jumps`, `ports` |
| `orthogonal` con `kind: "class"` | Classi UML | come Ortogonale; i membri sono classi (`uml`) e relazioni (`umlRel`), §5.4 e §5.6 |
| `gantt` | Gantt | parametri `unit` (`"day"\|"week"\|"month"`), `unitWidth`, `rowHeight`, `nameWidth`, `headerHeight` (la riga delle unità; sopra c'è sempre una riga di 18 pt con i periodi), `startDate` (`"AAAA-MM-GG"` o vuoto), `nameCol` (booleano, vero se manca: la colonna Attività), `resources` (booleano: la colonna delle risorse) e `resourceWidth`, `dates` (booleano: le colonne Inizio, Fine, Durata), `percent` (booleano: la colonna %), `totalUnits` (intero ≥ 0: lunghezza minima del diagramma in unità, 0 = quanto serve), `barLabels` (booleano: i nomi anche nelle barre), `majorOn` (booleano) e `major` (`"week"\|"month"\|"quarter"\|"year"`: il periodo della linea scura; un valore che non vale per l'unità diventa il primo che vale) e `origin`. I membri sono forme con `gantt` (sotto) |
| `swimlane` con `kind: "activity"` | Attività | `orient`, `sizing`, `laneSize`, `headerSize`, `header`, `routing`, `length`, `pad`, `origin` |
| `swimlane` con `kind: "sequence"` | Sequenza | come Attività; `routing` non si usa |

**Membri.** Sono gli oggetti con `group` uguale all'id dell'oggetto complesso. Le proprietà che il layout legge restano sugli oggetti:

- **Nodi:**
  - `layoutCollapsed`: il nodo ha i discendenti nascosti;
  - `layoutOrder`: l'ordine tra fratelli.
- **Corsie:**
  - nell'intestazione: `layoutLane` (`"lane"` \| `"pool"`), `layoutPool`, `layoutOrder`, `layoutLaneSize` (larghezza propria con Larghezza fissa), `layoutLaneInset` (intestazione staccata, solo in Sequenza);
  - in un nodo: `layoutLaneId` (la sua corsia) e `layoutPos` `{ u, v }` (la posizione nella corsia).
- **Messaggi di sequenza:** l'altezza del messaggio sull'attivazione di partenza è un dato dell'utente, scritto in `layoutMsgAt`. Un'intestazione raggiunta da un messaggio di creazione scende all'altezza del messaggio: di quanto, lo scrive il layout in `layoutCreated` (derivato). Un'attivazione chiamata da un automessaggio è annidata nel chiamante, mezza larghezza più in là. La linea di vita di un oggetto distrutto finisce su una X, dove arriva il primo messaggio `destroy`.

**Fuori dal layout:**

- I nuovi campi `layout.junctions` e le posizioni calcolate non vanno nel layout: vanno nella cache dei membri (§7). `junctions` oggi sta nel layout e va spostato.
- Un livello non ha `layout` (§4.3).
- Un oggetto complesso non ne contiene un altro: oggi non è previsto, e il lettore tratta come gruppo normale un oggetto complesso annidato.

### 5.4 Forme

| Campo | Note |
|---|---|
| `x`, `y`, `w`, `h` | riquadro prima della rotazione |
| `rotation` | gradi attorno al centro |
| `flipH`, `flipV`, `keepAspect` | bool |
| `shape` | nome della sagoma (`Rectangle`, `Circle`, `Diamond`, … l'elenco di `Model.SHAPE_NAMES`), `Custom` o `Compound`; dalla 1.1 anche `Computed` (§16) |
| `radius` | raggio degli angoli |
| `points`, `closed` | solo `Custom`: punti `[fx, fy, curvo]` in frazioni del riquadro, contorno chiuso o aperto |
| `combined` | forma combinata: `{ op: "union"\|"intersection"\|"difference", originals: [oggetti], box, links }`. `originals` sono le forme di partenza complete, per poterle ripristinare. |
| `fill` | `{ type: "none"\|"solid"\|"linear"\|"radial"\|"doubleLinear"\|"stipple"\|"pattern"\|"marker"\|"plastic", color, color2, angle, opacity }`. `"pattern"` (dalla 1.3): riempimento a reticolo, vedi sotto. `opacity` (dalla 1.1, facoltativo): da 0 a 1, assente = 1 (opaco); vale per ogni tipo di riempimento, non per tratto, immagine e testo. Un file con almeno un riempimento sotto 1 è 1.1; la 1.0 lo apre e disegna quei riempimenti opachi. In apertura un valore non numerico diventa 1, uno fuori da 0–1 si riporta dentro. In .graffle è il canale alfa dei colori del riempimento. |
| `stroke` | `{ type: "none"\|"single"\|"double", color, width, pattern: "solid"\|"dash"\|"dot"\|"dashdot"\|"longdash"\|"fine" }` (un vecchio `join` o `cap` si ignora e si toglie all'apertura: estremità sempre piatte, angoli sempre vivi) |
| `image` | immagine nella forma: `{ src: "asset:…", nw, nh, placement, opacity, scale, ox?, oy? }` (§6); `ox`, `oy` (punti, facoltativi): spostamento dell'immagine dentro la forma, per `natural` dal centro, per `tile` dell'inizio del motivo; mancano = 0 |
| `magnets` | insieme dei magneti: `"0"`, `"4"`, `"corners"`, `"8"`, `"12"`, `"16"`, `"vertices"`, `"vertices-sides"`, `"center"`, `"lr"`, `"tb"`. Se manca vale `"4"`. |
| `allowConnections` | `false` se le linee non si possono collegare |
| `uml` | classe UML: `{ kind: "class"\|"abstract"\|"interface"\|"enum", name, stereotype?, attrs, ops, showAttrs? }`. `attrs` e `ops` hanno un membro per riga; `{static}` e `{abstract}` sono marcatori nel testo. Se manca `stereotype` vale quello del tipo. `w` e `h` sono derivati dal contenuto. `text` non si usa. |
| testo | vedi §5.5 |

**Riempimento a reticolo** (`fill.type: "pattern"`, dalla 1.3): `color` è il fondo, `color2` il colore delle linee. Campi propri, tutti facoltativi:

| Campo | Predefinito | Note |
|---|---|---|
| `pattern` | `"lines"` | motivo: `lines`, `cross`, `grid`, `dots`, `checker`, `bricks`, `slabs`, `planks`, `herringbone`, `hexagons`, `waves` |
| `size` | 12 | modulo in punti (il lato di un quadretto, l'altezza di un mattone), da 2 a 1000 |
| `line` | 1 | spessore delle linee in punti, da 0 a 100 |
| `turn` | 0 | rotazione in gradi, in senso orario (`angle` resta quello dei gradienti) |

Il motivo parte dall'angolo in alto a sinistra della forma e si sposta e ruota con lei. In apertura un valore errato si riporta al predefinito o dentro i limiti. Un file con almeno un reticolo è 1.3; un lettore 1.2 lo apre con l'avviso e lascia quelle forme senza riempimento. In .graffle resta il colore di fondo, con un avviso. In PDF ed EPS le linee sono vettoriali; con `opacity` sotto 1 o con ombra il riempimento diventa un'immagine.

### 5.5 Testo (forme e testi liberi)

| Campo | Note |
|---|---|
| `text` | stringa, con `\n` per gli a capo |
| `isText` | testo libero: niente sagoma, il riquadro segue il testo |
| `font` | `{ family, size, color, bold, italic, underline, … }` |
| `textAlign`, `vAlign` | `"left"\|"center"\|"right"\|"justify"`, `"top"\|"middle"\|"bottom"` |
| `wrap`, `textFit` | a capo automatico; `"overflow"\|"crop"\|"resize"` |
| `textPadding`, `textPaddingX`, `textPaddingY` | margini interni |
| `kernPairs` | crenatura manuale `{ "indice": valore }` |
| `textShadow`, `textEnvelope`, contorno del testo | come nel pannello Testo |

### 5.6 Linee

| Campo | Note |
|---|---|
| `points` | `[ { x, y, corner?, h?: { ix, iy, ox, oy } } ]`. Il primo e l'ultimo sono gli estremi; `h` sono le maniglie di Bézier. |
| `from`, `to` | id dell'oggetto collegato (forma o linea), oppure `null` |
| `fromMagnet`, `toMagnet` | indice del magnete; `null` = centro |
| `lineType` | `"straight"\|"curved"\|"bezier"\|"orthogonal"` |
| `head`, `tail`, `headScale`, `tailScale`, `linkEndSizes` | punte; dalla 1.1 anche quelle della notazione ER: `one`, `zeroOrOne`, `oneOrMany`, `zeroOrMany` |
| `radius`, `hops` | raggio delle curve; salti agli incroci (`"none"`, …) |
| `loop` | solo per una linea con `from` = `to` (una forma): il lato del cappio, `"right"\|"left"\|"top"\|"bottom"`, con il percorso calcolato fuori dalla forma; `"free"` tiene i `points` dell'utente. Se manca: `"right"` con due soli punti, altrimenti libero. Una versione che non lo conosce disegna i `points`. |
| `ortho` | solo per una linea `orthogonal` con i tratti spostati a mano: `"h"` o `"v"`, la direzione del primo tratto. I `points` sono allora uno per tratto, estremità comprese; i tratti si alternano e ognuno prende dal suo punto la coordinata fissa (la y se è orizzontale, la x se è verticale). Un'estremità attaccata a una forma esce dal contorno dove il tratto lo incontra. Se manca, il percorso è calcolato come prima. Un valore diverso si toglie in apertura. Una versione che non lo conosce passa per i `points` con gomiti a L. |
| `umlRel` | relazione UML: `"association"\|"aggregation"\|"composition"\|"generalization"\|"realization"\|"dependency"`. Punte e tratteggio derivano dal tipo. Il simbolo sta su `to`. `umlInvalid` è derivato e non si salva. |
| `seqMsg` | messaggio di un diagramma di sequenza: `"sync"\|"async"\|"reply"\|"destroy"\|"create"\|"self"`. Punta, tratteggio e lo stereotipo «create» / «destroy» in testa a `text` derivano dal tipo. `create` (linea verso l'intestazione di una corsia) e `self` (fra due attivazioni della stessa corsia) si ricavano da dove va la linea; un file senza `seqMsg` prende il tipo dalla punta (aperta: asincrono, aperta e tratteggiata: ritorno, altrimenti sincrono). |
| `umlEnds` | estremità facoltative di associazione, aggregazione e composizione: `{ from?: { mult?, role? }, to?: { mult?, role? } }`, testi liberi (es. `"0..*"`, `"ordini"`). Si conservano anche con gli altri tipi, ma non si disegnano. |
| `stroke` | come nelle forme |
| etichetta | `text`, `font`, `labelMode` (`"simple"\|"pinned"\|"leader"\|"path"\|"rainbow"\|"skew"`), `labelPosition`, `labelOffset`, `labelAt`, `labelSide` |

**Elementi di un Gantt** (forme di un oggetto complesso con `layout.type: "gantt"`): `gantt: { kind, start, duration, progress, order, parent?, collapsed? }`. `kind` è `"task"\|"summary"\|"milestone"`; `start` e `duration` sono interi in unità dall'avvio (0); la fine non si salva mai, è sempre `start + duration`. Un task dura almeno 1, un traguardo 0. Di un riepilogo `start`, `duration` e `progress` (0–100) sono ricavati dai figli a ogni layout. `parent` è l'id del riepilogo che lo contiene; `order` l'ordine fra i fratelli. Il nome è il `text` della forma, disegnato nella colonna dei nomi e non sulla barra. Il nome dell'elemento è il suo `text` (una riga). `gantt.resources`, facoltativo, è l'elenco dei nomi delle risorse assegnate (stringhe, senza ripetizioni; vuoto si omette).

**Dipendenze di un Gantt**: linee fra due elementi, con `ganttDep: "FS"|"SS"|"FF"|"SF"` (FS se manca). Il percorso (`points`, `fromPort`, `toPort`), la punta e il tipo di linea li decide il Gantt a ogni layout.

Quando un estremo è collegato, le sue coordinate in `points` sono indicative: in apertura vengono ricalcolate dalla forma collegata. Una linea che fa parte di un oggetto complesso ha il percorso nella cache (§7).

---

## 6. Risorse (`assets/`)

**Dove stanno.** Le immagini non stanno più nel JSON come `data:` URL. Ogni contenuto diverso è un file `assets/<sha256>.<ext>`, dove lo SHA-256 è calcolato sui byte e scritto in esadecimale minuscolo.

**Come si richiamano.** Dove il modello interno ha un `src`, il file ha `"asset:<sha256>.<ext>"`. Oggi i punti sono due: `image.src` delle forme e `background.src` delle aree.

**Una sola copia.** Due forme con la stessa immagine puntano allo stesso file.

**Salvataggio.**
- I `data:` URL diventano risorse.
- Le risorse non più usate non vengono scritte.

**Apertura.**
- Le risorse tornano `data:` URL, o `blob:` URL se le prestazioni lo richiedono.
- Un riferimento a una risorsa mancante diventa un segnaposto grigio con l'avviso "immagine mancante". Il riferimento resta nel modello, così un salvataggio successivo non perde l'informazione.

**Tipi ammessi:** PNG, JPEG, GIF, WebP, SVG. Il tipo dichiarato in `manifest.assets` deve corrispondere ai byte.

---

## 7. Dati derivati (`cache`)

Alcuni campi li calcola il programma. Servono ad aprire il file **identico** a come è stato salvato e a esportarlo senza ricalcolare, ma non sono la fonte di verità: un lettore può buttarli e ricalcolarli.

Nel file stanno in un oggetto `cache` dentro l'oggetto a cui appartengono. In apertura i campi tornano al loro posto nel modello interno.

```json
{ "id": "o…", "type": "line", "from": "o1", "to": "o2", "stroke": { … },
  "points": [ { "x": 150, "y": 175 }, { "x": 150, "y": 245 } ],
  "cache": { "fromPort": { "fx": 0.5, "fy": 1 }, "toPort": { "fx": 0.5, "fy": 0 },
             "layoutOrig": { "lineType": "straight" } } }
```

| Campo | Dove | Cosa |
|---|---|---|
| `layoutAt` | nodi e intestazioni | posizione e misura assegnate dal layout l'ultima volta (serve a capire se l'utente l'ha poi spostato) |
| `layoutHidden` | nodi | nascosto perché un antenato è collassato |
| `layoutRotated` | intestazioni | ruotato dal layout (corsie orizzontali) |
| `layoutOrig` | linee | tipo di linea e salti prima che il layout li cambiasse, per ripristinarli quando l'oggetto torna disegno normale |
| `layoutSegs` | linee | tratti del percorso ortogonale spostati a mano |
| `fromPort`, `toPort` | linee | porte scelte dal layout |
| `computed` | forme `Computed` (1.1, §16) | risultato dell'ultima esecuzione dello script: primitive, etichette, magneti e impronta degli ingressi |
| `junctions` | membri di un oggetto Ortogonale | pallini delle giunzioni. Oggi stanno in `group.layout.junctions`; nel file vanno nella `cache` del gruppo. |

`points` di una linea instradata, così come `x` e `y` di un nodo disposto, restano campi normali: sono anche ciò che vede un lettore senza motore di layout.

**Regola per chi legge:** se la cache manca o non è coerente (per esempio un id che non esiste), la si scarta e l'oggetto complesso viene ridisposto in apertura.

---

## 8. Stile del documento (`styleKit`)

È lo stesso oggetto del file `.ocstyle` (formato `segmento-style`):

```json
{ "format": "segmento-style", "version": 1, "name": "Predefinito",
  "colors": { "mode": "shared", "shared": ["#…"], "fill": ["#…"], "stroke": ["#…"], "text": ["#…"] },
  "fonts": ["Helvetica", "…"], "shapes": ["Rectangle", "…"] }
```

Se manca, il documento usa lo stile predefinito. In apertura passa per la validazione di `StyleKit.sanitize`.

---

## 9. Versioni

`formatVersion` è `"MAGGIORE.MINORE"`.

- **Prima del rilascio** la versione è e resta **`1.0`**, anche quando il formato cambia per nuove funzioni. Ogni modifica a questa specifica in quel periodo si annota in §14, senza cambiare numero.
- **Dopo il rilascio:**
  - **MINORE** cresce per aggiunte compatibili: nuovi campi o nuovi valori che una versione precedente può ignorare;
  - **MAGGIORE** cresce per cambiamenti incompatibili: campi rinominati o tolti, significati diversi.

**In apertura**

| File | Comportamento |
|---|---|
| stessa versione | apertura normale |
| maggiore uguale, minore più alta | si apre con l'avviso "creato con una versione più recente: alcune funzioni potrebbero non essere visibili". I campi sconosciuti vengono **conservati** e riscritti al salvataggio. |
| maggiore più alta | non si apre: "richiede una versione più recente di Segmento" |
| versione più bassa (dopo il rilascio) | passa per la catena `migrate(x → x+1)` fino alla versione corrente; il salvataggio scrive la versione corrente |

**Campi sconosciuti.** Un lettore conserva i campi che non conosce, a ogni livello: documento, area, livello, oggetto, gruppo. Non li interpreta e li riscrive com'erano.

---

## 10. Validazione in apertura

Il lettore ripara e non rifiuta, tranne quando il file è illeggibile: ZIP rotto, `document.json` assente o non JSON, versione maggiore più alta.

| Controllo | Riparazione |
|---|---|
| id doppi | i doppioni prendono un id nuovo; i riferimenti puntano al primo |
| `from` o `to` verso un oggetto che non esiste | l'estremo diventa libero, nella posizione salvata |
| `group` verso un gruppo che non esiste | il campo si toglie |
| gruppo con `parent` inesistente o in un ciclo | `parent: null` |
| gruppo con membri in livelli diversi | i membri vanno nel livello del primo |
| gruppo senza membri, o con uno solo se non è un oggetto complesso | sciolto (`Model.cleanupGroups`) |
| layout di tipo sconosciuto | l'oggetto complesso diventa un gruppo normale (avviso) |
| campi fuori intervallo (misure negative, `NaN`, colori non validi) | valore predefinito |
| area senza livelli | un livello vuoto |
| risorsa mancante | segnaposto (§6) |
| cache incoerente | scartata, layout ricalcolato (§7) |

Le riparazioni vengono raccolte e, se ce ne sono, mostrate in un riepilogo dopo l'apertura. Il documento risulta modificato.

---

## 11. Anteprima (`preview.png`)

- **Contenuto:** la prima area, disegnata come nell'esportazione PNG, senza griglia né interruzioni di pagina.
- **Misura:** lato lungo di 1024 px (512 px fino al 2026-12-07), sfondo dell'area.
- **Uso:** elenco dei documenti recenti e, in futuro, l'anteprima di Quick Look nel Finder (estensione Tauri o plugin macOS).
- È facoltativa: se manca, chi la usa mostra l'icona del documento.

---

## 12. Cambiamenti al modello da fare prima di implementare

Stato al 2026-12-06: fatti tutti, 3 e 6 con l'implementazione del formato.

1. ✅ **Togliere il layout dai livelli** (`layer.layout`), lasciando solo gli oggetti complessi:
   - il menu Layout del pannello Livello;
   - `setLayerLayout` sui livelli;
   - i test 3.11–3.15, da riscrivere sugli oggetti complessi.

   Il motore di layout resta com'è: lavora già su un "host" che può essere un oggetto complesso.
2. ✅ **Togliere `canvas.layout`** (layout automatico dell'area per lo strumento Diagramma: `auto`, `type`, `direction`, `rankSep`, `objSep`) a favore degli oggetti complessi. Decisione D1 del 2026-12-06. Un'area non ha layout.
3. ✅ **Spostare `group.layout.junctions` nella cache** (§7): nel file stanno in `group.cache.junctions`; nel modello in memoria restano in `layout.junctions`.
4. ✅ **Togliere `format` e `compress`** dal pannello Documento (§4.1).
5. ✅ **Collegamenti per id:** `action.canvas` e `action.layer` oggi sono nomi; rinominare un'area o un livello rompe il link. Nel formato diventano id.
6. ✅ **Apertura binaria** (Tauri: `read_doc` manda i byte in base64, `save_document` e `write_document` ricevono i byte):
   - oggi Apri legge testo (`f.text()`, `native.onOpen({ content })`) e Salva scrive testo (`save_document(content: String)`);
   - con lo ZIP servono byte in entrambe le direzioni;
   - il lato Tauri ha già `write_bytes` per l'esportazione e va aggiunta una lettura in byte.

---

## 13. Importazione ed esportazione (fuori dal formato)

| Formato | Direzione | Stato |
|---|---|---|
| PNG, JPG, GIF, BMP, TIFF, PSD, PDF, EPS, SVG | esportazione | presente (`js/export.js`) |
| **Formato `.graffle`** | importazione ed esportazione | **presente** (`js/graffle.js`, 2026-12-06). Si veda §13.1. `.gstencil` e `.gtemplate` non sono gestiti. |
| **SVG** `.svg` | importazione | **presente** (`js/importer.js`, 2026-12-07). Si veda §13.2. |
| **DXF** `.dxf` e **DWG** `.dwg` | importazione | **presente** (`js/importer.js` con `dxf` 5.3.1; il DWG passa da LibreDWG, GPL-3.0). Si veda §13.2. |
| **DOT** (Graphviz) `.dot`, `.gv` | importazione | **presente** (`js/importer.js` con `dotparser` 1.1.1). Si veda §13.2. |
| **Mermaid** `.mmd` (solo diagrammi di flusso) | importazione | **presente** (`js/importer.js`, lettore proprio). Si veda §13.2. |
| altri formati | da definire | li indicherà l'utente |

L'esportazione nel formato nativo esce dalla finestra Esporta: il documento si salva con Salva / Salva con nome. La voce "Segmento document" della finestra Esporta è stata tolta.

### 13.1 .graffle

**Importazione (Apri).** Apri riconosce un file .graffle dai byte, qualunque sia l'estensione. Vale per tutte le varianti trovate nei file dal 2009 al 2026 (GraphDocumentVersion 5–16):
- plist XML semplice;
- plist XML compresso con gzip;
- pacchetto a cartella con `data.plist` e `imageN.*` (l'app desktop lo manda alla pagina come ZIP non compresso);
- ZIP con `data.plist` (XML o plist binario `bplist00`), `preview.jpeg` e immagini.

Il file diventa un documento **nuovo**, senza percorso, che Salva scrive come `.oc`. Il documento passa per `OgClone.write`/`OgClone.read` e così prende i valori predefiniti e le riparazioni del formato. Un resoconto elenca ciò che è stato approssimato, con il numero di casi.

Corrispondenze principali:
- fogli → aree; i livelli restano livelli; il foglio master va sotto, in un livello bloccato «Sfondo: …»;
- gruppi e tabelle → gruppi;
- `Bounds` e `Rotation`/`HFlip`/`VFlip` → posizione, rotazione, ribaltamenti;
- forme: rettangolo (anche arrotondato), ellisse, rombo, poligoni, cilindro, nuvola, documento, nota, frecce, stella, croce, parallelogramma, trapezio, fumetto; i triangoli e le altre sagome di .graffle diventano forme personalizzate; le forme `Bezier` (ShapeData.UnitPoints) diventano forme personalizzate con le curve campionate; le sagome di stencil senza descrizione diventano rettangoli (avviso);
- testo RTF: testo semplice con lo stile del primo carattere (avviso se il testo ha più stili; il testo ricco è previsto nella 2.0, §15), allineamento, margini (`Pad`, `VerticalPad`), posizione verticale (`TextPlacement`), a capo e adattamento;
- linee: dritte, curve, Bézier (`ControlPoints`), ortogonali; `Tail` → inizio, `Head` → fine e punta; frecce e tratteggi mappati; una linea ortogonale con punti intermedi tiene i suoi gomiti e gli estremi dove .graffle li ha messi sulle forme (`fromPort`/`toPort` nella cache);
- una linea che finisce su un'altra linea: se il punto toccato è uno dei punti di quella linea l'estremo vi resta attaccato (magnete), se è il suo centro va al centro; altrove (.graffle salva una posizione lungo la linea, `Position`) l'estremo resta libero nel punto salvato, perché qui un estremo non può scorrere lungo una linea;
- griglia: `GridSpacing` è il passo, `MajorGridSpacing` il numero di passi per linea principale (qui `grid.minor`), `DrawMajorGrid` le linee principali; righe più vicine di 4 px sullo schermo (fogli con passo 1 pt) non si disegnano, il passo resta per l'aggancio;
- area del testo (`TextRelativeArea`): dentro la forma diventa margine; fuori (per esempio il nome sotto un'icona) il testo diventa un oggetto a sé, raggruppato con la forma (gruppo «Forma con testo»);
- linee curve o dritte salvate da centro a centro: i punti intermedi che cadono dentro la forma di partenza o di arrivo (invisibili in .graffle) sono scartati, così la linea esce dal bordo e la punta resta visibile;
- etichette di linea senza contorno (con o senza il riempimento bianco predefinito) → testo della linea; le altre restano forme vicino alla linea (avviso);
- ombre (vettore, sfocatura, colore; predefinita accesa), riempimenti pieni e sfumati, tratti;
- immagini PNG, JPEG, GIF; TIFF, BMP e PDF passano per il browser (Safari/WebKit li legge, Chromium no: segnaposto «immagine non importata» e avviso); immagini oltre 4096 px ridotte;
- note e dati dell'oggetto (`Notes`, `UserInfo`), blocco;
- area: rettangolo del foglio (`CanvasSize`, sfondo o carta di stampa) allargato al disegno, spostato a 0, 0; colore di fondo, griglia, guide, note del foglio.

**Esportazione (Esporta ▸ .graffle).** Il documento .graffle 7 è uno ZIP come lo salva .graffle 7.18 e successivi:
- `data.plist`, plist XML, GraphDocumentVersion 16;
- `imageN.png|jpg|gif|tiff|pdf` (gli altri formati, come SVG, sono convertiti in PNG);
- `preview.jpeg`.

**Export Area** sceglie cosa esportare, come per gli altri formati:
- tutto il documento: un foglio per area;
- l'area corrente;
- gli oggetti selezionati: un foglio, con le linee tra di essi; una linea attaccata a un oggetto non selezionato resta libera a quell'estremo.

Ogni foglio è a pagine (`CanvasSizingMode` 1, oppure 0 per un'area a dimensione fissa), come quelli che scrive .graffle:
- `HPages` × `VPages` pagine da 576 × 733 pt (733 × 576 con `Orientation` 1, se l'area è orizzontale);
- sfondo (`BackgroundGraphic`) dalle 0, 0 su tutte le pagine;
- niente `CanvasSize`.

La modalità 2 (la tela senza bordi di .graffle 7) non si scrive: .graffle mette lo sfondo su un'origine sua, quindi lo sfondo scritto da qui non veniva usato e il foglio appariva grigio (verificato su «Figure Digital Practices», 2026-12-07).

Ogni area diventa un foglio con i suoi livelli. Gruppi e oggetti complessi diventano gruppi. Il testo di una linea diventa un'etichetta collegata alla linea. Rettangolo (con raggio), ellisse, rombo, cilindro e nota usano le sagome di .graffle; le altre forme diventano forme `Bezier` con gli stessi punti. Il testo è RTF con un carattere (nome PostScript), un colore e un allineamento. Una linea ortogonale porta i suoi gomiti.

Avvisi: contorni doppi, riempimenti speciali, forme con più contorni (resta il principale), testi delle linee lungo il tracciato o con richiamo, immagini di sfondo delle aree (non esportate). Il file è stato aperto in .graffle dall'utente il 2026-12-07: gli oggetti sono corretti, e lo sfondo grigio è stato corretto come descritto sopra.


### 13.2 SVG, DXF/DWG, DOT, Mermaid

**Dove.** Comandi ▸ File ▸ «Importa…» apre un pannello unico con una scheda per formato, come la finestra Esporta. Un file scelto nella scheda sbagliata viene riconosciuto dai byte e il pannello passa alla sua scheda. Per DOT e Mermaid il testo si può anche incollare.

**Opzioni comuni**
- Destinazione: area corrente (gli oggetti vanno nell'angolo in alto a sinistra della parte visibile), nuova area, nuovo documento (con il nome del file come titolo).
- Livello: corrente, nuovo (con il nome del file), oppure, per DXF e SVG, i livelli del file.
- Anteprima (`Exporter.previewPNG`) con il conteggio, le dimensioni e gli avvisi.

**Come si importa.** Ogni formato diventa un frammento (livelli, gruppi, oggetti) che passa per `OgClone.write`/`OgClone.read`, e quindi prende i valori predefiniti e le riparazioni del formato. Poi entra nel documento con un solo passo di Annulla, selezionato. Un resoconto «“…” è stato importato da …» riporta il numero di oggetti, dove sono finiti e gli avvisi con il numero di casi. Il formato nativo non cambia.

**SVG**
- Il file è ripulito prima di leggerlo: via script, attributi `on*`, riferimenti esterni (`href` e `url()` verso altri file, `@import`), `foreignObject`, animazioni. Poi è disegnato in un iframe nascosto e isolato (`sandbox`, senza script), da cui si leggono trasformazioni (`getScreenCTM`) e stili calcolati, CSS compreso. `<use>` e `<symbol>` sono espansi.
- rettangoli (anche arrotondati), cerchi ed ellissi → forme native se la trasformazione non deforma; altrimenti forme personalizzate;
- tracciati chiusi → forme personalizzate; con più contorni → forme composte (fori pari-dispari); tracciati aperti, `line`, `polyline` → linee (Bézier per le curve);
- testo e `tspan` → testi, con le righe, carattere, dimensione, grassetto, corsivo e allineamento;
- immagini interne (`data:`) → immagini; immagini esterne non caricate (avviso);
- sfumature lineari e radiali → sfumatura a due colori; marcatori → punte di freccia piene;
- gruppi → gruppi (quelli vuoti o con un solo oggetto si sciolgono); i livelli di Inkscape → livelli, se scelti, altrimenti si sciolgono;
- Scala: 1 px = 1 pt, dimensioni reali (96 px = 1 pollice), adatta al foglio. «Separa gruppi nidificati» lascia un solo livello di gruppi.
- Avvisi: ritagli, maschere, filtri, pattern, testi lungo un tracciato o deformati, sfumature a più colori.

**DXF e DWG**
- Il DXF (testo) si legge con `dxf` (MIT). Un DWG è prima convertito in DXF da LibreDWG compilato in WebAssembly (`js/vendor/libredwg/`, 7,9 MB, caricato solo quando serve).
- Vista: Model Space o uno dei layout di Paper Space. In un layout si disegnano il foglio, il cartiglio e le finestre: il riquadro della finestra e il contenuto del Model Space in scala, senza ritaglio (avviso).
- Unità: «1 unità =» mm, cm, m, pollici, piedi; la proposta viene da `$INSUNITS`. «Scala automaticamente per adattare al foglio» (acceso all'inizio) riduce il disegno alla pagina; in una nuova area o in un nuovo documento l'area prende l'unità del disegno e la scala corrispondente (`canvas.units`, `canvas.scale`), così righelli e misure parlano in unità reali.
- Livelli: i layer del DXF diventano livelli (nome, visibilità; i layer spenti o congelati si saltano se non si importano i livelli del file). Colori ACI (dall'entità, dal layer o dal blocco; il colore a 24 bit non è letto); tipi di linea: assi (CENTER, DASHDOT…) → tratto-punto, linee nascoste (HIDDEN, DASHED…) → tratteggio, DOT → punteggiata; spessore dal layer (`lineweight`), altrimenti 0,75 pt.
- LINE, POLYLINE/LWPOLYLINE (anche con archi), ARC, CIRCLE, ELLIPSE, SPLINE → linee o forme; quelle chiuse e piene (SOLID, 3DFACE, HATCH) → forme.
- Opzioni «Importa»:
  - Quote: ogni DIMENSION diventa un gruppo «Quota» con il disegno del suo blocco `*D` (linee, frecce, testo);
  - Testi e note: TEXT, MTEXT (codici di formato tolti, allineamento), ATTRIB;
  - Tratteggi e campiture: HATCH pieni → forme piene; a motivo → riempimento semitrasparente del loro colore (avviso);
  - Blocchi come gruppi: ogni INSERT diventa un gruppo con il nome del blocco (spento: gli oggetti restano sciolti). Gli INSERT sono espansi con la loro trasformazione, anche annidati e in serie (righe × colonne); le entità del blocco sul layer 0 prendono il layer e il colore dell'INSERT.
- Avvisi: punti, maglie 3D, entità non gestite, spline nei contorni dei tratteggi.

**DOT (Graphviz) e Mermaid**
- DOT si legge con `dotparser` (MIT); Mermaid con un lettore proprio, solo per i diagrammi di flusso (`graph` / `flowchart`). Un altro tipo di diagramma Mermaid dà un errore che lo nomina; un errore di sintassi DOT indica la riga.
- Nodi → forme (box, ellipse, diamond, cylinder… per DOT; `[ ]`, `( )`, `{ }`, `([ ])`, `[( )]`, `(( ))`, `@{ shape: … }`… per Mermaid), con etichette, colori, stili (`classDef`, `style`, `class`, `:::`); archi → frecce con etichetta, tratteggio, spessore, senza punta o con due punte.
- Risultato: un oggetto complesso con il layout dell'app (gerarchico nella direzione del file o scelta, oppure radiale) e gli archi come connettori; oppure forme indipendenti, con gli archi come connettori agganciati o come linee semplici. Il layout è sempre quello dell'app: Graphviz non è incluso.
- Avvisi: sottografi (i nodi entrano, i riquadri no), più grafi nello stesso file, anelli su un nodo.

**Librerie** (in `js/vendor/`, con le licenze): `dxf.js` 5.3.1 (MIT), `dotparser.min.js` 1.1.1 (MIT), `libredwg/` (LibreDWG, **GPL-3.0**). Con LibreDWG incluso, il programma distribuito ricade sotto la GPL-3.0 (si veda `js/vendor/README.md`).

---

## 14. Domande aperte e registro delle modifiche

**Domande aperte**

- ~~D1~~ `canvas.layout`: **tolto** a favore degli oggetti complessi (2026-12-06, §12.2).
- ~~D2~~ Vista: **salvata** (2026-12-06). Ogni area ha `view` (`zoom`, `scrollX`, `scrollY`: scorrimento in punti del documento rispetto all'angolo dell'area); il documento ha `view.canvas`, l'area attiva. Un valore mancante o fuori misura (zoom fuori da 0.1–8) si ignora. Salvare solo la vista non segna il documento come modificato.
- ~~D3~~ Font non di sistema: **non incorporati** nella 1.0 (2026-12-06). Un font mancante si sostituisce in apertura, come oggi.

**Registro** (modifiche alla 1.0 prima del rilascio)

| Data | Modifica |
|---|---|
| 2026-12-06 | Prima stesura. |
| 2026-12-06 | Approvati i cambiamenti al modello di §12 (1–5); tolto `canvas.layout` (D1); font non incorporati (D3). |
| 2026-12-06 | Implementazione. Precisazioni: un file scritto a mano può omettere le parti di stile e le impostazioni dell'area: in apertura prendono i valori predefiniti, senza contare come riparazione. Ogni area ricorda la sua vista anche passando da un'area all'altra. `created` resta quello del primo salvataggio. Le immagini con un tipo non ammesso restano `data:` URL nel documento. |
| 2026-12-06 | Classi UML: `layout.kind: "class"`, campi `uml` (forme) e `umlRel` (linee). Tolto `layoutRankShift`. |
| 2026-12-06 | Classi UML: `umlEnds` (molteplicità e ruoli) sulle linee. |
| 2026-12-06 | Ombre: `shadow` con `distance`, `angle`, `spread` al posto di `dx`, `dy`; nuovo `innerShadow`. Le ombre del testo (`textShadow`) restano con `dx`, `dy`. |
| 2026-12-06 | Vista salvata (D2): `view` del documento e delle aree. Scala delle unità: `scale` dell'area e del master (punti per unità; se manca vale il fattore fisico dell'unità, es. 28.3465 per il cm). |
| 2026-12-06 | §13.1: importazione ed esportazione .graffle (`js/graffle.js`). Il formato nativo non cambia. |
| 2026-12-06 | Estensione dei file: `.oc` al posto di `.ogclone`. I file `.ogclone` si aprono ancora. Ombra esterna delle forme: la proietta la sagoma intera (anche senza riempimento) e non si disegna dentro la forma; il formato non cambia. |
| 2026-12-06 | Nuova §15: elenco della versione 2.0. Il testo ricco è il primo punto. La 1.0 non cambia. |
| 2026-12-07 | §13.1, esportazione .graffle: Export Area (documento, area corrente, selezione); fogli a pagine (modalità 1 o 0, senza `CanvasSize`) al posto della modalità 2, che in .graffle mostrava lo sfondo grigio. Il formato nativo non cambia. |
| 2026-12-07 | §13.2: importazione da SVG, DXF/DWG, DOT, Mermaid (`js/importer.js`). Il formato nativo non cambia. |

**Registro dopo il rilascio**

| Data | Versione | Modifica |
|---|---|---|
| 2026-12-10 | 1.1 (decisa, non implementata) | §16: Computed shape, scritta come forma di genere `Computed` (scelta A3) perché la 1.0 la apra come rettangolo e la conservi. Nuova voce `computed` in §7. |
| 2026-12-10 | 1.1 (base implementata) | Lettura e scrittura in `js/ogclone.js`: `formatVersion` 1.1 solo con Computed shape; impronta cyrb53 con la lingua tra gli ingressi; `w`, `h` nella cache; riparazioni di §16.4. In memoria il risultato sta in `o.computedCache`. |
| 2026-12-10 | 1.1 | §5.4: opacità del riempimento, `fill.opacity` (0–1, facoltativa, assente = opaco); un file che ne usa una sotto 1 è 1.1. |
| 2026-12-10 | 1.1 | §17: oggetti complessi Script (`layout.kind` = `"script"`, `layout.profile`); un file che ne contiene uno è 1.1. |
| 2026-12-10 | 1.1 | §17: `ptype` e `pattrs` sulle parti di uno Script. |
| 2026-12-10 | 1.1 | §17: `pown` sulle parti e `layout.theme`; punte `one`, `zeroOrOne`, `oneOrMany`, `zeroOrMany`. |
| 2026-12-10 | 1.1 | §17: `pparent` sulle parti e `layout.timeOrigin` (fase 5 del profilo di dominio). |
| 2026-12-11 | 1.1 | §18: connessione multipart (`multipart` sulle forme, `branch` sulle linee). |
| 2026-12-15 | 1.2 | §15: tre modi del testo (`textMode`: semplice, Markdown, LaTeX) anche per le etichette di linea; il sorgente resta in `text`; `textFit: "size"`. Versione 1.2 e non 2.0, perché i lettori 1.x aprano il file mostrando il sorgente. Lettura, scrittura e riparazione implementate (fase 1); il disegno di Markdown e LaTeX arriva nelle fasi 2–3. |
| 2026-12-15 | 1.2 | Sequenza: `seqMsg` sulle linee (sincrono, asincrono, ritorno, distruzione, creazione, automessaggio) e `layoutCreated` sulle intestazioni. Campi nuovi che i lettori precedenti conservano senza usarli: la versione non cambia. |
| 2026-12-15 | 1.2 | Gantt predefinito (fase 1): `layout.type: "gantt"` e il campo `gantt` delle forme. |
| 2026-12-22 | 1.1 | Sagome personali senza riferimenti: `o.sagoma` e `group.sagoma` si tolgono in apertura; `outlineMagnets` sulle forme (§19). Lo stile del documento resta in `styleKit`. |
| 2026-12-16 | 1.2 | Gantt: parametri `nameCol`, `dates`, `percent`, `totalUnits`; `barLabels` non toglie più la colonna dei nomi; intestazione a due righe. |
| 2026-12-16 | 1.2 | Gantt: `gantt.resources`; parametri `resources`, `resourceWidth`, `barLabels`, `majorOn`, `major`. |
| 2026-12-16 | 1.2 | Gantt (fasi 3–5): `ganttDep` sulle linee, `gantt.collapsed` dei riepiloghi; un file con un Gantt è 1.2 (un lettore 1.1 tiene le barre dove sono, senza griglia né colonna dei nomi). All'apertura un `kind` sconosciuto vale `task`, un `ganttDep` sconosciuto `FS`, numeri non validi 0; il profilo «Diagramma di Gantt» non è più fra i modelli inclusi, ma uno Script che lo usa si apre come prima (il profilo è nel file). |
| 2026-12-27 | 1.3 | §5.4: riempimento a reticolo, `fill.type: "pattern"` con `pattern`, `size`, `line`, `turn`. Versione 1.3 perché un lettore 1.2 lascia quelle forme senza riempimento. |

---

## 15. Versione 2.0 del modello e di `.oc` (prevista)

Elenco ordinato di ciò che entra nella 2.0. Nessun punto è ancora progettato in dettaglio: ogni punto va deciso e scritto in questa specifica prima del codice.

1. **Testo ricco** (deciso il 2026-12-06, primo punto della 2.0).
   - **Cosa:** stili diversi dentro lo stesso testo: grassetto, corsivo, sottolineato, colore, carattere, dimensione, apice e pedice. Per esempio «R» con il pedice «max», o una parte di un testo in blu.
   - **Perché:**
     - oggi `font` vale per tutto il testo (§5.5);
     - i testi di .graffle con più stili prendono lo stile del primo carattere: l'importazione lo segnala (§13.1);
     - nell'archivio di prova capita spesso, per esempio 16 testi in «Architettura_workflow_adattivo_JANOT».
   - **Da decidere:**
     - la rappresentazione nel file: `text` resta la stringa semplice (per la ricerca, i dati e i lettori che non conoscono gli stili), più i tratti con il loro stile;
     - cosa vale anche per il testo delle linee;
     - la modifica nel canvas e nel pannello Testo;
     - la migrazione `1.x → 2.0` (§9);
     - la lettura e la scrittura RTF per .graffle;
     - l'esportazione SVG, PDF e PNG.
   - **Decisioni del 2026-12-15** (dettaglio in ANALISI_TESTO_V2):
     - ogni testo, anche quello delle etichette di linea, ha `textMode`: `"simple"` (assente = semplice), `"markdown"` o `"latex"`;
     - `text` contiene il sorgente così com'è scritto, quindi un lettore 1.x mostra il sorgente e non perde niente;
     - le formule (modo LaTeX e `$…$` nel Markdown) si disegnano con MathJax come tracciati SVG;
     - il Markdown è un sottoinsieme letto da un parser nostro;
     - nuova voce del testo semplice `textFit: "size"` («Adatta alla forma»): la misura più grande fra quelle di serie con cui il testo sta nella forma;
     - un file che usa `textMode` diverso da `simple` o `textFit: "size"` è **1.2**, gli altri restano 1.0 o 1.1. Non 2.0: un lettore 1.x rifiuta una versione maggiore più alta e apre con un avviso una minore più alta, quindi solo con 1.2 un file con formule si apre ancora in Segmento 1.x, che mostra il sorgente;
     - `textMode: "simple"` non si scrive (assente = semplice); un valore sconosciuto si ripara in semplice all'apertura (§10);
     - i testi generati (parti di uno Script, classi UML, forme Computed) e le etichette lungo il percorso sono sempre semplici, qualunque cosa dica il file.

---

## 16. Versione 1.1: Computed shape (decisa il 2026-12-10; base implementata il 2026-12-10)

Una **Computed shape** è una forma il cui disegno lo produce uno script Lua: un preset incluso nell'app (torta, istogramma…) o uno script scritto dall'utente. Il contratto dello script, il motore e l'interfaccia sono in `docs/ANALISI_COMPUTED_SHAPE.md`; qui c'è solo come si scrive nel file.

### 16.1 Rappresentazione (scelta A3)

Nel file è una `shape` con `shape: "Computed"`, non un tipo nuovo di oggetto. Il motivo è la compatibilità con la 1.0 già distribuita:

- la 1.0 scarta in apertura gli oggetti con un `type` diverso da `shape` e `line` (§10): un `type: "computed"` andrebbe perso al primo salvataggio;
- la 1.0 disegna una sagoma con un nome sconosciuto come rettangolo e conserva i campi e le voci di `cache` che non conosce (§9, §7).

Così la 1.0 mostra un rettangolo con la posizione, la misura e i colori giusti. Al salvataggio riscrive intatti ricetta e risultato, e la 1.1 ritrova il grafico com'era. La versione del formato passa a **1.1**: è un'aggiunta compatibile (§9). Chi scrive mette `formatVersion: "1.1"` **solo se il documento contiene almeno una Computed shape**; gli altri documenti restano `"1.0"`, così la 1.0 li apre senza l'avviso di versione più recente.

```json
{ "id": "o…", "type": "shape", "shape": "Computed",
  "x": 100, "y": 80, "w": 240, "h": 180, "rotation": 0,
  "fill": { … }, "stroke": { … }, "font": { "family": "Helvetica", "size": 12 },
  "computed": {
    "api": 1,
    "preset": "pie", "presetVersion": 1,
    "source": null,
    "props": { "inner": 0.5, "start": -90, "labels": "outside" },
    "data": { "columns": [ { "name": "label", "type": "text" }, { "name": "value", "type": "number" } ],
              "rows": [ [ "Q1", 12 ], [ "Q2", 30 ] ] }
  },
  "cache": { "computed": { "hash": "…", "engine": "wasmoon-1.16/lua-5.4",
                           "items": [ … ], "labels": [ … ], "magnets": [ { "x": 120, "y": 0 } ] } } }
```

### 16.2 Campo `computed` (dati dell'utente)

| Campo | Note |
|---|---|
| `api` | versione del contratto dello script (oggi 1) |
| `preset`, `presetVersion` | preset incluso nell'app: `pie`, `bars`, `lines`, `scatter`, `function`, `polygon` (versione 1); `null` per uno script dell'utente. Chi legge un preset che non conosce usa la cache, come per un motore assente |
| `source` | testo Lua dello script dell'utente; `null` per un preset. Un preset non si copia nel file: la sua forma resta quella salvata in `cache` finché non cambiano gli ingressi (§16.3). |
| `props` | valori delle proprietà dichiarate dallo script. Mancanti: valore predefinito dello script. |
| `data` | tabella dei dati: `columns` (`name`, `type`: `text`, `number`, `date`, `color`) e `rows`, una lista per riga nell'ordine delle colonne. È diversa da `data` dell'oggetto (§5.1), le coppie chiave/valore, che resta com'è. |

Gli altri campi della forma valgono come sempre: posizione, rotazione, ombre, `action`, `notes`. Lo stile (`fill`, `stroke`, `font`) dà i colori e il carattere ai ruoli delle primitive (§16.3). `text`, `points`, `radius`, `image` e `magnets` non si usano.

### 16.3 Cache `computed` (risultato)

- `items`: primitive nelle coordinate locali della forma, da `0..w` × `0..h`, con `y` verso il basso. Tipi: `path` (`d` con comandi `M L C Q A Z`), `rect`, `ellipse`, `polyline`, `text`.
- I colori sono **ruoli**, risolti al disegno: `fill`, `stroke`, `text` (dallo stile dell'oggetto), `series.N` (N-esimo colore della palette del documento, §8), `muted`, `axis`. Sono ammessi anche colori `#rrggbb`. Cambiare colore o palette non riesegue lo script.
- I testi hanno la dimensione in `em` del font dell'oggetto (`size: 0.8` = 80%).
- `labels`: etichette di testo separate dalle primitive, se lo script le restituisce così.
- `magnets`: punti `{ x, y }` in coordinate locali. L'app li trasforma con la posizione e la rotazione della forma.
- `w`, `h`: la misura per cui è stato calcolato il risultato. Se la forma ha un'altra misura, chi legge stira il disegno finché lo script non lo rifà.
- `hash`: impronta degli ingressi, una stringa opaca. Ingressi: `api`, preset e versione oppure `source`, `props`, `data`, `w` e `h` (arrotondati al millesimo), il carattere (`font.family`, `size`, `bold`, `italic`), da cui dipende la misura dei testi, e la lingua dell'interfaccia, da cui dipende il formato dei numeri (`42,0%` / `42.0%`). I colori non entrano. Segmento 1.1 usa cyrb53 (53 bit, in base 36) della forma canonica JSON degli ingressi: basta a capire se sono cambiati, non è una firma. Chi legge non deve ricalcolarla per fidarsi del disegno; se non la sa ricalcolare, usa la cache così com'è.
- `engine`: motore e versione che hanno prodotto il risultato.

**Regola per chi legge:** se la cache c'è e l'impronta coincide, la forma si disegna dalla cache, senza eseguire lo script. È così che funzionano Quick Look, le miniature, l'esportazione e un'app senza motore Lua. Se manca o non coincide, si riesegue lo script. Se lo script non si può eseguire (errore, preset sconosciuto), resta la cache con il segnale d'errore, oppure un segnaposto quando la cache manca.

### 16.4 Validazione in apertura (in aggiunta a §10)

| Controllo | Riparazione |
|---|---|
| `shape: "Computed"` senza `computed` valido | diventa un rettangolo (avviso) |
| `computed` su una forma con `shape` diversa (sagoma cambiata con la 1.0) | `computed` e `cache.computed` si tolgono (avviso) |
| `props` con valori fuori dallo schema dello script | il file resta com'è; al disegno e nell'inspector il valore è riportato nei limiti (`min`, `max`, intero) o, se non valido, al predefinito |
| righe di `data` con più o meno celle delle colonne | completate con vuoti o accorciate (avviso) |
| `props` o `data` non oggetti, `columns` non valide | vuoti (avviso) |
| cache illeggibile | scartata, script rieseguito |

### 16.5 Esportazione

- PNG, JPG, PDF, SVG, EPS: come il disegno sullo schermo, dalla cache.
- .graffle (fatto il 2026-12-10): un gruppo, con il nome della forma, di forme, linee e testi, ottenuto con la stessa conversione di «Converti in disegno» (`ANALISI_COMPUTED_SHAPE.md` §6.5) e applicato solo al file esportato. Le linee collegate alla forma tengono il percorso ma non sono agganciate. Una forma senza disegno resta un rettangolo vuoto. Il resoconto dell'esportazione dice entrambe le cose: script, proprietà e dati non passano.

### 16.6 Domande aperte

- **D4** Testo di segnaposto per la 1.0: scrivere in `text` una frase come «Computed shape: serve Segmento 1.1», che la 1.0 mostrerebbe nel rettangolo e la 1.1 ignora. Da decidere.
- ~~D5~~ Limiti per ogni esecuzione, confermati dal prototipo (2026-12-10, `ANALISI_COMPUTED_SHAPE.md` §4.5): 200 ms, 20 000 primitive, 32 MB di memoria; script fino a 256 KB, dati fino a 10 000 righe.

---

## 17. Versione 1.1: oggetti complessi Script (fase 0 del profilo di dominio, 2026-12-10)

Uno Script è un oggetto complesso programmato da un **profilo di dominio** (`docs/PROFILO_LINGUAGGIO.md`, `docs/ANALISI_PROFILO_DOMINIO.md`). Nel file è un gruppo con `layout` come gli altri oggetti complessi (§4), con due campi in più:

```json
{ "id": "g1", "name": "Script",
  "layout": { "type": "hierarchical", "kind": "script", "direction": "TB", "rankSep": 70, "nodeSep": 40, …,
              "origin": { "x": 84, "y": 180 },
              "profile": { "id": "services", "version": 1, "source": "id: services\nversion: 1\n…" } } }
```

- **`type`** è il layout che il profilo estende (`extends`): `hierarchical`, `radial`, `orthogonal`, oppure `swimlane` per `activity`. Gli altri campi sono i parametri di quel layout, con i valori del blocco `layout` del profilo.
- **`kind`** vale `"script"`. È lo stesso campo che distingue `class`, `activity` e `sequence` (§4), quindi la 1.0 vede un oggetto complesso del layout esteso.
- **`profile.source`** è il testo YAML del profilo, così com'è stato scritto: il file si apre ovunque anche senza la libreria dei profili dell'utente. **`profile.id`** e **`profile.version`** sono quelli dell'ultimo profilo valido, e servono a riconoscerlo senza leggerlo.
- Il risultato della lettura (tipi, regole, errori) **non si salva**: si ricalcola in apertura.
- Un profilo con errori si conserva com'è scritto; `type` e i parametri restano quelli dell'ultimo profilo valido.

**Versione.** Un documento che contiene almeno uno Script è 1.1 (§9).

**Validazione in apertura** (in aggiunta a §10): uno Script senza `profile` o con `profile.source` che non è un testo perde `kind` e `profile` e resta un oggetto complesso del layout esteso (`activity` se era `swimlane`); il resoconto lo dice. Un `profile.id` che non è un testo si scarta; una `profile.version` che non è un intero da 1 diventa 1.

**Compatibilità con la 1.0.0**, verificata il 2026-12-10 con la build del tag `v1.0.0`: apre il file con l'avviso di versione più recente, mostra lo Script come oggetto complesso gerarchico con le sue parti, e salvando conserva `kind` e `profile` intatti; riaperto nella 1.1, lo Script ha lo stesso profilo.

**Parti tipizzate** (fase 1, 2026-12-10). Ogni forma o linea di uno Script può avere:

- **`ptype`**: il nome di un tipo di nodo (forme) o di relazione (linee) del profilo;
- **`pattrs`**: i valori dei suoi attributi, una mappa nome → valore (testo, numero, booleano, `"#rrggbb"`, data `"aaaa-mm-gg"`, oppure una lista di mappe per gli attributi `list`).

```json
{ "id": "n1", "type": "shape", "shape": "Cylinder", "text": "orders-db", "group": "g1",
  "ptype": "Database", "pattrs": { "name": "orders-db", "criticality": "high" } }
```

- **`pown`** (fase 3): le chiavi di stile del tema che l'utente ha cambiato a mano su quella parte (es. `["fill"]`), che il tema non tocca più; le altre seguono il tema. In apertura una `pown` che non è una lista di testi si scarta.

- **`pparent`** (fase 5): l'`id` del nodo contenitore (un tipo `container` del profilo) in cui la parte è disegnata. In apertura un valore che non è un testo, che punta a sé stesso o su un oggetto fuori da un oggetto complesso si toglie.
- **`layout.timeOrigin`** (fase 5, Script con `place`): il giorno da cui parte il tempo, in giorni dal 1970-01-01 (intero); un valore non intero si toglie in apertura. Il righello (`layout.time`) si rifà dopo ogni layout e non si salva.

Ruoli, lati delle porte e giunzioni di una linea vengono dal profilo a ogni apertura e non si salvano; i punti di giunzione di uno Script gerarchico stanno, come quelli dell'ortogonale, in `cache.junctions` (§7).

Il tema scelto per lo Script sta in `layout.theme` (il nome di un tema del profilo; senza, `default`). Un nodo che il tema disegna con scomparti o con `computed` è salvato come Computed shape (§16) con `ptype` e `pattrs`.

Il testo della forma o della linea è quello prodotto dal modello del tipo (`text`, `label`) e si salva come ogni testo, così la 1.0 e le esportazioni lo mostrano. In apertura un `ptype` che non è un testo non vuoto si scarta con i suoi `pattrs`; `pattrs` che non sono una mappa, o senza `ptype`, si scartano. Verificato con la 1.0.0 il 2026-12-10: li conserva entrambi salvando.

**Esportazione.** Le parti di uno Script sono forme e linee normali: ogni formato le esporta come quelle degli altri oggetti complessi.

---

## 18. Versione 1.1: connessione multipart (2026-12-11)

Una connessione multipart unisce due o più forme da un **nodo centrale**: è fatta di oggetti normali, così ogni formato la esporta e la 1.0 la apre (come una piccola forma e delle linee).

- **Nodo centrale:** una forma con **`multipart`**, un oggetto `{ head? }`, dove `head` è la punta dei rami (§5.5; senza, `none`). Senza testo è un cerchio scuro di 12 × 12 pt; con un testo (l'etichetta, es. `AND`) è una pillola grande quanto il testo, con lo stesso centro.
- **Rami:** linee con `from` uguale all'`id` del nodo centrale. Un ramo può avere **`branch: "source"`**: è l'origine della connessione e non ha punte.
- **Script:** il nodo centrale può avere `ptype` e `pattrs` di una relazione `multipart` del profilo (§17); i rami non ne hanno.
- **Riparazioni in apertura:** un `multipart` che non è un oggetto, o su una linea, si toglie; un `head` che non è un testo si toglie; un `branch` diverso da `"source"`, o su una forma, si toglie.
- Un documento con almeno un nodo centrale è in formato 1.1.

## 19. Versione 1.1: sagome personali (fasi 3–6 del pannello Stili, 2026-12-11)

Una sagoma personale è una definizione nostra, nel riquadro 0..1 (docs/ANALISI_PANNELLO_STILI.md §3). Il documento conserva le definizioni che usa; le forme che la usano tengono comunque il loro contorno, così si disegnano senza la definizione e nella 1.0.

- **`doc.shapes`:** elenco di definizioni `{ id, name, keepAspect, aspect, parts, magnets?, textBox? }`.
  - `id`: lettere, cifre, `-` e `_`, al massimo 48 caratteri, unico nel documento; `name`: fino a 60 caratteri.
  - `aspect`: larghezza/altezza naturale; con `keepAspect: true` una forma che prende la sagoma assume quelle proporzioni e le tiene.
  - `parts`: le parti `{ id, box: [x, y, w, h], geometry, role, style, text }`, al massimo 200. `geometry` è una sagoma inclusa (`{ shape: "Star" }`), un contorno `{ shape: "Custom", points: [[x, y, liscio]], closed }` o più contorni `{ shape: "Compound", polygons: [[anello esterno, buchi…], …] }`. `role`: `body`, o `detail` (senza riempimento).
    - **Sagoma semplice:** una sola parte con `box: [0,0,1,1]`, `style: null` e `text: null`: prende lo stile dall'inspector.
    - **Sagoma a più parti** (da un gruppo, fase 5): `box` è il riquadro della parte nel riquadro 0..1 della sagoma (prima della rotazione della parte); `style` ha solo le chiavi di stile di una forma (`fill`, `stroke`, `shadow`, `innerShadow`, `font` con valori semplici; `textAlign`, `vAlign`, `textFit`, `wrap`, `radius`, `rotation`, `flipH`, `flipV`, `isText`); `text` è il testo della parte.
  - `magnets`: punti `[x, y]` dove si agganciano le linee (al posto dei quattro lati), finché la forma non sceglie un altro insieme di magneti; `textBox`: riservato.
- **Niente riferimenti (dal 2026-12-22):** una forma che prende una sagoma ne copia il contorno e resta una forma normale; sostituire o togliere la definizione non la cambia. Le copie collegate torneranno, ripensate, nella 3.0. `outlineMagnets` su una forma: i `magnets` della sagoma da cui viene il contorno, punti `[x, y]` nel riquadro 0..1.
- **`o.sagoma` e `group.sagoma`** (file di prima): il collegamento a una sagoma. In apertura si toglie, con un avviso; forme e gruppi restano con lo stesso aspetto, e i magneti della definizione passano in `outlineMagnets`.
- **Stile:** `styleKit.shapes` può elencare `"sagoma:<id>"` tra le sagome incluse.
- **Riparazioni in apertura:** una definizione illeggibile (o con un `id` già usato) si toglie. Le sagome a più parti già nel documento si conservano ma non si propongono.
- Un documento con `doc.shapes` è in formato 1.1.
- **Segmento 1.0.0** (verificato il 2026-12-11 con la build del tag `v1.0.0`): apre il file con l'avviso di versione più recente, disegna il contorno e, salvando, conserva `doc.shapes` e `sagoma`; toglie però `"sagoma:<id>"` dall'elenco dello stile, perché la sua lettura dello stile tiene solo le sagome incluse. Riaperta nella 1.1 la sagoma è ancora nel documento e si rimette nello stile con «+». Un riferimento a più parti, nella 1.0, è un gruppo normale: si apre e si salva con `group.sagoma` (verificato), ma lì si può entrare nelle parti e modificarle.

**Esportazioni:** una forma con il contorno di una sagoma è una forma normale, quindi SVG, PDF, EPS, le immagini e `.graffle` la trattano come ogni altra forma. Come per ogni forma `Compound`, in `.graffle` resta solo il contorno principale (i fori si perdono, con il loro avviso).

**File collegati:**
- **`.ocshapes`:** JSON `{ "format": "segmento-shapes", "version": 1, "shapes": [definizioni] }`.
- **`.ocstyle` versione 2:** come la versione 1, più `customShapes` con le definizioni delle sagome personali che lo stile elenca. Uno stile senza sagome personali resta versione 1. Caricando uno stile, una sagoma con un `id` già usato nel documento da una definizione diversa entra con un `id` nuovo (`stellina-2`).
