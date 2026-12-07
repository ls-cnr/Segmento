# OmniClone — Correzioni dei difetti ad alta priorità

> Aggiornamento successivo: [correzioni P2 e risultati finali](REPORT_CORREZIONI_P2_2026-12-03.md). Il presente report conserva i risultati della fase precedente.

3 dicembre 2026. **Nove difetti P1 corretti e verificati.** Nessun intervento sui difetti P2/P3 pianificati per le fasi successive.

## Correzioni verificate

| Difetto | Comportamento corretto | Verifica |
| --- | --- | --- |
| F01 | Le modifiche arrivate durante la scrittura restano da salvare; Save non autorizza la chiusura quando il documento corrente non è interamente salvato. Una scrittura precedente non modifica stato/percorso di un altro documento. | DOC-10; quattro regressioni P1-F01: sovrapposizione, successivo salvataggio e riapertura, cambio documento, testo aperto durante scrittura, annullamento Save As. |
| F02 | Il testo libero rimane nell’editor fino alla conferma; la cronologia salva il contenuto precedente. | TXT-03; P1-F02 Undo/Redo e annullamento esplicito dell’editor. Escape mantiene il comportamento preesistente di conferma. |
| F03 | Incolla e Duplica conservano maniglie Bézier e punti ad angolo; le copie sono indipendenti. | LIN-06; P1-F03 con confronto di punti/maniglie, modifica della copia, Undo/Redo. |
| F05 | Flip, pennello stile, ordine, operazioni sulle linee e altri comandi rispettano blocco dell’oggetto e del layer. Le linee bloccate non espongono maniglie modificabili. | ORG-04/05; P1-F05 in entrambe le modalità di blocco. |
| F06 | Nessun oggetto viene creato quando tutti i layer sono bloccati o nascosti. Se disponibile, viene usato un layer visibile e modificabile. | Tre varianti ORG-06; P1-F06: strumenti di creazione, incolla, blocco fra pressione e rilascio, fallback. |
| F07 | Delete filtra prima gli oggetti protetti: una forma bloccata mantenuta conserva i propri collegamenti. | ORG-07; P1-F07 con selezione mista, Undo/Redo. |
| F08 | Eliminare un layer scollega le linee superstiti prima di rimuovere le forme, congelando le estremità e conservando le maniglie. | LIN-10; P1-F08 con connessione fra layer, Bézier, Undo/Redo. |
| F14 | Tutti i file di uno stesso export hanno nomi univoci anche con collisioni dopo sanitizzazione, differenze di maiuscole, nomi già numerati e suffissi duplicati. | EXP-08; P1-F14: dieci output, nomi univoci, ZIP aperto indipendentemente con CRC e XML validi. |
| F15 | PDF ed EPS conservano i glifi del campione internazionale; il PDF mantiene testo ricercabile/copiabile tramite ToUnicode. | P1-F15; pypdf, PDFium e Ghostscript: “Latino è Ω Ж 😀 € ™”, PDF multipagina e fallback di sistema per “漢”. |

## Esiti della riesecuzione

| Controllo | Eseguiti | PASS | FAIL | Significato dei FAIL |
| --- | ---: | ---: | ---: | --- |
| Matrice nell’app nativa macOS | 116 | 104 | 12 | Difetti P2/P3 già noti. |
| Matrice nella versione web, browser IAB | 106 | 94 | 12 | Gli stessi difetti P2/P3; i controlli nativi non sono eseguiti nel browser. |
| Regressioni mirate P1, incluse nelle 116 prove native | 13 | 13 | 0 | Tutti i nove difetti P1 coperti. |
| Validazione indipendente degli export | 27 | 26 | 1 | F20: PSD ancora appiattito, già classificato P2. |

**Zero errori runtime non gestiti** nei due driver finali. Le quantità contano varianti di prova, non funzionalità uniche; non equivalgono a 116 casi distinti del piano originale.

I 12 fallimenti della matrice riguardano F04, F09, F10, F11, F12, F13, F16, F18, F19, F21, F22 e F23. F17 (fedeltà vettoriale) rimane aperto sulla base del report precedente: non è chiuso dalla correzione Unicode. F20 è riconfermato dalla decodifica indipendente del PSD. Tutti i quattordici difetti di priorità media/bassa restano quindi nella fase successiva.

## Verifiche e limiti

La suite usa una copia nativa con identificativo e preferenze separati, documenti sintetici, callback UI reali ed eventi DOM. Include salvataggio/riapertura su disco, cronologia composta, copie e collegamenti, nove formati grafici, PDF multipagina e prove fino a 1000 oggetti (2000 dopo incolla). Per rendere deterministica la sovrapposizione di salvataggio il driver sospende temporaneamente la scrittura. La nuova aspettativa è anche verificata sul valore restituito da Save, usato dalla chiusura dopo salvataggio.

I file sono stati decodificati con Pillow e pypdf; i PDF renderizzati con PDFium; gli EPS con Ghostscript 10.08.0 compilato in /tmp da sorgenti ufficiali. Le anteprime Unicode sono state ispezionate visivamente. I campioni PDF mantengono esattamente il testo internazionale estratto, inclusa la spaziatura.

Non sono stati rieseguiti i dialoghi macOS tramite input fisico, il test di focus/menu della finestra nascosta UI-02 o il precedente soak di 30 minuti. Queste prove non sono dichiarate superate in questa riesecuzione. Il driver esclude la cattura OS del puntatore per gli eventi sintetici. Le anomalie di setup del driver e la cache del primo avvio web sono state risolte prima delle esecuzioni finali; nei file qui allegati sono conservati gli esiti finali.

Per Unicode sono inclusi OpenType.js e i font Noto, con licenze locali. Emoji monocromatiche. I caratteri fuori dai font inclusi usano una maschera del font di sistema. Non viene certificata la composizione di scritture complesse o di sequenze emoji; il fallback usa Noto Regular e non garantisce la fedeltà della famiglia/stile originale. Questi limiti sono distinti dalla perdita di caratteri verificata in F15.

## File, evidenze e riproduzione

Modificati `js/app.js`, `js/ui.js`, `js/render.js`, `js/export.js`, `index.html`; aggiunti parser/font Unicode con licenze e script di test. Aggiornati README, comando npm e frontend distribuito in `web-dist`. Il codice Rust dell’app non è stato modificato.

- [Dettaglio completo dei casi](test-funzionali/2026-12-03/correzioni-p1/DETTAGLIO_CASI.md).
- [Risultati nativi JSON](test-funzionali/2026-12-03/correzioni-p1/risultati-nativo.json), [risultati web JSON](test-funzionali/2026-12-03/correzioni-p1/risultati-web.json), [validazione indipendente](test-funzionali/2026-12-03/correzioni-p1/validazione-export.json).
- [Anteprima PDF Unicode](test-funzionali/2026-12-03/correzioni-p1/p1-unicode-pdf-preview.png), [anteprima EPS Unicode](test-funzionali/2026-12-03/correzioni-p1/p1-unicode-eps-preview.png), [anteprima EPS con fallback di sistema](test-funzionali/2026-12-03/correzioni-p1/p1-unicode-fallback-eps-preview.png).
- PDF/EPS originali, ZIP, documenti salvati, log nativo e impronte SHA-256 dei sorgenti sono nella stessa cartella delle evidenze.

Da root del progetto: `npm run test:functional`. Solo regressioni P1: `FUNCTIONAL_P1_ONLY=1 npm run test:functional`. Il comando stampa la cartella dei risultati; richiede macOS e Cargo con dipendenze disponibili offline. La suite termina con errore se fallisce una regressione P1 o registra errori runtime; i P2/P3 noti rimangono nel JSON.

Validazione indipendente: `GS=/percorso/gs python3 scripts/tests/validate-exports.py <cartella-risultati>`, con Pillow, pypdf e pypdfium2. Ghostscript abilita il controllo EPS.
