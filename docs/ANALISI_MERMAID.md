# Analisi — Mermaid: importazione di più tipi, esportazione degli oggetti complessi

Stato: **fatto (fasi 1–4, 2026-12-16): importazione di nove tipi, esportazione di sette oggetti.**

## 1. Da dove si parte

- `js/importer.js` legge solo i flowchart (`graph` / `flowchart`), con un parser proprio (`parseMermaid`). Il risultato è un grafo (nodi, archi, sottografi) che diventa un oggetto complesso Gerarchico o Radiale, oppure forme semplici. Un altro tipo (`sequenceDiagram`, `classDiagram`…) è rifiutato con un messaggio.
- Non c'è nessuna esportazione Mermaid.

## 2. Decisioni (prese il 2026-12-16)

| Domanda | Scelta |
|---|---|
| Parser | **Propri**, come per i flowchart: piccoli, senza rete, danno direttamente il modello. Coprono la sintassi comune; quello che non capiscono finisce nel resoconto dell'importazione. Niente libreria Mermaid. |
| Timeline | **Rimandata**: non c'è un oggetto complesso che le corrisponda direttamente. Da riprendere in futuro (§6). |
| Corsie e organigramma | **Solo automatico**: un flowchart con sottografi diventa Attività con le corsie; un flowchart che è un albero (una radice, ogni nodo con un solo genitore, senza cicli) diventa Gerarchico; gli altri Ortogonale. |
| Esportazione | **Solo file**: il comando «Mermaid» nella barra dei Comandi scarica un `.mmd`, come «Excel» per il Gantt. |

Resta la scelta già presente nell'importazione: **oggetto complesso** oppure **forme semplici**.

## 3. Importazione: tipo Mermaid → oggetto

| Mermaid | Parola chiave | Diventa |
|---|---|---|
| Flowchart | `flowchart`, `graph` | Attività con corsie (con sottografi); Gerarchico (se è un albero: organigramma, vista ad albero); altrimenti Ortogonale |
| Sequenza | `sequenceDiagram` | Sequenza: partecipanti → linee di vita; messaggi `->>` sincroni, `-)` asincroni, `-->>` di ritorno; `create`/`destroy` → creazione e distruzione; `activate`/`+`/`-` → attivazioni |
| Classi | `classDiagram` | Classi UML: attributi, operazioni, visibilità, stereotipi (`<<interface>>`); relazioni `<|--` generalizzazione, `*--` composizione, `o--` aggregazione, `-->` associazione, `..>` dipendenza, `..|>` realizzazione; molteplicità ed etichette |
| Stato | `stateDiagram`, `stateDiagram-v2` | Script con il profilo Statechart: stati, `[*]` iniziale e finale, transizioni con etichetta; stati composti, scelte e note dove il profilo li ha (gli altri nel resoconto) |
| Entità-Relazione | `erDiagram` | Script con il profilo ER: entità con attributi (tipo, PK/FK), relazioni con cardinalità `\|o`, `\|\|`, `}o`, `}\|` |
| Gantt | `gantt` | Gantt: `section` → riepiloghi, attività → task, `milestone` → traguardi, `after` → dipendenze FS; date e durate (`3d`, `2w`) convertite nell'unità del Gantt, `dateFormat` letto; `done`/`active` → avanzamento 100/50 |
| Mappa mentale | `mindmap` | Radiale: la radice al centro, i figli dal rientro; le forme dei nodi (`[ ]`, `( )`, `(( ))`) dove ci sono |
| Torta | `pie` | Forma Computed «Torta» con i valori e le etichette; `title` → titolo |
| Grafico XY | `xychart-beta` | Forma Computed «Barre» (serie `bar`) o «Linee» (serie `line`; con entrambe, barre), con asse x, asse y e titolo |
| Timeline | `timeline` | Rimandata (§6): nel frattempo un messaggio dice che non è ancora supportata |

Note:
- «Vista ad albero», «Organigramma» e «Corsie» non sono tipi Mermaid: si scrivono come flowchart, e il riconoscimento automatico di §2 li porta all'oggetto giusto.
- Le forme semplici restano possibili per i flowchart (come oggi). Per gli altri tipi l'oggetto complesso è l'unico risultato sensato (una sequenza o un Gantt come forme sciolte perderebbero il loro comportamento); si può sempre usare dopo «Converti in disegno».
- Il riconoscimento del tipo avviene dalla prima riga utile (dopo un eventuale frontmatter `---` e i commenti `%%`), come oggi per i flowchart.

## 4. Esportazione: oggetto → Mermaid

Comando «Mermaid» nella barra dei Comandi dell'oggetto complesso; scarica `nome.mmd`.

| Oggetto | Mermaid |
|---|---|
| Gerarchico | `flowchart TD` (Mermaid non ha una «vista ad albero»: il flowchart dall'alto in basso è la forma usuale) |
| Radiale | `mindmap` (rientri dalla radice) |
| Classi UML | `classDiagram` |
| Attività | `flowchart` con un `subgraph` per corsia; forme Mermaid per azione, decisione, inizio e fine |
| Sequenza | `sequenceDiagram` (tipi di messaggio, attivazioni, creazione e distruzione) |
| Statechart (profilo) | `stateDiagram-v2` |
| Entità-Relazione (profilo) | `erDiagram` |

Esportare e reimportare dà lo stesso modello (non le stesse posizioni: il layout lo rifà l'app). Un test per ogni oggetto lo controlla.

## 5. Fasi

1. **Base e flowchart:** riconoscimento del tipo, resoconto; flowchart automatico verso Attività (corsie), Gerarchico (albero), Ortogonale; sequenza.
2. **Classi, stati, ER.**
3. **Gantt, mappa mentale, torta, grafico XY.**
4. **Esportazione** dei sette oggetti e comando «Mermaid»; test di andata e ritorno.

Ogni fase con i suoi test GUI, la suite completa, PIANO e REPORT.

## 6. Fase 1 — cosa c'è (2026-12-16)

- `js/mermaid.js` (nuovo): riconoscimento del tipo, parser dei diagrammi di flusso (spostato da `js/importer.js`, ora con i sottografi) e di sequenza, costruzione degli oggetti. `js/importer.js` gli presta i suoi aiuti (`Importer._h`).
- **Pannello:** per un testo di sequenza non ci sono opzioni; per un diagramma di flusso restano Risultato (oggetto complesso o forme indipendenti) e Direzione; il layout si sceglie solo per le forme indipendenti. La riga sotto il nome dice cosa diventa («diventa Attività», …).
- **Diagramma di flusso → oggetto:**
  - con sottografi: Attività, una corsia per sottografo (nell'ordine del testo, con il suo titolo) e una in più per i nodi fuori; i nodi prima disposti dal layout a livelli, poi messi nella loro corsia alla stessa altezza; quelli allo stesso livello della stessa corsia affiancati; TB/BT corsie verticali, LR/RL orizzontali; sottografi annidati → corsia del più esterno; frecce verso un sottografo tolte (avviso);
  - albero: Gerarchico (come prima);
  - altrimenti: Ortogonale, con i nodi disposti una volta dal layout a livelli.
- **Sequenza:** `participant` / `actor` (con `as`), `create participant`, `destroy`, `activate` / `deactivate`, `+` / `-` sul messaggio, `autonumber` (numero davanti al testo), `title`. Frecce: `->>` sincrono, `-)` asincrono, `-->>` e `--)` ritorno; `->`, `-->`, `-x`, `--x`, `<<->>` diventano sincroni o di ritorno (avviso). Ogni messaggio termina su un'attivazione: quella aperta, altrimenti una implicita che copre i messaggi del partecipante dall'ultima attivazione esplicita. Automessaggio: un'attivazione breve annidata. Note e frammenti (`loop`, `alt`, …): i messaggi dentro restano, il resto nel resoconto.
- Test 44.1–44.5 (`BN-mermaid-fase1`); 8.1.1, 8.5.1 e 8.5.2 aggiornati.

## 7. Fase 2 — cosa c'è (2026-12-16)

- **Classi → Classi UML:** `class X { … }` (anche su una riga, membri separati da `;`), `X : membro`, `class X["Etichetta"]`, generici `~T~` → `<T>`, stereotipi `<<interface>>` / `<<abstract>>` / `<<enumeration>>` (diventano il tipo di classe; gli altri restano stereotipo). Membri: `+String owner` → `+owner : String`, `+deposit(amount) bool` → `+deposit(amount) : bool`; `$` e `*` tolti (avviso). Relazioni `<|--`, `..|>`, `*--`, `o--`, `-->`, `..>`, `--`, `..` in entrambi i versi; molteplicità `"1"` / `"*"` sulle estremità; etichetta dopo `:`. Le classi sono disposte una volta (superclasse e tutto sopra), poi restano dove sono. Namespace, note, stili: nel resoconto.
- **Stato → Statechart** (Script del profilo della libreria): stati, `state "Nome" as S`, `S : descrizione` (diventa il nome), stati composti `state X { … }` con i loro iniziali e finali (`[*]`), transizioni `evento [guardia] / azione`. Ogni composto contiene i suoi sottostati (disposti dentro, dal basso verso l'alto). Fork, join, scelte → stati normali; regioni concorrenti unite; note e stili nel resoconto.
- **Entità-relazione → Entità-relazione** (Script del profilo della libreria): entità con attributi `tipo nome PK`, relazioni con le cardinalità (`||`, `|o`, `}o`, `}|` e speculari) e il verbo. FK, UK, commenti e relazioni non identificanti (`..`) nel resoconto.
- Gli Script si costruiscono con i meccanismi dell'app in un documento di prova (`App.inScratch`): il documento vero, la sua cronologia e la vista non cambiano finché non si importa.
- Test 45.1–45.4 (`BO-mermaid-fase2`).

## 8. Fase 3 — cosa c'è (2026-12-16)

- **Gantt → Gantt:** `title`, `dateFormat` (YYYY, YY, MM, M, DD, D, HH, mm, ss), `section` → riepiloghi (le attività prima della prima sezione restano fuori), attività con `done` (100%), `active` (50%), `milestone`, id, inizio (data o `after a b`), fine (data, durata `3d` / `2w` / `5h` / `1M` / `1y`, `until x`), oppure solo la durata (dopo la precedente). `after` → dipendenze FS. L'unità segue la durata del progetto: giorni fino a 120, settimane fino a 730, poi mesi; la data d'avvio è la prima data (per i mesi, il primo del mese). `crit`, `excludes`, `includes` nel resoconto.
- **Mappa mentale → Radiale:** i figli dal rientro; forme `((cerchio))`, `(arrotondato)`, `[rettangolo]`, `{{esagono}}`, `)nuvola(`, `))esplosione((` (stella); `::icon` e `:::classe` nel resoconto; più radici → figlie della prima.
- **Torta → Computed «Torta»:** le fette come dati della forma, il titolo come testo sopra.
- **Grafico XY → Computed «Barre»** (o «Linee» se ha solo linee): `x-axis [ … ]` come etichette, una colonna per serie, `horizontal` → barre orizzontali; titoli e intervalli degli assi nel resoconto; barre e linee insieme → tutte barre.
- Test 46.1–46.4 (`BP-mermaid-fase3`).

## 9. Fase 4 — cosa c'è (2026-12-16)

- **«Mermaid»** nella riga delle operazioni della barra dei Comandi, per i sette oggetti (Gerarchico, Radiale, Classi UML, Attività, Sequenza, Statechart, Entità-relazione): scarica `<nome dell'oggetto>.mmd`. Codice in `js/mermaid-export.js` (`MermaidIO.exportKind`, `MermaidIO.write`); comando `layout.mermaid`.
- Il testo comincia con il titolo (frontmatter `title:`) e usa id brevi (`n1`, `P1`, `C1`, `S1`, `E1`) quando il nome non è un identificatore Mermaid; il nome resta come etichetta (`["…"]`, `as …`, `state "…" as`).
- **Gerarchico, Attività:** `flowchart` con le forme tradotte nelle parentesi Mermaid; le corsie (anche vuote) come `subgraph`.
- **Radiale:** `mindmap` dalla radice, i figli nell'ordine del layout.
- **Classi:** membri riscritti alla Mermaid (`+owner : String` → `+String owner`, `+f() : T` → `+f() T`), tipi di classe e stereotipi come `<<…>>`, relazioni scritte dal tutto / dal padre con le molteplicità.
- **Sequenza:** attivazioni esplicite (`activate`/`deactivate`), `create participant` subito prima del messaggio di creazione, `destroy` prima di quello di distruzione e niente dopo.
- **Statechart:** stati composti come blocchi, transizioni da `[*]` e verso `[*]` dentro il loro blocco, etichette `evento [guardia] / azione`. Entry ed exit non hanno un equivalente Mermaid.
- **Entità-relazione:** attributi con `PK`, cardinalità e verbo.
- Il lettore ora non sposta un messaggio su un'attivazione nuova quando arrivava su una già aperta (serviva all'andata e ritorno).
- **«Importa»** nella barra in alto, accanto a «Esporta»: apre la stessa importazione di Comandi ▸ File ▸ Importa….
- Test 47.1–47.9 (`BQ-mermaid-fase4`): per ogni oggetto, importato → esportato → reimportato, il modello torna identico.

## 10. Per il futuro

- **Timeline:** periodi con eventi. Possibili strade discusse: Gantt con riepiloghi e traguardi, gerarchia orizzontale, sequenza. Da decidere quando servirà.
- Esportazione Mermaid del Gantt (`gantt`) e delle forme Computed (torta, grafico XY): non richiesta ora, facile dopo la fase 4.
