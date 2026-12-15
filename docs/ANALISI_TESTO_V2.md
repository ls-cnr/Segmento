# Testo nella versione 2: semplice, Markdown, LaTeX

Decisioni prese il 2026-12-15, prima del codice. Il formato del file è in FORMATO_OGCLONE §15.

## 1. Com'è oggi

- **Sullo schermo** il testo di una forma è HTML dentro l'SVG (`foreignObject`, `Render.textHTML`): un solo font, una dimensione, un colore e un allineamento per tutto il blocco.
- **Nelle esportazioni** (SVG, PDF, PNG, EPS) lo stesso testo è ridisegnato come testo SVG puro, riga per riga (`Render.textSVG`). Il PDF lo scrive un modulo nostro (`js/export.js`), che conosce solo tracciati e testo con i font base (regular, grassetto, corsivo, grassetto corsivo) e i glifi incorporati con opentype. Non sa leggere HTML.
- **Le etichette delle linee** hanno un'impaginazione propria (`lineLabelBox`), con quattro modi: semplice, fissata, con richiamo, lungo il percorso.
- **La distorsione** (`textEnvelope`) deforma ogni riga perché il testo riempia il contorno della forma.

## 2. Decisioni

### 2.1 Un solo strumento Testo, tre modi

Ogni testo (di una forma, di un oggetto testo, di un'etichetta di linea) ha un modo, `textMode`:

| Modo | Cos'è | Si modifica |
|---|---|---|
| `simple` (predefinito) | Come oggi: un font, una dimensione, un colore, un allineamento per tutto il blocco | Come oggi |
| `markdown` | Testo con stili diversi dentro lo stesso blocco, scritto in Markdown | **WYSIWYG**: si scrive il testo già formattato; il Markdown si salva dietro |
| `latex` | Un blocco che è una formula | **Sorgente + anteprima**: si scrive il LaTeX (in monospazio), il risultato si aggiorna mentre si scrive; fuori dalla modifica si vede solo il risultato |

- Lo strumento Testo crea testi semplici. Il modo si cambia dal riquadro Testo dell'inspector.
- Cambiare modo non tocca il testo: cambia come viene interpretato.

### 2.2 Nel file si salva il sorgente

- `text` contiene il testo così come è scritto: Markdown o LaTeX, accanto a `textMode`.
- Ricerca, dati dell'oggetto e lettori che non conoscono i modi vedono il sorgente. Un file 2.0 aperto da una versione 1.x mostra `\frac{a}{b}` come testo: non perde niente.

### 2.3 Formule: MathJax con uscita SVG

- MathJax produce **tracciati SVG puri, senza font**: lo stesso disegno va sullo schermo, in SVG, PDF, PNG, EPS e in .graffle come immagine. Nel PDF i tracciati passano per la strada che usano già le forme.
- **Scartato KaTeX:** produce HTML con i suoi font. Sullo schermo è ottimo, ma il nostro PDF non sa leggere HTML, e un SVG esportato dovrebbe portarsi dietro i font. Temml (MathML) ha lo stesso problema.
- **Prestazioni:** MathJax è più lento di KaTeX (qualche millisecondo a formula). Una cache per sorgente, dimensione e colore evita di ricalcolare le formule a ogni ridisegno. Dopo il caricamento la conversione è sincrona.
- **Peso:** circa 2 MB, inclusi nell'app (`js/vendor/mathjax`) perché funzioni offline. Si caricano solo al primo testo LaTeX o alla prima formula in un Markdown.
- **Errori:** una formula sbagliata si mostra come sorgente in rosso, con il messaggio di MathJax nel suggerimento. Non blocca il disegno.

### 2.4 Markdown: sottoinsieme e parser nostri

- **Cosa comprende:**
  - grassetto, corsivo, codice in linea, barrato;
  - titoli `#`, `##`, `###`;
  - elenchi puntati e numerati;
  - apice `^x^` e pedice `~x~`;
  - formule in linea `$…$` e su una riga a sé `$$…$$`, con lo stesso motore del modo LaTeX.
- **Cosa non comprende:** tabelle, immagini, HTML, link (da decidere, §3).
- **Parser nostro**, senza librerie. Il risultato è una lista di paragrafi fatti di tratti con il loro stile. È il «testo ricco» già previsto come primo punto della 2.0.
- **Impaginazione nostra:** va a capo per tratti di stile diverso e si esporta come testo SVG con un `tspan` per tratto. Nel PDF usa i font base, quindi l'esportazione resta vettoriale e il testo resta selezionabile.
- **Importazione da .graffle:** i testi RTF con più stili diventano Markdown. Oggi prendono lo stile del primo carattere.

### 2.5 Il riquadro Testo dell'inspector

In testa al riquadro c'è un segmento **Semplice · Markdown · LaTeX**. Sotto compare solo quello che vale per il modo scelto:

| Voce | Semplice | Markdown | LaTeX |
|---|:-:|:-:|:-:|
| Font | ✓ | ✓ (di base) | — |
| Dimensione | ✓ | ✓ (di base; i titoli più grandi in proporzione) | ✓ |
| Colore | ✓ | ✓ (di base) | ✓ |
| Grassetto, corsivo, sottolineato | ✓ | — (si scrivono nel testo) | — |
| Allineamento orizzontale e verticale | ✓ | ✓ | ✓ |
| Margini, a capo, ritaglio | ✓ | ✓ | margini |
| Interlinea | ✓ | ✓ | — |
| Spaziatura e crenatura | ✓ | — | — |
| Distorsione (envelope) | ✓ | — | — |
| **Adatta alla forma** (nuovo) | ✓ | — | — |
| Ombra del testo | ✓ | ✓ | ✓ |

### 2.6 Testo semplice: «Adatta alla forma» (distorsione vincolata)

- **Cosa fa:** non deforma il testo. Il motore sceglie la **misura più grande fra quelle di serie** con cui il testo, andando a capo, sta tutto nella forma.
- **Misure di serie:** 6, 7, 8, 9, 10, 11, 12, 13, 14, 18, 24, 36, 48, 64, 72, 96, 144.
- **Quando ricalcola:** quando cambiano la forma, la sua misura o il testo. La misura scelta si vede nel campo Dimensione, disattivato, con il suggerimento «scelta da Adatta alla forma».
- **Nel file:** è il quarto valore di `textFit`, che oggi vale `overflow`, `crop` o `resize`: `textFit: "size"`. Quindi esclude da sé gli altri tre.
- **Esclusioni:** distorsione e Adatta alla forma si escludono a vicenda.

## 3. Ancora da decidere (prima di ogni fase)

1. **Editor WYSIWYG del Markdown:**
   - scorciatoie: ⌘B grassetto, ⌘I corsivo, ⌘E codice, ⌘⇧X barrato?
   - trasformazioni mentre si scrive: `**` → grassetto, `- ` → elenco, `# ` → titolo?
   - come si inserisce una formula: `$…$` scritto a mano, oppure un comando che apre l'anteprima LaTeX?
2. **Colore e font di una parte del testo.** Il Markdown non li prevede, ma §15 li chiedeva (per esempio una parte in blu). Le strade sono un'estensione (`{.blu}` o `<span style>` limitato) oppure lasciarli fuori dalla 2.0.
3. **Sottolineato:** il Markdown non lo prevede (`<u>`?).
4. **Link:** cliccabili nelle esportazioni PDF e SVG?
5. **Etichette lungo il percorso** (modo «path»): un testo Markdown o LaTeX su una curva è difficile. Proposta: lungo il percorso solo testo semplice; un'etichetta Markdown o LaTeX usa gli altri tre modi.
6. **Esportazione .graffle:**
   - Markdown → RTF con gli stili;
   - LaTeX → immagine (PDF o PNG) con il sorgente nelle note, oppure solo il sorgente come testo?
7. **Testi generati:** i testi delle parti di uno Script (dagli attributi del profilo), delle classi UML e delle forme Computed restano semplici?
8. **Ordine delle fasi.** Proposta: (1) modello, formato e riquadro dell'inspector; (2) LaTeX con MathJax, schermo ed esportazioni; (3) Markdown: parser, impaginazione, esportazioni; (4) editor WYSIWYG; (5) Adatta alla forma; (6) etichette delle linee; (7) .graffle.
