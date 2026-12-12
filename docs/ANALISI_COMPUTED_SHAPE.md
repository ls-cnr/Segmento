# Computed shape — analisi

Stato: tutte le fasi fatte: 0 (prototipo), 1 (base, `js/computed.js`), 2 (inspector), 3 (preset), 4 (script personali, `js/computed-ui.js`) e 5 (esportazione .graffle); in più lo strumento Computed, «Converti in disegno» e gli esempi di `docs/scripts`. Data: 2026-12-10.
La rappresentazione nel file `.oc` è decisa ed è in `docs/FORMATO_OGCLONE.md` §16 (formato 1.1).

---

## 1. Cos'è

Una **Computed shape** (in italiano si può lasciare il nome inglese) è una forma il cui disegno lo produce uno script.

- **Preset:** script già inclusi nell'app, come torta, istogramma, linee e grafico di funzione.
- **Script dell'utente:** qualunque altra formula o figura.

Preset e script dell'utente seguono **lo stesso contratto**. Un preset è solo uno script incluso, leggibile e duplicabile come punto di partenza.

Lo script **non vede il documento né l'area di disegno**. Riceve il riquadro, le proprietà e i dati. Restituisce primitive vettoriali nel proprio sistema di coordinate, più eventuali etichette e magneti. Tutto il resto lo fa l'app: disegno, selezione, annullamento, salvataggio ed esportazione.

**Usi previsti**
- Grafici: torta, ciambella, barre, linee, aree, dispersione.
- Figure da formule: grafici di funzione, curve parametriche, poligoni e stelle, ingranaggi.
- In futuro, il disegno dei tipi di nodo di un **profilo di dominio**. Per esempio una classe UML con i compartimenti, disegnata da una Computed shape che riceve i membri come dati (§10).

---

## 2. Decisioni prese

| Data | Decisione |
|---|---|
| 2026-12-10 | Nome: **Computed shape**. |
| 2026-12-10 | Linguaggio: **Lua**, isolato. Lo script è una funzione pura: niente accesso al documento né all'area di disegno. |
| 2026-12-10 | Coordinate locali `0..w` × `0..h`; l'app trasforma con posizione e rotazione. |
| 2026-12-10 | Testo: dimensione relativa al font dell'oggetto (`em`) più `measure(testo, size)` per misurare. Un solo font per oggetto. |
| 2026-12-10 | Magneti restituiti dallo script, in coordinate locali. Da rivedere dopo le prime prove. |
| 2026-12-10 | Limiti di tempo, primitive e memoria. Risultato deterministico. In caso di errore resta l'ultimo risultato buono con il segnale d'errore, o un segnaposto, senza bloccare il documento. |
| 2026-12-10 | Il risultato si salva nel `.oc` insieme a script, proprietà e dati. |
| 2026-12-10 | Nessun preset compilato nativamente: un'unica fonte in Lua, da ottimizzare solo se una misura lo richiede. |
| 2026-12-10 | Nel file è una forma di genere `Computed`, con il formato 1.1 (scelta A3, `FORMATO_OGCLONE.md` §16). |
| 2026-12-10 | Motore proposto dopo il prototipo: **wasmoon** (§4.5). |

---

## 3. Il contratto dello script (api 1)

```lua
shape = {
  api  = 1,
  name = "Pie chart",
  props = {
    inner  = { type = "number", min = 0, max = 0.9, step = 0.05, default = 0, label = "Inner radius" },
    start  = { type = "angle",  default = -90 },
    labels = { type = "enum",   values = { "none", "inside", "outside" }, default = "outside" },
  },
  data = { columns = { { name = "label", type = "text" }, { name = "value", type = "number" } } },
}

function render(ctx)
  -- ctx.w, ctx.h        misura della forma, in punti
  -- ctx.props           valori delle proprietà (già validati, con i predefiniti)
  -- ctx.data            righe: ctx.data[i].label, ctx.data[i].value
  -- ctx.measure(t, s)   → w, h del testo t con il font dell'oggetto a s em
  -- ctx.format(n, d)    numero nella lingua dell'interfaccia (virgola decimale in italiano)
  local items, magnets = {}, {}
  -- …
  return { items = items, labels = {}, magnets = magnets }
end
```

### 3.1 Ingresso
- `ctx.w`, `ctx.h`: la misura della forma, in punti, prima della rotazione.
- `ctx.props`: ogni proprietà dichiarata ha un valore. L'app lo valida contro lo schema e usa il predefinito se manca o è fuori intervallo.
- `ctx.data`: una tabella Lua per riga, con le colonne per nome. Le celle `number` sono numeri, `date` sono stringhe ISO, `color` sono `#rrggbb`.
- `ctx.columns`: le colonne dei dati in ordine (`name`, `type`), per gli script che leggono tutte le colonne numeriche come serie.
- `ctx.lang`: la lingua dell'interfaccia (`en`, `it`), per i messaggi d'errore dello script.
- Uno script può dichiarare `data.extra = "number"`: dopo le colonne dichiarate l'utente aggiunge altre colonne di quel tipo (le serie dei grafici a barre e a linee), con un nome scelto da lui.
- **Niente** posizione nell'area, niente altri oggetti, niente data e ora corrente.

### 3.2 Uscita
| Primitiva | Campi |
|---|---|
| `path` | `d` (comandi `M L C Q A Z`), stile |
| `rect` | `x, y, w, h`, `r` (raggio degli angoli), stile |
| `ellipse` | `cx, cy, rx, ry`, stile |
| `polyline` | `points` (lista piatta `x1, y1, x2, y2, …`), `closed`, stile |
| `text` | `x, y`, `text`, `size` (em), `anchor` (`start`, `middle`, `end`), `baseline` (`top`, `middle`, `alphabetic`, `bottom`), `bold`, `italic`, `rotate`, `fill` |

**Stile:** `fill`, `stroke`, `width` (spessore in punti), `dash`, `opacity`. I colori sono ruoli:
- `fill`, `stroke`, `text`: dallo stile dell'oggetto nell'inspector;
- `series.N`: l'N-esimo colore della palette del documento (Stili), che si ripete se N supera il numero di colori;
- `muted`, `axis`: grigi derivati dal colore del testo;
- `none`, oppure un colore esplicito `#rrggbb`, sconsigliato nei preset.

I ruoli si risolvono al disegno: cambiare colore o palette non riesegue lo script. Lo stesso meccanismo servirà ai temi del profilo di dominio (stampa B/N, lavagna).

`labels` ha la stessa forma dei `text`. Tenerle separate permette in futuro di trattarle a parte, per esempio spostarle a mano o nasconderle.

`magnets`: punti `{ x, y }`. Fuori dal riquadro sono ammessi, per esempio per un'etichetta esterna.

### 3.3 Tipi delle proprietà
`number` (`min`, `max`, `step`), `integer`, `angle` (gradi), `percent`, `boolean`, `enum` (`values`), `text`, `color` (ammessi anche i ruoli), `formula` (un'espressione in `x`, vedi §4.3).

Ogni proprietà può avere `label` e `help`. Per la localizzazione si possono dare in più lingue: `label = { en = "Inner radius", it = "Raggio interno" }`.

L'inspector costruisce da solo i campi dallo schema.

---

## 4. Il motore

### 4.1 Isolamento
- **Disponibili:** `math`, `string` (senza `string.dump`), `table`, `utf8` e la libreria di Segmento (§5).
- **Non disponibili:** `io`, `os`, `require`, `dofile`, `loadfile`, `load` (salvo §4.3), `debug`, `collectgarbage`, `coroutine` (non serve al contratto).
- **Casualità:** `math.random` ha un seme fisso, preso dalla proprietà `seed` se lo script la dichiara (anche con il solo valore predefinito), altrimenti dall'id dell'oggetto. Stesso ingresso, stesso risultato.

### 4.2 Limiti (da verificare con il prototipo, `FORMATO_OGCLONE.md` D5)
200 ms per esecuzione, 20 000 primitive, 32 MB di memoria, script fino a 256 KB, dati fino a 10 000 righe.

Superato un limite, l'esecuzione si ferma con un messaggio chiaro, per esempio «lo script ha superato 200 ms: forse un ciclo che non finisce?».

### 4.3 Formule
Il preset «Grafico di funzione» riceve una proprietà `formula`, per esempio `sin(x) * exp(-x/5)`.
- La formula si compila con `load` in modalità solo testo e in un ambiente che contiene solo le funzioni di `math`, rese anche senza prefisso.
- È l'unico uso ammesso di `load`.

### 4.4 Quale implementazione di Lua
| | wasmoon (Lua 5.4, WebAssembly) | Fengari (Lua 5.3, JavaScript) |
|---|---|---|
| Velocità | alta | più bassa, sufficiente per i grafici |
| Avvio | asincrono: si carica il WebAssembly | immediato |
| Interruzione per tempo | da verificare (hook delle istruzioni) | `debug.sethook` disponibile al lato host |
| Chiamata sincrona a `measure` | sì | sì |
| Dimensione | qualche centinaio di KB | qualche centinaio di KB |

Si carica solo alla prima Computed shape che va eseguita, come oggi le librerie DXF e DOT. I documenti con la cache valida non lo caricano affatto.

**Il prototipo misura:**
1. l'interruzione di un `while true do end` entro il limite di tempo;
2. `measure` chiamata da Lua, sincrona, con il font dell'oggetto;
3. il tempo per 5000 primitive, dall'ingresso al disegno;
4. il funzionamento identico nel browser (Chromium, WebKit) e nell'app Tauri.

Se nessuno dei due interrompe bene un ciclo, lo script gira in un Web Worker che si termina allo scadere del tempo. In quel caso `measure` deve funzionare nel Worker con `OffscreenCanvas`, da verificare su WebKit. (Non è servito: vedi §4.5.)

### 4.5 Esito del prototipo (fase 0, 2026-12-10)

Prototipo in `prototypes/computed-shape/`: `npm install`, poi `npm run bench`.
- I due motori ricevono lo stesso preludio isolante e gli stessi script.
- Il banco di prova gira in Chromium e WebKit con Playwright.
- I risultati sono in `results.json`, le schermate della torta in `pie-chromium.png` e `pie-webkit.png`.

| Misura | wasmoon Chromium | wasmoon WebKit | Fengari Chromium | Fengari WebKit |
|---|---:|---:|---:|---:|
| Avvio del motore (con il preludio) | 17 ms | 15 ms | 6 ms | 7 ms |
| Ciclo infinito interrotto dopo | 200 ms | 201 ms | 200 ms | 201 ms |
| Script che riempie la memoria | fermato a 32 MB («not enough memory») dopo 118 ms | fermato dopo 84 ms | fermato solo dal tempo (200 ms) | fermato solo dal tempo (201 ms) |
| Calcolo puro, 2 milioni di iterazioni | 280 ms | 267 ms | 1211 ms | 984 ms |
| 5000 primitive, risultato come tabelle | 56 ms | 75 ms | 31 ms | 31 ms |
| 5000 primitive, risultato codificato dal preludio | **18 ms** | **18 ms** | 93 ms | 74 ms |
| 20000 primitive, codificato | 75 ms | 70 ms | 363 ms | 313 ms |
| Disegno SVG di 5000 / 20000 primitive | 14 / 57 ms | 28 / 112 ms | 15 / 61 ms | 29 / 118 ms |
| Torta con 5 spicchi ed etichette | 0,4 ms | < 1 ms | 0,9 ms | 1 ms |

**Verificato in entrambi i motori e nei due browser**
- **Isolamento:** `io`, `os`, `require`, `load`, `debug`, `_G`, `getmetatable`, `string.dump` e `("").dump` non sono raggiungibili dallo script.
- **`measure` da Lua:** dà la stessa larghezza della misura JavaScript.
- **Ripresa dopo un'interruzione:** dopo un'interruzione per tempo o per memoria il motore resta utilizzabile.
- **Errori:** riportano la riga, per esempio `script:5: attempt to index a nil value (field 'missing')`.
- **Determinismo:** con lo stesso seme i punti casuali sono identici, anche tra i due motori.
- **Formato dei numeri:** segue la lingua (`Ricerca 42,0%`).

**Cosa ha insegnato**
1. **Il tempo limite lo mette il preludio, non il motore.** Il timeout di wasmoon non funziona per noi: installa l'hook su un thread diverso da quello che esegue la funzione e ricorda solo la prima scadenza. Il preludio invece installa `debug.sethook` sul thread che esegue: ogni 1000 istruzioni chiede all'host se il tempo è scaduto, poi `debug` viene tolto agli script. Lo stesso meccanismo funziona in entrambi i motori.
2. **Il risultato non passa tabella per tabella.** wasmoon converte le tabelle Lua in oggetti JavaScript un campo alla volta, e lì perde tutto il vantaggio. Il preludio codifica invece le primitive in una sola stringa: una riga per primitiva, campi in ordine fisso. Il lato JavaScript la decodifica in circa 1 ms ogni 5000 primitive. Lo script continua a restituire tabelle come da contratto.
3. **wasmoon restituisce un solo valore** da una funzione Lua chiamata da JavaScript: il risultato codificato è quindi un'unica stringa divisa in sezioni.
4. **Fengari** è più lento a calcolare (4–5 volte), non ha un tetto di memoria e usa interi a 32 bit.

**Proposta: wasmoon.**
- Ragioni: è 4–5 volte più veloce nel calcolo e circa 1,7 volte più veloce sul percorso completo; ha un vero limite di memoria; è Lua 5.4.
- Costo: circa 150 KB compressi (WebAssembly 111 KB e JavaScript 39 KB), caricati solo alla prima esecuzione. Avvio di 15–20 ms. Licenza MIT, come Fengari.

**Limiti scelti** (D5, confermati dalle misure):
- **200 ms per esecuzione:** una torta ne usa meno di 1, e 20 000 primitive circa 75.
- **20 000 primitive.**
- **32 MB di memoria.**

**App desktop (Tauri), verificata il 2026-12-10.** In `prototypes/computed-shape/tauri/` c'è un'app Tauri minima, con la stessa versione di Segmento (tauri 2.12.7). Serve i file con il protocollo `tauri://`, come l'app rilasciata, e apre il banco di prova nella WebView di macOS. Stampa i risultati (`tauri-results.json`) ed esce.

| Misura (WebView di macOS) | wasmoon | Fengari |
|---|---:|---:|
| Avvio del motore | 27 ms | 6 ms |
| Ciclo infinito interrotto dopo | 201 ms | 200 ms |
| Script che riempie la memoria | fermato a 32 MB dopo 156 ms | fermato solo dal tempo (202 ms) |
| Calcolo puro, 2 milioni di iterazioni | 261 ms | 1044 ms |
| 5000 / 20000 primitive, percorso migliore | **23 / 87 ms** (codificato) | 30 / 106 ms (tabelle) |
| Disegno SVG di 5000 / 20000 primitive | 18 / 75 ms | 19 / 79 ms |

- Il WebAssembly si carica da `tauri://localhost` senza modifiche: il protocollo lo serve come `application/wasm`.
- Tutte le altre verifiche danno lo stesso esito del browser: isolamento, `measure`, errore con la riga, determinismo (stesso primo punto del browser), formato dei numeri, torta completa con etichette e magneti.
- Sul percorso completo wasmoon e Fengari qui sono vicini (23 contro 30 ms per 5000 primitive). La scelta di wasmoon resta per il calcolo 4 volte più rapido e per il tetto di memoria, che Fengari non ha.

---

## 5. Libreria di Segmento per gli script

| Funzione | Cosa fa |
|---|---|
Fatta nella fase 3 (2026-12-10). È scritta in Lua nel preludio, quindi è la stessa per preset e script personali.

| Funzione | Cosa fa |
|---|---|
| `chart.extent(rows, col)` | minimo e massimo di una colonna (solo numeri) |
| `chart.ticks(min, max, n)` | circa `n` tacche "belle" (1, 2, 5 × 10^k); restituisce anche il passo |
| `chart.nice(min, max, n)` | l'intervallo allargato a tacche intere: min, max, passo |
| `chart.decimals(passo)` | i decimali che servono per scrivere i multipli del passo |
| `chart.scale(d0, d1, r0, r1)` | scala lineare; per un asse verticale si passa `r0` = basso, `r1` = alto |
| `chart.band(n, r0, r1, spazio)` | `n` fasce (categorie) con uno spazio tra l'una e l'altra |
| `chart.arc(cx, cy, r0, r1, a0, a1)` | tracciato di uno spicchio o di un anello |
| `chart.line(punti, smussata)` | tracciato per una lista `{x1, y1, x2, y2, …}`, dritto o con curve (Catmull-Rom) |
| `chart.axis(out, ctx, box, lato, scala, tacche, decimali, griglia)` | asse a sinistra o in basso, con tacche, etichette e griglia |
| `chart.labelWidth(ctx, tacche, decimali)` | la larghezza dell'etichetta più lunga |
| `chart.legend(out, ctx, nomi, x, y, larghezza)` | legenda su una o più righe nei colori delle serie; restituisce l'altezza |
| `chart.formula(testo)` | funzione di `x` da una formula (§4.3), oppure `nil` e il messaggio |
| `path()` | costruttore: `:move(x,y):line(x,y):curve(…):quad(…):arc(…):close()`, poi `:d()` |
| `ctx.format(n, decimali)` | numero nella lingua dell'interfaccia |
| `geom.polygon(n, cx, cy, r, rot)`, `geom.star(n, cx, cy, r, interno, rot)` | figure regolari come liste di punti |

`chart.flip` non c'è: basta una scala con l'intervallo capovolto. Le varianti `log` della scala restano da fare, se un preset le chiederà.

---

## 6. Nell'app

### 6.1 Disegno
- `render.js` riconosce `shape: "Computed"` e disegna la cache con la trasformazione della forma, risolvendo i ruoli dei colori.
- **Quando si riesegue:** quando cambia l'impronta degli ingressi (`FORMATO_OGCLONE.md` §16.3).
- **Durante il ridimensionamento:** si stira l'ultimo risultato e si riesegue al rilascio. Se l'esecuzione è rapida si può rieseguire anche durante il trascinamento, con un limite di frequenza.
- **Errore:** resta l'ultimo risultato con un segnale rosso nell'angolo; il messaggio, con il numero di riga, è nell'inspector. Senza risultato precedente compare un riquadro tratteggiato con il messaggio.

### 6.2 Creazione
- Dal pannello Stencil, la sezione «Computed shape» con i preset e «Script personale» (una stella da modificare).
- Dal rail, lo strumento **Computed**, subito dopo «Oggetto» (fatto il 2026-12-10). Un clic o un trascinamento crea una Computed shape con lo **script modello**: la tabella `shape` e la funzione `render` vuote, con esempi commentati nella lingua dell'interfaccia. Poi si apre l'editor. Finché lo script non disegna nulla, sul disegno c'è un riquadro tratteggiato con un avviso, che non finisce nelle esportazioni.
- Il preset nasce con dati d'esempio, nella lingua dell'interfaccia.
- Gli script di esempio per il manuale sono in `docs/scripts`, con un README che spiega come provarli; il test 10.31 li fa girare tutti.

### 6.3 Inspector
Sezione «Computed shape»:
- preset (menu) oppure «Script personale»;
- i campi generati dallo schema delle proprietà;
- **tabella dati**: aggiungi e togli righe e colonne, riordina, incolla da CSV o TSV (anche da un foglio di calcolo);
- «Modifica script…», che apre l'editor (§6.4); «Duplica come script personale» per i preset.

Le sezioni comuni restano: Riempimento e Tratto (che danno i ruoli), Testo (font e dimensione), Ombra, Link e azioni, Dati oggetto, Note.

Ogni modifica è **un solo passo** di annullamento; il risultato ricalcolato non è un passo a sé.

### 6.4 Editor degli script
- Un pannello o una finestra con il testo Lua colorato e i numeri di riga.
- L'errore viene evidenziato sulla riga.
- Anteprima dal vivo sulla forma selezionata, con un breve ritardo dopo l'ultima battuta.
- «Applica» rende la modifica un passo di annullamento; «Annulla» torna allo script di prima.
- Editor: CodeMirror 6 con il modo Lua (`js/vendor/codemirror/codemirror.js`, 131 KB compressi, caricato all'apertura). La finestra copre l'app, pannelli compresi: codice a sinistra; anteprima, proprietà, dati e guida a destra.
- Le proprietà si dichiarano in `shape.props` come lista `{ name, type, default, label, … }` (ordine mostrato) o come tabella nome → dichiarazione; `label` e `name` possono essere `{ en = …, it = … }`. Prima di ogni esecuzione le proprietà mancanti prendono il predefinito e quelle fuori schema vengono riportate nei limiti.

### 6.5 Converti in disegno (fatto il 2026-12-10)
Il pulsante «Converti in disegno» del riquadro Computed shape, come per gli oggetti complessi, sostituisce la forma con il suo disegno attuale (`Computed.toDrawing`, `App.convertComputed`):
- `rect` → Rettangolo con il raggio degli angoli; `ellipse` → Cerchio;
- `path` e `polyline` chiusi o riempiti → forma libera (`Custom`), oppure `Compound` se hanno più contorni (l'anello della ciambella);
- un tracciato o una polilinea **aperti e senza riempimento** → linea senza frecce: assi, tacche e griglia sono linee di due punti; le curve (spirale, curva di funzione) linee dritte con molti punti; i tracciati con curve vere (linee smussate) linee Bézier con le loro maniglie, quindi identiche e con pochi punti (scelta dell'utente, 2026-12-10: prima diventavano forme libere aperte);
- `text` → oggetto testo con font, dimensione, grassetto, corsivo, colore, allineamento e rotazione.

Nelle forme libere le curve si spezzano in segmenti brevi; nelle forme e nelle linee dritte si tolgono i punti allineati (tolleranza 0,15 pt). I colori-ruolo diventano colori veri. L'opacità resta opacità del riempimento (`fill.opacity`, dal 2026-12-10), quindi due aree semitrasparenti sovrapposte si vedono entrambe; nei tratti e nei testi, che non hanno opacità, si mescola ancora col bianco. Rotazione, ribaltamenti e la differenza tra misura della forma e misura del risultato si applicano.

Più di un oggetto diventa un gruppo con il nome della forma, nello stesso gruppo che conteneva la forma. Note, dati dell'oggetto e azione passano al primo oggetto. Le linee collegate restano dove sono ma si staccano. È un passo di annullamento; senza altre Computed shape il file torna al formato 1.0.

### 6.6 Esportazione
- **PNG, JPG, PDF, SVG, EPS:** usano il disegno, quindi la cache.
- **.graffle (fase 5, fatta il 2026-12-10):** ogni Computed shape esce come gruppo di forme, linee e testi con il nome della forma (`Computed.asDrawing`, la stessa conversione di «Converti in disegno»), solo nel file esportato. Le linee collegate tengono il percorso ma non sono agganciate. Una forma senza disegno resta un rettangolo vuoto. Il resoconto dell'esportazione avvisa che script, proprietà e dati non passano. Riaperto in Segmento, il file dà un gruppo normale.
- **Importazione .graffle:** nessun cambiamento; un grafico di OmniGraffle resta un gruppo.

---

## 7. Sicurezza dei documenti condivisi

Uno script dentro un `.oc` è codice di un'altra persona. Con l'isolamento di §4.1 non può:
- leggere o scrivere file;
- usare la rete;
- vedere il documento oltre i propri ingressi.

Il rischio residuo è un uso eccessivo di tempo o memoria, coperto dai limiti di §4.2.

Non serve quindi un avviso all'apertura. Basta che uno script personale sia riconoscibile nell'inspector (es. «Script personale, 42 righe») e leggibile prima di modificarlo.

---

## 8. Preset iniziali

| Preset | Dati | Proprietà principali |
|---|---|---|
| Torta / ciambella | etichetta, valore | raggio interno, angolo di partenza, etichette (nessuna, dentro, fuori), percentuali |
| Barre | categoria, uno o più valori | verticali o orizzontali, raggruppate o impilate, spazio tra le barre, assi, griglia, valori sulle barre |
| Linee / aree | x, uno o più valori | linee, punti, area riempita, curve smussate, assi |
| Dispersione | x, y, (dimensione), (categoria) | dimensione dei punti, assi, linea di tendenza |
| Grafico di funzione | — | formula, intervallo di x, campioni, assi |
| Poligono / stella | — | lati o punte, rapporto interno, rotazione |

---

## 9. Fasi e test

| Fase | Contenuto | Test GUI (Chromium e WebKit) |
|---|---|---|
| 0. Prototipo ✅ | wasmoon e Fengari a confronto (§4.4–4.5), anche nella WebView di Tauri | — (misure in §4.5) |
| 1. Base ✅ | forma `Computed`, disegno dalla cache, esecuzione, impronta, formato 1.1, apertura e salvataggio | crea, salva, riapri identico; cache valida senza motore; 1.0 → rettangolo conservato (file di prova) |
| 2. Inspector ✅ | proprietà dallo schema, tabella dati, incolla CSV, annulla | ogni campo cambia il disegno; ⌘Z; valori fuori intervallo |
| 3. Preset ✅ | i sei preset, localizzati | spicchi che sommano 360°, barre proporzionali, tacche, formato dei numeri nelle due lingue |
| 4. Script personali ✅ | editor, errori con la riga, limiti | errore → ultimo risultato e segnale; ciclo infinito interrotto; `io` e `os` assenti |
| 5. Esportazione ✅ | PDF, SVG, PNG, .graffle | il disegno esportato coincide; il resoconto .graffle avvisa |

---

## 10. Collegamento con il profilo di dominio (fase successiva)

Il profilo di dominio (metamodello dichiarativo, regole e layout ereditato, tema separato) userà le Computed shape nel tema: un tipo di nodo può essere disegnato da uno script.

Per la classe UML servono due aggiunte al contratto, da progettare allora:
- `size(ctx) → w, h`, facoltativa: la forma cresce con il contenuto invece di adattarsi al riquadro;
- dati strutturati (liste di record) al posto della sola tabella, per attributi e metodi.

---

## 11. Domande aperte

- **D4** Testo di segnaposto per la 1.0 (`FORMATO_OGCLONE.md` §16.6).
- ~~D5~~ Limiti: 200 ms, 20 000 primitive, 32 MB (§4.5).
- ~~D6~~ Editor degli script: **CodeMirror 6** (deciso il 2026-12-10), in una finestra che copre l'app con anteprima, proprietà e dati.
- **D7** Libreria di script personali riusabili tra documenti (come gli stencil), oppure solo script dentro il documento.
- **D8** Etichette spostabili a mano: servono già nella prima versione?
- **TODO (2026-12-12) Importa CSV:** un comando «Importa CSV…» nella barra dei Comandi delle Computed shape con dati, gestito come procedura di importazione: si sceglie il file, si vede un'anteprima delle colonne e si indica quale colonna dà le etichette e quale i valori (per i grafici a più serie, una o più colonne di valori). Oggi i dati si possono già incollare nella tabella dell'inspector da un foglio di calcolo o da un CSV (tabulazioni, `;` o `,`; la prima riga con i nomi delle colonne viene saltata), ma le colonne devono essere già nell'ordine giusto.
