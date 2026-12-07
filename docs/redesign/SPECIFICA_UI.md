# Editor Diagrammi (OmniGraffle per Tauri): specifica UI e navigazione

Riferimento visivo: `Editor Diagrammi Redesign.dc.html`, Turno 6 (schermate 6a–6m) e `screenshots/*.png`.
Finestra di riferimento: 1440 × 880 px.

---

## 1. Struttura della finestra

La finestra ha quattro zone fisse, da sinistra a destra sotto una barra superiore:

```
┌──────────────────────────── Barra superiore (42 px) ─────────────────────────────┐
├──────┬───────────────┬──────────────────────────────────────┬────────────────────┤
│ Rail │ Pannello sx   │ Area di disegno (canvas)             │ Inspector          │
│ 60px │ 264px         │ flessibile                           │ 292px              │
│      │ (opzionale)   │                                      │                    │
└──────┴───────────────┴──────────────────────────────────────┴────────────────────┘
```

- **Barra superiore**: controlli finestra, schede documento, azioni di file.
- **Rail strumenti** (sempre visibile): strumenti di disegno in alto, interruttori dei pannelli in basso.
- **Pannello sinistro**: Livelli, Stencil oppure Comandi. Ne è aperto al massimo uno; se nessuno è attivo il pannello è chiuso e il canvas si allarga.
- **Canvas**: mostra l'area attiva su una superficie a puntini.
- **Inspector** (sempre visibile): contenuto in funzione della selezione corrente.

Regola di base: **ogni pannello mostra una sola funzione**. Livelli non contiene stencil, Stencil non contiene comandi, l'Inspector non contiene navigazione.

### 1.1 Barra superiore

Da sinistra:
1. Semafori della finestra (12 px, gap 8).
2. Scheda del documento attivo (icona `schema` blu, nome, `close`), larghezza minima 180 px. La scheda attiva ha lo sfondo della finestra e si fonde con il contenuto sotto.
3. `+` nuova scheda.
4. Spazio flessibile (zona di trascinamento della finestra).
5. Gruppo azioni, gap 4, testo 12 px:
   - `undo`, `redo` (redo grigio #B0B0B5 se non disponibile), pulsanti icona 28 × 28.
   - Separatore verticale 1 × 18.
   - **Apri** (`folder_open`), **Salva** (`save`; punto blu 6 px se ci sono modifiche non salvate).
   - Separatore.
   - **Esporta** (`ios_share`), stesso stile di Apri e Salva.
   - Separatore.
   - **Impostazioni** (`settings`), pulsante icona 28 × 28.

Non c'è campo "Comandi rapidi" nella barra; i comandi vivono nel pannello Comandi.

### 1.2 Rail strumenti (60 px)

Voci 50 px di larghezza, icona 20 px + etichetta 9,5 px, raggio 8.

- **Strumenti** (in alto, uno attivo alla volta): Seleziona, Forma, Linea, Testo, Penna.
- Spazio flessibile.
- Etichetta "PANNELLI" (9 px, #A0A0A5).
- **Pannelli** (interruttori, mutuamente esclusivi): Livelli (`layers`), Stencil (`category`), Comandi (`menu`).

Stato attivo: sfondo `oklch(0.95 0.03 255)`, testo e icona `oklch(0.45 0.16 255)`.
Clic su un pannello attivo lo chiude; clic su un altro pannello lo sostituisce.

### 1.3 Pannello Livelli

Intestazione "Livelli" + `search`. Struttura ad albero:

- **Documento** (`tune`, nota "predefiniti"): il master che definisce i valori predefiniti delle aree.
- Separatore.
- **Area N** (miniatura 30 × 21, nome, formato es. "A4"), espandibile.
  - **Livello** (icona `layers`), espandibile.
    - Oggetti: miniatura 26 × 18 + nome + tipo (es. "testo", "forma").

Riga: altezza 28, raggio 6, indentazione 18 px per livello.
Riga selezionata: sfondo blu `oklch(0.56 0.16 255)`, testo e icone bianchi, note secondarie bianco 85%.

In fondo: barra comandi di livello (Area, Livello, Duplica, Proteggi, Elimina).

I **gruppi** sono un solo nodo: selezionare un membro seleziona tutto il gruppo.

### 1.4 Pannello Stencil

Intestazione "Stencil" + ricerca, gruppi di stencil (es. Flowchart) in griglia di tessere quadrate (raggio 8, bordo interno 1 px #E6E6EA).
Tessera selezionata: sfondo `oklch(0.95 0.03 255)`, bordo interno 2 px blu.
Nota in fondo al pannello: "Trascina sul canvas o fai doppio clic per inserire al centro."

### 1.5 Pannello Comandi

Elenco dei comandi dell'applicazione per categoria. Nella mappa di navigazione 6 non è rappresentato; resta valido il disegno del turno 5 (5e).

### 1.6 Canvas

- Sfondo #EDEDF0 con puntini `radial-gradient(#D2D2D8 1px, transparent 1px)` ogni 16 px.
- Area: foglio bianco centrato, ombra `0 0 0 1px rgba(0,0,0,.08), 0 6px 20px rgba(0,0,0,.06)`.
- Etichetta sopra il foglio: `description` + "Area 1 · A4 · mm", 11 px, #6E6E73.
- Zoom in basso a destra: `−`, percentuale, `+`, su pillola bianca raggio 10.

### 1.7 Inspector (292 px)

Sfondo #F7F7F9, bordo sinistro #E1E1E5, testo 12 px. Struttura sempre uguale:

1. **Intestazione**: icona 32 × 32 su fondo blu chiaro (raggio 8), titolo 13 px semibold, sottotitolo 11 px #6E6E73 (tipo dell'oggetto).
2. **Sezioni proprietà**, separate da bordo 1 px #E6E6EA:
   - chiusa: riga 11 px di padding, `chevron_right`, nome, valore riassuntivo a destra (eventuale campione colore 12 × 12);
   - aperta: sfondo bianco, `expand_more`, controlli.
3. **Aggiungi proprietà** (in fondo): chip tratteggiati `+ Nome` per le proprietà non ancora applicate all'oggetto.

Controlli ricorrenti:
- Controllo segmentato: alto 26, fondo #ECECF0, opzione attiva bianca con ombra `0 1px 1px rgba(0,0,0,.1)`.
- Campioni colore: cerchi 22 px; selezionato con anello blu 1,5 px a 2 px di distanza.
- Campi numerici: alti 26, fondo #ECECF0, etichetta grigia + valore.

Badge di ereditarietà (solo aree): "Ereditato" (`link`, grigio) oppure "Personalizzato" (`edit`, blu chiaro) + `restart_alt` per tornare al valore del Documento.

---

## 2. Contenuto dell'Inspector per tipo di selezione

| Selezione | Intestazione | Sezioni |
|---|---|---|
| Nessuna | Stato vuoto: icona `select`, "Nessuna selezione", suggerimento | – |
| Documento | `tune` · Documento · "Valori predefiniti per le nuove aree" | Dimensioni, Unità e griglia, … |
| Area | Area N · nome · numero livelli | Come Documento, ogni valore con badge Ereditato/Personalizzato |
| Forma | `crop_square` · nome · "Forma · tipo" | Geometria, Riempimento, Tratto, Testo, Connessioni + Aggiungi (Ombra, Immagine, Magneti, Dati oggetto) |
| Testo | `title` · testo · "Testo · libero" | Geometria, Testo (font, peso, allineamento, interlinea, colore) + Aggiungi (Riempimento, Tratto, Ombra, Link, Dati oggetto) |
| Linea | `conversion_path` · Connettore · "Linea · A → B" | Tratto, Punte, Percorso, Connessioni + Aggiungi (Etichetta, Ombra, Salti, Dati oggetto) |
| Multipla | `select_all` · "N oggetti" · "Proprietà comuni" | Chip dei tipi, Allinea e distribuisci (se ci sono forme o testi), Gruppo, solo proprietà comuni, Aggiungi |
| Creazione da strumento | `shapes` · Nuova forma | Stile iniziale, scorciatoie da tastiera in fondo |
| Creazione da stencil | `category` · nome stencil | Riepilogo dello stile iniziale |

### 2.1 Selezione multipla

- I **chip dei tipi** (es. "2 forme", "1 linea") mostrano la composizione. Clic su un chip: restringe la selezione a quel tipo. `×`: esclude quel tipo.
- Le proprietà mostrate sono l'**intersezione** dei tipi selezionati. Valori diversi tra oggetti: "Misto".
  - forme + linea → Tratto, + Ombra;
  - forme + testo → tutte le proprietà della forma;
  - solo forme → proprietà delle forme;
  - solo linee → Gruppo e proprietà delle linee (niente Allinea e distribuisci).
- Nessuna barra contestuale sul canvas durante la selezione multipla.

---

## 3. Selezione sul canvas

- **Selezione singola**: contorno blu 1,5 px a 4 px dall'oggetto, 8 maniglie quadrate 7 px (bianche, bordo blu).
- **Linea selezionata**: tratto blu 2 px; estremi a cerchio 9 px, punti di piegatura quadrati 6 px.
- **Selezione multipla**: ogni oggetto ha un contorno sottile a 3 px; un riquadro tratteggiato 1 px con 8 maniglie racchiude l'insieme.
- **Area di selezione** (trascinamento con Seleziona): rettangolo tratteggiato blu con riempimento blu al 6%. Come in OmniGraffle, **basta toccare una parte di un oggetto** per selezionarlo.
- **Gruppi**: comportamento unitario, la selezione di un membro seleziona tutto il gruppo.
- **Barra contestuale** (opzionale, 6d1): pillola bianca centrata sopra l'oggetto singolo selezionato, con colore riempimento, spessore tratto, testo, link, ordine, altro. Si attiva da Impostazioni; non appare mai sulle selezioni multiple.

### 3.1 Creazione e ridimensionamento

- Trascinamento con lo strumento Forma: anteprima tratteggiata, etichetta nera con le dimensioni ("140 × 64 mm").
- **Guide di allineamento**: linee rosse verso i bordi e i centri degli altri oggetti, senza etichette testuali.
- **Corrispondenza delle dimensioni**: se larghezza o altezza coincidono con quelle di altri oggetti, appaiono barre di quota magenta `oklch(0.6 0.2 330)` con "=" sia sull'oggetto nuovo sia su quelli uguali. Barra orizzontale sopra = stessa larghezza; barra verticale a sinistra = stessa altezza. L'etichetta delle dimensioni aggiunge "= N oggetti". Vale anche durante il ridimensionamento.

---

## 4. Mappa di navigazione

Lo stato di partenza è sempre **6a**: nessun pannello, strumento Seleziona, Area 1 visibile, Inspector vuoto.

### Navigazione 1: pannelli di sinistra

| Da | Azione | A | Effetto |
|---|---|---|---|
| 6a | clic su Livelli | **6b** | Si apre Livelli; Inspector vuoto |
| 6b | clic su Documento | **6b1** | Documento evidenziato; Inspector con i predefiniti |
| 6b | clic su Area 1 | **6b2** | Area evidenziata in Livelli e sul canvas (anello blu 2 px, etichetta blu); Inspector con proprietà area |
| 6a | clic su Stencil | **6c** | Si apre Stencil; Inspector vuoto |

Ritorno: clic sullo stesso pulsante del rail → pannello chiuso (6a). Clic sul canvas vuoto → deseleziona (6b).

### Navigazione 2: selezione singola

Pannello sinistro chiuso.

| Da | Azione | A |
|---|---|---|
| 6a | clic su un box | **6d** – Inspector della forma |
| 6d | barra contestuale attiva | **6d1** – stessa selezione con barra sopra l'oggetto |
| 6a | clic su un testo | **6e** – Inspector del testo |
| 6a | clic su una linea | **6e1** – Inspector della linea |

### Navigazione 3: selezione multipla

| Da | Azione | A |
|---|---|---|
| 6a | area di selezione su forme e freccia | **6f** – forme + linea |
| 6a | area di selezione su testo e una forma | **6g** – forma + testo |
| 6a | ⇧-clic su singole forme | **6h** – solo forme (la freccia resta fuori) |
| 6a | ⇧-clic su più connettori | **6i** – solo linee |

Da qualunque stato multiplo: clic su un chip di tipo → selezione ristretta (può diventare singola: 6d, 6e, 6e1). `Esc` o clic sul vuoto → 6a.

### Navigazione 4: creazione

| Da | Azione | A |
|---|---|---|
| 6a | strumento Forma + trascinamento | **6l** – anteprima, guide, quote "=", Inspector con Stile iniziale e scorciatoie |
| 6c | trascina lo stencil Decisione sull'area | **6m** – stencil applicato e selezionato, Inspector con riepilogo dello stile |

Al rilascio del trascinamento (6l) la forma è creata e selezionata: si passa a 6d. Dopo 6m un clic sul canvas vuoto torna a 6c.

### Regole di transizione generali

- Pannelli sinistri: mutuamente esclusivi; aprirne uno chiude l'altro, la selezione sul canvas resta.
- Selezione: è **una sola** in tutta l'applicazione. Selezionare un oggetto sul canvas deseleziona Documento/Area in Livelli e viceversa.
- L'Inspector cambia solo in base alla selezione, mai in base al pannello aperto.
- Scorciatoie: `Esc` annulla creazione o deseleziona; `⇧` mantiene le proporzioni / aggiunge alla selezione; `⌥` crea dal centro; `⌘` disattiva l'aggancio.

---

## 5. Istruzioni di implementazione (Tauri)

### 5.1 Stack consigliato

- Tauri 2 con finestra senza decorazioni native (`decorations: false`, `titleBarStyle: "Overlay"` su macOS) per ospitare la barra superiore personalizzata; area di trascinamento con `data-tauri-drag-region` sullo spazio flessibile.
- Frontend: qualsiasi framework a componenti (React, Svelte, Solid). Canvas in SVG per gli oggetti e HTML assoluto per maniglie, guide e barre.
- Font: stack di sistema `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI Variable Text", "Segoe UI", Cantarell, "Noto Sans", system-ui, sans-serif`. Icone: **Material Symbols Rounded** (opsz 20–48, peso 300–500, FILL 0), incluse localmente nel bundle.

### 5.2 Token

| Token | Valore |
|---|---|
| accento | `oklch(0.56 0.16 255)` |
| accento testo | `oklch(0.45 0.16 255)` |
| accento tenue | `oklch(0.95 0.03 255)` |
| quota "=" | `oklch(0.6 0.2 330)` |
| guide | rosso `#E5484D` |
| testo | `#1D1D1F` / secondario `#6E6E73` / terziario `#8A8A8F` |
| finestra | `#FBFBFC` |
| barra superiore | `#EDEDF0` |
| rail | `#F4F4F6` |
| pannelli | `#F7F7F9` |
| sezione aperta | `#FFFFFF` |
| bordi | `#E1E1E5` (zone), `#E6E6EA` (sezioni), `#D6D6DB` (separatori) |
| campi | `#ECECF0` |
| canvas | `#EDEDF0`, puntini `#D2D2D8` / 16 px |
| raggi | 6 (righe, campi), 7 (pulsanti), 8 (rail, tessere, icone), 10 (finestra, zoom) |
| testo | 12 px base, 11 px secondario, 13 px titoli, 9,5 px rail |

### 5.3 Modello di stato

```ts
type Tool = "select" | "shape" | "line" | "text" | "pen";
type Panel = null | "layers" | "stencil" | "commands";
type Selection =
  | { kind: "none" }
  | { kind: "document" }
  | { kind: "area"; id: string }
  | { kind: "objects"; ids: string[] };    // gruppi espansi in membri
type Creation = null
  | { from: "tool"; rect: Rect; guides: Guide[]; matches: SizeMatch[] }
  | { from: "stencil"; stencilId: string };

interface UIState {
  tool: Tool; panel: Panel; selection: Selection; creation: Creation;
  contextBar: boolean;                      // Impostazioni
  activeArea: string;
}
```

L'Inspector è una funzione pura `inspectorFor(selection, creation, doc)`:
1. `creation` → pannello di creazione (6l/6m).
2. `none` → stato vuoto.
3. `document` / `area` → proprietà area con ereditarietà.
4. `objects` con 1 id → inspector del tipo.
5. `objects` con più id → calcola l'insieme dei tipi, interseca le proprietà, mostra "Misto" sui valori divergenti; Allinea e distribuisci solo se c'è almeno una forma o un testo.

### 5.4 Logica chiave

- **Hit test dell'area di selezione**: intersezione (non contenimento) tra il rettangolo e la geometria dell'oggetto; per le linee, intersezione con i segmenti del percorso.
- **Gruppi**: alla selezione, risalire al gruppo di livello più alto e selezionarne tutti i membri.
- **Ereditarietà aree**: ogni proprietà area è `{ value, inherited: boolean }`; se `inherited`, il valore si legge dal Documento. `restart_alt` reimposta `inherited = true`.
- **Corrispondenza dimensioni**: durante trascinamento o ridimensionamento, confrontare `w` e `h` con gli oggetti della stessa area (tolleranza 0,5 unità); restituire le liste degli oggetti con stessa larghezza e stessa altezza e disegnare le quote.
- **Guide**: confrontare bordi e centri con quelli degli altri oggetti (tolleranza 4 px a schermo), aggancio attivo salvo `⌘`.
- **Stencil**: drag-and-drop HTML5 dal pannello al canvas; al rilascio creare l'oggetto con lo stile dello stencil e selezionarlo.

### 5.5 Comandi Tauri

Apri, Salva, Esporta usano il plugin `dialog` (`open`, `save`) e il plugin `fs`; Esporta apre un menu formato (PDF, PNG, SVG). Impostazioni apre una finestra secondaria o un foglio modale con, tra le altre, l'opzione "Mostra barra contestuale".
