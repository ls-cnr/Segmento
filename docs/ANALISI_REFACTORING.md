# Analisi per il refactoring di Segmento

Data: 2026-12-11. Stato: **analisi chiusa, decisioni prese (§9), piano completo (§10)**. Nessuna modifica al codice finora.

L'app è cresciuta per fasi successive: disegno libero, layout automatici, UML, Computed shape, profili di dominio, connessioni multipart, sagome personali. Ogni fase ha funzionato e ha i suoi test (812 casi per browser, nessun DIFETTO), ma ha aggiunto codice *accanto* a quello che c'era invece di *dentro* un'architettura comune. Questo documento fotografa lo stato, indica dove si vede la crescita a toppe e propone una riorganizzazione a passi, ciascuno rilasciabile.

I diagrammi sono in Mermaid: si leggono su GitHub e si possono importare in Segmento (File ▸ Importa ▸ Mermaid).

---

## 1. Il codice oggi, in numeri

| Modulo | Righe | KB | Cosa contiene |
|---|---:|---:|---|
| `js/app.js` | 3 981 | 252 | oggetto `App`: 234 metodi. Documento, selezione, annulla, **tutta l'interazione col mouse e la tastiera**, collante con i layout, regole UML, Script, multipart, sagome |
| `js/ui.js` | 2 310 | 177 | prima interfaccia: menu (117 voci in `MENUS`), costruzione dell'inspector (25 sezioni), barra laterale, finestre |
| `js/modern.js` | 664 | 101 | seconda interfaccia (quella che vedi): barra degli strumenti, pannelli, barra del layout, inspector per tipo. Righe molto dense (68 oltre i 300 caratteri) |
| `js/stylekit.js` | 627 | 53 | pannello Stili; **ritocca l'inspector dopo che è stato costruito** (aggiunge campioni, note) |
| `js/computed.js` / `computed-ui.js` | 1 611 / 397 | 92 / — | motore Lua, preset, conversione; campi delle proprietà e tabella dati |
| `js/profile.js` / `profile-ui.js` | 1 117 / 296 | 69 / — | linguaggio dei profili, regole, temi; inspector dei tipi |
| `js/layout.js` | 1 024 | 74 | motori di layout (gerarchico, radiale, ortogonale, corsie, grafo) |
| `js/render.js` | 939 | 74 | disegno SVG di forme, linee, overlay |
| `js/model.js` | 866 | 51 | sagome, geometria, gruppi, storia |
| import/export (`importer`, `export`, `graffle`, `ogclone`) | ~4 300 | ~280 | formati |

Le parti *a valle* (modello JSON, motori di layout, Lua, profili, formati di file) sono pulite e separate. I problemi stanno *a monte*: interazione e interfaccia.

---

## 2. Le primitive grafiche

Nel modello esistono **due sole primitive**: `shape` e `line`. Tutto il resto sono varianti indicate da campi o composizioni.

| Primitiva | Variante | Come si riconosce nel modello | Note |
|---|---|---|---|
| **Forma** | sagoma inclusa (19: Rettangolo, Cerchio, Rombo, Stella, Cilindro, Nuvola…) | `shape: 'Rectangle'` … | |
| | tracciato libero (Penna, Editor punti, Unione/Sottrai) | `shape: 'Custom'` / `'Compound'` + `points` | `Compound` = più contorni, con i fori |
| | sagoma personale riferita | `sagoma: id` | contorno non modificabile |
| | **testo** | `isText: true` | è una forma senza riempimento né tratto |
| | **immagine** | `image: {…}` su una forma | proprietà, non primitiva |
| | **Computed shape** | `shape: 'Computed'` + `computed` | il disegno viene da uno script Lua |
| **Linea** | dritta, ortogonale, curva, Bézier | `lineType` | estremi liberi o agganciati (`from`/`to`, magneti, porte) |
| | **nodo centrale di una multipart** | forma piccola con `hub` + linee che vi arrivano | il centro è una *forma*, i rami sono *linee* |

Osservazione: testo, immagine e Computed shape sono «forme con un campo in più». È una scelta buona (pochi tipi, tutto si sposta/allinea/esporta allo stesso modo), ma oggi il «campo in più» viene controllato in molti punti sparsi (§4.3).

## 3. Le composizioni

```mermaid
flowchart TD
  Doc[Documento] --> Area[Area / foglio]
  Area --> Liv[Livello]
  Liv --> Obj[Oggetti: forme e linee]
  Liv --> G[Gruppo]
  G --> Obj
  G --> G2[Gruppo annidato]
  G -.-> GS["Gruppo-riferimento<br/>(sagoma a più parti)"]
  G -.-> OC["Oggetto complesso<br/>(gruppo con layout)"]
  OC --> L1[Gerarchico / Radiale]
  OC --> L2[Ortogonale / Grafo]
  OC --> L3["Corsie: Attività, Sequenza"]
  OC --> L4[Classi UML]
  OC -.-> SC["Script<br/>(layout ereditato + profilo)"]
  Obj -.-> MP["Connessione multipart<br/>(centro + rami)"]
  Obj -.-> CS["Computed shape<br/>(disegno da Lua)"]
```

| Composizione | Cos'è nel modello | Chi decide la disposizione | Si entra nelle parti? |
|---|---|---|---|
| **Gruppo** | voce in `canvas.groups`, oggetti con `group` | l'utente | sì, doppio clic |
| **Gruppo-riferimento** | gruppo con `sagoma` | la sagoma | no |
| **Oggetto complesso** | gruppo con `layout` | il motore di layout | sì, «Modifica parti» |
| **Script** | oggetto complesso con `layout.profile` | layout ereditato + regole del profilo | sì; tipi e attributi dal profilo |
| **Classi UML** | oggetto complesso di tipo `uml` | layout + regole UML scritte nel codice | sì |
| **Connessione multipart** | un centro (`hub`) + N linee | l'utente | è già fatta di parti |
| **Computed shape** | una forma | lo script | no; si converte in disegno |

Le composizioni sono coerenti tra loro (tutte gruppi o forme con un campo in più). Quello che manca è un **punto unico** che dica, per ognuna, quali proprietà ha, quali comandi, come si comporta al trascinamento e all'esportazione.

---

## 4. Problemi nel codice

### 4.1 Due interfacce sovrapposte
`ui.js` costruisce la prima interfaccia (inspector a schede, barra laterale, barra degli strumenti). `modern.js` è arrivata dopo e la **intercetta**: in `ui.js` ci sono punti come `if (ModernUI.ready && !ModernUI.legacy) return ModernUI.inspect(t)`. Le sezioni dell'inspector vengono costruite da `ui.js` e poi **spostate** da `modern.js` nel nuovo inspector (`paneMap`); `stylekit.js` le **ritocca** ancora dopo (campioni della palette, note). Funziona, ma ogni modifica all'inspector va fatta tenendo a mente tre file e un ordine di esecuzione. `callLegacy` esiste per far girare il vecchio percorso quando serve.

### 4.2 `app.js` fa troppe cose
234 metodi nello stesso oggetto: modello, selezione, annulla, gestione del puntatore (un unico `switch` su ~25 tipi di trascinamento: `move`, `resize`, `layout-reparent`, `newline`, `point`, `bz`, `hub`…), tastiera, e le **regole di dominio** (UML, Script, multipart, sagome). 58 metodi hanno nel nome UML, Script, profilo, Computed, layout o corsie.

### 4.3 Il tipo di un oggetto si controlla dappertutto
Ogni tipo nuovo ha aggiunto controlli nei file esistenti invece di dichiararsi una volta:

| Controllo | Occorrenze | File |
|---|---:|---:|
| `.ptype` (nodi e relazioni di uno Script) | 166 | 5 |
| `.sagoma` (sagome personali) | 62 | 8 |
| UML (`uml`, `umlKind`…) | 58 | 5 |
| `isHub(` (multipart) | 23 | 3 |
| `o.isText` | 21 | 9 |
| `o.image` | 20 | 6 |
| `shape === 'Computed'` | 12 | 7 |

Conseguenza pratica: per aggiungere un tipo bisogna ricordare tutti i punti (selezione, inspector, trascinamento, esportazione, conversione, blocchi…). Gli errori che abbiamo corretto negli ultimi mesi (es. sagome a più parti che si potevano modificare dentro, Computed shape che si aprivano in modifica testo) nascono quasi tutti da un punto dimenticato.

### 4.4 Cosa funziona bene e va tenuto
- **Modello JSON semplice** e **annulla a istantanee** (`checkpoint` salva tutto il documento): robusto, mai un annulla incoerente. Il costo cresce con il documento ma oggi non è un problema.
- **Registro dei comandi del menu** (`MENUS` in `ui.js`, 117 voci con etichetta, scorciatoia, `enabled`, `action`): è già il nucleo giusto per i comandi (§6).
- **Tabella dell'inspector per tipo** (`INSPECTOR_LAYOUT` in `modern.js`): dichiarativa, un'ottima base (§5).
- Motori di layout, Lua, profili, formati: separati e testati.

---

## 5. L'inspector

### 5.1 I blocchi ripetuti (es. il colore) sono scritti una volta?
**In parte.** In `ui.js` esistono funzioni comuni (`row`, `pane`, `well` per il pozzetto del colore, `swatches` per i campioni, `range`, `num`, `dial`, `popup`), quindi riempimento, tratto, testo e ombra usano lo stesso pozzetto. Però:

- riempimento, secondo colore e tratto **ricopiano a mano** il codice dei campioni (`SWATCHES.map(…)`) invece di chiamare `swatches()`;
- le **proprietà delle Computed shape** hanno un loro campo colore (`<input type="color">` + testo), diverso dal pozzetto;
- il **pannello Stili** ha un terzo selettore di colore (quadrato, tinta, codice);
- i campioni mostrati accanto ai pozzetti vengono **sostituiti dopo** da `stylekit.js` con i colori dello stile.

Lo stesso vale per numeri con unità, menu, caselle: c'è una versione in `ui.js` e una in `computed-ui.js` (`propsForm`). Nota positiva: gli **attributi dei profili riusano** `ComputedUI.propsForm` e `dataTable`, quindi lì la ripetizione è già stata evitata.

### 5.2 Regge i tipi nuovi?
L'idea di base (sezioni richiudibili, elenco per tipo) regge. Quello che non regge è **come si aggiungono le sezioni nuove**: Computed shape, Tipo e attributi, Multipart, Script sono sezioni costruite a mano, ciascuna con il suo codice di disegno, aggiornamento e annulla. Ogni nuova fonte di proprietà ripete lo stesso lavoro.

### 5.3 Proposta: inspector guidato da uno schema
Un solo **catalogo di campi tipizzati**, usato da tutte le sezioni:

| Tipo di campo | Oggi esiste in | Dopo |
|---|---|---|
| colore (pozzetto + campioni dello stile + selettore) | 3 versioni | 1 |
| numero con unità / cursore / angolo | `ui.js` + `computed-ui.js` | 1 |
| menu, casella, testo, data | `ui.js` + `computed-ui.js` | 1 |
| tabella (righe, incolla da foglio) | `computed-ui.js` (già riusata dai profili) | 1 |

Ogni sezione diventa una **descrizione**: titolo, quando compare, elenco di campi (con chiave nel modello, tipo, limiti, valore misto per più oggetti). Le sezioni «speciali» di oggi diventano descrizioni generate:

- **Computed shape**: lo script dichiara `shape.props` → si generano campi (lo fa già, ma con il suo codice);
- **Script**: il profilo dichiara gli attributi → si generano campi;
- **sezioni base** (Riempimento, Tratto, Testo…): descrizioni scritte una volta.

Il pannello Stili non ritocca più l'inspector: il campo colore **chiede** allo stile i suoi campioni.

```mermaid
flowchart LR
  K["Tipo dell'oggetto<br/>(registro, §7)"] --> S["Sezioni<br/>(descrizioni)"]
  P[Profilo: attributi] --> S
  C[Script Lua: shape.props] --> S
  S --> F["Catalogo campi<br/>colore · numero · menu · tabella…"]
  ST[Stile del documento] -. campioni, font .-> F
  F --> I[Inspector]
```

---

## 6. L'interfaccia: un ruolo per ogni zona

### 6.1 Dove stanno oggi i comandi dell'oggetto selezionato

| Comando | Oggi |
|---|---|
| Editor punti, Primo piano, Sfondo, Oggetti simili, Oggetti connessi | **barra Strumenti a sinistra** (compaiono e spariscono con la selezione) |
| + Nodo, + Figlio, + Fratello, Collassa, corsie, Allinea, direzione | **barra in alto** (solo per gli oggetti complessi) |
| Raggruppa, Separa, Unione/Intersezione/Sottrai, Contorno, Converti in disegno, Modifica script…, Modifica profilo…, Aggiorna profilo, Stile del tema, Rendi copia, Inverti relazione UML, + Ramo, Stacca… | **inspector** (pulsanti dentro le sezioni) |
| Tutti (117) | menu nativo dell'app desktop e pannello Comandi |
| Riempimento, Tratto, Testo, Link, Primo piano, Altro | barra contestuale vicino all'oggetto: **esiste nel codice ma è spenta** (`contextBar: false`) |

Il risultato è quello che descrivi: per lo stesso oggetto i comandi sono in tre posti, e la barra di sinistra cambia sotto le mani.

### 6.2 Proposta di ruoli

```mermaid
flowchart TB
  subgraph Alto
    FT["Toolbar File<br/>documento: apri, salva, esporta,<br/>annulla/ripeti, impostazioni"]
    CB["Barra dei Comandi (contestuale)<br/>TUTTI i comandi della selezione"]
  end
  subgraph Sinistra
    TS["Strumenti — statica<br/>Seleziona · Forma · Linea · Testo · Penna ·<br/>Oggetto · Computed<br/>+ apertura pannelli"]
  end
  subgraph Destra
    IN["Inspector<br/>solo PROPRIETÀ (valori)"]
  end
  subgraph Basso
    VB["Barra di Visualizzazione<br/>zoom, area, righelli, guide, griglia"]
  end
  PN["Pannelli a richiesta<br/>Livelli · Stencil · Stili · Comandi (cerca) ·<br/>Import/Export · Impostazioni"]
```

| Zona | Ruolo | Cosa si sposta |
|---|---|---|
| **Toolbar File** | il documento | invariata |
| **Strumenti** (sinistra) | *creare* — non dipende dalla selezione | escono Editor punti, Primo piano/Sfondo, Simili/Connessi (→ barra dei Comandi), Linee guida (→ Visualizzazione) |
| **Barra dei Comandi** (in alto) | *agire sulla selezione*: compare per ogni selezione, non solo per gli oggetti complessi | entrano i comandi oggi nella barra di sinistra e i pulsanti d'azione dell'inspector; restano quelli dei layout |
| **Inspector** (destra) | *proprietà*: solo campi con un valore | escono i pulsanti d'azione; restano solo i piccoli pulsanti legati a un campo (scambia colori, ripristina al tema) |
| **Visualizzazione** (in basso) | *come vedo*, non cosa cambia | entrano le Linee guida |
| **Pannello Comandi** | elenco completo e ricerca | invariato; tutte le voci vengono dallo stesso registro |

La barra dei Comandi si compone da sola dal **registro dei comandi** (§7): ogni comando dichiara a quali selezioni si applica; la barra mostra i più usati in vista e il resto in «Altro ▾». Così menu nativo, barra, pannello Comandi e scorciatoie restano sempre allineati.

Esempi di contenuto della barra:

| Selezione | Comandi in vista | In «Altro ▾» |
|---|---|---|
| una forma | Editor punti · Primo piano · Sfondo · Raggruppa · Seleziona simili | Contorno, Seleziona connessi, Salva come sagoma… |
| più forme | Raggruppa · Allinea ▾ · Distribuisci ▾ · Unione ▾ | Primo piano, Sfondo… |
| oggetto complesso | Modifica parti · + Nodo · + Figlio · + Fratello · Collassa | Converti in disegno, Direzione, Allinea |
| Computed shape | Modifica script… · Converti in disegno | Primo piano, Sfondo… |
| Script | Modifica profilo… · + Nodo · + Figlio · Stile del tema | Aggiorna profilo, Salva in libreria… |
| centro multipart | + Ramo · AND/OR (se goal model) | Stacca… |
| riferimento a sagoma | Rendi copia | Primo piano… |

---

## 7. Proposta per il codice

### 7.1 Registro dei tipi
Ogni tipo (forma, testo, linea, centro multipart, Computed shape, riferimento a sagoma, gruppo, oggetto complesso per layout, nodo di Script…) si **dichiara una volta** in un modulo suo:

```js
Kinds.define('computed', {
  match: o => o.shape === 'Computed',
  inspector: ['computed', 'geometry', 'fill', 'stroke', 'font', …],   // sezioni (§5.3)
  commands: ['computed.edit', 'computed.convert', 'arrange.front', …], // barra dei Comandi (§6)
  editable: { text: false, points: false },                          // cosa NON si apre
  onDropOnto: null,                                                  // §8.3
  export: { graffle: 'expandComputed' },
});
```

I controlli sparsi (§4.3) diventano domande al registro: `Kinds.of(o).editable.points`, `Kinds.of(o).commands`… Un tipo nuovo = un modulo nuovo, senza toccare `app.js`.

### 7.2 Registro dei comandi
Si estende `MENUS`, che esiste già: ogni comando ha id, etichetta, icona, scorciatoia, `applies(selezione)`, `enabled`, `run`. Lo usano: menu nativo, barra dei Comandi, pannello Comandi, scorciatoie, menu contestuale. I pulsanti d'azione dell'inspector spariscono come codice a sé.

### 7.3 Interazione: un gestore per tipo di trascinamento
Il grande `switch` di `app.js` diventa una tabella di gestori (`move`, `resize`, `rotate`, `newline`, `point`, `layout-reparent`, `hub-branch`…), ciascuno con `start / move / end` in un file `js/interact/…`. I tasti modificatori si leggono in **un punto solo** e diventano intenzioni (`constrain`, `alternate`, `free`, §8), così la loro regola è la stessa per tutti i gestori.

### 7.4 Una sola interfaccia
Si toglie il percorso `ui.js` «legacy»: le sezioni dell'inspector si costruiscono direttamente nel nuovo inspector dalle descrizioni (§5.3); `stylekit.js` fornisce campioni e font invece di ritoccare il DOM. `ui.js` si riduce a menu, finestre e scorciatoie.

### 7.5 Struttura risultante

```mermaid
flowchart TB
  subgraph Nucleo
    M[model.js<br/>documento, geometria, storia]
    K[kinds/*<br/>registro dei tipi]
    CMD[commands/*<br/>registro dei comandi]
  end
  subgraph Interazione
    IX[interact/*<br/>gestori di trascinamento + modificatori]
  end
  subgraph Interfaccia
    RAIL[Strumenti]
    BAR[Barra dei Comandi]
    INS["Inspector<br/>sezioni + catalogo campi"]
    PAN[Pannelli]
  end
  subgraph Domini
    LAY[layout.js]
    CMP[computed.js]
    PRO[profile.js]
    UML[uml]
    HUB[multipart]
    SAG[sagome]
  end
  IX --> K
  BAR --> CMD
  INS --> K
  CMD --> M
  IX --> M
  LAY & CMP & PRO & UML & HUB & SAG -- si registrano --> K
  LAY & CMP & PRO & UML & HUB & SAG -- si registrano --> CMD
```

---

## 8. Azioni sul disegno e tasti modificatori

### 8.1 Come sono oggi

| Azione | ⇧ Shift | ⌥ Option | ⇧⌥ | ⌘ |
|---|---|---|---|---|
| **Creare una forma** (trascinare) | quadrata / proporzioni | dal centro | — | senza aggancio |
| **Spostare** | lungo un asse; con linee spezzate attaccate: segmento ortogonale | **duplica** | **copia su griglia** | senza aggancio né guide |
| **Ridimensionare** | mantiene le proporzioni | dal centro | — | senza aggancio |
| **Ruotare** | a scatti di 15° | — | — | — |
| **Disegnare una linea** (estremo) | 0°/45°/90° dal punto precedente, estremo libero | **sul contorno più vicino, senza magnete** | dritta + sul contorno incrociato | senza aggancio |
| **Spostare un estremo/punto di linea** | come sopra | come sopra; su un punto Bézier: **spezza la tangente** | come sopra | senza aggancio |
| **Centro multipart** | — | **nuovo ramo** | — | — |
| **Clic su un vertice** (Editor punti) | — | **angolo ↔ curva** | — | ⌘-clic: maniglie |
| **Trascinare un nodo su un nodo** (layout) | — | **fratello** invece di figlio | — | — |
| **Angolo della cornice** del layout | — | ridimensiona anche i nodi | — | — |
| **Rettangolo di selezione / clic** | aggiunge alla selezione | — | — | aggiunge / toglie |
| **Frecce** | passo 10 | (nel testo: crenatura) | — | — |
| **Strumento zoom** | — | rimpicciolisce | — | — |

Cosa emerge:
- **⇧ è già coerente**: significa sempre *vincola* (assi, 45°, proporzioni, 15°, segmento ortogonale). Coincide con quello che chiedi.
- **⌥ ha tre significati**: *duplica* (spostare), *dal centro* (creare/ridimensionare), *ignora il magnete* (linee), più *alternativa* (fratello, nuovo ramo, angolo↔curva).
- **«Ignora le regole» oggi è soprattutto ⌘**: ⌘ toglie aggancio a griglia e guide intelligenti ovunque; ⌥ toglie solo il magnete delle linee.

### 8.2 Proposta di grammatica dei modificatori
C'è una tensione tra la tua idea (⌥ = ignora le regole) e le convenzioni del Mac che Segmento segue, come OmniGraffle, Keynote, Figma: **⌥-trascina = duplica** e **⌥ = dal centro** sono riflessi radicati negli utenti Mac. Propongo di tenere quelle e dare a ogni tasto un'idea sola:

| Tasto | Significato unico | Esempi |
|---|---|---|
| **⇧** | **vincola** | assi, 0/45/90°, proporzioni, 15°, segmento ortogonale — invariato |
| **⌥** | **variante dell'azione** | sposta → duplica; crea/ridimensiona → dal centro; su un nodo → fratello invece di figlio; centro multipart → nuovo ramo; vertice → angolo↔curva |
| **⌘** | **ignora le regole** | niente aggancio, niente guide, **niente magneti** (spostato qui da ⌥), niente «diventa figlio» al rilascio |
| **⇧⌥** | **azione speciale** | copia su griglia; linea dritta fino al contorno incrociato |

L'unico cambiamento di abitudine: per **lasciare un estremo di linea libero sul contorno** si userebbe ⌘ invece di ⌥.

**Deciso:** grammatica adottata. Per aiutare l'utente, la barra dei Comandi ha una **seconda riga di suggerimenti** che dice, per lo strumento o la selezione di ora, cosa fanno ⇧, ⌥, ⌘ e ⇧⌥ (es. con una forma selezionata: «⇧ trascina lungo un asse · ⌥ duplica · ⇧⌥ copia su griglia · ⌘ senza aggancio»). Prende il posto dei suggerimenti che oggi stanno in fondo all'inspector (`ins.shapeKeys`) e nella barra di stato. Mentre si trascina, il tasto premuto si evidenzia nella riga. Il resto resta com'è oggi, ma con una regola che si può scrivere in una riga e insegnare nel manuale.

L'alternativa fedele alla tua proposta (⌥ = ignora le regole) richiede di spostare il duplica su un altro tasto (⌘⌥?) e il «dal centro» su ⇧⌥, rompendo le convenzioni del Mac e l'abitudine di chi viene da OmniGraffle. Non la consiglio, ma è una scelta tua (§9, R4).

### 8.3 Trascinare una forma su un'altra
Oggi «lasciare sopra» ha un effetto solo nei layout: diventa figlio (⌥ fratello) nel gerarchico; entra nel contenitore nello statechart; da pochi giorni una forma libera su un nodo entra nella gerarchia. Nel disegno libero, lasciare una forma su un'altra non fa nulla (si sovrappone).

Estenderlo al disegno libero è possibile, ma la sovrapposizione è normale nel disegno libero (etichette su forme, icone su sfondi), quindi un effetto automatico darebbe fastidio. Tre opzioni:

| Opzione | Cosa succede nel disegno libero | Pro | Contro |
|---|---|---|---|
| **A. Sosta** (consigliata) | tieni ferma la forma sopra un'altra per ~0,6 s: compare «collega» (⌥ «metti dentro»); rilasci e si crea la linea dalla forma sotto a quella trascinata, che torna accanto | nessuna sorpresa per chi sovrappone; stesso gesto dei layout | un ritardo da imparare |
| **B. Con un tasto** | solo con un tasto premuto (es. ⌃) il rilascio collega | esplicito | un altro tasto da ricordare; ⌘ e ⌥ sono già usati |
| **C. Niente** | resta solo nei layout | nessun rischio | il gesto non è uguale ovunque |

«Metti dentro» (contenimento nel disegno libero) significherebbe creare un gruppo in cui la forma sotto fa da contenitore: si sposta con il contenuto. È la stessa idea degli stati composti dello statechart.

**Deciso: C, niente.** Il «lascia sopra» resta solo nei layout (figlio/fratello, contenitori dello statechart, forma libera su un nodo della gerarchia).

---

## 9. Piano proposto e decisioni

Il refactoring si fa **a passi**, ciascuno con la suite completa verde (812 casi) prima del commit. I test usano molti selettori dell'interfaccia (`data-rail-…`, `data-modern-action`…): ogni passo che sposta comandi aggiorna anche i test, come già fatto finora.

| Passo | Cosa | Rischio | Visibile all'utente |
|---|---|---|---|
| **R1** | Registro dei comandi (estende `MENUS`) e barra dei Comandi per ogni selezione; Strumenti statici; Linee guida in Visualizzazione | medio (molti test sull'interfaccia) | sì |
| **R2** | Catalogo dei campi e sezioni dell'inspector descritte; un solo selettore colore; Stili forniscono i campioni invece di ritoccare | medio | poco (aspetto uniforme) |
| **R3** | Pulsanti d'azione tolti dall'inspector (sono già nella barra) | basso | sì |
| **R4** | Interazione: gestori per tipo di trascinamento + modificatori letti in un punto; nuova grammatica (§8.2) | alto (il cuore dell'interazione) | sì, solo ⌘ per gli estremi liberi |
| **R5** | Registro dei tipi; i controlli sparsi passano dal registro; UML, Script, multipart, sagome, Computed diventano moduli | alto ma interno | no |
| **R6** | Rimozione del percorso `ui.js` legacy; `app.js` diviso | medio | no |
| (R7) | Trascinare su una forma nel disegno libero (§8.3) | basso | sì |

**Decisioni prese (2026-12-11):**

| | Decisione |
|---|---|
| **R1 – Ruoli delle zone** | confermata la tabella del §6.2: Strumenti statici, barra dei Comandi per ogni selezione (la barra del layout ne diventa un caso), inspector solo proprietà, Linee guida nella barra di Visualizzazione. In più: **la connessione multipart entra negli Strumenti sotto Linea** (Linea ▸ Linea / Multipart), come strumento di creazione, invece di essere solo il comando «Collega (multipart)» |
| **R2 – Barra dei Comandi** | **in alto, fissa**. Due righe: comandi della selezione; **suggerimenti dei tasti speciali** (§8.2) |
| **R3 – Inspector senza pulsanti d'azione** | sì: «Modifica script…», «Modifica profilo…», «Converti in disegno», «Rendi copia» e simili solo nella barra dei Comandi (e nel menu) |
| **R4 – Modificatori** | grammatica del §8.2: ⇧ vincola, ⌥ variante, ⌘ ignora le regole, ⇧⌥ speciale; con la riga dei suggerimenti |
| **R5 – Forma su forma nel disegno libero** | **C, niente** |
| **R6 – Ordine** | **prima il refactoring del codice**, poi l'interfaccia |

Il piano del §10 segue queste decisioni: le fasi C1–C6 rifanno l'interno senza cambiare nulla di visibile (la suite deve restare identica), le fasi U1–U4 cambiano l'interfaccia sopra il codice nuovo.

---

## 10. Piano completo

### 10.1 Regole valide per tutte le fasi
- **Una fase = un commit** (o pochi, uno per argomento), con suite completa verde in Chromium e WebKit, REPORT e PIANO aggiornati, push.
- **Fasi C (codice): nessun cambiamento visibile.** Gli 812 casi devono passare *senza modificare i test*. Se un test va toccato, è il segnale che la fase ha cambiato un comportamento: si ferma e si discute.
- **Fasi U (interfaccia): i test si aggiornano** insieme al codice, e si aggiungono casi per il comportamento nuovo.
- **Niente big bang:** in ogni fase il vecchio e il nuovo convivono finché l'ultimo uso del vecchio non è migrato; poi il vecchio si toglie nella stessa fase.
- **I formati non cambiano** (`.oc`, `.ocstyle`, `.ocshapes`, `.ocprofile`, `.graffle`): il refactoring non tocca ciò che si salva.
- **Misura di riuscita** riportata nel REPORT a ogni fase: righe di `app.js`, `ui.js`, `modern.js`; occorrenze dei controlli sparsi (§4.3).

### 10.2 Le fasi

```mermaid
flowchart LR
  C1[C1 Registro tipi] --> C2[C2 Registro comandi]
  C2 --> C3[C3 Catalogo campi]
  C3 --> C4[C4 Inspector descritto]
  C1 --> C5[C5 Interazione a gestori]
  C4 --> C6[C6 Una sola interfaccia]
  C5 --> C6
  C6 --> U1[U1 Barra dei Comandi]
  U1 --> U2[U2 Strumenti statici]
  U1 --> U3[U3 Inspector solo proprietà]
  C5 --> U4[U4 Grammatica modificatori]
  U1 --> U4
```

#### C1 – Registro dei tipi
- **Obiettivo:** un modulo `js/kinds.js` dove ogni tipo si dichiara una volta (§7.1): come si riconosce, se si modifica il testo, i punti, se si entra nelle parti, se è bloccato dalla sagoma, come si esporta.
- **Tipi:** forma, testo, immagine (come aspetto di una forma), tracciato, sagoma riferita, Computed shape, linea, centro multipart, gruppo, gruppo-riferimento, oggetto complesso (uno per layout), Script, nodo/relazione di profilo, classe/relazione UML.
- **Lavoro:** i controlli sparsi del §4.3 diventano domande al registro (`Kinds.of(o).editable.text`…). Si parte da quelli che hanno già causato errori: modifica del testo, Editor punti, entrata nelle parti, operazioni sulle forme, esportazione.
- **Fatto quando:** `shape === 'Computed'`, `.sagoma`, `isHub(` compaiono solo in `kinds.js` e nei moduli del loro dominio; suite invariata.

- **Stato (2026-12-11): fatto** sul branch `refactoring`. Diagrammi in [refactoring/](refactoring/README.md#c1--registro-dei-tipi).
  - Il registro distingue il **tipo** (uno per oggetto, decide l'inspector) dai **tratti** (più d'uno, tolgono capacità): un'entità ER è insieme nodo di Script e Computed shape, e un solo tipo non bastava.
  - Migrati: modifica del testo, Editor punti, operazioni con le forme, entrata nei gruppi, forma libera su un nodo, cosa si può modificare dall'inspector, Salva come sagoma, scelta delle sezioni dell'inspector, disegno e magneti delle Computed shape.
  - Restano nei moduli del loro dominio, come previsto: i controlli dentro Computed, sagome, multipart, UML e Script (in `app.js` fino a C6) e quelli dei formati di file (`ogclone.js`, `graffle.js`), che non devono dipendere dall'interfaccia.
  - **Emerso dalla tabella delle capacità:** l'Editor punti era disponibile anche su Computed shape, classe UML e centro di una multipart, perché nessun controllo lo escludeva; spostando un punto li rovinava (la torta spariva, la classe diventava un contorno storto sopra gli scomparti, il centro una macchia staccata dai rami). **Corretto** (deciso il 2026-12-11) togliendo `pointEdit` ai tratti `computed`, `uml` e `hub`: tre righe nel registro.

#### C2 – Registro dei comandi
- **Obiettivo:** `js/commands.js` estende `MENUS`: ogni comando ha id, etichetta, icona, scorciatoia, `applies(selezione)`, `enabled`, `run`, e un **gruppo** (modifica, disponi, struttura, dominio).
- **Lavoro:** i pulsanti d'azione dell'inspector (`data-modern-action`, `data-cmd`), della barra a sinistra (`data-rail-…`) e della barra del layout (`data-layout-op`, `op(…)`) chiamano il comando del registro invece del loro codice. I moduli di dominio (Computed, Script, UML, multipart, sagome) registrano i propri comandi.
- **Fatto quando:** ogni azione dell'interfaccia passa da `Commands.run(id)`; i comandi del dominio non sono più in `ui.js`/`modern.js`; suite invariata.

- **Stato (2026-12-11): fatto** sul branch `refactoring`. Diagrammi in [refactoring/](refactoring/README.md#c2--registro-dei-comandi).
  - Le voci di `MENUS` sono registrate così come sono (`Commands.adoptMenus`): id = chiave senza `menu.` (`menu.edit.copy` → `edit.copy`). Scorciatoie, menu nativo e menu a comparsa le eseguono con `Commands.run`.
  - Passano dal registro: i pulsanti `data-modern-action` (27) e `data-cmd` (18) dell'inspector, Editor punti, Linee guida, Primo piano/Sfondo e Oggetti simili/connessi della barra a sinistra, le operazioni e i parametri della barra del layout, le righe del pannello Comandi.
  - Chi scrive: `ui.js` (menu e pulsanti generici dell'inspector), `computed-ui.js` (Computed shape), `profile-ui.js` (Script), `app.js` fino a C6 (gruppi, operazioni con le forme, multipart, oggetti complessi, layout), `modern.js` (livelli, barra laterale, ereditarietà).
  - Non ancora: il codice dei pulsanti generici resta in `runCmd` (il comando lo chiama) e il passo di ⌘Z lo apre ancora ogni comando da sé; si spostano in C6. Restano fuori, perché sono proprietà e non comandi, i campi dell'inspector (colori, forme, frecce, allineamento del testo).

#### C3 – Catalogo dei campi
- **Obiettivo:** `js/fields.js` con un solo componente per tipo: colore (pozzetto + campioni + selettore), numero con unità, cursore, angolo, menu, casella, testo, data, tabella. Valore misto per selezioni multiple; un passo di ⌘Z per trascinamento.
- **Lavoro:** il campo colore chiede i campioni allo stile (fine del ritocco di `stylekit.js`); `ComputedUI.propsForm` e `dataTable` diventano usi del catalogo; i tre selettori di colore diventano uno.
- **Fatto quando:** un solo `<input type="color">`/selettore nel codice; `SWATCHES.map` non più ricopiato; suite invariata.

- **Stato (2026-12-11): fatto** sul branch `refactoring`. Diagramma in [refactoring/](refactoring/README.md#c3--catalogo-dei-campi).
  - Prima: il selettore di colore era scritto in quattro punti di tre file (inspector, linee guida, proprietà delle Computed shape, pannello Stili), i campioni della tavolozza in sei, il cursore in nove. Ora ognuno ha un solo costruttore in `js/fields.js`; il test 12.6 conta le copie nei sorgenti.
  - `ComputedUI.propsForm` e `dataTable` sono diventati `Fields.form` e `Fields.table`; il profilo degli Script li usa direttamente. I vecchi nomi restano come alias.
  - Il campo colore chiede i campioni allo stile come prima (`StyleKit.applyInspector` usa `Fields.swatchItems`); i colori di partenza di uno stile sono `Fields.PALETTE`.
  - Non ancora: le etichette e la validazione di una proprietà dichiarata restano in `js/computed.js` (`propLabel`, `validValue`…), perché leggono le dichiarazioni degli script; il pannello Stili tiene il suo selettore a quadrato e tinta, che non è un campo dell'inspector ma un editor di colori.

#### C4 – Inspector descritto
- **Obiettivo:** ogni sezione è una descrizione (titolo, quando compare, campi del catalogo); `INSPECTOR_LAYOUT` passa nel registro dei tipi.
- **Lavoro:** prima le sezioni base (Geometria, Riempimento, Tratto, Testo, Tipografia, Ombra…), poi quelle generate: proprietà delle Computed shape da `shape.props`, attributi dei profili, multipart, UML.
- **Fatto quando:** l'inspector si costruisce solo dalle descrizioni; le sezioni speciali non hanno più codice di disegno a sé; suite invariata.

- **Stato (2026-12-11): fatto** sul branch `refactoring`. Diagrammi in [refactoring/](refactoring/README.md#c4--inspector-descritto).
  - Le **sezioni** sono descrizioni nel registro `js/inspector.js` (titolo, campi, `update`, eventi propri). Le scrivono: `inspector.js` (sezioni di base), `ui.js` (i pannelli classici: le quattro pagine si costruiscono dal registro), `computed-ui.js` (Computed shape), `profile-ui.js` (tipo e attributi delle parti, profilo di uno Script), `inspector-sections.js` (UML, multipart, gruppi, oggetti complessi: i domini ancora in `app.js`, fino a C6).
  - Le **disposizioni** (quali sezioni, in che ordine, con quale intestazione) sono nel registro dei tipi: `Kinds.layout(nome, { sections, heading })`. `INSPECTOR_LAYOUT` non c'è più; `modern.js` non conosce più nessun tipo di oggetto: chiede `Inspector.context(sel)`, l'intestazione e le sezioni, poi `Inspector.update`.
  - `problemList` e `scriptProfilePane` sono passati da `modern.js` a `ProfileUI`.
  - **Rimandato a C6:** lo spostamento di alcune righe dei pannelli classici nelle sezioni Frecce, Etichetta e Magneti si fa ancora all'avvio di `modern.js`, perché è legato al percorso legacy di `ui.js` che C6 toglie.

#### C5 – Interazione a gestori
- **Obiettivo:** il grande `switch` del puntatore in `app.js` diventa `js/interact/*.js`, un gestore per tipo di trascinamento (`start / move / end`).
- **Lavoro:** i modificatori si leggono in un punto e diventano intenzioni (`constrain`, `alternate`, `free`, `special`) **con la mappa di oggi** (nessun cambiamento visibile). Ogni gestore dichiara anche il testo dei suggerimenti per ogni intenzione (servirà in U1).
- **Fatto quando:** `onPointerDown/Move/Up` in `app.js` solo smistano ai gestori; suite invariata.

- **Stato (2026-12-12): fatto** sul branch `refactoring`. Diagrammi in [refactoring/](refactoring/README.md#c5--interazione-a-gestori).
  - Il registro `js/interact/interact.js` (`Interact.handler`, `move`, `end`, `hints`) e quattro file di gestori: `view.js` (spostamento del foglio, rettangolo di selezione, guide), `create.js` (forma e linea nuove), `edit.js` (spostare, ridimensionare, ruotare, etichette, punti), `layout.js` (le parti degli oggetti complessi). 24 tipi di trascinamento.
  - `onPointerMove` e `onPointerUp` non hanno più lo `switch` (da circa 500 righe a una chiamata); `app.js` è sceso da 4011 a circa 3500 righe. `onPointerDown` resta in `app.js`: decide, dal punto toccato, quale trascinamento comincia.
  - I tasti si leggono una volta, con `Interact.intents(e)`: `constrain` (⇧), `alternate` (⌥), `free` (⌘ o Ctrl), `special` (⇧⌥), con la mappa di oggi. Nessun gestore e nessuna funzione del puntatore legge più `e.shiftKey`/`altKey`/`metaKey`/`ctrlKey`.
  - Ogni gestore dichiara i suggerimenti dei tasti (`hints`, chiavi `hint.*` nelle lingue), per la seconda riga della barra dei Comandi (U1).
  - **Emerso, per U4:** in alcuni punti l'app legge ⌘ senza Ctrl (`meta`: guide intelligenti durante lo spostamento, aggiunta alla selezione), altrove ⌘ o Ctrl (`free`). L'intenzione `meta` conserva questa differenza; U4 la toglierà.

#### C6 – Una sola interfaccia e `app.js` diviso
- **Obiettivo:** togliere il percorso legacy di `ui.js` (`ModernUI.legacy`, `callLegacy`, le intercettazioni) e dividere `app.js`.
- **Lavoro:** `ui.js` resta con menu nativo, finestre e scorciatoie; inspector, barra a sinistra, pannelli in moduli propri; da `app.js` escono documento/selezione/annulla, collante dei layout, regole UML, Script, multipart, sagome (ciascuno nel suo modulo di dominio).
- **Fatto quando:** nessun `ModernUI.legacy`; nessun file sopra ~1500 righe; suite invariata.

- **Stato (2026-12-12): fatto** sul branch `refactoring`, in due tappe. Diagrammi in [refactoring/](refactoring/README.md#c6--una-sola-interfaccia-e-file-divisi).
  - **`app.js` diviso** (3514 → 1446 righe): 11 moduli in `js/app/` (guide, punti e magneti, operazioni con le forme, copie su griglia, linee, multipart, testo, UML, oggetti complessi, Script, file). Ognuno aggiunge i suoi metodi all'oggetto App e dichiara i suoi tipi, comandi e, per UML, multipart, oggetti complessi e Script, le sue sezioni dell'inspector (`js/inspector-sections.js` tiene solo i gruppi). In `app.js` restano stato, selezione, annulla, disegno, zoom, gruppi e il puntatore.
  - **Vecchio percorso tolto:** niente più `ModernUI.legacy` né `callLegacy`. Le funzioni di `ui.js` con due rami tengono solo quello dell'interfaccia; `modern.js` chiama direttamente `showLayers` (l'elenco del pannello Livelli) e `refreshInspectorValues`.
  - **`ui.js` diviso** (2319 → 1321 righe): l'inspector classico va in `js/ui-inspector.js`, gli stencil in `js/ui-stencils.js`. Prendono ciò che serve da `UI.kit`; `ui.js` li raggiunge con piccole funzioni di inoltro con gli stessi nomi, così il codice che li chiama non cambia.
  - **`computed.js`** (1615 → 1012): i preset Lua vanno in `js/computed-presets.js`.
  - Nessun file sopra 1500 righe (il più grande è `app.js`, 1446).
  - **Non fatto, di proposito:** il passo di ⌘Z aperto dal registro dei comandi (previsto in C2). Ogni comando apre già il suo passo dove serve, e alcuni volutamente non ne aprono (selezione, vista); spostarlo nel registro vuol dire rivedere uno per uno circa 150 comandi, con il rischio di passi doppi o mancanti. Non serve alle fasi U: resta come possibile pulizia a parte.

#### U1 – Barra dei Comandi
- **Obiettivo:** la barra in alto compare per **ogni** selezione (e per lo strumento attivo), composta dal registro dei comandi; la barra del layout ne diventa la sezione «oggetto complesso».
- **Due righe:** 1) comandi in vista + «Altro ▾»; 2) **suggerimenti dei tasti speciali** per lo strumento o la selezione (dai gestori di C5); il tasto premuto si evidenzia durante il trascinamento.
- **Lavoro:** contenuti come nella tabella del §6.2; la barra contestuale spenta (`#object-contextbar`) si toglie; i suggerimenti in fondo all'inspector (`ins.shapeKeys`) e nella barra di stato passano qui.
- **Test:** nuovi casi per la barra con ogni tipo di selezione; aggiornati quelli che cliccavano i pulsanti spostati.
- **Stato (2026-12-12): fatto** sul branch `refactoring`. Diagrammi in [refactoring/](refactoring/README.md#u1--barra-dei-comandi).
  - La barra è il nuovo [js/commandbar.js](../js/commandbar.js). Non conosce i tipi: chiede il tipo di selezione a `Inspector.context`, i comandi in vista a `Kinds.bar(layout, { shown, more })` (ogni dominio dichiara la sua barra accanto alla sua disposizione dell'inspector), lo stato dei comandi a `Commands.applies/enabled` e i tasti a `Interact.hints`. In fondo a «Altro ▾» c'è sempre la coda comune (ordine, Duplica, Copia/Incolla stile, Blocca/Sblocca).
  - Tre parti, nell'ordine: comandi; la barra del layout (`#layout-bar`), ora sezione «oggetto complesso» dentro la barra; i tasti. Dentro un gruppo o un oggetto complesso il primo comando è sempre «Esci».
  - I tasti seguono il trascinamento in corso, altrimenti lo strumento (forma, linea), altrimenti la selezione (spostare una forma, un nodo di un layout, un estremo di linea); durante il trascinamento il tasto premuto si accende, e con ⇧⌥ si accende solo «speciale».
  - **Posizione:** la barra galleggia in alto al centro dell'area di disegno, come prima la barra del layout, e non segue l'oggetto. Non è una riga che spinge giù il foglio: comparendo e sparendo a ogni selezione farebbe saltare il disegno sotto il puntatore. Al suo posto il foglio ha sempre 72 pt di spazio in più sopra (`.modern .stage`), così la barra a due righe non copre né il foglio né la didascalia dell'area; la sezione di un oggetto complesso, più alta, copre ancora l'inizio del foglio come prima.
  - Tolti la barra contestuale (`#object-contextbar`), i suggerimenti in fondo all'inspector (`#creation-help`, `ins.shapeKeys`, `ins.lineKeys`) e le voci `context.*`. La barra di stato dell'interfaccia attuale non aveva suggerimenti dei tasti.
  - Nuovo comando `sagoma.unlink` (Rendi copia). Aggiunti `applies`/`enabled` ai comandi che non li avevano (staccare gli estremi, operazioni con le forme, Ripristina forme originali, Collega (multipart), Editor punti, Esci, Aggiorna profilo) e corrette le etichette rimaste senza traduzione (`computed.convert`, `line.detachFrom/To`, `shapeop.*`, `diagram.exitParts`, `plib.saveToLibrary`, `layer.drawHere`, `arrow.linkSizes`).
  - Rispetto alla tabella del §6.2: «Contorno» e «Salva come sagoma…» restano nel pannello Stili e nell'inspector (non sono ancora comandi); «Stacca…» della multipart e «AND/OR» restano campi dell'inspector.

#### U2 – Strumenti statici
- **Obiettivo:** la barra di sinistra non cambia con la selezione.
- **Lavoro:** escono Editor punti, Primo piano, Sfondo, Oggetti simili, Oggetti connessi (→ barra dei Comandi) e Linee guida (→ barra di Visualizzazione in basso). **Linea** diventa un gruppo con **Linea** e **Multipart**: lo strumento Multipart crea la connessione cliccando l'origine e poi le destinazioni; «Collega (multipart)» resta come comando per le forme già selezionate.
- **Test:** aggiornati i casi della barra di sinistra; nuovi casi per lo strumento Multipart e per le Linee guida in basso.
- **Stato (2026-12-12): fatto** sul branch `refactoring`. Diagrammi in [refactoring/](refactoring/README.md#u2--strumenti-statici).
  - La barra a sinistra ha solo Seleziona, Forma, Linea, Testo, Penna, Oggetto, Computed e i pannelli; non cambia con la selezione.
  - L'Editor punti è un interruttore della barra dei Comandi (acceso, `aria-pressed`, mentre si modificano i punti); compare anche per le forme combinate. Primo piano e Sfondo sono disattivati se gli oggetti sono tutti bloccati (prima i pulsanti sparivano).
  - **Linee guida:** icona nella barra in basso, accanto ai righelli; la scorciatoia G resta.
  - **Gruppo Linea:** il segno nell'angolo del pulsante, o il clic destro, apre Linea e Multipart; il pulsante mostra lo strumento scelto, e un clic lo riprende. Il tasto C resta Linea.
  - **Strumento Multipart** (`multipartPick`/`multipartToolEnd` in `js/app/multipart.js`): clic sull'origine, poi su ogni destinazione; la prima destinazione crea la connessione, ogni altra aggiunge un ramo (un passo di ⌘Z ciascuno); una destinazione già collegata non si ripete; clic sul vuoto o Esc finisce e seleziona il centro. Con il doppio clic sul pulsante resta attivo. La barra dei Comandi mostra le istruzioni.

#### U3 – Inspector solo proprietà
- **Obiettivo:** nessun pulsante d'azione nell'inspector (restano solo quelli legati a un campo: scambia colori, ripristina al tema).
- **Lavoro:** tolti Raggruppa/Separa, Unione/Intersezione/Sottrai, Contorno, Converti in disegno, Modifica script…, Modifica profilo…, Aggiorna profilo, Salva/Importa/Esporta profilo, Rendi copia, Inverti relazione, + Ramo, Stacca: sono già nella barra dei Comandi da U1.
- **Test:** aggiornati i casi che usavano quei pulsanti.
- **Stato (2026-12-12): fatto** sul branch `refactoring`. Diagrammi in [refactoring/](refactoring/README.md#u3--inspector-solo-proprietà).
  - Usciti dall'inspector: Raggruppa, Separa, Collega (multipart), Esci dal gruppo, Unione/Intersezione/Sottrai, Ripristina forme originali, Modifica parti, Converti in disegno (oggetti complessi e Computed shape), Modifica script…, Modifica profilo…, Aggiorna, Salva nella libreria, Esporta, Importa, + Ramo, Inverti (UML), Stacca coda/punta, Rendi copia (sagome semplici e a più parti). Tutti erano già comandi della barra (U1).
  - **Restano le note:** perché le operazioni con le forme si possono o no fare, di cosa è fatta una forma combinata, «Riferimento a «…»», «nella libreria c'è la versione N», «stai modificando le parti», a chi sono agganciati gli estremi di una linea.
  - **Le condizioni dei pulsanti tolti** passano ai comandi: Converti e Modifica script disattivati se la Computed shape è bloccata (Converti anche se non disegna nulla); Salva nella libreria solo con un profilo valido e con un id; Importa disattivato se lo Script è bloccato.
  - **Restano nell'inspector, di proposito:** i pulsanti legati a un campo (scambia colori, Stile del tema, togli immagine, punti dell'Editor), i Livelli (Disegna qui, Duplica, Elimina: un livello non è una selezione della barra), l'ereditarietà dei predefiniti, Linee guida e Contorno della sezione Navigazione (non sono ancora comandi, §6.2), e il pulsante «Layout» segnaposto è stato tolto (il caso 2.5.3 resta NON IMPL).

#### U4 – Grammatica dei modificatori
- **Obiettivo:** ⇧ vincola, ⌥ variante, ⌘ ignora le regole, ⇧⌥ speciale (§8.2).
- **Lavoro:** nella mappa delle intenzioni di C5, «estremo di linea libero sul contorno / senza magnete» passa da ⌥ a ⌘; ⌘ toglie anche il «diventa figlio» al rilascio nei layout; i suggerimenti della barra si aggiornano da soli. Manuale e finestra delle scorciatoie aggiornati.
- **Test:** aggiornati i casi delle linee con ⌥; nuovi casi per ⌘ sugli estremi e per la riga dei suggerimenti.
- **Stato (2026-12-12): fatto** sul branch `refactoring`. Diagramma in [refactoring/](refactoring/README.md#u4--grammatica-dei-modificatori). Con U4 il refactoring (C1–C6, U1–U4) è completo.
  - **⌘ ignora le regole, ovunque:** niente griglia, niente guide, niente magnete (l'estremo di una linea, disegnata o spostata, resta libero sul bordo: prima era ⌥), niente «diventa figlio» al rilascio (nodo su nodo nei layout, forma libera su un nodo).
  - **⇧⌥ speciale:** copia su griglia; per una linea, retta fino al bordo incrociato (anche ⇧⌘).
  - **⌥ variante:** duplica, dal centro, fratello invece di figlio, nuovo ramo, angolo ↔ curva — invariati.
  - **Una sola intenzione per ⌘:** sparisce `meta`. «Ignora le regole» è ⌘ sul Mac e Ctrl negli altri sistemi, come le scorciatoie; sul Mac Ctrl resta al menu contestuale (prima Ctrl toglieva l'aggancio ma non le guide né aggiungeva alla selezione). ⌘-clic aggiunge e toglie dalla selezione come prima.
  - Suggerimenti nuovi nella barra: «ignora aggancio, guide e «diventa figlio»», «retta fino al bordo incrociato», «non cambia genitore»; il manuale (Scorciatoie) ha le righe della grammatica.

### 10.3 Rischi e come si contengono

| Rischio | Contenimento |
|---|---|
| C5 tocca il cuore dell'interazione | si migra un gestore alla volta, il resto passa ancora dal vecchio `switch`; suite completa dopo ogni gruppo di gestori |
| Le fasi C cambiano un comportamento senza volerlo | regola «test invariati»: un test da toccare ferma la fase |
| Molti test dipendono dai selettori dell'interfaccia | i selettori cambiano solo nelle fasi U, insieme ai test |
| Lavoro lungo prima di vedere differenze | C1 e C2 già tolgono le cause degli errori ricorrenti; dopo C6 ogni fase U è breve |
| L'app desktop (Tauri) usa menu nativi | il menu nativo legge lo stesso registro dei comandi da C2; verifica a mano nell'app desktop dopo C2, C6 e U1 |
