# Linee: selezione, punte e interazioni — 4 dicembre 2026

Aggiornamento successivo: [trascinamento sicuro delle etichette e inspector unificato](REPORT_ETICHETTE_TRASCINAMENTO_2026-12-04.md).

## Risultati delle cinque richieste

| Richiesta | Comportamento implementato | Test |
|---|---|---|
| Colore nascosto dalla selezione | Rimossa la sovrapposizione blu sul percorso. La selezione singola mostra le maniglie di estremità e dei punti, preservando il colore effettivo di tratto e punte. Le linee bloccate usano un riquadro tratteggiato esterno. | RD-26 |
| Anteprime dentro le combo | Coda e Punta sono combo grafiche: nel menu ciascuno degli 11 tipi mostra forma e nome. Il controllo chiuso mostra l’opzione corrente. Supportati apertura e navigazione con frecce, scelta, Escape e chiusura esterna. | RD-27 |
| Dimensioni uguali opzionali | Pulsante “Indipendenti / Collegate”. Collegandole, la dimensione attuale della punta viene applicata anche alla coda, per ciascuna linea. Finché collegate, campo numerico o slider di una estremità aggiorna entrambe. Il collegamento è salvato nel documento; scollegandolo tornano modificabili separatamente. | RD-28 |
| Entrambe le estremità sullo stesso componente | Rimossa l’esclusione del componente già collegato all’altro capo. Funziona sia creando una linea sia trascinando una estremità esistente. Per una linea priva di punti intermedi viene creato un percorso esterno, con due punti intermedi modificabili, così il collegamento resta visibile. | RD-29, RD-31 |
| Punto intermedio con due clic | Un clic seleziona senza aggiungere punti. Un **doppio clic sul percorso** inserisce un punto. Restano operativi trascinamento delle maniglie, strumento Testo e doppio clic sulle etichette esistenti. | RD-30, TXT-02, USR-F25 |

## Verifiche funzionali

| Ambiente | Superati / totali | Errori runtime |
|---|---:|---:|
| Tauri / WebKit macOS, copia isolata | **166 / 167** | 0 |
| Browser Chromium, localhost, copia isolata | **155 / 156** | 0 |
| Decodifica e rendering indipendente degli export nativi | **46 / 46** | – |
| Decodifica e rendering indipendente degli export web | **46 / 46** | – |

Tutti i sei nuovi test RD-26–RD-31 passano. Le matrici complete comprendono anche le regressioni precedenti. L’unico fallimento rimasto è **F22 / TXT-07**, già noto: uscire dall’editor di testo senza modifiche può segnare il documento come modificato.

Verificati colore del contenuto SVG invariato dopo la selezione, scelte grafiche, navigazione da tastiera, dimensioni collegate da slider e campo numerico, selezione multipla, indipendenza dopo lo sblocco, persistenza, annulla/ripeti e mantenimento del collegamento quando si sposta il componente. Verificata geometria finita per collegamenti allo stesso componente di tipo Straight, Orthogonal, Curved e Bézier, con generazione SVG/PDF/PNG. Un parser SVG e il confronto tra rendering PDFium e PNG aggiungono due controlli indipendenti ai 44 precedenti.

Aggiornato TXT-02 per la variazione richiesta: il doppio clic sul corpo della linea ora crea punti, quindi il test apre l’editor della linea con lo strumento Testo. Il test esistente USR-F25 continua a verificare il doppio clic sull’etichetta.

## Prova manuale nel browser

Ispezionati colore arancione visibile durante la selezione, percorso esterno sullo stesso componente e menu con anteprime interne. Scelto un rombo vuoto dal menu; collegate le dimensioni e inserito 2,2 nella coda con uscita tramite Tab: punta e coda risultano entrambe a 2,2.

Provato anche il doppio clic con eventi reali: la cattura del puntatore indirizza `pointerup`, `click` e `dblclick` al nodo SVG principale. Il gestore risolve ora l’oggetto effettivo sotto il puntatore. Il doppio clic sulla linea rettilinea ha portato le maniglie da due a tre. Aggiunto anche il caso con bersaglio SVG alla regressione automatica RD-30.

## Consegna ed evidenze

Sorgenti e `web-dist` aggiornati; controlli sintattici JavaScript e compilazione/esecuzione Tauri isolata superati. Nessun nuovo DMG prodotto.

- [Risultati nativi](../test-funzionali/2026-12-04/linee-interazioni/native-results.json) e [riepilogo](../test-funzionali/2026-12-04/linee-interazioni/native-complete.json)
- [Risultati web](../test-funzionali/2026-12-04/linee-interazioni/web-results.json) e [riepilogo](../test-funzionali/2026-12-04/linee-interazioni/web-complete.json)
- [Verifica export nativi](../test-funzionali/2026-12-04/linee-interazioni/native-decoder-results.json) e [web](../test-funzionali/2026-12-04/linee-interazioni/web-decoder-results.json)
- [Hash dei sorgenti](../test-funzionali/2026-12-04/linee-interazioni/source-sha256.json)

[Correzioni precedenti dell’inspector](REPORT_INSPECTOR_LINEE_2026-12-04.md) · [Decisioni e backlog](DECISIONI_E_BACKLOG.md).
