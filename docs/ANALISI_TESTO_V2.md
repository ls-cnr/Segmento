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

### 2.2 Nel file si salva il sorgente (formato 1.2)

- `text` contiene il testo così come è scritto: Markdown o LaTeX, accanto a `textMode`.
- Ricerca, dati dell'oggetto e lettori che non conoscono i modi vedono il sorgente. Un file con formule aperto da una versione 1.x mostra `\frac{a}{b}` come testo: non perde niente.
- **Versione 1.2, non 2.0.** Un lettore 1.x rifiuta un file con versione maggiore più alta e apre con un avviso una minore più alta. Solo con 1.2 il file si apre ancora.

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

## 3. Decisioni del 2026-12-15 (secondo giro)

1. **Editor WYSIWYG del Markdown:** sì, con scorciatoie e trasformazioni mentre si scrive:
   - ⌘B grassetto, ⌘I corsivo, ⌘U sottolineato, ⌘E codice, ⌘⇧X barrato;
   - `**testo**` → grassetto, `*testo*` → corsivo, `` `testo` `` → codice, `- ` o `* ` a inizio riga → elenco puntato, `1. ` → elenco numerato, `# ` → titolo.
   - Come si inserisce una formula si decide nella fase 4.
2. **Colore e font:** unici per tutto il blocco, anche nel Markdown. Niente colori o font per una parte del testo.
3. **Sottolineato:** sì, scritto `++testo++` nel sorgente.
4. **Link:** no, almeno per ora.
5. **Etichette lungo il percorso:** solo testo semplice. Un'etichetta Markdown o LaTeX usa gli altri tre modi.
6. **Esportazione .graffle delle formule:** come immagine. Il Markdown diventa RTF con gli stili.
7. **Testi generati** (parti degli Script, classi UML, forme Computed): restano semplici.
8. **Ordine delle fasi:**
   1. modello, formato e riquadro Testo;
   2. LaTeX con MathJax, sullo schermo e nelle esportazioni;
   3. Markdown: parser, impaginazione, esportazioni;
   4. editor WYSIWYG;
   5. Adatta alla forma;
   6. etichette delle linee;
   7. .graffle.

**Conseguenza sul riquadro Testo (§2.5):** nel modo Markdown grassetto, corsivo e sottolineato si scrivono nel testo; font e colore valgono per tutto il blocco.

## 4. Stato delle fasi

| Fase | Stato |
|---|---|
| 1. Modello, formato, riquadro Testo | Fatta il 2026-12-15:<br>• `textMode` sugli oggetti; `App.textModeOf` e `App.textModeFixed` (testi generati sempre semplici);<br>• file 1.2 con riparazione;<br>• segmento Semplice · Markdown · LaTeX in testa al riquadro Testo, con le voci di ciascun tipo (§2.5): niente segmento per i testi generati; lungo il percorso solo Semplice.<br>Markdown e LaTeX si disegnano ancora come testo semplice (il sorgente). |
| 2. LaTeX con MathJax | Fatta il 2026-12-15:<br>• MathJax 3.2.2 (`tex-svg-full`, Apache-2.0) in `js/vendor/mathjax`, caricato al primo testo LaTeX (`js/math.js`); ogni formula è convertita una volta e tenuta in ems;<br>• la formula si disegna come tracciati nella forma (allineamento, margini, colore, dimensione, ombra del testo, «Ritaglia») e nell'etichetta di una linea;<br>• finché il motore non è caricato si vede il sorgente, poi si ridisegna da sola; con un errore il sorgente è rosso e il riquadro Testo dice il messaggio;<br>• modifica: sorgente in monospazio e anteprima sotto, che segue quello che si scrive;<br>• un testo libero si misura sulla formula;<br>• SVG, PDF, EPS, PNG e l'anteprima del file aspettano il motore e contengono i tracciati. |
| 3. Markdown | Fatta il 2026-12-15 (disegno; la scrittura WYSIWYG è la fase 4):<br>• `js/markdown.js`: titoli `#`–`###`, elenchi `-`/`*` (rientro di 2 spazi per livello) e numerati, paragrafi (riga vuota), **grassetto**, *corsivo*, ++sottolineato++, `codice` (Menlo, Courier nel PDF, fondo leggero), `$…$` e `$$…$$`, `\` per tenere un segno;<br>• ogni a capo resta un a capo, come nel testo semplice;<br>• impaginato qui e disegnato come testo SVG più i tracciati delle formule, uguale sullo schermo e nelle esportazioni;<br>• nella forma: margini, allineamento, a capo, posizione verticale, ritaglio, ombra; testo libero misurato sul testo impaginato; etichette di linea con righe centrate;<br>• una formula sbagliata è il suo sorgente in rosso; MathJax si carica solo se il testo ha una formula. |
| 4. Editor WYSIWYG | Fatta il 2026-12-15 (`js/md-editor.js`):<br>• l'editor mostra il Markdown formattato, un blocco per riga; alla conferma il sorgente si ricostruisce (senza cambiamenti torna identico);<br>• ⌘B, ⌘I, ⌘U, ⌘E (codice), ⌘⇧X (barrato, `~~x~~`, aggiunto al Markdown);<br>• mentre si scrive: `# ` `## ` `### `, `- ` `* `, `1. ` a inizio riga; `**x**`, `*x*`, `++x++`, `~~x~~`, `` `x` ``, `$x$`, `$$x$$`;<br>• Invio continua l'elenco, Invio su una voce vuota la rende paragrafo, Tab e ⇧Tab rientrano, Backspace all'inizio di un titolo o di una voce la rende paragrafo;<br>• **formule:** si scrivono `$…$` e diventano formula alla chiusura; un clic le riapre come sorgente;<br>• i segni scritti come lettere (`2*3`, `a_b`) si salvano protetti con `\\`; incolla solo testo. |
| 5. Adatta alla forma | Fatta il 2026-12-15:<br>• quarta voce di «Testo» nella Posizione del testo (`textFit: "size"`);<br>• misure di serie 6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 42, 48, 60, 72, 96, 120, 144: si sceglie la più grande con cui il testo sta nei margini, a capo senza spezzare le parole (o una riga per riga senza «A capo»); se non ci sta nemmeno a 6 resta 6;<br>• calcolata quando si disegna (con cache), quindi segue la forma quando cambia; la misura del testo resta nel file;<br>• vale per semplice, Markdown e LaTeX; non con la distorsione;<br>• il campo dimensione è bloccato e mostra la misura scelta; la modifica avviene alla stessa misura; esportazioni con la misura scelta. |
| 6. Etichette delle linee | Fatta il 2026-12-15:<br>• il tipo di testo si sceglie nel riquadro Testo anche per l'etichetta (fase 1); Markdown e LaTeX si disegnano nei modi semplice, fissata (la formula ruota con la linea) e con richiamo (fasi 2–3);<br>• «Lungo il percorso» solo per il testo semplice, nei due versi: con un'etichetta Markdown o LaTeX la voce è spenta con il motivo; un file che la chiede per un testo non semplice disegna l'etichetta come semplice e nasconde le voci del percorso;<br>• la modifica dell'etichetta usa l'editor del suo tipo (formattato per il Markdown, sorgente e anteprima per il LaTeX);<br>• il riquadro dell'etichetta, con cui si seleziona e si trascina, ha la misura della formula o del testo impaginato. |
| 7. .graffle | Fatta il 2026-12-15:<br>• il testo Ricco diventa RTF con i suoi stili: titoli più grandi e in grassetto, grassetto, corsivo, sottolineato, barrato, codice in Menlo, elenchi con il punto o il numero scritto e il rientro;<br>• le formule (testi Formula, testi Ricchi con formule, etichette Formula) diventano immagini PNG trasparenti della forma, disegnate come in Segmento, con un avviso nel resoconto; una formula con un errore resta il suo sorgente come testo;<br>• «Adatta il testo alla forma» scrive la misura con cui il testo è disegnato;<br>• da verificare in OmniGraffle. |

## 5. Correzioni dopo la fase 6 (2026-12-15)

- **Nomi dei tipi.** Semplice · Ricco · Formula (in inglese Simple · Rich · Math). Nel file i valori restano `markdown` e `latex`.
- **«Comportamento» del testo** (prima si chiamava «Testo», in Posizione del testo) ha cinque voci:
  1. Fuori dalla forma;
  2. Ritaglia alla forma;
  3. Adatta la forma al testo;
  4. Adatta il testo alla forma;
  5. Distorci nella forma.
  - La quinta voce è la distorsione con involucro, che prima era una casella del riquadro Testo. Vale solo per il testo semplice.
  - Nel file resta `textEnvelope`, quindi il formato non cambia.
- **«Ritaglia alla forma» sullo schermo.** Prima tagliava al riquadro della forma, e con un rettangolo sembrava uguale a «Fuori dalla forma». Ora taglia al contorno, come facevano già le esportazioni.
- **Cambio di tipo.** Cosa succede al testo:
  - **Semplice → Ricco:** restano le stesse lettere. I segni che il Markdown leggerebbe (`*`, `#`, `$`…) restano lettere. Se tutto il blocco era grassetto, corsivo o sottolineato, lo diventa il testo Markdown.
  - **Semplice ↔ Formula:** il testo non cambia, perché è già il sorgente.
  - **Ricco → Semplice:** si tiene il testo letto. Titoli e paragrafi diventano righe, gli elenchi usano «• » e i numeri, le formule restano `$…$`. Uno stile su tutto il testo torna stile del blocco; uno stile su una sola parte si perde.
  - **Ricco → Formula:** un testo fatto di una sola formula diventa quella formula; altrimenti si tiene il testo letto, come per Semplice.
  - **Formula → Ricco:** la formula diventa una riga `$$…$$`.
  - Ogni cambio si annulla con ⌘Z.
- **Sorgente del testo Ricco.** Durante la modifica, ⇧⌘M o il pulsante «Sorgente Markdown» sopra l'editor mostrano il sorgente in monospazio, e un secondo comando torna al testo formattato. Si può confermare la modifica da entrambe le viste.
- **Etichetta lungo il percorso.** Sceglierla rende l'etichetta Semplice (il testo resta) e toglie la scelta del tipo. Un file che chiede il percorso per un'etichetta Ricca o Formula si apre con l'etichetta semplice, cioè non lungo il percorso, e lo segnala nel resoconto.
- **Etichetta nella barra dei Comandi.** «Aggiungi etichetta» o «Modifica etichetta» è il primo comando della linea; il pulsante nell'inspector non c'è più.
