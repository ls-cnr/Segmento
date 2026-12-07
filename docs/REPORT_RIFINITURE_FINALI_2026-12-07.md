# Segmento — rifiniture finali

7 dicembre 2026.

## Modifiche applicate

- Menu contestuali del tasto secondario disattivati su tutta l’interfaccia, compresi i campi. I menu a clic principale rimangono utilizzabili. Nessun comando esclusivo è stato ricollocato: [inventario degli accessi mancanti e delle voci non implementate](NOTE_MENU_CONTESTUALI_2026-12-07.md).
- Evidenziatore e Plastica rimossi dalla combo Riempimento. I documenti esistenti conservano i valori memorizzati.
- Una nuova forma creata fuori dalla cornice dell’oggetto complesso in modifica resta nel livello come oggetto indipendente ed esce dalla modifica delle parti. L’inserimento implicito verifica il centro della nuova forma rispetto alla cornice visibile, compreso il suo margine di 16 pixel; una forma che attraversa il bordo è quindi classificata in base al centro. Restano gli inserimenti espliciti dei comandi del diagramma e le connessioni fra i suoi membri.
- Antenati, Discendenti ed Editor punti rimossi dal pannello Comandi. Le direzioni restano nella barra Connessi; Editor punti resta nel rail e con `F`.
- Oggetti simili e Oggetti connessi aggiunti alla barra strumenti **sinistra**, dopo Sfondo e prima di Linee guida, visibili con qualunque selezione. Riutilizzano le funzioni esistenti e la relativa barra di opzioni.

## Verifiche funzionali eseguite

**17/17 controlli mirati superati; nessun errore runtime rilevato dal driver.** Esecuzione nel frontend isolato, nel browser in-app, senza aprire documenti personali.

| Ambito | Casi | Risultato |
|---|---:|---|
| Clic secondario su forma, linea, sfondo, inspector, livelli, stencil e campo; documento/selezione invariati | 2 | OK |
| Rimozione delle tre voci da Comandi e azione Copia stile ancora operativa | 1 | OK |
| Ordine/visibilità del rail: selezione vuota, forma, linea, multipla, oggetto bloccato | 1 | OK |
| Nuovi pulsanti Simili e Connessi, vicini diretti e direzioni nella barra | 2 | OK |
| Sei riempimenti disponibili/applicabili e conservazione di un valore preesistente in `.oc` | 2 | OK |
| Inserimento interno/esterno e destinazione esplicita: Gerarchia, Radiale, Ortogonale, Classi UML, Attività, Sequenza | 6 | OK |
| Connessioni interne, annulla/ripeti della forma indipendente | 1 | OK |
| Margine della cornice a zoom 50%, 100%, 200% | 1 | OK |
| Salvataggio/riapertura `.oc`: forma esterna indipendente e oggetto complesso conservato | 1 | OK |

Verifica aggiuntiva con il mouse: forma disegnata fuori dalla cornice durante la modifica delle parti, comparsa indipendente nell’elenco del livello, apertura di Oggetti simili dal nuovo pulsante, clic secondario senza menu, menu Oggetto a clic principale ancora funzionante.

Sintassi JavaScript controllata su **56 file** senza errori. Aspettative GUI aggiornate per Comandi, rail, riempimenti, selezione estesa e rimozione dei menu; aggiunta regressione per la forma disegnata fuori dall’oggetto complesso. Raccolta Playwright riuscita: **1346 casi in 30 file** sui due browser configurati. La raccolta `--list` non esegue i casi e non è conteggiata come test superati.

Non è stata rieseguita l’intera suite GUI e non è stata prodotta una nuova build desktop/DMG. Questo rapporto riguarda le modifiche richieste, non certifica l’intero rilascio 1.0.

Evidenze: [risultati JSON](test-funzionali/2026-12-07/rifiniture-finali/risultati.json), [driver delle verifiche mirate](test-funzionali/2026-12-07/rifiniture-finali/verifiche.js).

## Revisione successiva: recupero comandi, stili e trackpad

Implementati drag e drop nel pannello Livelli, ritiro delle maniglie Bézier nell’inspector, nuovo formato `.ocstyle` / `segmento-style` e gestione pinch per il disegno. Decisioni e verifiche successive sono nel [report pannelli, stili e zoom](REPORT_PANNELLI_STILI_ZOOM_2026-12-07.md); sostituisce le precedenti annotazioni di assenza per i comandi ora recuperati.
