# OmniClone — Correzioni dei difetti a priorità media

> Aggiornamento del 4 dicembre: [Set Image ed etichette ancorate alle linee — risultati finali](REPORT_SET_IMAGE_ETICHETTE_2026-12-04.md). Il presente report conserva i risultati della fase precedente.

3 dicembre 2026. **Corretti i 13 difetti P2 nei casi riprodotti, con regressioni P1 superate.** F17 usa fallback raster espliciti per gli effetti: il risultato non è interamente vettoriale. Rimane aperto soltanto F22, classificato P3.

## Elenco dei difetti e correzioni

| ID | Difetto | Correzione | Verifica |
| --- | --- | --- | --- |
| F04 | Reverse modifica il profilo Bézier | Inverte anche le maniglie entranti/uscenti, mantenendo sagoma, estremità e connessioni. | LIN-08; P2-F04: curva libera e collegata, punti confrontati, doppia inversione, Undo/Redo. |
| F09 | Agganci errati a sagome non rettangolari e ruotate | Intersezione con il contorno SVG nella trasformazione locale della forma, inclusi flip e rotazione. | LIN-02; P2-F09: triangolo, sagome ruotate/specchiate, coordinate finite per tutte le sagome standard. |
| F10 | Ingombro ignora la rotazione | Calcola gli estremi dei quattro angoli trasformati. | CAN-03 aggiornato per verificare ingombro prima dell’espansione automatica del foglio; P2-F10: 45°, zoom e contenimento. |
| F11 | None/Eight Around non cambiano i magneti | Visualizza 0/4/8 magneti sul contorno trasformato; li nasconde se Allow Connections è disattivato. | LIN-12; P2-F11: rombo ruotato e disattivazione. |
| F12 | Automatic Layout non segue le nuove connessioni | Le connessioni create attivano il layout anche nei percorsi di incolla/strumenti; il riordino automatico condivide la transazione Undo con la creazione. | LAY-03; P2-F12: collegamento, incolla, Undo/Redo e numero di transazioni. |
| F13 | Force lascia sovrapposti nodi coincidenti | Introduce una direzione deterministica quando la distanza è nulla. | LAY-02; P2-F13: quattro nodi coincidenti, coordinate finite e oggetto bloccato conservato. |
| F16 | Clip to Shape ignorato negli export | Il testo SVG riceve una clip sul contorno della forma, propagata nei formati derivati. | EXP-11; P2-F16: rombo con tre righe, SVG/PNG/PDF/EPS, confronto indipendente dei rendering. |
| F17 | Pattern, sfocatura e sottolineatura persi nei vettoriali | Sottolineatura come tratto vettoriale. Nel PDF pattern e filtri sono immagini locali con alpha corretta; EPS appiattisce le pagine con effetti/immagini/trasparenze. | P2-F17: confronto con PNG a 144 dpi, sfondo colorato, pattern e ombra sfumata. Vedere i limiti sotto. |
| F18 | Label delle linee ignora gli stili del font | Emette grassetto, corsivo e sottolineatura nel testo SVG, anche negli export. | TXT-04; P2-F18: attributi effettivi e confronto PDF/PNG. |
| F19 | Print Grid dipende da Show Grid | La griglia di export segue Print Grid indipendentemente da Show Grid e dall’inclusione dei livelli non stampabili. | EXP-10; P2-F19 con Include Non-Printing attivo. |
| F20 | PSD appiattito | Scrive record e piani RGBA distinti per i layer inclusi, nell’ordine corretto, con nomi Unicode e composito. | P2-F20 e decoder indipendente: due/tre layer, pixel separati, trasparenza, ricomposizione, esclusioni e nomi Unicode. |
| F21 | Default omettono immagine di sfondo | Conserva lo sfondo nei default del canvas mediante copia indipendente. | DEF-01; P2-F21: immagine, modalità, opacità, canvas indipendenti e ripristino factory. |
| F23 | Shadow In Front uguale a Beneath | L’ombra è un passaggio separato, collocato davanti o dietro la sagoma. | STY-03; P2-F23: differenza dei pixel ed equivalenza PDF/PNG in entrambe le modalità. |

## Risultati finali

| Verifica | Totale | PASS | FAIL |
| --- | ---: | ---: | ---: |
| Matrice nell’app nativa macOS | 129 | 128 | 1 |
| Matrice nella versione web, browser IAB | 119 | 118 | 1 |
| Regressioni mirate P2, incluse nelle matrici | 13 per ambiente | 13 per ambiente | 0 |
| Regressioni mirate P1, incluse nella matrice nativa | 13 | 13 | 0 |
| Validazione indipendente export nativi | 38 | 38 | 0 |
| Validazione indipendente export web | 38 | 38 | 0 |

**Zero errori runtime non gestiti** nelle due esecuzioni finali. Le quantità contano varianti di prova, con verifiche ripetute fra ambienti; non sono altrettante funzionalità uniche del piano originale.

Il solo FAIL è **TXT-07 / F22 (P3)**: confermare un editor di testo senza modifiche marca il documento come modificato. È stato lasciato intenzionalmente aperto perché questa fase riguarda i P2. I comandi di test accettano esclusivamente questo fallimento noto e falliscono per ogni altro errore.

## Validazione degli export

Pillow verifica formati raster, compositi e piani dei layer PSD; pypdf verifica struttura e testo Unicode dei PDF; PDFium renderizza i PDF; Ghostscript 10.08.0 renderizza gli EPS. I controlli precedenti su ZIP, trasparenza, risoluzione e annotazioni PDF continuano a passare.

Nei campioni PSD il composito è identico pixel per pixel al PNG. I layer mantengono colori e alpha distinti; ricomponendoli indipendentemente si ottiene uno scarto massimo di **1/255** sui canali colore, compatibile con l’arrotondamento del compositing a 8 bit. I nomi Unicode sono verificati nel blocco standard `luni`; Pillow mostra il nome ASCII di compatibilità.

Nei confronti delle aree interessate l’errore medio massimo per canale è circa **2,76/255** per pattern/ombra/sottolineatura PDF, **1,34/255** per la label stilizzata e **0,39/255** per le ombre davanti/dietro. L’EPS con effetti appiattiti coincide con il PNG di riferimento nel campione; il testo vettoriale EPS usa font sostitutivi e nel campione ritagliato ha uno scarto medio di circa **6,10/255**. Le soglie registrate nei JSON tengono conto di font e antialiasing fra motori differenti. Le anteprime degli effetti sono state ispezionate visivamente.

## Limiti dichiarati

F17 conserva l’aspetto degli effetti tramite rasterizzazione, non introduce il supporto nativo completo ai pattern e ai filtri dei formati vettoriali. Nel PDF il resto del documento rimane vettoriale e il testo resta selezionabile. In EPS una pagina con immagini, pattern, filtri o trasparenze viene appiattita integralmente; le pagine semplici mantengono i vettori. I fallback sono a **144 dpi fissi**, indipendenti dal PPI degli export raster: non garantiscono nitidezza a ingrandimenti arbitrari. Gli export con effetti possono occupare più spazio.

PSD conserva layer raster del documento, non oggetti vettoriali modificabili. Sono esportati i layer visibili e ammessi dalle opzioni di stampa/selezione; la struttura è verificata con un decoder indipendente, non mediante apertura in Adobe Photoshop.

Restano i limiti Unicode già dichiarati per P1: emoji monocromatiche, fallback Noto Regular o maschera del font di sistema, scritture complesse e sequenze emoji non certificate. I contorni non ellittici degli agganci sono campionati dal percorso SVG; non costituiscono geometria analitica esatta per qualsiasi curva personalizzata.

I test usano copie native/web isolate, documenti sintetici, callback UI reali ed eventi DOM, senza cattura fisica del puntatore. Il caso di focus/menu UI-02 nella finestra nascosta, i dialoghi macOS tramite input fisico e il soak di 30 minuti non sono rieseguiti. La prova CAN-03 è stata aggiornata perché, con l’ingombro corretto, il foglio flessibile sposta legittimamente gli oggetti per includere l’estensione negativa: verifica ora sia l’ingombro geometrico iniziale sia il contenimento finale. Questo evita di scambiare l’espansione corretta del canvas per un errore.

## Report ed evidenze

- [Dettaglio completo dei casi](test-funzionali/2026-12-03/correzioni-p2/DETTAGLIO_CASI.md).
- [Risultati nativi](test-funzionali/2026-12-03/correzioni-p2/risultati-nativo.json) e [risultati web](test-funzionali/2026-12-03/correzioni-p2/risultati-web.json).
- [Validazione indipendente nativa](test-funzionali/2026-12-03/correzioni-p2/validazione-export-nativo.json) e [web](test-funzionali/2026-12-03/correzioni-p2/validazione-export-web.json).
- [Anteprima PDF effetti](test-funzionali/2026-12-03/correzioni-p2/p2-effects-pdf-preview.png), [EPS effetti](test-funzionali/2026-12-03/correzioni-p2/p2-effects-eps-preview.png), [testo ritagliato PDF](test-funzionali/2026-12-03/correzioni-p2/p2-clip-pdf-preview.png).
- [PSD ricomposto da layer](test-funzionali/2026-12-03/correzioni-p2/p2-layers-false-recomposed.png), [layer superiore](test-funzionali/2026-12-03/correzioni-p2/p2-layers-false-layer-0.png), [layer inferiore](test-funzionali/2026-12-03/correzioni-p2/p2-layers-false-layer-1.png).
- [Archivio degli export P2 verificati](test-funzionali/2026-12-03/correzioni-p2/export-p2-verificati.zip), con file originali e anteprime. Log nativo e impronte SHA-256 dei sorgenti nella stessa cartella.

## Riproduzione

`npm run test:functional` compila e avvia la copia nativa isolata (macOS, Cargo, dipendenze disponibili offline). `FUNCTIONAL_WEB_ONLY=1 npm run test:functional` serve la copia web: aprire l’URL stampato e attendere COMPLETE. `FUNCTIONAL_OUTPUT` sceglie una cartella esterna al progetto; per il web `FUNCTIONAL_PORT` cambia porta. Il comando solo P1 rimane `FUNCTIONAL_P1_ONLY=1 npm run test:functional`.

Validazione indipendente: `GS=/percorso/gs python3 scripts/tests/validate-exports.py <cartella-risultati>`, con Pillow, pypdf e pypdfium2. Ghostscript è necessario per i confronti EPS P2.

Sono stati aggiornati modello, comandi, renderer, export, driver di test, validatore, README e frontend distribuito. Il codice Rust dell’app non è stato modificato.
