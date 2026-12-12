# Linguaggio dei profili di dominio, versione 1

Stato: specifica della fase 0 (2026-12-10). La lettura e la validazione sono in `js/profile.js`; il resto dell'app usa i profili dalle fasi successive (`ANALISI_PROFILO_DOMINIO.md` §8). Ciò che questa specifica descrive e una fase successiva non usa ancora è indicato con la fase.

Un profilo è un documento **YAML 1.2** (schema core: `yes`, `no`, `on`, `off` sono testo, non valori booleani; i booleani sono solo `true` e `false`). Lo legge la libreria `yaml` (`js/vendor/yaml`), che dà la riga e la colonna di ogni valore: ogni errore è segnalato nel punto esatto in cui si trova.

---

## 1. Regole generali

- **Chiavi sconosciute:** sono un errore, ovunque. Così un nome scritto male (`atributes`) non passa in silenzio.
- **Nomi** di tipi di nodo, tipi di relazione, attributi, porte e temi: lettere, cifre, `_` e `-`, cominciando con una lettera o `_` (es. `Service`, `cross_link`, `print-bw`). Le maiuscole contano.
- **Testi tradotti:** dove è ammesso un testo tradotto, si può scrivere un testo semplice oppure una mappa per lingua: `{ en: Name, it: Nome }`. Le lingue sono `en` e `it`; se manca quella dell'interfaccia si usa l'altra.
- **Errori e avvisi:** un errore rende il profilo non valido (lo Script continua a disegnarsi con l'ultimo profilo valido, o con il layout ereditato se non ne ha mai avuto uno); un avviso no.
- **Riferimenti e ancore YAML** (`&nome`, `*nome`) sono ammessi: servono a non ripetere parti uguali.

---

## 2. Radice

| Chiave | Valore | |
|---|---|---|
| `id` | identificatore: lettere, cifre, `-`, `_`, `.` | obbligatorio |
| `version` | intero ≥ 1 | facoltativo, 1 |
| `name` | testo tradotto | facoltativo, l'`id` |
| `description` | testo tradotto | facoltativo |
| `extends` | `hierarchical`, `radial`, `orthogonal`, `graph`, `activity` | facoltativo, `hierarchical` |
| `nodes` | tipi di nodo (§3) | obbligatorio, almeno un tipo non astratto |
| `edges` | tipi di relazione (§5) | facoltativo |
| `rules` | regole (§6) | facoltativo |
| `layout` | parametri del layout (§7) | facoltativo |
| `themes` | temi (§8) | facoltativo |
| `check` | testo Lua con una funzione `check(graph)`, per le regole fuori catalogo (§6.6) | facoltativo |
| `sample` | il diagramma con cui parte un nuovo oggetto del metamodello (§2.1) | facoltativo |

`extends` sceglie l'algoritmo del layout ereditato: Gerarchia, Radiale, Ortogonale, Attività (corsie). `graph` è un grafo semplice: i nodi stanno dove li mette l'utente e le linee sono dritte (l'Ortogonale con `routing: straight`, senza griglia né instradamento).

---

### 2.1 Diagramma iniziale (`sample`, 2026-12-12)

Il diagramma che compare quando si inserisce un oggetto con questo metamodello (Oggetto ▸ Metamodello). Deve rispettare tutte le regole del profilo: un oggetto nuovo nasce senza problemi.

```yaml
sample:
  nodes:
    - { id: i, type: Initial, at: [0, 0] }
    - { id: a, type: State, at: [0, 120], attrs: { name: { en: Idle, it: Attesa } } }
  edges:
    - { type: transition, from: i, to: a }
    - { type: decomposes, from: g, to: [s1, s2] }   # un tipo multipart: un nodo centrale con un ramo per destinazione
```

- `nodes`: `id` (per le relazioni), `type` (un tipo concreto), `at` (posizione relativa, in pt), `attrs` (valori degli attributi; un testo può essere tradotto con `{en, it}`), `size` (facoltativa, `[w, h]`: altrimenti quella del tema).
- `edges`: `type`, `from`, `to` (un id o, per i tipi multipart, una lista), `attrs`.
- Un riferimento a un id inesistente o a un tipo che non c'è è un errore del profilo, con riga e colonna.
- Senza `sample`, il diagramma iniziale ha un nodo per ciascuno dei primi tipi concreti, come prima.

## 3. Tipi di nodo (`nodes`)

Una mappa da nome del tipo alla sua definizione. Una definizione vuota (`Service:` o `Service: {}`) è ammessa.

| Chiave | Valore |
|---|---|
| `abstract` | `true`: il tipo non compare nella palette e serve solo da base per altri tipi e da gruppo nelle regole |
| `extends` | nome di un altro tipo di nodo; si ereditano attributi, porte, `text` e `container`. Niente cicli. |
| `label` | testo tradotto, il nome mostrato nell'interfaccia (predefinito: il nome del tipo) |
| `attributes` | attributi (§4) |
| `ports` | lista di nomi di porta, senza ripetizioni; si aggiungono a quelle ereditate |
| `text` | modello del testo della forma (§4.3) |
| `container` | `true`: il nodo può contenere altri nodi (fase 5) |

Un attributo o una porta con lo stesso nome di uno ereditato è un errore.

---

## 4. Attributi

### 4.1 Forma

Una mappa da nome dell'attributo alla sua definizione. La definizione è un tipo (forma breve) oppure una mappa:

```yaml
attributes:
  name: text                                   # forma breve
  criticality: { type: enum, values: [low, medium, high], default: medium, label: { it: Criticità } }
```

| Chiave | Valore |
|---|---|
| `type` | `text`, `number`, `integer`, `boolean`, `enum`, `color`, `date`, `list` (obbligatorio) |
| `label` | testo tradotto |
| `required` | `true`: va compilato |
| `default` | valore iniziale, del tipo giusto |
| `min`, `max` | solo `number` e `integer`; `min` ≤ `max`; anche il `default` deve stare nell'intervallo |
| `values` | solo `enum`: lista non vuota di valori senza ripetizioni (testi o numeri) |
| `of` | solo `list`: i campi di ogni riga, con la stessa forma degli attributi; un campo non può essere a sua volta una `list` |
| `compute` | attributo calcolato dagli altri, es. `end = start + duration` (fase 1): un testo, la cui sintassi si verifica nella fase 1 |

### 4.2 Valori

| Tipo | Valore |
|---|---|
| `text` | testo |
| `number`, `integer` | numero; `integer` senza decimali |
| `boolean` | `true` o `false` |
| `enum` | uno dei `values` |
| `color` | `#rgb` o `#rrggbb` |
| `date` | `AAAA-MM-GG`, una data che esiste |
| `list` | lista di mappe con i campi di `of` |

### 4.3 Modelli di testo

`text` dei nodi, `label` delle relazioni e `message` delle regole sono **modelli**:

- `{nome}` inserisce il valore dell'attributo `nome` (vuoto se manca);
- `{?nome: …}` inserisce ciò che segue i due punti solo se `nome` ha un valore; dentro può contenere altri segnaposti;
- `{{` e `}}` scrivono le graffe.

Esempio (transizione di uno statechart): `"{event}{?guard: [{guard}]}{?action: / {action}}"` dà `click [pronto] / avvia`, oppure solo `click`.

Ogni nome usato deve essere un attributo del tipo (compresi quelli ereditati). Nei messaggi delle regole sulle relazioni si possono usare anche `{from.nome}` e `{to.nome}`, gli attributi dei nodi agli estremi. Una graffa non chiusa è un errore.

---

## 5. Tipi di relazione (`edges`)

Una mappa da nome del tipo alla sua definizione. Un tipo di relazione non può avere lo stesso nome di un tipo di nodo.

| Chiave | Valore |
|---|---|
| `from`, `to` | un tipo di nodo o una lista di tipi (obbligatori). Un tipo astratto vale per tutti i suoi discendenti. |
| `role` | `tree` (predefinito: conta per livelli e albero), `cross-link` (instradata dopo, non sposta i nodi), `ignore` (fuori dal layout). Usato dalla fase 4. |
| `directed` | `true` (predefinito) o `false` |
| `label` | modello dell'etichetta (§4.3), sugli attributi della relazione |
| `attributes` | attributi della relazione (§4) |
| `ports` | `{ from: porta, to: porta }`: i magneti preferiti agli estremi. Ogni porta deve esistere in **tutti** i tipi concreti ammessi a quell'estremo. |
| `ends` | `{ from: estremità, to: estremità }`, con `mult: true` (molteplicità come testo libero), `role: true` (nome del ruolo), `cardinality: [valori]` (una scelta tra valori; per la notazione ER: `one`, `zero-or-one`, `many`, `one-or-many`, `zero-or-many`) |
| `multipart` | `true`: le relazioni di questo tipo da uno stesso nodo sono **una** connessione multipart (§8.4). Il nodo centrale ha il tipo e gli attributi, e come etichetta `label`. |

---

## 6. Regole (`rules`)

Una lista. Ogni regola ha **un soggetto**, almeno **un vincolo** e, se servono, ambito, gravità e messaggio.

### 6.1 Soggetto

| Chiave | Valore |
|---|---|
| `node` | un tipo di nodo (anche astratto) |
| `edge` | un tipo di relazione |
| `edges` | una lista di tipi di relazione (solo con `acyclic`, `no_self`, `unique`) |

### 6.2 Vincoli sulle relazioni (`edge`, `edges`)

| Vincolo | Valore | Significato |
|---|---|---|
| `max_per_source`, `min_per_source` | intero ≥ 0 | relazioni di quel tipo che escono da un nodo |
| `max_per_target`, `min_per_target` | intero ≥ 0 | relazioni di quel tipo che entrano in un nodo |
| `acyclic` | `true` | niente cicli fatti di relazioni di quei tipi |
| `no_self` | `true` | niente relazioni da un nodo a sé stesso |
| `unique` | `true` | al più una relazione di quei tipi tra gli stessi due nodi, nello stesso verso |
| `same_family` | `true` | gli estremi discendono dallo stesso tipo diretto sotto la radice della loro gerarchia |
| `same_attribute` | nome di un attributo della relazione | le relazioni raggruppate da `per` (`source` o `target`) hanno tutte lo stesso valore |
| `compare` | `{ from: attributo, to: attributo, op: "<" \| "<=" \| "=" \| "!=" \| ">=" \| ">" }` | confronta un attributo del nodo di partenza con uno del nodo di arrivo |

Filtri facoltativi, per limitare la regola a una parte delle relazioni: `from` e `to` (un tipo di nodo o una lista), e `where` (`{ attributo: valore }` o `{ attributo: [valori] }`, sugli attributi della relazione).

### 6.3 Vincoli sui nodi (`node`)

| Vincolo | Valore | Significato |
|---|---|---|
| `max_count`, `min_count` | intero ≥ 0 | nodi di quel tipo nell'ambito |
| `unique` | nome di un attributo | nessun valore ripetuto tra i nodi di quel tipo nell'ambito |
| `list` | nome di un attributo `list`, con `min` e/o `max` (interi) e `where` facoltativo sui campi | righe della lista (che soddisfano `where`) |
| `min_incoming`, `max_incoming`, `min_outgoing`, `max_outgoing` | `{ edge: tipo, count: intero }` | relazioni di un tipo che entrano o escono dal nodo |

Filtri facoltativi: `where` (sugli attributi del nodo) e `when` (`leaf`: senza relazioni `tree` in arrivo dai figli; `root`: senza relazioni `tree` verso un padre).

### 6.4 Ambito, gravità, messaggio

| Chiave | Valore |
|---|---|
| `per` | `diagram` (predefinito), `container` (dentro lo stesso contenitore, fase 5), `source`, `target` (solo con `same_attribute`) |
| `severity` | `error` (predefinito) o `warning` |
| `message` | modello tradotto (§4.3); senza, l'app scrive un messaggio dal vincolo |

Un vincolo che non vale per il soggetto (es. `max_count` su una relazione) è un errore.

### 6.5 Cosa fa l'app con le regole

- **Controlli impliciti**, oltre a quelli scritti: un nodo o una linea senza tipo (avviso); un tipo che il profilo non ha, o astratto; un attributo `required` senza valore; una relazione che parte o arriva su un tipo non ammesso, o con un estremo libero.
- **Mentre si disegna una linea**, un estremo che farebbe nascere un errore non si aggancia, e il motivo compare accanto al cursore. Il controllo usa il tipo che la linea prenderebbe (il primo ammesso tra i due nodi, §5).
- **In ogni altro caso** nulla viene impedito: le parti in difetto hanno il contorno rosso (errore) o arancione (avviso), solo a schermo e mai nelle esportazioni o nel file, e l'inspector dello Script le elenca.
- **`when`** si basa sulle relazioni con ruolo `tree` (il ruolo predefinito): `leaf` è un nodo senza relazioni `tree` in arrivo, `root` un nodo senza relazioni `tree` in uscita.

---

### 6.6 Regole in Lua (`check`, fase 7, 2026-12-11)

Le regole che il catalogo non esprime si scrivono in Lua, in un testo a blocco:

```yaml
check: |
  function check(graph)
    local out = {}
    for _, n in ipairs(graph.nodes) do
      if n.type == "Service" and (n.attrs.replicas or 1) < 2 then
        out[#out + 1] = { message = "Una sola replica: " .. n.attrs.name, id = n.id, severity = "warning" }
      end
    end
    return out
  end
```

- **Il grafo** è una copia (cambiarlo non cambia il diagramma): `graph.nodes` (`id`, `type`, `attrs`, `parent`), `graph.edges` (`id`, `type`, `attrs`, `from`, `to`; un ramo di una connessione multipart è una relazione dall'origine al suo nodo), `graph.byId[id]`, `graph.lang` (`en` o `it`).
- **Il risultato** è una lista di problemi: un testo, oppure `{ message, id | ids, severity }` con `severity` `"error"` (predefinita) o `"warning"`. Al massimo 500. Le parti indicate sono segnate come per le regole del catalogo e i problemi stanno nello stesso elenco.
- **Come gira:** nel motore delle Computed shape, con gli stessi limiti (200 ms, 32 MB, niente fuori da `math`, `string`, `table`, `utf8`) e le librerie `chart` e `geom`. Gira in sottofondo, solo quando cambiano il profilo o il grafo; fino alla fine si vedono i problemi della volta prima.
- **Errori:** un errore, un tempo superato o una funzione `check` mancante diventano un solo problema «Regole in Lua: …», con la riga **del profilo** (le righe di `check` contano dalla riga dopo `check: |`). Le regole del catalogo valgono comunque.

## 7. Layout (`layout`)

Una mappa con:

- i **parametri del layout ereditato**, con i nomi e i tipi di valore di `Layout.defaultsFor` (es. `direction`, `rankSep`, `nodeSep` per `hierarchical`; `grid`, `ports` per `orthogonal`; `orient`, `laneSize` per `activity`). Diventano i valori iniziali dello Script; l'utente li cambia ancora dalla barra del layout. Un parametro di un altro layout è un errore;
- `order_by` (un attributo): l'ordine tra fratelli (fase 4);
- `rank_by` (un attributo, solo `hierarchical`): nodi con lo stesso valore sullo stesso livello (fase 4);
- `lane_by` (un attributo, solo `activity`): la corsia dal valore dell'attributo (fase 4);
- `place` (solo `activity`): `{ along: attributo, length: attributo, unit: day | week | month, scale: numero }`, la posizione e la lunghezza lungo il flusso dai dati (fase 5);
- `timescale` (solo `activity`): `{ unit: day | week | month, header: true | false }`, il righello del tempo (fase 5).

Ogni attributo citato deve esistere in almeno un tipo di nodo.

---

## 8. Temi (`themes`)

Una mappa da nome del tema alla sua definizione. Il tema `default` è quello iniziale; senza temi, i nodi hanno lo stile normale delle forme nuove.

| Chiave | Valore |
|---|---|
| `extends` | un altro tema, di cui si eredita tutto (niente cicli) |
| `nodes` | `{ tipo di nodo: stile }`; lo stile di un tipo vale anche per i suoi discendenti, che aggiungono il loro |
| `edges` | `{ tipo di relazione: stile }` |
| `ports` | `{ tipo di nodo: { porta: top \| bottom \| left \| right } }` |

**Stile di un nodo:** `shape` (una sagoma di Segmento, `compartments` o `computed`), `radius`, `fill`, `stroke`, `width`, `pattern` (`solid`, `dash`, `dot`, `dashdot`, `longdash`, `fine`), `font` (`family`, `size`, `bold`, `italic`, `color`), `size` (`{ w, h }`), `compartments` (fase 3), `computed` (`{ preset | source, props }`, fase 3), `when`.

**Stile di una relazione:** `stroke`, `width`, `pattern`, `head`, `tail` (le punte di Segmento: `none`, `filledArrow`, `sharpArrow`, `openArrow`, `hollowArrow`, `filledDiamond`, `openDiamond`, `filledCircle`, `openCircle`, `bar`, `crowFoot`), `headScale`, `tailScale`, `lineType` (`straight`, `curved`, `orthogonal`, `bezier`), `font`, `when`.

**Colori:** `#rgb`, `#rrggbb`, oppure un ruolo dello stile del documento: `fill`, `stroke`, `text`, `series.N` (N ≥ 1).

**`when`:** una lista di `{ if: { attributo: valore | [valori] }, …stile }`, applicati nell'ordine sopra lo stile del tipo; gli attributi devono esistere nel tipo.

**Punte della notazione ER** (oltre a quelle di sempre): `one` (uno e uno solo), `zeroOrOne`, `oneOrMany`, `zeroOrMany`. Si scelgono anche a mano nell'inspector di ogni linea; in OmniGraffle diventano la punta più vicina (`Bar` o `CrowFoot`).

**`compartments`** (con `shape: compartments`, o da solo): una lista di scomparti dall'alto, ognuno
- un modello (`"{name}"`): una riga centrata, in grassetto se è il primo scomparto;
- `{ list: attributo, row: modello }`: una riga per ogni elemento della lista (un attributo `list` del tipo), con il modello scritto sui campi dell'elemento;
- `{ text: modello, center: true | false }`: le righe del testo.

Il nodo diventa una Computed shape con lo script interno `compartments`: la misura viene dalle righe, e si esporta e si converte come ogni Computed shape.

**`computed`** (con `shape: computed`, o da solo): `{ preset | source, props }`; il nodo è una Computed shape che riceve, oltre a `props`, gli attributi del nodo in `props.attrs`.

### 8.1 Come l'app usa il tema

- Il tema di uno Script si sceglie nel suo inspector (menu **Tema**, se il profilo ne ha più di uno; si salva in `layout.theme`). Senza scelta vale `default`, oppure il primo.
- Lo stile che ne risulta si scrive sugli oggetti come stile normale: esportazioni, `.graffle` e la 1.0 vedono un diagramma qualunque.
- L'app tiene in linea solo le chiavi che qualche tema del profilo imposta (un profilo senza temi non tocca lo stile delle parti). Una chiave cambiata a mano su una parte è dell'utente (`pown` nel file) finché non si sceglie **Stile del tema**, nell'inspector della parte o dello Script.
- Una parte senza tipo non ha stile dal tema. `size` vale solo quando il nodo nasce.

**Stile di una relazione, in più:** `join: true` (di solito in un `when`): nel gerarchico le relazioni di quel tipo verso lo stesso nodo si uniscono in un punto, mezzo livello prima, segnato con un pallino (i raffinamenti AND di un goal model).

### 8.2 Ruoli e porte nel layout (fase 4)

- **`role`** di una relazione (§5): `tree` fa i livelli e l'albero del gerarchico e del radiale (anche per «+ Figlio», «Comprimi», il trascinamento); `cross-link` no: va diritta da nodo a nodo dopo che i nodi sono a posto (nell'ortogonale e nelle corsie si instrada come le altre); `ignore` resta fuori dal layout, dove l'utente la mette.
- **Porte:** una relazione con `ports: { from, to }` attacca i suoi estremi al lato che il tema dà a quella porta (`themes.*.ports`). Nel gerarchico e nel radiale diventano i magneti dei lati (alto, destra, basso, sinistra), e un magnete cambiato a mano resta dell'utente come uno stile (§8.1); nell'ortogonale fissano il lato da cui la linea esce o entra.

### 8.3 Contenimento, disposizione dai dati e tempo (fase 5)

- **`container: true`** su un tipo di nodo (solo con `extends: orthogonal`): un nodo il cui centro cade dentro un nodo di quel tipo ne diventa figlio, il più piccolo se sono annidati. Il contenitore cresce attorno ai figli (20 pt ai lati, una riga per il nome in alto), sta dietro di loro e li porta con sé quando lo si sposta; un figlio portato fuori col centro torna al livello più alto. Le linee entrano ed escono dal suo bordo.
- **`per: container`** nelle regole `max_count`, `min_count` e `unique`: si contano a parte i nodi del livello più alto e quelli di ogni contenitore che ha figli.
- **`order_by`**: i nodi in ordine crescente dell'attributo (numeri come numeri, testi in ordine alfabetico, i nodi senza valore in fondo) diventano l'ordine dei fratelli.
- **`rank_by`** (gerarchico): i nodi con lo stesso valore stanno sul livello più basso tra i loro; ciò che sta sotto di loro scende di conseguenza.
- **`lane_by`** (corsie): la corsia è quella col nome uguale al valore, creata se manca. Un nodo trascinato in un'altra corsia prende come valore il nome della corsia.
- **`place`** (corsie): la posizione lungo il flusso è `along` (una data `aaaa-mm-gg`) e la lunghezza `length` (in `unit`), con `scale` punti per `unit`. Un nodo spostato a mano cambia `along`, uno allungato cambia `length`, arrotondati al giorno.
- **`timescale`** (corsie orizzontali): `header: true` disegna sopra le corsie un righello con una data a ogni `unit` (le settimane dal lunedì, i mesi dal primo), più rado se le date si toccherebbero.

### 8.4 Relazioni multipart (2026-12-11)

- Una relazione con `multipart: true` si disegna come una **connessione multipart**: un nodo centrale da cui partono i rami. Il ramo d'origine va al nodo `from` (senza punta), gli altri ai nodi `to`.
- Una linea tracciata tra due nodi, che prende da sola un tipo multipart, entra nella connessione di quel tipo che parte dallo stesso nodo; se non c'è, la connessione nasce a metà strada. Due connessioni dello stesso tipo dallo stesso nodo si uniscono. Così una decomposizione è sempre tutta AND o tutta OR.
- Il nodo centrale porta `ptype` e `pattrs` e mostra `label` (es. `"{kind}"` → `AND`). I rami prendono l'aspetto del tema di quel tipo; quello d'origine senza punte.
- Per le regole, ogni ramo che non è l'origine è una relazione dall'origine al suo nodo, con il tipo e gli attributi del nodo centrale.
- Un nodo centrale il cui tipo il profilo non ha più (o che non è multipart, o non vale tra i suoi nodi) perde il tipo e l'etichetta e resta una connessione multipart semplice.

---

## 9. Messaggi della validazione

Ogni messaggio ha la riga e la colonna del valore sbagliato (o della chiave, se il valore manca) ed è tradotto nella lingua dell'interfaccia. Gli errori più comuni:

- sintassi YAML (dalla libreria);
- chiave sconosciuta, valore del tipo sbagliato, chiave obbligatoria mancante;
- tipo di nodo, relazione, attributo, porta o tema inesistente, con il suggerimento del nome più simile («`Servise`: tipo di nodo inesistente. Forse `Service`?»);
- cicli di `extends`, nomi ripetuti, attributi che ridefiniscono quelli ereditati;
- vincolo che non vale per il soggetto della regola;
- modello di testo con una graffa non chiusa o un attributo inesistente.

---

## 10. Libreria e file `.ocprofile` (fase 6, 2026-12-11)

- **Profili inclusi:** l'architettura a servizi (il profilo di partenza) e i file di `docs/profili/` (statechart, ER, Gantt, goal model), copiati in `js/profile-builtin.js` da `node scripts/build-profiles.mjs` (`--check` dice se è aggiornato).
- **Profili dell'utente:** si salvano dallo Script («Salva nella libreria», solo profili validi con un `id`) o si importano; stanno nel browser o nell'app (per utente). Uno dell'utente con l'`id` di uno incluso ne prende il posto nell'elenco.
- **File `.ocprofile`:** il testo YAML del profilo, in UTF-8, così com'è. «Esporta…» lo salva con il nome `<id>.ocprofile`; «Importa…» lo controlla prima (un file non valido non cambia nulla).
- **Oggetto ▸ Metamodello** (dal 2026-12-12, prima negli stencil): la barra dei Comandi ha il menu dei metamodelli della libreria e «Metamodello vuoto» (un nodo e una relazione generici, con l'editor del profilo aperto), «Importa…» (un file nella libreria), «Togli dalla libreria» (solo i profili dell'utente) e «Apri gli stencil». Scelta e casella sono ricordate; il clic sul disegno inserisce il metamodello scelto con il suo diagramma iniziale (§2.1). Mentre si lavora su un metamodello, gli stencil mostrano i suoi tipi di nodo.
- **Inspector dello Script:** il menu *Profilo* dà allo Script un altro profilo della libreria (con conferma; i tipi che non ha si azzerano). Se la libreria ha una `version` più alta dello stesso `id`, l'inspector lo dice e «Aggiorna» dà il profilo nuovo allo Script (un passo di annullamento): non cambia altro da solo, i problemi nuovi compaiono nell'elenco.
- Lo Script tiene sempre la **sua copia** del profilo (§17 del formato): togliere un profilo dalla libreria non cambia gli Script che lo usano.

## 11. Esempio completo

L'architettura a servizi, primo profilo di prova (`ANALISI_PROFILO_DOMINIO.md` §4.1), è il profilo di partenza di un nuovo Script (`Profile.template()` in `js/profile.js`).
