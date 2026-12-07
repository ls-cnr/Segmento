# OmniClone — Verifica Set Image ed etichette ancorate alle linee

4 dicembre 2026. **Entrambe le segnalazioni corrette e verificate nei percorsi provati. Sette test mirati superati in ciascun ambiente, senza errori runtime.**

## Set Image — F24

**Causa:** il comando ridimensionava automaticamente i box vuoti con riempimento bianco in base alle dimensioni dell’immagine. Le precedenti prove di importazione tramite drop non verificavano questo comando.

**Correzione:** Set Image conserva posizione, larghezza e altezza del box. L’immagine usa le dimensioni del contenitore nella modalità Stretch predefinita. Il comando applica il risultato agli oggetti scelti inizialmente anche se cambia la selezione durante il caricamento; non modifica oggetti nel frattempo bloccati, rimossi o sostituiti da un altro documento.

| Test mirato | Esito nativo | Esito web |
| --- | --- | --- |
| Box bianco vuoto 85×145, immagine 240×60, geometria e Undo/Redo | PASS | PASS |
| Selezione multipla con box di dimensioni/colori diversi, cambio selezione durante scelta e round trip del documento | PASS | PASS |
| Blocco dell’oggetto o nuovo documento durante caricamento | PASS | PASS |

Il controllo indipendente trova un’immagine SVG di **85×145** nel box originale e verifica nel PNG i colori delle tre aree della fixture, inclusa la zona trasparente. Il box non assume il rapporto 240×60 dell’immagine.

## Etichette ancorate alle linee — F25

**Causa:** il modello e il menu contestuale consentivano un’etichetta interna, ma lo strumento Testo escludeva le linee e creava un testo indipendente. I test precedenti inserivano le label direttamente nel modello e non coprivano questo percorso. L’editor usava inoltre la media delle estremità, che può essere lontana dal centro effettivo di una linea spezzata.

**Correzione:** con **Testo (T), clic sulla linea** si apre la sua etichetta. È disponibile anche **Add / Edit Label…** nell’inspector della linea, oltre al menu contestuale. Editor e renderer usano il centro del percorso; sono supportate etichette multilinea. Un clic sull’etichetta di una linea selezionata non aggiunge punti di controllo.

| Test mirato | Esito nativo | Esito web |
| --- | --- | --- |
| Strumento Testo sulla linea: nessun testo indipendente, geometria conservata, Undo/Redo | PASS | PASS |
| Pulsante inspector: editor al centro di una spezzata asimmetrica | PASS | PASS |
| Etichetta multilinea: segue lo spostamento del nodo collegato, copia, round trip e SVG/PDF/PNG | PASS | PASS |
| Clic/doppio clic sulla label senza aggiungere punti; linea bloccata non modificabile | PASS | PASS |

Un parser XML conferma che i due segmenti di testo “Freccia” e “Ancorata” appartengono al gruppo SVG della linea. pypdf recupera entrambe le righe dal PDF; il rendering PDFium è confrontato con il PNG e l’anteprima è stata ispezionata visivamente.

Il supporto verificato è una **etichetta interna per linea**, centrata e aggiornata con il percorso. Non viene certificata la parità con tutte le modalità di etichettatura di OmniGraffle, come più etichette indipendenti o l’aggancio di una casella di testo preesistente mediante trascinamento. Stretch può cambiare le proporzioni dell’immagine per riempire il box; le modalità di posizionamento già presenti restano disponibili nell’inspector.

## Risultati della riesecuzione

| Verifica | Totale | PASS | FAIL |
| --- | ---: | ---: | ---: |
| Test mirati Set Image ed etichette, per ambiente | 7 | 7 | 0 |
| Matrice completa nell’app nativa | 136 | 135 | 1 |
| Matrice completa nel browser IAB | 126 | 125 | 1 |
| Controlli indipendenti sugli export nativi | 41 | 41 | 0 |
| Controlli indipendenti sugli export web | 41 | 41 | 0 |

**Zero errori runtime non gestiti** nelle due esecuzioni finali. Le regressioni P1 e P2 esistenti passano. L’unico FAIL resta **TXT-07 / F22 (P3)**: confermare l’editor senza modifiche marca il documento come modificato. Questo comportamento non è stato modificato in questa fase. I conteggi comprendono varianti di prova e ripetizioni fra ambienti.

## Metodo e limiti delle prove

Sono state usate copie isolate e documenti sintetici, senza intervenire sulla pagina del progetto aperta dall’utente. Il driver esegue il comando reale Set Image, intercetta l’apertura del selettore e fornisce un file PNG sintetico tramite File/DataTransfer; FileReader, decodifica e callback dell’app sono reali. Attende la decodifica e la conclusione dell’evento load prima delle asserzioni: i casi negativi non si basano su una semplice pausa temporale. Il dialogo nativo di scelta file non è stato azionato manualmente.

Le prove sulle linee usano eventi puntatore e input DOM, pulsante inspector e callback reali. La persistenza delle nuove etichette è verificata con serializzazione/riapertura nello stesso motore; la matrice generale mantiene anche le prove native di salvataggio e riapertura su disco. La cattura OS del puntatore è esclusa per gli eventi sintetici. Il caso UI-02 sul focus della finestra nascosta e il soak di 30 minuti non sono rieseguiti.

Le prime esecuzioni del driver sono state corrette per distinguere testo assente da stringa vuota e per misurare il percorso completo prima dell’accorciamento sotto la punta della freccia. Le evidenze qui allegate riportano soltanto le esecuzioni finali. I limiti dei fallback PDF/EPS e Unicode descritti nel report P2 rimangono validi.

## Evidenze e riproduzione

- [Sette test mirati nei due ambienti](test-funzionali/2026-12-04/set-image-etichette/test-mirati.json).
- [Matrice completa dei casi](test-funzionali/2026-12-04/set-image-etichette/DETTAGLIO_CASI.md).
- [Risultati nativi](test-funzionali/2026-12-04/set-image-etichette/risultati-nativo.json) e [web](test-funzionali/2026-12-04/set-image-etichette/risultati-web.json).
- [Validazione indipendente nativa](test-funzionali/2026-12-04/set-image-etichette/validazione-export-nativo.json) e [web](test-funzionali/2026-12-04/set-image-etichette/validazione-export-web.json).
- [PNG Set Image](test-funzionali/2026-12-04/set-image-etichette/user-image-png.png), [SVG Set Image](test-funzionali/2026-12-04/set-image-etichette/user-image-svg.svg).
- [Anteprima PDF etichetta](test-funzionali/2026-12-04/set-image-etichette/user-line-label-pdf-preview.png), [PDF originale](test-funzionali/2026-12-04/set-image-etichette/user-line-label-pdf.pdf), [SVG](test-funzionali/2026-12-04/set-image-etichette/user-line-label-svg.svg).

Da root: `npm run test:functional`. Per il browser: `FUNCTIONAL_WEB_ONLY=1 FUNCTIONAL_PORT=0 npm run test:functional`, aprendo l’URL stampato e attendendo COMPLETE. Validazione export: `GS=/percorso/gs python3 scripts/tests/validate-exports.py <cartella-risultati>`, con Pillow, pypdf e pypdfium2. I JSON e il log riportano esiti verificabili; le impronte SHA-256 identificano i sorgenti controllati.
