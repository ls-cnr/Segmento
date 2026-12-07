# Inspector delle linee — correzioni del 4 dicembre 2026

Aggiornamento successivo: [selezione, combo grafiche, dimensioni collegate e doppio clic](REPORT_LINEE_INTERAZIONI_2026-12-04.md).

## Risultato dei sei punti segnalati

| Punto | Correzione | Verifica |
|---|---|---|
| 1. Colore dei tratti non uniforme alle forme | Stessa palette, ordine dei colori, selettore personalizzato e indicazione del colore attivo del Riempimento. Spessore separato dalla riga colore. | RD-19 |
| 2. Colore multiplo non applicato al primo tentativo | Controlli mantenuti nel DOM quando cambia la composizione dell’inspector; aggiornamento del colore anche se il campo è ancora a fuoco. Il primo evento live modifica tutte le linee modificabili, aggiorna subito lo stato modificato e produce una sola operazione annullabile. | RD-20 |
| 3. Anteprima e valore diretto delle punte | Anteprima grafica per coda e punta; clic sull’anteprima apre la scelta grafica degli 11 tipi. Slider e campo numerico per entrambe le dimensioni, con moltiplicatore × e intervallo 0,5–3. | RD-21, RD-25 |
| 4. Spessore poco chiaro | Riga “Spessore”, slider e campo numerico con unità pt. Slider 0–20 pt; il campo consente anche valori superiori. | RD-22 |
| 5. Reverse nella sezione sbagliata | Rimossa l’azione da Percorso; aggiunto “Inverti coda e punta” in Punte. Scambia tipi e rispettive dimensioni, mantenendo percorso e collegamenti. L’inversione della direzione geometrica precedente resta nel menu contestuale avanzato. | RD-23 |
| 6. Scollegamento indipendente | Due pulsanti: “Scollega coda” e “Scollega punta”. Operano anche sulla selezione multipla, ignorano linee bloccate e mantengono le coordinate dell’estremità scollegata. Stati e disponibilità dei pulsanti aggiornati separatamente. | RD-24 |

## Verifiche funzionali

| Ambiente | Superati / totali | Errori runtime |
|---|---:|---:|
| Tauri / WebKit macOS, copia isolata | **160 / 161** | 0 |
| Browser Chromium, localhost, copia isolata | **149 / 150** | 0 |
| Decoder e rendering indipendente export nativi | **44 / 44** | – |
| Decoder e rendering indipendente export web | **44 / 44** | – |

Tutti i nuovi casi RD-19–RD-25 passano nei due ambienti. La matrice comprende le regressioni precedenti del redesign, Set Image, etichette, salvataggi, geometrie ed esportazioni.

L’unico fallimento rimasto è quello già noto **F22 / TXT-07**: uscire dall’editor di testo senza cambiamenti può segnare il documento come modificato. Non è stato modificato in questo intervento.

Provati annulla/ripeti del colore multiplo, annullamento dello spessore, inversione delle punte e scollegamenti separati; provate selezioni che contengono oggetti bloccati. Gli stili iniziali degli strumenti possono essere modificati tramite slider senza segnare il documento come modificato.

L’ispezione manuale nel browser ha verificato la resa delle palette e delle anteprime, la scelta grafica di un rombo vuoto, l’inserimento diretto della dimensione e lo scollegamento separato delle estremità. Rilevato e corretto durante questa prova anche il mancato recepimento di un numero quando si usciva dal campo con Tab; il passaggio è stato riprovato manualmente e aggiunto a RD-25.

Il test del selettore colore nativo usa eventi DOM input/change nel WebKit isolato; non costituisce un’esplorazione manuale di ogni scheda del pannello colori di sistema. La prova manuale nel browser usa la nuova palette del tratto.

## File ed evidenze

Modificati `js/ui.js`, `js/modern.js`, `css/modern.css` e `scripts/tests/redesign.js`. Nessuna modifica al formato del documento o al motore di rendering. Controlli sintattici JavaScript superati; frontend `web-dist` rigenerato. Non è stato creato un nuovo DMG.

- [Risultati nativi](../test-funzionali/2026-12-04/inspector-linee/native-results.json) e [riepilogo](../test-funzionali/2026-12-04/inspector-linee/native-complete.json)
- [Risultati web](../test-funzionali/2026-12-04/inspector-linee/web-results.json) e [riepilogo](../test-funzionali/2026-12-04/inspector-linee/web-complete.json)
- [Verifica export nativi](../test-funzionali/2026-12-04/inspector-linee/native-decoder-results.json) e [web](../test-funzionali/2026-12-04/inspector-linee/web-decoder-results.json)
- [Hash dei sorgenti](../test-funzionali/2026-12-04/inspector-linee/source-sha256.json)

[Report del porting](REPORT_PORTING_2026-12-04.md) · [Decisioni e backlog](DECISIONI_E_BACKLOG.md). Raggruppamento reale e Unisci restano la priorità principale successiva, come concordato.
