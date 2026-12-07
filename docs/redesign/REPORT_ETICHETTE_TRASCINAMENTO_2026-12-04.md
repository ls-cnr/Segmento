# Etichette: trascinamento e inspector — 4 dicembre 2026

## Correzioni

**Trascinamento del testo.** Prima l’etichetta entrava nel trascinamento dell’intera linea, scollegandone le estremità dalle forme. Ora ha un’interazione dedicata: il testo si riposiziona lungo il percorso, mentre punti della linea, forme e collegamenti restano invariati. Il movimento mantiene il punto di presa del mouse ed è annullabile con una sola operazione. Un semplice clic sull’etichetta non modifica il documento e non consuma la cronologia.

La posizione è memorizzata come frazione della lunghezza del percorso (`labelPosition`); continua a seguire la linea quando le forme si spostano, viene conservata nella copia e nel salvataggio, ed è usata anche dall’editor di testo e dagli export. I documenti precedenti conservano la posizione centrale iniziale. L’inversione geometrica del percorso converte la frazione per mantenere l’etichetta nella posizione visiva corrispondente. Le etichette delle linee bloccate non si trascinano.

**Inspector unificato.** Per le linee è disponibile soltanto “+ Etichetta”. Aggiungendola si apre l’editor sul canvas e compaiono automaticamente le sezioni Etichetta e Testo, con i controlli del font aperti. Il chip “+ Testo” è stato rimosso dalle linee. Le etichette già presenti mostrano automaticamente le proprietà del testo anche dopo una nuova selezione; lo strumento Testo apre gli stessi controlli. I valori iniziali del font sono visualizzati anche quando la linea usa il carattere predefinito.

## Verifiche funzionali

| Ambiente | Superati / totali | Errori runtime |
|---|---:|---:|
| Tauri / WebKit macOS, copia isolata | **170 / 171** | 0 |
| Browser Chromium, localhost, copia isolata | **159 / 160** | 0 |
| Verifica indipendente degli export nativi | **48 / 48** | – |
| Verifica indipendente degli export web | **48 / 48** | – |

I nuovi casi RD-32–RD-35 verificano percorso e collegamenti immutati, forme ferme, trascinamento su una linea curva, blocco, clic senza modifiche alla cronologia, annulla/ripeti, inspector automatico, posizione dopo copia/salvataggio/spostamento delle forme/inversione del percorso e generazione SVG/PDF/PNG. Le matrici complete comprendono anche le regressioni precedenti.

L’unico fallimento rimasto è **F22 / TXT-07**, già noto: uscire dall’editor di testo senza cambiamenti può segnare il documento come modificato.

Due nuovi controlli indipendenti verificano la presenza dell’etichetta riposizionata nel gruppo SVG della linea e il testo PDF, confrontando il rendering PDFium con il PNG di riferimento. Gli altri 46 controlli degli export continuano a passare.

## Prova manuale nel browser

Trascinata un’etichetta con eventi reali: la traslazione del testo è cambiata da `translate(236.6533 169.6)` a `translate(317.9033 169.6)`, mentre il percorso è rimasto esattamente `M150 180 L380.00000131134163 180`. L’inspector ha continuato a indicare entrambe le estremità collegate.

Su una seconda linea senza testo, premuto “+ Etichetta”, digitato “Collegamento ordini” e confermato cliccando fuori dall’editor. Il testo compare sul canvas, le proprietà Testo sono visibili con dimensione iniziale 12 pt e non esiste un chip separato “+ Testo”.

## Consegna ed evidenze

Sorgenti e `web-dist` aggiornati; controlli sintattici JavaScript e compilazione/esecuzione Tauri isolata superati. Nessun nuovo DMG prodotto.

- [Risultati nativi](../test-funzionali/2026-12-04/etichette-trascinamento/native-results.json) e [riepilogo](../test-funzionali/2026-12-04/etichette-trascinamento/native-complete.json)
- [Risultati web](../test-funzionali/2026-12-04/etichette-trascinamento/web-results.json) e [riepilogo](../test-funzionali/2026-12-04/etichette-trascinamento/web-complete.json)
- [Export nativi](../test-funzionali/2026-12-04/etichette-trascinamento/native-decoder-results.json) e [web](../test-funzionali/2026-12-04/etichette-trascinamento/web-decoder-results.json)
- [Hash dei sorgenti](../test-funzionali/2026-12-04/etichette-trascinamento/source-sha256.json)

[Report precedente sulle interazioni delle linee](REPORT_LINEE_INTERAZIONI_2026-12-04.md) · [Decisioni e backlog](DECISIONI_E_BACKLOG.md).
