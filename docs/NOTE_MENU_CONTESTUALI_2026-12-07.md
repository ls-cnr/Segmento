# Segmento — rimozione dei menu contestuali

7 dicembre 2026. Decisione confermata dall’utente: eliminare comunque i menu del tasto secondario, senza trasferire ora i comandi esclusivi; annotare gli accessi mancanti e le voci non implementate.

Il clic secondario non apre menu sull’area di disegno, sugli oggetti, sui punti, sui righelli, nei pannelli o nei campi di testo. Non seleziona un altro oggetto e non modifica il documento. Nei campi rimangono utilizzabili le normali scorciatoie di modifica. I menu e le combo attivati con il clic principale rimangono disponibili.

## Decisioni e recuperi successivi

Aggiornamento dopo la revisione dell’utente:

| Voce | Decisione / stato attuale |
|---|---|
| Inverti direzione della linea | L’utente conferma l’accesso già presente nell’inspector: nessun comando duplicato aggiunto. |
| Ritrai maniglie Bézier | Recuperato nell’inspector **Percorso** come **Ritrai maniglie del punto**. Visibile soltanto con una linea Bézier selezionata; richiede un punto selezionato, anche un’estremità. |
| Sposta aree, livelli, elementi | Recuperato attraverso drag e drop nel pannello Livelli: riordino delle aree; riordino e trasferimento dei livelli tra aree; riordino e trasferimento degli elementi tra livelli. Gruppi e oggetti complessi restano uniti. |
| Comprimi gli altri inspector | Non recuperare, su decisione dell’utente. |
| Espandi/comprimi tutte le cartelle stencil | Non recuperare, su decisione dell’utente. |
| Usa icone piccole | Rimandato alle future configurazioni del pannello Impostazioni. |

## Accessi ancora da valutare

- **Seleziona oggetti del livello**: nessun equivalente diretto nell’interfaccia moderna; non è stato aggiunto in questa revisione.
- **Espandi/comprimi tutte le sezioni inspector**: nessun pulsante collettivo nell’interfaccia web. Le azioni restano definite nel menu nativo Inspectors della versione desktop; il menu macOS non è stato collaudato qui.

## Comandi che hanno ancora una strada alternativa

- **Aggiungi forma connessa**: resta la modalità Diagramma attivabile con `D` (clic sulla forma sorgente); negli oggetti complessi ci sono inoltre i comandi specifici della barra di layout. La voce generica non è stata trasferita nel pannello Comandi.
- **Antenati / Discendenti**: rimossi dal pannello Comandi su richiesta; le direzioni rimangono nella barra **Oggetti connessi**.
- **Editor punti**: rimosso dal pannello Comandi; rimangono il pulsante nel rail per un oggetto compatibile e il tasto `F`.
- **Porta avanti / Porta indietro di un passo**: restano le scorciatoie `⌥⌘F` / `⌥⌘B` su macOS e le voci del menu nativo Arrange. Nel rail ci sono invece Primo piano e Sfondo.
- Modifica testo/etichette, aggiunta/rimozione punti, proprietà di forma e linea, scollegamento estremità, copia/incolla stile, blocco e raggruppamento hanno già strumenti, inspector o scorciatoie.
- Forma/testo/guida nel punto del clic: si usano i rispettivi strumenti; non rimane la scorciatoia del menu nel punto cliccato.
- Mantieni strumento selezionato: doppio clic sullo strumento nel rail.
- Nuova area/livello, duplica, elimina, rinomina e visibilità dei livelli rimangono nei controlli esistenti. Export e zoom mantengono i propri accessi.

## Voci non implementate o appartenenti alla vecchia presentazione

| Voce | Stato |
|---|---|
| Personalizza toolbar… (`Customize Toolbar…`) | Già disabilitata e senza azione implementata; ora non viene più presentata dal menu contestuale. |
| Mostra/nascondi inspector (`Hide/Show Inspectors`) | Nel layout moderno il gestore aggiorna l’inspector senza nasconderlo: il vecchio comando non realizza la funzione descritta. |
| Mostra tutti gli strumenti (`Show All Tools`) | Agiva sulla vecchia palette; non espande il rail moderno. |
| “Trascina un campione su un oggetto…” nello Style Tray | Era una riga informativa disabilitata, non un comando; il trascinamento degli stili resta disponibile. |
| Riempimenti Evidenziatore / Plastica | Rimossi dalla combo perché non implementati. Le altre sei opzioni restano; i valori eventualmente presenti nei documenti non vengono cancellati all’apertura. |

La nota è un inventario mirato delle superfici rimosse e delle limitazioni pertinenti, non una nuova verifica completa di tutte le funzioni dell’applicazione.
