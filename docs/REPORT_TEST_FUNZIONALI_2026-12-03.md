# OmniClone — Report dei test funzionali

> Aggiornamento del 4 dicembre: [Set Image ed etichette ancorate alle linee — risultati finali](REPORT_SET_IMAGE_ETICHETTE_2026-12-04.md). Il presente report conserva i risultati della fase precedente.

> Aggiornamento successivo: [correzioni P2 e risultati finali](REPORT_CORREZIONI_P2_2026-12-03.md). Il presente report conserva i risultati della fase precedente.

Esecuzione del **3 dicembre 2026** sul piano di 108 casi del 2 dicembre. App 0.1.0, macOS 15.0 (24A335), motore WebKit; ripetizione dell’editor nel browser in-app su localhost. Nessuna modifica ai sorgenti originali dell’app.

## Esito

Le operazioni di disegno comuni sono implementate e passano le varianti eseguite: creazione/selezione, trasformazioni, copia delle forme, allineamento, canvas/layer, salvataggio e riapertura, diversi stili e formati raster. Il clone non è ancora completo per curve avanzate, coerenza dei blocchi, alcune connessioni ed export fedeli al documento.

| Stato dei casi del piano | Numero |
| --- | ---: |
| Passa | 74 |
| Non passa | 24 |
| Bloccato (parziale) | 9 |
| Non implementata | 1 |

Questi numeri riguardano il piano e le varianti indicate nel dettaglio; **non sono una percentuale di completezza di OmniGraffle**. Un caso bloccato può contenere sottoprove riuscite. La prova web non comprende la ripetizione completa dei dialoghi file macOS.

## Cosa funziona nelle prove eseguite

| Area | Risultato |
| --- | --- |
| Forme e selezione | 19 sagome disponibili, creazione per clic/trascinamento, selezione singola/multipla e rettangolare. La selezione rettangolare usa l’intersezione. |
| Trasformazioni | Movimento, frecce/Shift, otto maniglie, vincoli di proporzione, inspector geometrico, rotazione e flip nel caso libero; ordine e distribuzioni. |
| Testo di base | Testo libero e label di forme/linee, multilinea e accenti; allineamenti, wrapping e adattamento della forma. Vedere i difetti su undo del testo libero e font delle linee. |
| Stili | Riempimenti, gradienti, bordi/tratteggi e parametri dell’ombra; Copy/Paste Style, Brush e Style Tray su oggetti modificabili. |
| Connessioni di base | Quattro tipi di linea, punti di controllo, maniglie Bézier, inserimento di un punto senza alterare la curva, duplicazione di un diagramma semplice con riferimenti rimappati. |
| Documenti | Scrittura e riapertura di file reali D1/D2, aggiornamento del file esistente, Save As, annullamento dei dialoghi e scelte Save/Don't Save/Cancel alla chiusura. |
| Organizzazione | Canvas e layer, copie indipendenti, visibilità, rinomina e riordino nei percorsi provati; filtraggio dei layer negli export. |
| Canvas | Fixed/Flexible, crescita nei quattro versi, unità, griglia e snap, Smart Guides, guide, zoom e navigazione nei casi indicati. |
| Strumenti | Uso singolo/persistente, Pen aperto/chiuso, Rubber Stamp su forma/linea semplice, stencil incorporati con ricerca e inserimento, Diagram nelle quattro direzioni. |
| Layout | I quattro algoritmi producono coordinate valide nei campioni ordinari e ciclici; ci sono eccezioni descritte nei difetti. |
| Immagini e dati | Drop di PNG panoramico/quadrato/trasparente, placement/opacità, persistenza di note e dati; rendering e persistenza dello sfondo. |
| Uscite | Nove formati grafici generati e formato documento riapribile. PNG/JPG/GIF/BMP/TIFF/PSD decodificabili; BMP/TIFF/PSD confrontati hanno pixel RGB identici al PNG. Trasparenza, risoluzione e scale verificate. |
| PDF e ZIP | PDF multipagina e annotazioni attive/disattive corretti nei campioni; ZIP con tre SVG e CRC validi. La fedeltà grafica del PDF ha difetti separati. |

## Cosa non funziona

Sono documentati **23 difetti funzionali**, alcuni condivisi da più casi del piano. Le priorità principali sono:

1. **Salvataggio e recupero delle modifiche:** una modifica durante la scrittura può risultare salvata senza esserlo; Undo del testo libero non ripristina il testo precedente (F01–F02).
2. **Curve e connessioni:** duplicazione e inversione Bézier cambiano la geometria; cancellare un layer lascia collegamenti a oggetti eliminati (F03–F04, F08).
3. **Blocchi:** Flip, Brush, ordine e maniglie di linea possono modificare oggetti bloccati; si può creare su layer tutti bloccati/nascosti; Delete può scollegare una forma protetta (F05–F07).
4. **Export:** collisioni dei nomi dei canvas, caratteri persi, clipping del testo ignorato, pattern/ombre/sottolineatura non fedeli e layer PSD appiattiti (F14–F20).
5. **Funzioni parziali:** magneti, layout automatico, Force su nodi coincidenti, calcolo delle forme ruotate, default dello sfondo e Shadow In Front (F09–F13, F21–F23).

Riproduzioni, limiti ed esatti riferimenti al codice sono in [DIFETTI.md](test-funzionali/2026-12-03/DIFETTI.md).

## Cosa manca o è solo parzialmente implementato

Il censimento confronta le funzioni desiderabili del progetto; le funzioni avanzate dell’originale non vengono automaticamente considerate regressioni del clone.

| Funzione | Stato rilevato |
| --- | --- |
| Group/Ungroup | Assente: nessun comando o modello di gruppo individuato. “Group Frame” è uno stencil grafico. |
| Combine Shapes | Segnaposto: mostra un messaggio, senza modificare la geometria nella prova. |
| Divider | Non disponibile: il suggerimento dello strumento lo dichiara; il comportamento ricade nella selezione. |
| Magneti personalizzabili | Parziale: quattro punti visualizzati; 0/8 ignorati, nessuna gestione di punti personalizzati rilevata. |
| Forme come label di linee | Opzione presente, ma `labelLines` non è consumato dalle altre parti dell’implementazione analizzata. |
| Tabelle, subgraph, artboard, layer condivisi | Nessun flusso/modello dedicato individuato. Gli elementi grafici simili negli stencil non equivalgono a queste strutture. |
| Stencil/template personali | Catalogo incorporato presente; nessun editor/salvataggio/import di librerie personali individuato. |
| File OmniGraffle e Visio | Apertura attuale limitata a `.ogclone`/JSON; compatibilità con `.graffle`, `.gstencil`, `.gtemplate` e Visio non implementata nel percorso analizzato. |
| Clipboard tra documenti | Non disponibile nella prova reale: Copy in finestra A, New e Paste in B lasciano B vuoto. La copia interna allo stesso documento funziona. |
| Salvataggio automatico/recupero | Nessun recupero automatico implementato nel percorso di avvio analizzato; il browser rimuove il vecchio autosave e mostra l’avviso di modifiche. Non è stato simulato un crash del sistema. |
| Flat/Package e compressione | Controlli presenti, ma i quattro file di prova restano file JSON leggibili, senza package o compressione effettiva. |
| Page Setup, palette flottanti e toolbar personalizzabile | Comandi disabilitati/non implementati. I margini sono esposti come valori, senza applicazione rilevata nel percorso di stampa. |

## Cosa rimane da verificare

Le verifiche manuali sono state interrotte quando la finestra di test è stata modificata manualmente. Restano aperti: stampa e margini reali, Finder/Open Recent sulla build installata, alternanza completa di due documenti, focus/copiacolla nei campi nativi, selettore dello sfondo, riavvio dopo ripristino dei default e i percorsi completi di annullamento/sostituzione degli export.

L’EPS è stato generato e il suo stream di testo ispezionato, ma non aperto con un interprete PostScript indipendente. Il download web non è stato convalidato: il pannello e l’anteprima sono stati verificati, non il completamento del file tramite lo strumento browser.

La versione web è stata provata anche a **820×520**: i pannelli si possono nascondere e il canvas resta accessibile. Questa prova non certifica il ridimensionamento della finestra macOS.

## Metodo, durata e prestazioni

Le prove automatiche eseguono i comandi originali, renderer e interazioni DOM in WebKit. Il driver è caricato soltanto da una copia temporanea, con identificatori e preferenze separati. Alcuni eventi del puntatore sono sintetici: la cattura del mouse del sistema operativo non viene certificata da quei casi. Le prove manuali dei dialoghi e della creazione della forma sono state effettuate con interazione reale macOS.

La prova di durata usa tre canvas con **49 oggetti per canvas** e alterna selezione, movimento, zoom, modifica testo, pannelli, copia/eliminazione, annulla/ripeti, salvataggio ed export. I timer in background della sola copia di test sono abilitati per evitare la sospensione della finestra nascosta. È una prova di stabilità del carico indicato, non 30 minuti di interazione manuale né una misura esaustiva delle perdite di memoria.

**Durata registrata:** 30.0 minuti, 90 cicli; completata: sì; errore finale: None.

| Oggetti | Render/sidebar nativo | Comandi/layout nativo | Render/sidebar web | Comandi/layout web |
| ---: | ---: | ---: | ---: | ---: |
| 100 | 7 ms | 26 ms | 5 ms | 16 ms |
| 500 | 23 ms | 84 ms | 18 ms | 70 ms |
| 1000 | 44 ms | 157 ms | 46 ms | 132 ms |

Tempi di singole esecuzioni sulla build di sviluppo nel presente ambiente: includono i comandi e il layout forzato dal driver, non costituiscono un benchmark degli fps. Il caso con 1.000 oggetti ha superato copia, undo, salvataggio, riapertura e generazione SVG.

## Integrità dei sorgenti ed evidenze

Verificati **21 file originali** tramite SHA-256 prima/dopo. File modificati: **0**. Compresi JavaScript, CSS, HTML, shell Rust, configurazione, manifest/lockfile, script originali e piano. Sono aggiunti soltanto questo report e le sue evidenze; gli artefatti di compilazione non sono sorgenti.


- [Dettaglio di tutti i 108 casi](test-funzionali/2026-12-03/DETTAGLIO_CASI.md)
- [Difetti con passi di riproduzione](test-funzionali/2026-12-03/DIFETTI.md)
- [Risultati strutturati dei casi](test-funzionali/2026-12-03/risultati-casi.json)
- [Evidenze native](test-funzionali/2026-12-03/evidenze/risultati-nativi.json), [web](test-funzionali/2026-12-03/evidenze/risultati-web.json), [lettori export](test-funzionali/2026-12-03/evidenze/decodifica-export.json), [prova di durata](test-funzionali/2026-12-03/evidenze/durata.json)
- [Controllo integrità sorgenti](test-funzionali/2026-12-03/evidenze/integrita-sorgenti.json)

### Confronto di fedeltà

Il diagramma raster conserva il testo del campione; nell’anteprima PDF sono visibili le sostituzioni e l’ombra semplificata. Le immagini hanno risoluzioni diverse, quindi il confronto riguarda il contenuto, non l’identità dei pixel.

![Diagramma raster](test-funzionali/2026-12-03/evidenze/diagramma-raster.png)

![Anteprima PDF](test-funzionali/2026-12-03/evidenze/diagramma-pdf.png)

La matrice di riempimenti mostra, tra le altre cose, la perdita del pattern Stipple nel PDF.

![Riempimenti raster](test-funzionali/2026-12-03/evidenze/riempimenti-raster.png)

![Riempimenti PDF](test-funzionali/2026-12-03/evidenze/riempimenti-pdf.png)
