# Pannello Stili riorganizzato e sagome personali — analisi

Stato: analisi e decisioni (2026-12-11); tutte le fasi fatte (2026-12-11). Riferimento visivo: il mockup «Turno 7 · pannello Stili» (schede 7a–7e).

## 1. Cosa c'è oggi

- Lo **stile** appartiene al documento (`doc.styleKit`, salvato e annullabile con lui) e si scambia come file **`.ocstyle`**: JSON con `format: "segmento-style"`, `version: 1`, nome, colori (un solo insieme o tre per riempimento, tratto e testo), font e l'elenco delle sagome che l'inspector propone (`js/stylekit.js`).
- Le **sagome** sono solo quelle incluse nell'app (`Model.SHAPE_NAMES`). Il pulsante «Importa sagome…» c'è ma è disattivato.
- Il modello sa già descrivere forme libere: `Custom` (un tracciato normalizzato nel riquadro 0..1, con curve) e `Compound` (più contorni).
- Il pannello è un'unica colonna sempre aperta: testo introduttivo, nome, colori, 16 caselle di font tutte spuntate, griglia delle sagome tutte azzurre, Salva e Carica in fondo, fuori vista.

## 2. Il pannello nuovo (mockup)

Stesse dimensioni (264 px, altezza della finestra). Il pannello definisce le scelte che l'inspector propone: colori, font e sagome. Le tre parti diventano **sezioni richiudibili come nell'inspector**, con un riepilogo quando sono chiuse, e nome, file e ripristino stanno in un solo menu in cima.

- **Testata (7e):** una scheda «Aa · Predefinito · Stile di questo documento» con la freccia. Apre il menu dello stile:
  - **Stili recenti:** gli stili inclusi e gli ultimi usati (§5.3), con la spunta su quello attuale;
  - **Rinomina…**, **Salva su file…**, **Carica da file…**, **Ripristina lo stile predefinito**.
- **Colori (7a, 7a1, 7b):**
  - chiusa: i primi colori come pallini e «+N»; aperta: la palette (16 colori);
  - un interruttore «Colori diversi per riempimento, tratto e testo». Acceso, mostra tre palette con le schede Riempimento / Tratto / Testo; spegnendolo restano i colori di Riempimento;
  - un clic su un colore lo seleziona: nome, valore esadecimale, «Usato da N oggetti» e **Seleziona** (seleziona quegli oggetti), il cestino per toglierlo;
  - **+** apre il selettore del nuovo colore: colori standard, selettore classico, codice esadecimale, Annulla / Aggiungi; «Selettore di sistema…» apre quello del sistema;
  - i colori si riordinano trascinandoli;
  - suggerimento: «Ogni palette compare solo nella sezione corrispondente dell'inspector».
- **Font (7c):**
  - chiusa: «Helvetica, Arial +14»; aperta: l'elenco ordinato dei font del selettore, ognuno scritto nel suo carattere;
  - «in uso» accanto a quelli usati nel documento; × al passaggio del mouse per toglierlo;
  - **+ Aggiungi font** apre una ricerca tra i font installati: Invio aggiunge, «già presente» per quelli che ci sono;
  - ordine modificabile trascinando.
- **Sagome (7d):**
  - chiusa: le prime sagome e «+N»; aperta: la griglia delle sagome del selettore Forma;
  - si riordinano trascinando, × al passaggio del mouse le toglie, **+** ne aggiunge dalla libreria;
  - **Importa…** (nel mockup «Importa SVG…»: diventa più ampio, §3).
- **Ogni modifica**, compreso il caricamento di uno stile, è **un passo di ⌘Z**: non serve chiedere conferma nel pannello.

## 3. Sagome personali: le decisioni

### 3.1 La definizione di una sagoma (formato nostro, non SVG)

SVG descrive un disegno ma non quello che serve a una sagoma di Segmento: dove si agganciano le linee, dove va il testo, quale parte prende il riempimento, se le proporzioni sono fisse. Può anche contenere ciò che Segmento non usa (sfumature complesse, trasformazioni, testi, immagini, script). Quindi la sagoma ha una **definizione nostra**, e SVG è solo una porta d'ingresso.

```json
{
  "id": "valvola",
  "name": "Valvola",
  "keepAspect": false,
  "parts": [
    { "id": "corpo", "box": [0, 0, 1, 1], "geometry": { "shape": "Custom", "points": [[0, 0, 0], [1, 1, 0]], "closed": true },
      "role": "body", "style": null, "text": null }
  ],
  "magnets": [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]],
  "textBox": [0.1, 0.1, 0.8, 0.8]
}
```

- **Coordinate** tutte nel riquadro 0..1: la sagoma si adatta alla misura della forma (o tiene le proporzioni con `keepAspect`).
- **`parts`:** una o più parti. `geometry` è una sagoma inclusa (`"Circle"`, …), `Custom` o `Compound`. `role`: `body` (riempimento e tratto) o `detail` (solo tratto, es. l'ellisse in cima al cilindro).
- **`style`:** `null` in una sagoma semplice (prende lo stile dall'inspector); in una sagoma **a più parti** (§3.3) ogni parte tiene il suo stile (riempimento, tratto, testo) e il suo `text`.
- **`magnets`** e **`textBox`** facoltativi: senza, i quattro punti medi dei lati e il riquadro intero.

### 3.2 Il file `.ocshapes` — deciso

Un file JSON con una o più sagome, una piccola libreria: `{ "format": "segmento-shapes", "version": 1, "shapes": [ … ] }`.

- **Importa…** (sezione Sagome) accetta `.ocshapes`, `.ocstyle` (ne prende le sagome personali) e `.svg`, convertito in una sagoma con un resoconto di ciò che si perde (testi, immagini, sfumature).
- **Esporta…** salva in `.ocshapes` le sagome personali scelte.
- **Salva come sagoma**, dalla selezione (menu contestuale e sezione Sagome): una forma diventa una sagoma semplice, un gruppo una sagoma a più parti (§3.3).

### 3.3 Un gruppo diventa una sagoma a più parti — deciso

Un gruppo con più colori **resta un gruppo**: inserito come sagoma, è un gruppo di cui l'utente può ispezionare e modificare le singole parti, con i loro colori. Una forma singola dà invece una sagoma semplice, che prende riempimento e tratto dall'inspector come Rettangolo o Stella.

### 3.4 Riferimento o copia, scelti all'inserimento — deciso

Si possono avere entrambi. Quando si inserisce una sagoma personale, in alto compare un popup con le due opzioni:

- **Collegata (riferimento):** la definizione sta una volta nel documento e la forma la richiama per `id`. Correggere la sagoma (es. spostare un magnete) aggiorna tutte le forme collegate.
- **Copia indipendente:** la forma riceve una copia della geometria (`Custom`, o un gruppo normale per una sagoma a più parti) e non ha più legami con la definizione.

**Nel file `.oc` (formato 1.1):**
- le definizioni usate stanno in `doc.shapes`;
- una forma collegata ha `sagoma: "<id>"` e tiene anche il suo contorno come `Custom`, così la Segmento 1.0 la disegna comunque (conserva il campo sconosciuto e lo riscrive salvando);
- una sagoma riferita a più parti è un **gruppo** chiuso (non si entra nelle parti) con `sagoma: "<id>"` e le parti come forme normali: la 1.0 vede il gruppo così com'è.
- `.ocstyle` passa alla **versione 2**: porta con sé le definizioni delle sagome personali del suo elenco, così uno stile è completo da solo.

## 4. Lo stile intero: `.ocstyle` resta, versione 2

- JSON, come oggi: è leggibile, piccolo e non contiene dati binari.
- **I font non si incorporano** (licenze e peso): sono nomi. Caricando uno stile con un font che manca sul computer, la sezione Font lo segna «non installato» e il testo usa il font di riserva.
- **Novità della versione 2:** le sagome personali (§3.1) e l'ordine di font e sagome. La 1.0 legge una versione 2 ignorando ciò che non conosce (da verificare con la build della 1.0.0).
- Un contenitore ZIP (come `.oc`) servirà solo se un giorno si incorporeranno font o immagini.

## 5. Decisioni prese (2026-12-11)

1. Sagome personali condivise come file **`.ocshapes`**.
2. Inserendo una sagoma personale si sceglie **collegata o copia**, con un popup.
3. Un **gruppo** diventa una sagoma **a più parti** che resta un gruppo ispezionabile, con i colori delle parti.
4. Menu dello stile: **stili inclusi + recenti**. Gli inclusi (Blueprint, Pastello, Monocromo) arrivano con l'app; i recenti sono gli ultimi stili usati o caricati, ricordati nel browser o nell'app come la libreria dei profili. Un clic dà quello stile al documento (un passo di ⌘Z).

## 6. Decisioni su popup, parti e modifica (2026-12-11)

- **S1. Il popup «collegata o copia».** Dopo l'inserimento di una sagoma personale compare in alto un popup con le due scelte, **Copia** e **Riferimento**. È già scelta l'ultima usata, che il sistema ricorda; un clic sull'altra cambia l'inserimento appena fatto (sempre un solo ⌘Z). Il popup scompare appena si clicca altrove.
- **S2. Cosa diventa la forma inserita.**
  - **Copia:** si copiano il gruppo e la sua composizione. Il risultato è un gruppo normale (o una forma `Custom` per una sagoma semplice): ogni parte si sposta, si deforma e si ricolora liberamente.
  - **Riferimento:** la forma è un **oggetto unico e non modificabile** dentro. Si sposta, si ridimensiona e si ruota come un tutto, e le linee si agganciano ai suoi magneti; le parti non si selezionano e non si ricolorano. Una sagoma semplice collegata prende comunque riempimento e tratto dall'inspector, come Rettangolo o Stella.
- **S3. Modificare una sagoma.** Una forma **copiata** si modifica come gruppo. Una forma **riferita** non si modifica: per cambiare la sagoma si lavora su una copia e la si salva di nuovo con **Salva come sagoma** e lo stesso nome, scegliendo «Sostituisci». Le forme collegate si aggiornano alla nuova definizione.
- **S4. Stili inclusi.** Blueprint, Pastello e Monocromo; altri si potranno aggiungere in seguito.

## 7. Fasi

| Fase | Cosa | Prova |
|---|---|---|
| 1 ✓ | Pannello riorganizzato: sezioni richiudibili, menu dello stile, colori (selezione, uso, selettore, riordino), font (in uso, ricerca, riordino), sagome (riordino, ×, +) | i test della sezione Stili rifatti sul pannello nuovo |
| 2 ✓ | Stili inclusi e recenti nel menu | cambio di stile con ⌘Z |
| 3 ✓ | Sagome personali semplici: definizione, «Salva come sagoma», `.ocshapes`, importazione SVG, `doc.shapes` nel `.oc` 1.1, `.ocstyle` versione 2 | una sagoma da una forma e da un SVG, salvata e riaperta; prova con la 1.0.0 |
| 4 ✓ | Copia o riferimento: popup che ricorda l'ultima scelta, riferimento come oggetto chiuso, sostituzione di una sagoma | sostituire una sagoma aggiorna le forme riferite e non le copie |
| 5 ✓ | Sagome a più parti (gruppi): copia come gruppo, riferimento come oggetto chiuso | un semaforo come sagoma, copia modificabile, riferimento no |
| 6 ✓ | Esportazioni: SVG, PDF, OmniGraffle (forme collegate come tracciati o gruppi normali) | `.graffle` riaperto |

## 8. Note di realizzazione (fasi 1 e 2)

- Il pannello è in `js/stylekit.js` (`render`, `menu`, `newColorPop`, `fontPop` e gli eventi); lo stile grafico in `css/modern.css` (regole `.sk-*`).
- Colori: un clic seleziona; il riquadro sotto mostra nome (facoltativo, salvato in `styleKit.names`, compare anche nei campioni dell'inspector), codice, cestino e «Usato da N oggetti» con Seleziona (oggetti dell'area corrente). Cambiare il codice non ricolora gli oggetti che usano quello vecchio.
- L'interruttore «Colori diversi…» acceso copia la palette unica nelle tre; spento tiene quella di Riempimento.
- Nuovo colore: 32 colori standard, quadrato saturazione/luminosità, tinta, codice; «Selettore di sistema…» apre quello del sistema operativo. Un codice scritto o un colore standard entrano esatti.
- Font: la ricerca prova un elenco di circa 80 font comuni e tiene quelli installati (il browser non dà l'elenco dei font); un nome non trovato si può comunque aggiungere scrivendolo per intero. «in uso» = usato da un oggetto del documento.
- Sagome: + apre le sagome della libreria non ancora scelte; l'inspector le mostra nell'ordine del pannello. «Importa sagome…» resta disattivato fino alla fase 3.
- Le sezioni aperte e chiuse si ricordano su questo computer (`segmento.styles.open`); gli stili recenti (al massimo 6) in `segmento.styles.recent`. Entrano tra i recenti lo stile caricato da file, quello salvato su file e quello lasciato scegliendone un altro.
- Stili inclusi: Blueprint, Pastello, Monocromo (tabella `INCLUDED`); se ne aggiungono altri lì.

## 9. Note di realizzazione (fase 3)

- Il codice è in `js/shapelib.js` (`ShapeLib`): validazione delle definizioni, `fromObject`, `fromSVG`, lettura dei file, `merge`, `apply`. Il formato è nella §19 di docs/FORMATO_OGCLONE.md.
- **Salva come sagoma…** (sezione Sagome) è attivo con una sola forma selezionata (non una linea, un testo, un gruppo o una Computed shape). Chiede il nome; se esiste già una sagoma con quel nome il pulsante diventa **Sostituisci**: la definizione cambia contorno e tiene nome e `id`, e le forme collegate lo seguono tenendo il loro riquadro. La forma di partenza resta collegata alla sagoma.
- Il selettore Forma dell'inspector mostra le sagome personali dello stile (e quella della selezione); sceglierne una dà alla forma il contorno e il collegamento (`o.sagoma`); scegliere una sagoma inclusa lo toglie. L'inspector chiama la forma col nome della sagoma.
- **Importa…** accetta `.ocshapes`, `.ocstyle` versione 2, un documento `.oc` (le sue sagome) e SVG. Dall'SVG i contorni vengono campionati, semplificati e adattati al riquadro (con un solo contorno una forma `Custom`, con più contorni una `Compound`, che tiene i buchi); proporzioni fisse. Testi, immagini, sfumature, colori e linee aperte tra i contorni si perdono, e l'avviso lo dice. Prima di leggere l'SVG si tolgono script, contenuti esterni, gestori di eventi e collegamenti.
- **Esporta…** salva le sagome personali dello stile in `<nome dello stile>.ocshapes`.
- **×** su una sagoma personale la toglie dallo stile, e dal documento se nessuna forma la usa.
- Le sagome a più parti di un file importato si saltano, con un avviso (fase 5). Non ancora: il riquadro del testo (`textBox`).
- Dalla fase 4 la forma da cui si salva una sagoma resta una forma libera (non collegata): è la «copia su cui si lavora» di S3.

## 10. Note di realizzazione (fase 4)

- **Inserire una sagoma:** doppio clic su una sagoma del pannello (al centro del disegno visibile) o trascinarla sul disegno (dove la si lascia); misura 100 pt sul lato lungo, con le proporzioni della sagoma. Le sagome incluse si inseriscono allo stesso modo, senza popup.
- **Popup** in alto al centro del disegno, dopo ogni inserimento di una sagoma personale e dopo averla scelta nel selettore Forma: nome della sagoma, **Copia | Riferimento** con l'ultima scelta accesa (la prima volta Riferimento; ricordata in `segmento.sagoma.mode`). Un clic sull'altra cambia le forme appena inserite nello stesso passo di ⌘Z; un clic altrove o Esc lo chiude.
- **Riferimento:** la forma ha `sagoma`, segue la sagoma quando viene sostituita e il suo contorno non si modifica (niente Editor punti). L'inspector lo dice sotto il selettore Forma e offre **Rendi copia** (un passo di ⌘Z), che toglie il collegamento e tiene il contorno. Stile, testo, misura, rotazione e magneti restano modificabili; scegliere una sagoma inclusa toglie il collegamento.
- **Copia:** una forma normale col contorno della sagoma, senza legami.

## 11. Note di realizzazione (fase 5)

- **Salva come sagoma** è attivo anche con un gruppo intero selezionato (non un oggetto complesso). Ogni forma o testo del gruppo diventa una parte con contorno, stile e testo; il riquadro della sagoma è quello del gruppo, con le proporzioni fisse. Linee, Computed shape e immagini restano fuori, e il messaggio lo dice. Se resta una sola parte, la sagoma è semplice.
- L'icona di una sagoma a più parti disegna tutte le parti. Le sagome a più parti non sono nel selettore Forma dell'inspector (non si applicano a una forma sola): si inseriscono dal pannello, con doppio clic o trascinamento.
- **Copia:** un gruppo normale con il nome della sagoma; ci si entra con un secondo clic, come in ogni gruppo.
- **Riferimento:** un gruppo chiuso (`group.sagoma`). Un secondo clic non entra nelle parti; l'inspector mostra il nome della sagoma, solo il riquadro Gruppo, la nota «le parti vengono dalla sagoma» e **Rendi copia**. Non valgono riempimento, tratto, testo, Editor punti e operazioni sulle forme; si sposta, si ridimensiona, si ruota e si separa (Separa lo rende un insieme di forme libere).
- **Sostituisci** con un gruppo e lo stesso nome rifà le parti dei riferimenti nel loro riquadro e al loro posto nel livello; le linee agganciate alle parti vecchie restano dove sono ma si staccano. Una sagoma semplice e una a più parti non si sostituiscono a vicenda (messaggio).
- I file `.ocshapes`, `.ocstyle` e `.oc` portano ora anche le sagome a più parti.

## 12. Note di realizzazione (fase 6)

- Copie e riferimenti sono forme e gruppi normali, con il loro contorno: SVG, PDF, EPS e immagini li disegnavano già correttamente, fori compresi. La fase è stata soprattutto una verifica (caso 5.37).
- **`.graffle`:** OmniGraffle non ha sagome personali; i riferimenti diventano forme e gruppi normali e il resoconto dell'esportazione lo dice («Sagome personali: i riferimenti sono diventati forme e gruppi normali…»). Il documento in Segmento non cambia.
- Limite già noto, non specifico delle sagome: una forma `Compound` in `.graffle` tiene solo il contorno principale (i fori si perdono, con il loro avviso).

