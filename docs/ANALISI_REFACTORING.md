# Analisi per il refactoring di Segmento

Data: 2026-12-11. Stato: **analisi, nessuna modifica al codice**. Le proposte vanno discusse e decise prima di iniziare (§9).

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

L'unico cambiamento di abitudine: per **lasciare un estremo di linea libero sul contorno** si userebbe ⌘ invece di ⌥. Il resto resta com'è oggi, ma con una regola che si può scrivere in una riga e insegnare nel manuale.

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

---

## 9. Piano proposto e decisioni da prendere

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

**Decisioni che servono prima di partire:**

- **R1 – Ruoli delle zone** (§6.2): confermi la tabella? In particolare: Linee guida nella barra di Visualizzazione in basso; la barra dei Comandi sempre presente con una selezione, in alto, al posto della barra del layout attuale (che ne diventa un caso).
- **R2 – Barra dei Comandi**: posizione fissa in alto (come la barra del layout di oggi) oppure vicino all'oggetto (la barra contestuale spenta)? Consiglio **in alto, fissa**: non copre il disegno e non si sposta.
- **R3 – Inspector senza pulsanti d'azione**: va bene che «Modifica script…», «Modifica profilo…», «Converti in disegno», «Rendi copia» stiano solo nella barra dei Comandi? (Consiglio di sì, con la scorciatoia nel menu.)
- **R4 – Modificatori** (§8.2): grammatica consigliata (⇧ vincola, ⌥ variante, ⌘ ignora le regole, ⇧⌥ speciale) oppure la tua (⌥ ignora le regole)?
- **R5 – Trascinare su una forma** nel disegno libero (§8.3): A (sosta), B (tasto) o C (niente)?
- **R6 – Ordine**: partire dall'interfaccia (R1–R3, visibile subito) o dal codice (R5–R6, invisibile ma rende più facile il resto)? Consiglio **interfaccia prima**: chiarisce quali comandi servono, e il registro dei comandi è comunque il primo mattone del refactoring del codice.
