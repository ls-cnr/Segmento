# Analisi: profilo di dominio

Stato: analisi, nessun codice. Data: 2026-12-10; decisioni P1–P6 dell'utente lo stesso giorno (§9).

Un **profilo di dominio** descrive un tipo di diagramma: quali oggetti lo compongono, quali relazioni sono ammesse tra loro, con quali regole e vincoli, come si dispone (ereditando uno dei layout esistenti) e come appare. È il passo successivo alla Computed shape, che ne è un mattone: un tipo di nodo può essere disegnato da uno script (`ANALISI_COMPUTED_SHAPE.md` §8).

Esempio di partenza, dalla discussione con l'utente:

```yaml
extends: hierarchical

nodes:
  Service: { ports: [in, out] }
  Database: { ports: [storage] }

edges:
  reads:
    from: [Service]
    to: [Database]
    role: cross-link   # non partecipa ai livelli gerarchici

rules:
  - edge: reads
    max_per_source: 8
```

---

## 1. Decisioni già prese

| Tema | Decisione |
|---|---|
| Linguaggio | **Dichiarativo**. Una «porta di uscita» in Lua per le regole che non si possono esprimere arriverà più avanti, con lo stesso motore della Computed shape. |
| Schema e aspetto | **Separati**: lo schema del dominio (tipi, attributi, relazioni, regole) non contiene colori o sagome. L'aspetto sta in uno o più **temi** (es. «stampa B/N», «lavagna»), che si cambiano senza toccare le regole. |
| Layout | Il profilo **eredita** uno dei layout esistenti (`extends`) e ne cambia i parametri e il ruolo delle relazioni. |
| Diagramma delle classi UML | **Resta nativo** e non si tocca: funziona bene. Il linguaggio deve comunque saper esprimere quello che fa (scomparti, regole tra tipi), ma la prova si fa su altri profili (§4). |
| Profili di prova | «Architettura a servizi» per primo, poi **statechart** (estende l'ortogonale), **modello ER** (estende l'ortogonale), **Gantt** (estende le corsie di Attività), **goal model** (estende il gerarchico). |
| Dove vive il profilo | In un nuovo tipo di oggetto complesso, **Script**: le sue regole non sono scritte nel codice dell'app, come per Gerarchia o Classi UML, ma nel profilo, che l'utente scrive e modifica. Uno per oggetto, quindi un documento può avere diagrammi con profili diversi (§5). |
| Regole `error` | Impediscono l'azione mentre si disegna; in tutti gli altri casi segnano soltanto (§3.3). |
| Linguaggio | YAML, letto con la libreria `yaml` (§6). |
| Stile cambiato a mano | Vince sul tema finché l'utente non chiede «Ripristina lo stile del tema» (§3.5). |

---

## 2. Com'è fatto oggi, e dove si aggancia il profilo

- **Oggetto complesso** (`FORMATO_OGCLONE.md` §5.3): un gruppo con un campo `layout`; i membri sono gli oggetti con `group` uguale al suo id. Il profilo sta in un oggetto complesso di tipo nuovo, Script (§5): `layout.type: "script"`, `layout.profile`.
- **Layout** (`js/layout.js`): `Layout.apply(layer)` sceglie l'algoritmo dal tipo; tutti lavorano sul grafo di `Layout.graph(layer)`, che oggi usa **tutte** le linee tra due nodi. Il ruolo `cross-link` richiede che il gerarchico (e il radiale) calcolino i livelli solo sulle relazioni ad albero e instradino le altre dopo: è una modifica del motore, non solo del linguaggio.
- **Classi UML** (`js/app.js` `umlEnforce`, `umlRelProblem`; `js/model.js` `UML_RELS`, `umlRelProblem`; `js/render.js` `umlSVG`; inspector `umlclass`): sono il prototipo di ciò che un profilo deve generalizzare:
  - tipi di nodo (`uml.kind`: classe, astratta, interfaccia, enumerazione) con un aspetto per tipo (interfaccia tratteggiata);
  - tipi di relazione (`umlRel`) con l'aspetto derivato dal tipo (punta, tratteggio);
  - regole: «una realizzazione va verso un'interfaccia», «niente ereditarietà circolare»; una relazione non ammessa resta, ma è segnata in rosso con il motivo (`umlInvalid`);
  - una linea disegnata tra due classi riceve il tipo giusto da sola (3.17.7);
  - attributi strutturati: gli scomparti `attrs` e `ops`, la misura derivata dal contenuto, le estremità `umlEnds` (molteplicità e ruoli).
- **Magneti e porte:** le forme hanno magneti; l'ortogonale assegna le porte (`ports: sides | flow`). Le porte del profilo diventano magneti con un nome.
- **Dati dell'oggetto** (`data`: coppie chiave/valore libere): restano; gli attributi del profilo sono un campo a parte, tipizzato.
- **Stencil:** sezioni fisse in `js/ui.js`. Un profilo aggiunge la sua sezione con i suoi tipi di nodo.
- **Stile del documento** (`styleKit`, §8): palette, font, sagome. I temi usano i suoi colori come ruoli (`series.N`, come la Computed shape), così cambiando lo stile del documento cambia anche il diagramma.

---

## 3. Struttura del profilo

Un profilo ha cinque blocchi. Solo `id` e `nodes` sono obbligatori.

| Blocco | Contenuto |
|---|---|
| intestazione | `id`, `version`, `name` (`{en, it}`), `description`, `extends` |
| `nodes` | tipi di nodo: attributi, porte, ereditarietà tra tipi, testo mostrato |
| `edges` | tipi di relazione: estremi ammessi, ruolo nel layout, verso, attributi |
| `rules` | vincoli, con gravità e messaggio |
| `layout` | parametri del layout ereditato, e regole di disposizione proprie del profilo |
| `themes` | uno o più temi: per ogni tipo, sagoma, colori, carattere, punte; stili condizionati dagli attributi |

### 3.1 Tipi di nodo

```yaml
nodes:
  Component:                     # tipo astratto: non compare nella palette, raccoglie ciò che è comune
    abstract: true
    attributes:
      name:        { type: text, required: true, label: { en: Name, it: Nome } }
      criticality: { type: enum, values: [low, medium, high], default: medium }
  Service:
    extends: Component
    ports: [in, out]             # magneti con un nome; posizione nel tema
    text: "{name}"               # il testo della forma, dagli attributi
    attributes:
      replicas: { type: integer, min: 1, default: 1 }
  Database:
    extends: Component
    ports: [storage]
```

**Tipi di attributo:** `text`, `number`, `integer`, `boolean`, `enum`, `color`, `date`, e **`list`** di record, per gli scomparti:

```yaml
  Class:
    attributes:
      name:    { type: text, required: true }
      members: { type: list, of: { visibility: { type: enum, values: ["+", "-", "#", "~"] },
                                   name: text, type: text, kind: { type: enum, values: [attribute, operation] },
                                   static: boolean } }
```

Da uno schema così l'inspector costruisce da solo l'editor: campi semplici per gli attributi semplici, una tabella con righe aggiungibili per le liste, come la tabella dati della Computed shape (`js/computed-ui.js`).

**Ereditarietà tra tipi:** un tipo eredita attributi, porte e testo dal tipo che estende; nelle regole e nelle relazioni un tipo astratto vale per tutti i suoi discendenti (`from: [Component]` vale per Service e Database).

### 3.2 Tipi di relazione

```yaml
edges:
  calls:
    from: [Service]
    to: [Service]
    role: tree                   # partecipa ai livelli (default)
    label: "{protocol}"
    attributes:
      protocol: { type: enum, values: [http, grpc, queue], default: http }
  reads:
    from: [Service]
    to: [Database]
    role: cross-link             # disposta dopo, non sposta i nodi
    directed: true
    ports: { from: out, to: storage }   # magneti preferiti agli estremi
    ends: { to: { mult: true } } # estremità con molteplicità, come le associazioni UML
```

**Ruoli:** `tree` (conta per livelli e albero), `cross-link` (instradata dopo, senza spostare nulla), `ignore` (né disposta né instradata dal layout, es. annotazioni).

**Relazione predefinita:** quando l'utente disegna una linea tra due nodi, l'app sceglie il tipo da sola se un solo tipo ammette quella coppia; se sono più d'uno usa il primo dichiarato e l'inspector permette di cambiarlo (come oggi con UML); se nessuno la ammette, la linea resta come relazione «non tipizzata», segnata.

### 3.3 Regole

Un catalogo chiuso di vincoli, ognuno con `severity` (`error` | `warning`, default `error`) e un messaggio facoltativo `{en, it}` con segnaposto:

| Regola | Esempio | Significato |
|---|---|---|
| estremi ammessi | (in `edges.from/to`) | implicita in ogni tipo di relazione |
| `max_per_source`, `min_per_source`, `max_per_target`, `min_per_target` | `{ edge: reads, max_per_source: 8 }` | quante relazioni di un tipo per nodo |
| `max_count`, `min_count` | `{ node: Database, max_count: 3 }` | quanti nodi di un tipo nel diagramma |
| `acyclic` | `{ edges: [generalization, realization], acyclic: true }` | niente cicli tra quei tipi (l'ereditarietà circolare di UML) |
| `no_self` | `{ edge: calls, no_self: true }` | niente relazioni da un nodo a sé stesso |
| `unique_edge` | `{ edge: reads, unique: true }` | al più una relazione di quel tipo tra due nodi |
| `unique_attribute` | `{ node: Service, unique: name }` | nessun valore ripetuto |
| `required` | (in `attributes`) | attributo da compilare |
| `same_family` | `{ edge: generalization, same_family: true }` | gli estremi discendono dallo stesso tipo diretto sotto la radice (classe con classe, interfaccia con interfaccia) |
| `where` su estremi | `{ edge: realization, to: { where: { kind: interface } } }` | filtro sugli attributi di un estremo |

**Cosa succede quando una regola non vale:**
- **mentre si disegna** una regola `error` impedisce l'azione: la linea non si aggancia, il tipo non si sceglie, e un suggerimento sotto il cursore dice perché;
- **in ogni altro caso** (file aperto, profilo cambiato, modifica degli attributi) nulla viene impedito o cancellato: gli oggetti in difetto si **segnano** in rosso con il messaggio (come `umlInvalid` oggi), e un elenco **Problemi** dell'oggetto complesso li raccoglie, con un clic per andare all'oggetto;
- le regole `warning` segnano sempre, in arancione, e non impediscono mai.

**Porta di uscita (più avanti):** `check: |` con una funzione Lua che riceve il grafo in sola lettura e restituisce i problemi. Stesse protezioni della Computed shape (tempo, memoria, nessun accesso fuori).

### 3.4 Layout

```yaml
extends: hierarchical
layout:
  direction: LR
  rankSep: 80
  order_by: name            # ordine tra fratelli da un attributo, invece della posizione
  rank_by: tier             # nodi con lo stesso valore sullo stesso livello (facoltativo)
```

- `extends` sceglie l'algoritmo: `hierarchical`, `radial`, `orthogonal`, `swimlane`. I parametri sono quelli di `Layout.defaultsFor` per quel tipo, con i valori del profilo come predefiniti: l'utente li cambia ancora dall'inspector.
- **Ruoli delle relazioni** (§3.2): da implementare nel motore per gerarchico e radiale; nell'ortogonale non serve, perché tutte le linee sono solo instradate.
- `order_by`, `rank_by`, e per le corsie `lane_by` (la corsia dal valore di un attributo): regole di disposizione semplici, utili e dichiarative. Altre arriveranno dall'uso.
- Il trascinamento resta quello del layout ereditato (es. nel gerarchico, rilasciare un nodo su un altro lo rende suo figlio), ma solo se la relazione che si creerebbe è ammessa.

### 3.5 Temi

```yaml
themes:
  default:
    nodes:
      Component: { shape: Rectangle, radius: 6, fill: "series.1", stroke: "#333333", font: { size: 12 } }
      Database:  { shape: Cylinder }
      Service:
        when:                              # stili condizionati, nell'ordine
          - { if: { criticality: high }, fill: "#ff3b30", font: { bold: true } }
    edges:
      calls: { head: filledArrow, pattern: solid }
      reads: { head: openArrow, pattern: dash, stroke: "#666666" }
    ports:                                 # dove stanno le porte sulla sagoma
      Service: { in: left, out: right }
      Database: { storage: top }
  print-bw:
    extends: default
    nodes: { Component: { fill: "#ffffff", stroke: "#000000" } }
```

- **Sagoma:** una sagoma di Segmento, `Custom` con i suoi punti, **scomparti** (come la classe UML: righe dagli attributi `list`), oppure una **Computed shape** (`computed: { preset | source, props }`) che riceve anche gli attributi del nodo.
- **Ereditarietà:** sia tra temi (`extends`) sia tra tipi (lo stile di `Component` vale per Service e Database, che aggiungono il loro).
- **Colori:** `#rrggbb` o ruoli dello stile del documento (`series.N`, `fill`, `stroke`, `text`).
- Il tema si sceglie per oggetto complesso (`layout.theme`). Ciò che l'utente cambia a mano su un oggetto vince sul tema finché non sceglie «Ripristina lo stile del tema».
- **Lo stile risultante si scrive sugli oggetti** come stile normale (`fill`, `stroke`, `font`, punte). Così la 1.0, l'esportazione e `.graffle` vedono un diagramma qualunque senza sapere nulla del profilo.

---

## 4. I profili di prova

Il diagramma delle classi UML resta nativo. Il linguaggio si mette alla prova con cinque profili, che saranno anche i profili inclusi nell'app. Per ognuno: com'è fatto, e cosa chiede in più rispetto a §3.

### 4.1 Architettura a servizi (primo)

È l'esempio di partenza: servizi, database e code, con chiamate ad albero (`calls`) e letture come `cross-link`, un limite di letture per servizio, la criticità che colora i nodi. Usa solo ciò che §3 descrive già: è la prova delle fasi 1–4.

### 4.2 Statechart (estende l'ortogonale)

```yaml
id: statechart
extends: orthogonal
nodes:
  Vertex:    { abstract: true }
  State:     { extends: Vertex, container: true,          # uno stato composto contiene sottostati
               attributes: { name: { type: text, required: true }, entry: text, exit: text, do: text } }
  Initial:   { extends: Vertex }
  Final:     { extends: Vertex }
  History:   { extends: Vertex, attributes: { deep: boolean } }
  Choice:    { extends: Vertex }
edges:
  transition:
    from: [Vertex]
    to: [Vertex]
    label: "{event}{guard ? ' [' + guard + ']'}{action ? ' / ' + action}"
    attributes: { event: text, guard: text, action: text }
rules:
  - { node: Initial, max_count: 1, per: container }        # uno stato iniziale per regione
  - { node: Initial, min_count: 1, per: container, severity: warning }
  - { edge: transition, from: Initial, max_per_source: 1, min_per_source: 1 }
  - { edge: transition, to: Initial, max_per_target: 0 }   # nessuna transizione entra nello stato iniziale
  - { edge: transition, from: Final, max_per_source: 0 }
```

**Cosa chiede in più:**
- **Contenimento.** Uno stato composto contiene altri stati: è un nodo `container`, con i figli dentro la sua sagoma. Oggi un oggetto complesso non ne contiene un altro (§5.3 del formato) e i layout non conoscono il contenimento. Serve un campo `pparent` sui membri, il ridimensionamento del contenitore attorno ai figli, e il trascinamento dentro e fuori; nell'ortogonale le linee si instradano anche dentro i contenitori.
- **Regole con ambito** (`per: container`): contano nodi e relazioni dentro lo stesso contenitore, non in tutto il diagramma.
- **Etichette composte** da più attributi, con parti facoltative (l'esempio usa una sintassi di segnaposto con condizioni; va decisa: segnaposti semplici più `when`, oppure un'espressione Lua di una riga come le formule della Computed shape).
- **Regioni ortogonali** (uno stato diviso da linee tratteggiate): più avanti, dopo il contenimento.

### 4.3 Modello ER (estende l'ortogonale)

```yaml
id: er
extends: orthogonal
nodes:
  Entity:
    attributes:
      name: { type: text, required: true }
      columns: { type: list, of: { name: text, type: text, pk: boolean, fk: boolean, nullable: boolean } }
  WeakEntity: { extends: Entity }
edges:
  relationship:
    from: [Entity]
    to: [Entity]
    label: "{verb}"
    attributes: { verb: text }
    ends: { from: { cardinality: [one, zero-or-one, many, one-or-many, zero-or-many] },
            to:   { cardinality: [one, zero-or-one, many, one-or-many, zero-or-many] } }
rules:
  - { node: Entity, unique: name }
  - { node: Entity, list: columns, min: 1, where: { pk: true }, severity: warning, message: { it: "Nessuna chiave primaria", en: "No primary key" } }
  - { edge: relationship, unique: true }
```

**Cosa chiede in più:**
- **Regole sulle liste** (`list: columns, min: 1, where: …`): contare le righe di un attributo `list` che soddisfano una condizione.
- **Punte a zampa di gallina** combinate: Segmento ha `crowFoot`, `bar` e `openCircle`, ma non le combinazioni della notazione (zero-o-uno, uno-e-uno-solo, zero-o-molti, uno-o-molti). Vanno aggiunte come nuove punte, e il tema sceglie la punta dal valore di `cardinality`.
- **Scomparti con marcatori** (PK, FK, sottolineato per la chiave): stessa sagoma a scomparti di §3.5, con lo stile di riga condizionato dai valori.
- **Notazione di Chen** (rombi per le relazioni): è un altro tema o un altro profilo, con la relazione come nodo; non serve per la prima versione.

### 4.4 Gantt (estende le corsie di Attività)

```yaml
id: gantt
extends: swimlane                    # kind: activity, orientamento orizzontale
layout:
  orient: horizontal
  lane_by: phase                     # la corsia dal valore di un attributo
  place: { along: start, length: duration, unit: day, scale: 24 }   # posizione lungo il tempo dalle date
  timescale: { unit: week, header: true }                         # righello del tempo sopra le corsie
nodes:
  Task:      { attributes: { name: text, phase: text, start: { type: date, required: true },
                             duration: { type: number, min: 0, default: 1 }, progress: { type: number, min: 0, max: 100 } } }
  Milestone: { attributes: { name: text, phase: text, start: { type: date, required: true } } }
edges:
  depends:
    from: [Task, Milestone]
    to: [Task, Milestone]
    attributes: { kind: { type: enum, values: [finish-start, start-start, finish-finish], default: finish-start } }
rules:
  - { edge: depends, acyclic: true }
  - { edge: depends, compare: { from: end, to: start, op: "<=" }, severity: warning,
      message: { it: "{to.name} comincia prima che {from.name} finisca", en: "{to.name} starts before {from.name} ends" } }
```

**Cosa chiede in più:**
- **Posizione dai dati** (`place`): oggi un nodo nelle corsie ha una posizione libera (`layoutPos`); nel Gantt la posizione lungo il tempo e la lunghezza vengono dagli attributi, e trascinare o allungare la barra cambia le date. È la regola di disposizione più nuova: va nel motore delle corsie.
- **Attributi calcolati** (`end = start + duration`), usati nelle regole e nelle etichette.
- **Regole che confrontano attributi** (`compare`) tra gli estremi di una relazione.
- **Righello del tempo**: un disegno derivato dal layout, non un nodo. Si può fare con una Computed shape che il layout aggiorna, oppure come decorazione del layout come le intestazioni delle corsie.
- **Barra di avanzamento**: la sagoma del Task è una Computed shape che riceve gli attributi (`progress`).

### 4.5 Goal model (estende il gerarchico)

```yaml
id: goal-model
extends: hierarchical
layout: { direction: BT }            # i sottogoal sotto, i raffinamenti salgono verso il goal
nodes:
  Intentional: { abstract: true, attributes: { name: { type: text, required: true } } }
  Goal:        { extends: Intentional }
  Softgoal:    { extends: Intentional }
  Task:        { extends: Intentional }
  Resource:    { extends: Intentional }
  Agent:       { attributes: { name: text } }
edges:
  refines:
    from: [Goal, Task]
    to: [Goal]
    role: tree
    attributes: { mode: { type: enum, values: [and, or], default: and } }
  contributes:
    from: [Intentional]
    to: [Softgoal]
    role: cross-link
    label: "{weight}"
    attributes: { weight: { type: enum, values: ["++", "+", "-", "--"], default: "+" } }
  responsible:
    from: [Agent]
    to: [Goal, Task]
    role: cross-link
rules:
  - { edge: refines, same_attribute: mode, per: target }      # i raffinamenti di un goal sono tutti AND o tutti OR
  - { node: Goal, when: leaf, min_incoming: { edge: responsible, count: 1 }, severity: warning,
      message: { it: "Goal foglia senza responsabile", en: "Leaf goal without an agent" } }
```

**Cosa chiede in più:**
- **Ruoli delle relazioni** nel gerarchico (`tree` e `cross-link`): è il caso principale per cui servono (§3.4).
- **Raffinamenti AND/OR raggruppati**: le linee AND verso lo stesso goal si uniscono in un punto (giunzione) prima del goal. Il gerarchico conosce già le giunzioni (`layout.junctions`); il tema deve poterle chiedere per tipo e attributo.
- **Regole su gruppi di relazioni** (`same_attribute`, `per: target`) e su nodi in una posizione dell'albero (`when: leaf`).
- **Attori come contenitori** (i «confini» degli attori nella notazione i*): come il contenimento dello statechart, più avanti.

### 4.6 Riepilogo: cosa si aggiunge a §3

| Capacità | Serve a | Fase |
|---|---|---|
| ruoli `tree` / `cross-link` nel motore | servizi, goal model | 4 |
| contenimento (`container`, `pparent`), regole `per: container` | statechart (poi goal model) | 5 |
| regole su liste, `compare`, `same_attribute`, `when: leaf` | ER, Gantt, goal model | 2 |
| attributi calcolati, etichette composte | statechart, Gantt | 1 |
| punte della zampa di gallina | ER | 3 |
| posizione dagli attributi, righello del tempo | Gantt | 5 |
| Computed shape come sagoma, con gli attributi | Gantt, temi in genere | 3 |
| giunzioni AND/OR nel tema | goal model | 4 |

## 5. Dove vive il profilo: l'oggetto complesso Script

**Script** è un nuovo tipo di oggetto complesso, accanto a Gerarchia, Radiale, Ortogonale, Attività, Sequenza e Classi UML. Gli altri tipi hanno le loro regole scritte nel codice dell'app; Script le prende dal suo profilo, che l'utente scrive. È l'analogo, per i diagrammi, della Computed shape per le forme, e segue lo stesso principio: **preset e profili personali usano lo stesso meccanismo**; i profili inclusi (servizi, statechart, ER, Gantt, goal model) sono solo profili già scritti.

- **Creare:** dallo Stencil, sezione Script: un profilo incluso, oppure «Profilo personale», che crea uno Script con un profilo di partenza commentato e apre l'editor (come lo strumento Computed). Anche Inspector ▸ Oggetto complesso ▸ Tipo può trasformare un oggetto complesso esistente in Script.
- **Nel file:** l'oggetto complesso ha `layout: { type: "script", profile: { id, version, source }, theme, … }`, dove `source` è il testo YAML del profilo e i parametri del layout ereditato stanno accanto, come per gli altri tipi. Il profilo sta **dentro l'oggetto**: un documento con due Script che usano lo stesso profilo lo contiene due volte, ed è la scelta più semplice e robusta (copiare un diagramma in un altro documento porta con sé il suo profilo). Se le copie diventassero un problema di peso, si potrà spostare il testo in `profiles` al livello del documento con un riferimento.
- **Nella libreria personale:** i profili si salvano e si importano come file `.ocprofile`, come gli stencil e gli stili. Uno Script creato da un profilo della libreria ne ricorda id e versione; se la libreria ne ha una versione più nuova, l'inspector lo dice e propone di aggiornare, e dopo l'aggiornamento mostra i problemi nuovi (§3.3) senza cambiare nulla da solo.
- **Sui membri:** `ptype` (tipo di nodo o di relazione), `pattrs` (valori degli attributi), `pparent` (contenitore, §4.2). Gli oggetti senza `ptype` dentro uno Script sono «non tipizzati» e segnati.
- **Formato:** la 1.1 non è ancora uscita, quindi i nuovi campi entrano nella 1.1 (§17 nuova, accanto alla §16 della Computed shape). La 1.0 non conosce `layout.type: "script"`: va verificato con la 1.0.0 rilasciata che apra l'oggetto come gruppo normale, con gli oggetti stilati normalmente (§3.5), e che conservi `ptype`, `pattrs`, `pparent` come conserva i campi sconosciuti degli oggetti.

## 6. Il linguaggio: YAML

Verificato il 2026-12-10 con le due librerie, su un profilo d'esempio (prova in un banco separato, non nell'app):

| | `js-yaml` 4.3 | `yaml` 2.9 |
|---|---|---|
| Sintassi del profilo (mappe compatte, liste, commenti, testi su più righe `\|` per la porta Lua, ancore e riferimenti `&`/`*`) | tutta | tutta |
| YAML 1.2: `no`, `yes`, `on` restano testo | sì | sì |
| Chiavi ripetute | errore | errore |
| Riga e colonna degli **errori di sintassi** | sì | sì |
| Riga e colonna di **un valore qualsiasi**, per gli errori di significato (es. `from: [Servise]`, tipo inesistente) | no | **sì** (riga 8, colonna 12 nella prova) |
| Peso nel browser (minimizzato / compresso) | 44 KB / 15 KB | 104 KB / 32 KB |
| Licenza | MIT | ISC |

**Scelta: `yaml`.** Gli errori di significato sono quelli più frequenti in un profilo (un nome di tipo scritto male, un attributo inesistente in una regola), e senza la loro posizione l'editor potrebbe solo dire «c'è un errore da qualche parte». Il peso in più si carica solo quando serve, come wasmoon e CodeMirror: alla prima apertura di uno Script senza profilo già validato in cache, o dell'editor.

Il profilo letto passa per una **validazione** scritta per i profili: tipi sconosciuti, riferimenti a tipi inesistenti, cicli di `extends`, regole senza senso, attributi senza tipo, tutti segnalati con riga e colonna nell'editor. Il profilo validato diventa un oggetto JSON normale: è quello che il resto dell'app usa, e si tiene in cache accanto al testo, così aprire un documento non richiede la libreria.

L'editor del profilo usa CodeMirror con il modo YAML, che sta nello stesso pacchetto del modo Lua (`@codemirror/legacy-modes`): basta aggiungerlo al bundle.

## 7. Nell'interfaccia

- **Creare uno Script:** §5.
- **Palette:** la sezione dello Stencil mostra i tipi di nodo non astratti, ognuno con l'aspetto del tema; trascinato dentro il diagramma diventa un nodo di quel tipo.
- **Disegnare relazioni:** come oggi; il tipo si sceglie da solo (§3.2) e le regole `error` lo impediscono con un suggerimento.
- **Inspector del nodo e della relazione:** tipo (menu con i tipi ammessi), attributi (campi e tabelle dallo schema), estremità (se il tipo le prevede).
- **Problemi:** un riquadro dell'oggetto complesso con l'elenco dei problemi; il contatore nell'intestazione.
- **Editor del profilo:** «Modifica profilo…» nell'inspector dello Script apre la stessa finestra grande dell'editor degli script (CodeMirror, modo YAML), con l'anteprima del diagramma e gli errori con riga e colonna. «Applica» aggiorna il profilo dello Script in un solo passo di annullamento e mostra i problemi che ne risultano.

---

## 8. Fasi proposte

| Fase | Contenuto | Prova |
|---|---|---|
| 0. Linguaggio ✅ (2026-12-10) | Specifica del linguaggio; libreria `yaml`; validazione con riga e colonna; oggetto complesso Script nel `.oc` (§17 del formato); verifica con la 1.0.0 | profili d'esempio validi e sbagliati |
| 1. Schema ✅ (2026-12-10) | `ptype`, `pattrs`; Stencil e inspector dello Script; palette dei tipi; attributi (anche liste e calcolati); testo ed etichette dagli attributi | architettura a servizi |
| 2. Regole ✅ (2026-12-10) | Catalogo §3.3 e §4.6; scelta automatica del tipo; blocco mentre si disegna; segni e riquadro Problemi | casi per ogni regola, sui cinque profili |
| 3. Temi ✅ (2026-12-10) | Stili per tipo, ereditarietà, `when`, più temi, scomparti, Computed shape come sagoma, punte della zampa di gallina | cambio di tema senza cambiare le regole; ER |
| 4. Layout ✅ (2026-12-10) | Ruoli `tree`/`cross-link`/`ignore` nel gerarchico e nel radiale; porte; giunzioni AND/OR; `order_by`, `rank_by`, `lane_by` | servizi con cross-link; goal model |
| 5. Contenimento e tempo ✅ (2026-12-10) | `container`/`pparent` e regole `per: container`; `place` e righello del tempo nelle corsie | statechart; Gantt |
| 6. Libreria ✅ (2026-12-11) | Editor del profilo; `.ocprofile`; i cinque profili inclusi; aggiornamento del profilo di uno Script | i cinque profili dalla libreria |
| 7. Lua ✅ (2026-12-11) | `check:` per le regole fuori catalogo | regola personalizzata |

**Fase 0 fatta (2026-12-10).** Linguaggio in `docs/PROFILO_LINGUAGGIO.md`; lettura e validazione in `js/profile.js` (libreria `yaml` 2.9.1 in `js/vendor/yaml`, caricata alla prima lettura, anche da `file://`), con riga, colonna e il nome più simile; oggetto complesso Script nel menu Oggetto, creato con il profilo dell'architettura a servizi; nell'inspector nome, versione, stato ed errori del profilo; `App.setScriptProfile` cambia profilo in un passo di annullamento; formato `.oc` §17, verificato con la 1.0.0. Su richiesta dell'utente è stato anticipato dalla fase 6 l'**editor del profilo** (Inspector ▸ «Modifica profilo…», `js/profile-ui.js`): testo YAML con CodeMirror, problemi con riga e colonna, riepilogo di cosa il profilo definisce, Applica in un passo di annullamento. Della fase 6 restano `.ocprofile`, la libreria e l'aggiornamento del profilo. Tipi e regole entrano nel disegno nelle fasi 1 e 2. Test: sezione 11 del PIANO.

**Fase 1 fatta (2026-12-10).** Le parti di uno Script hanno `ptype` e `pattrs` (§17 del formato). Uno Script nuovo nasce con nodi e relazioni tipizzati; lo Stencil mostra in cima i tipi di nodo dello Script selezionato o in modifica (doppio clic o trascinamento li aggiunge); «+ Nodo», «+ Figlio», «+ Fratello» danno al nodo il tipo del fratello o quello a cui porta la relazione del genitore; una linea disegnata tra due nodi tipizzati prende il primo tipo di relazione ammesso, altrimenti resta senza tipo. In «Modifica parti» l'inspector ha la sezione **Tipo e attributi**: il menu dei tipi ammessi e i campi dello schema (le liste come tabelle). Testi ed etichette vengono dai modelli; se il modello è un solo attributo (`"{name}"`), scrivere nella forma cambia l'attributo. Dal tema per ora si prendono solo sagoma, angoli e misura (il resto è la fase 3). Non fatti: attributi `compute` (calcolati) e le regole, che sono la fase 2.

**Fase 2 fatta (2026-12-10).** Tutto il catalogo di §6 del linguaggio si verifica sul diagramma (`Profile.problems`), insieme ai controlli impliciti: tipi sconosciuti o astratti, attributi obbligatori vuoti, estremi delle relazioni non ammessi o liberi, parti senza tipo (avviso). Nulla viene impedito o cancellato fuori dal disegno: le parti in difetto hanno il contorno rosso (errore) o arancione (avviso), solo a schermo; l'inspector dello Script ha l'elenco **Problemi** (un clic entra in «Modifica parti» e seleziona le parti), quello di una parte i suoi. Mentre si disegna una linea, un estremo che romperebbe una regola di errore non si aggancia e il motivo compare accanto al cursore (`Profile.blocks`: prova la relazione che la linea prenderebbe). Non fatto: `per: container` (fase 5) e la porta di uscita in Lua (fase 7).

**Fase 3 fatta (2026-12-10).** Il tema dà alle parti sagoma, colori (anche i ruoli dello stile del documento), tratto, testo e punte, con l'ereditarietà tra temi e tra tipi e gli stili `when`; il menu **Tema** dello Script cambia l'aspetto senza toccare le regole. Ciò che l'utente cambia a mano resta suo (`pown`, §17 del formato) fino a **Stile del tema**. Gli scomparti sono una Computed shape con uno script interno (`compartments`): righe dagli attributi, misura dalle righe, esportazione e conversione come ogni Computed shape; `computed` nel tema fa di un nodo una Computed shape che riceve gli attributi. Quattro punte nuove per la notazione ER (`one`, `zeroOrOne`, `oneOrMany`, `zeroOrMany`), anche nell'inspector di ogni linea. Profilo di prova in `docs/profili/er.yaml`. Non fatto: le porte come magneti (passano alla fase 4, con il layout). Il profilo di partenza ora ha colori chiari espliciti.

**Fase 4 fatta (2026-12-10).** Il motore dei layout conosce i ruoli: nel gerarchico e nel radiale le relazioni `cross-link` non fanno livelli né albero e vanno diritte dopo, quelle `ignore` restano fuori. Le porte del tema diventano i magneti dei lati (gerarchico, radiale) o fissano il lato dell'estremo (ortogonale). Lo stile `join: true` unisce le relazioni verso lo stesso nodo in un punto con il pallino (raffinamenti AND del goal model), anche nella cache del `.oc`. Profilo di prova `docs/profili/goal-model.yaml`. Corretto il verso di `when: leaf` / `root` (fase 2), che era invertito rispetto a §6.3 del linguaggio. Non fatto: `order_by` e `rank_by` (regole di disposizione dai dati), che passano alla fase 5 con `lane_by` e `place`; il trascinamento che rifiuta un padre non ammesso.

**Fase 5 fatta (2026-12-10).** Contenimento: nell'ortogonale un nodo di tipo `container` contiene i nodi il cui centro sta dentro la sua sagoma (`pparent`, salvato); il contenitore cresce attorno ai figli, sta dietro di loro, ha il nome in alto e li porta con sé quando lo si sposta; il router lascia entrare e uscire le linee dal suo bordo. Le regole `per: container` contano a parte il livello più alto e ogni contenitore. Disposizione dai dati: `order_by` ordina i fratelli, `rank_by` mette sullo stesso livello del gerarchico i nodi con lo stesso valore, `lane_by` sceglie (e crea) la corsia dal valore; `place` dà posizione e lunghezza lungo il tempo, e le mosse a mano tornano negli attributi (spostare cambia la data, allungare la durata, cambiare corsia la fase); `timescale` disegna il righello sopra le corsie. Nel gerarchico il trascinamento rifiuta un padre senza una relazione del profilo che formi l'albero, o che romperebbe una regola `error`, col motivo nel riquadro rosso. Profili di prova: `docs/profili/statechart.yaml`, `docs/profili/gantt.yaml`. Rimandati: le regioni ortogonali dello statechart; contenimento negli altri layout; righello per le corsie verticali.

**Aggiunte fuori fase (2026-12-11).** Il goal model diventa un grafo semplice (`extends: graph`: nodi liberi, linee dritte) con Goal, Softgoal, Task e Resource. Le decomposizioni AND/OR sono relazioni `multipart` (§8.4 del linguaggio), disegnate come connessione multipart (§18 del formato): dal goal al nodo centrale con l'etichetta, e da lì una freccia per ogni sottogoal; una linea da un goal a un altro entra da sola nella decomposizione di quel goal. Poi: `realizes` (Task → Goal), `impact` dei softgoal (++, +, -, --) e `uses` verso le risorse. Un profilo nuovo, o parti incollate da un altro Script, azzera i tipi che il profilo non ammette. Il goal model gerarchico con le giunzioni della fase 4 resta nei test (`tests/gui/fixtures/goal-tree.yaml`).

**Fase 6 fatta (2026-12-11).** Libreria dei profili (§10 del linguaggio): i cinque profili inclusi (`js/profile-builtin.js`, generato da `docs/profili/` con `scripts/build-profiles.mjs`), i profili dell'utente salvati nel browser o nell'app, i file `.ocprofile` (il testo YAML), la sezione *Profili di Script* dello Stencil con «Profilo personale», e nell'inspector dello Script il menu *Profilo*, «Aggiorna» per una versione più nuova, «Salva nella libreria», «Esporta…» e «Importa…».

**Fase 7 fatta (2026-12-11).** `check:` con una funzione Lua `check(graph)` (§6.6 del linguaggio), nel motore delle Computed shape con gli stessi limiti; gira in sottofondo e i suoi problemi entrano nell'elenco con quelli del catalogo; gli errori indicano la riga del profilo.

Ogni fase ha i suoi test GUI, come per la Computed shape. L'ordine dei profili di prova segue la decisione P5: architettura a servizi, poi statechart.

## 9. Decisioni e domande aperte

**Decise dall'utente il 2026-12-10:**

| | Proposta | Decisione |
|---|---|---|
| P1 | Riscrivere UML come profilo, dopo una prova di parità | **No: UML resta nativo.** Le prove sono servizi, statechart, ER, Gantt, goal model (§4). |
| P2 | Regole `error`: bloccano mentre si disegna, altrove segnano | **Sì.** |
| P3 | YAML con `js-yaml` | **Sì, se supporta tutto.** Verificato: la sintassi sì, ma solo `yaml` dà la posizione degli errori di significato; scelta `yaml` (§6). |
| P4 | Un profilo per oggetto complesso | **Sì, in un tipo nuovo di oggetto complesso, Script**, programmato dal suo profilo invece che da regole scritte nell'app (§5). |
| P5 | Primo profilo «architettura a servizi» | **Sì, poi statechart.** |
| P6 | Lo stile cambiato a mano vince sul tema fino al ripristino | **Sì.** |

**Ancora aperte:**
- **Q1. Etichette composte.** Segnaposti semplici (`{name}`) con parti condizionate da `when`, oppure un'espressione Lua di una riga come le formule della Computed shape (`event .. (guard and " [" .. guard .. "]" or "")`)? La seconda è più potente ed è già pronta, ma porta Lua anche nei profili semplici.
- **Q2. Contenimento.** Il contenimento (§4.2) cambia una regola del formato («un oggetto complesso non ne contiene un altro»): i contenitori sono nodi dello stesso Script, non oggetti complessi annidati. Va bene così, o servono anche Script dentro Script?
- **Q3. Nome nell'interfaccia.** «Script» come tipo di oggetto complesso, e «Profilo» per il suo contenuto (il file `.ocprofile`, l'editor del profilo)?
