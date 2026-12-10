# Analisi: profilo di dominio

Stato: analisi, nessun codice. Data: 2026-12-10.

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
| Prova di riferimento | Il diagramma delle classi UML di oggi deve poter essere riscritto come profilo, compresi gli scomparti con attributi e metodi modificabili dall'inspector. |

---

## 2. Com'è fatto oggi, e dove si aggancia il profilo

- **Oggetto complesso** (`FORMATO_OGCLONE.md` §5.3): un gruppo con un campo `layout`; i membri sono gli oggetti con `group` uguale al suo id. Il profilo si applica a un oggetto complesso: `layout.profile`.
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

## 4. Il profilo UML come prova

Riscrivere il diagramma delle classi di oggi come profilo è la prova che il linguaggio basta. Schizzo:

```yaml
id: uml-class
version: 1
name: { en: UML class diagram, it: Diagramma delle classi UML }
extends: orthogonal

nodes:
  Classifier: { abstract: true, attributes: { name: { type: text, required: true }, stereotype: text,
                members: { type: list, of: { visibility: { type: enum, values: ["+", "-", "#", "~"] }, text: text,
                                             kind: { type: enum, values: [attribute, operation] },
                                             static: boolean, abstract: boolean } } } }
  ClassLike:  { abstract: true, extends: Classifier }
  Class:      { extends: ClassLike }
  Abstract:   { extends: ClassLike }
  Interface:  { extends: Classifier }
  Enum:       { extends: Classifier }

edges:
  association:    { from: [Classifier], to: [Classifier], ends: { from: { mult: true, role: true }, to: { mult: true, role: true } } }
  aggregation:    { from: [Classifier], to: [Classifier], ends: { from: { mult: true, role: true }, to: { mult: true, role: true } } }
  composition:    { from: [Classifier], to: [Classifier], ends: { from: { mult: true, role: true }, to: { mult: true, role: true } } }
  generalization: { from: [ClassLike, Interface], to: [ClassLike, Interface] }
  realization:    { from: [ClassLike], to: [Interface] }
  dependency:     { from: [Classifier], to: [Classifier] }

rules:
  - { edges: [generalization, realization], acyclic: true }
  - { edge: generalization, same_family: true }
  - { edges: [generalization, realization], no_self: true }

themes:
  default:
    nodes:
      Classifier: { shape: compartments, compartments: [ header, { list: members, where: { kind: attribute } }, { list: members, where: { kind: operation } } ] }
      Abstract:   { header: { italic: true } }
      Interface:  { pattern: dash, header: { stereotype: "«interface»" } }
      Enum:       { header: { stereotype: "«enumeration»" } }
    edges:
      generalization: { head: hollowArrow, headScale: 1.8 }
      realization:    { head: hollowArrow, headScale: 1.8, pattern: dash }
      aggregation:    { head: openDiamond, headScale: 1.5 }
      composition:    { head: filledDiamond, headScale: 1.5 }
      dependency:     { head: openArrow, headScale: 1.5, pattern: dash }
```

**Cosa manca ancora per una parità completa con l'UML di oggi:**
- gli **scomparti** come sagoma del tema, con misura derivata dal contenuto e modifica diretta delle righe sul disegno (oggi la fa `umlSVG` con codice dedicato);
- l'ereditarietà «classe con classe, interfaccia con interfaccia» richiede `same_family`; «un'enumerazione non specializza» esce dai tipi ammessi in `generalization`;
- la **migrazione**: i file con `uml`/`umlRel` andranno letti come oggetti del profilo UML incluso (o restare nativi finché la parità non è verificata dai test 3.17).

---

## 5. Dove vive il profilo

- **Nel documento:** ogni profilo usato è **copiato** nel `.oc` (`document.json` → `profiles: [ { id, version, source } ]`, con il testo originale), così il file si apre ovunque, anche dove il profilo non è installato. Un oggetto complesso lo usa con `layout.profile: "<id>"` e `layout.theme`.
- **Nella libreria personale:** come gli stencil e gli stili, i profili si importano ed esportano come file `.ocprofile` e sono disponibili in tutti i documenti. Alcuni profili sono **inclusi** nell'app (UML classi; organigramma; architettura a servizi).
- **Aggiornamenti:** se la libreria ha una versione più nuova del profilo copiato in un documento, l'app lo dice e propone di aggiornare; dopo l'aggiornamento mostra i problemi nuovi (§3.3) senza cambiare nulla da sola.
- **Sui membri:** `ptype` (tipo di nodo o di relazione), `pattrs` (valori degli attributi). Gli oggetti senza `ptype` dentro un diagramma con profilo sono «non tipizzati» e segnati.
- **Formato:** la 1.1 non è ancora uscita, quindi i nuovi campi possono entrare nella 1.1 (§16 per la Computed shape, una nuova §17 per i profili). Una 1.0 che apre il file vede un oggetto complesso normale con oggetti normalmente stilati (§3.5), e dovrebbe conservare `profiles`, `ptype`, `pattrs` come conserva i campi sconosciuti degli oggetti; per `profiles` (al livello del documento) e `layout.profile` va verificato con la 1.0.0 rilasciata, come si è fatto per la Computed shape.

---

## 6. Il linguaggio: YAML

| | YAML | JSON | Linguaggio proprio |
|---|---|---|---|
| Leggibilità | alta, come l'esempio | bassa (virgolette, virgole) | alta |
| Commenti | sì | no | sì |
| Parser | `js-yaml` 4 (MIT, ~40 KB), schema YAML 1.2 «core»: `no` resta testo, niente tipi eseguibili | nativo | da scrivere e mantenere |
| Errori con la riga | sì (`js-yaml` dà riga e colonna) | sì | sì, ma da scrivere |
| Editor | CodeMirror ha il modo YAML nello stesso pacchetto del modo Lua (`@codemirror/legacy-modes`): basta aggiungerlo al bundle | sì | da scrivere |

**Proposta: YAML**, letto con `js-yaml` nello schema core e poi **validato** con uno schema scritto per i profili: tipi sconosciuti, riferimenti a tipi inesistenti, cicli di `extends`, regole senza senso, tutti segnalati con la riga, nell'editor del profilo. Il profilo validato diventa un oggetto JSON normale: è quello che il resto dell'app usa e che si salva nel `.oc` insieme al testo.

---

## 7. Nell'interfaccia

- **Creare un diagramma con profilo:** dallo Stencil (sezione del profilo: un clic crea l'oggetto complesso con il profilo) o da Inspector ▸ Oggetto complesso ▸ Profilo, su un oggetto complesso esistente.
- **Palette:** la sezione dello Stencil mostra i tipi di nodo non astratti, ognuno con l'aspetto del tema; trascinato dentro il diagramma diventa un nodo di quel tipo.
- **Disegnare relazioni:** come oggi; il tipo si sceglie da solo (§3.2) e le regole `error` lo impediscono con un suggerimento.
- **Inspector del nodo e della relazione:** tipo (menu con i tipi ammessi), attributi (campi e tabelle dallo schema), estremità (se il tipo le prevede).
- **Problemi:** un riquadro dell'oggetto complesso con l'elenco dei problemi; il contatore nell'intestazione.
- **Editor del profilo:** la stessa finestra grande dell'editor degli script (CodeMirror, modo YAML), con l'anteprima di un piccolo diagramma d'esempio e gli errori con la riga. «Applica» aggiorna la copia nel documento in un solo passo di annullamento.

---

## 8. Fasi proposte

| Fase | Contenuto | Prova |
|---|---|---|
| 0. Linguaggio | Specifica del linguaggio; `js-yaml`; validazione con errori e righe; profilo nel `.oc` | profili d'esempio validi e sbagliati |
| 1. Schema | `ptype`, `pattrs`; palette dallo Stencil; inspector con tipi e attributi (anche liste); testo dai segnaposto | profilo «architettura a servizi» |
| 2. Regole | Catalogo §3.3; scelta automatica del tipo; blocco mentre si disegna; segni e riquadro Problemi | casi per ogni regola |
| 3. Temi | Stili per tipo, ereditarietà, `when`, più temi, scomparti, Computed shape come sagoma | cambio di tema senza cambiare le regole |
| 4. Layout | Ruoli `tree`/`cross-link`/`ignore` nel gerarchico e nel radiale; porte; `order_by`, `rank_by`, `lane_by` | diagramma con cross-link che non sposta i livelli |
| 5. Libreria | Editor del profilo; `.ocprofile`; profili inclusi; aggiornamento della copia nel documento | profilo UML con parità ai test 3.17 |
| 6. Lua | `check:` per le regole fuori catalogo | regola personalizzata |

Ogni fase ha i suoi test GUI, come per la Computed shape.

---

## 9. Domande aperte

- **P1. UML nativo o profilo.** Riscrivere il diagramma delle classi come profilo incluso e migrare i file, oppure tenere l'UML nativo e usare il profilo UML solo come prova di parità? Proposta: prova di parità prima, migrazione solo quando i test 3.17 passano anche col profilo.
- **P2. Regole `error`.** Impedire mentre si disegna e segnare nel resto (proposta), oppure segnare sempre senza impedire mai?
- **P3. YAML.** Va bene YAML come linguaggio, con `js-yaml` come unica nuova libreria?
- **P4. Profilo per diagramma o per documento.** Proposta: per oggetto complesso; un documento può contenere diagrammi con profili diversi.
- **P5. Primo profilo d'esempio.** Proposta: «architettura a servizi» (l'esempio di partenza), poi UML; in alternativa un organigramma o un diagramma di rete.
- **P6. Lo stile modificato a mano.** Proposta: vince sul tema finché non si chiede di ripristinarlo; in alternativa il tema vince sempre e lo stile si cambia solo nel tema.
