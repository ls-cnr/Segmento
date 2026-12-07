# Segmento — pannelli, stili e zoom trackpad

7 dicembre 2026. Segue le decisioni dell’utente sul recupero dei comandi e la conferma del drag e drop tra aree.

## Bézier e comandi

- Aggiunto **Ritrai maniglie del punto** nell’inspector **Percorso**. Compare soltanto con una linea Bézier selezionata e si abilita quando è selezionato un suo punto, anche un’estremità. Azzera le due maniglie del punto e lo rende angoloso; operazione annullabile. Le linee bloccate non vengono modificate.
- Mantenuta l’inversione della linea già presente nell’inspector, senza aggiungere duplicati, come richiesto dall’utente.
- **Comprimi gli altri inspector** ed **Espandi/comprimi tutte le cartelle stencil** non vengono recuperati.
- **Usa icone piccole** rimandato al futuro pannello Impostazioni.
- [Inventario dei comandi aggiornato](NOTE_MENU_CONTESTUALI_2026-12-07.md). La selezione di tutti gli oggetti di un livello resta una voce da decidere; questa revisione non aggiunge quel comando.

## Drag e drop nel pannello Livelli

- Aree riordinabili, conservando l’area attiva.
- Livelli riordinabili e trasferibili tra aree. Se si trasferisce l’ultimo livello di un’area, in origine viene creato un livello vuoto per mantenere l’area utilizzabile.
- Elementi riordinabili e trasferibili tra livelli, anche di aree differenti. La posizione nella lista segue l’ordine visivo: in alto corrisponde al primo piano nel disegno.
- Trascinando un elemento già selezionato si spostano le unità della selezione; gruppi e oggetti complessi vengono trasferiti interi. Anche trascinando una loro parte viene considerato il gruppo esterno completo: il drag non inserisce né estrae parti dai gruppi.
- I collegamenti restano agganciati quando gli oggetti passano tra livelli della stessa area. Tra aree si conservano i collegamenti interni al contenuto trasferito; le estremità che farebbero riferimento all’altra area vengono scollegate mantenendo la posizione risolta prima dello spostamento.
- Indicatori della posizione di rilascio, scorrimento vicino ai bordi e annullamento del gesto con Esc. Ogni trasferimento è un’unica operazione annullabile.
- Destinazioni o sorgenti bloccate non accettano lo spostamento degli elementi; gli oggetti bloccati nella selezione impediscono il trasferimento. I nodi dei vecchi layout applicati all’intero livello restano affidati ai relativi strumenti di layout. Si possono invece trasferire interi oggetti complessi con il loro layout.

## File stile

- Nuovi file: **`.ocstyle`**, con **`"format": "segmento-style"`**.
- Aggiornati nome proposto, filtro del salvataggio desktop e documentazione del formato.
- Rimane la lettura dei file stile precedenti con `omniclone-style`, normalizzati al nuovo identificatore quando vengono salvati come file stile. Non viene perso l’accesso agli stili creati in precedenza.

## Zoom trackpad

Implementato nell’area di disegno:

- pinch WebKit/macOS tramite `gesturestart`, `gesturechange`, `gestureend`;
- pinch Chromium tramite Ctrl+wheel, oltre al precedente zoom con modificatore;
- zoom ancorato al punto del gesto, limiti 10%–800%, scorrimento a due dita senza modificatori conservato;
- nessuna doppia applicazione del fattore quando un motore emette sia eventi di gesto sia wheel.

Riferimenti tecnici: [GestureEvent Apple](https://developer.apple.com/documentation/webkitjs/gestureevent), [evento wheel MDN](https://developer.mozilla.org/en-US/docs/Web/API/Element/wheel_event).

## Risultati delle verifiche

**17/17 controlli mirati superati**, senza errori runtime rilevati dal driver, nel frontend isolato nel browser in-app:

| Ambito | Casi | Esito |
|---|---:|---|
| Estensione e formato di salvataggio; lettura nuovo/vecchio formato e rifiuto formato estraneo | 2 | OK |
| Bézier: punto intermedio, estremità, annulla/ripeti, visibilità del controllo e blocchi | 2 | OK |
| Riordino aree/livelli/elementi, trasferimenti semplici/complessi, selezione multipla, collegamenti e blocchi | 9 | OK |
| Salvataggio/riapertura `.oc` dopo trasferimento di un oggetto complesso tra aree | 1 | OK |
| Eventi pinch WebKit e Chromium, scala cumulativa/inversa, doppioni, limiti e ancoraggio del punto | 3 | OK |

Prove aggiuntive con il mouse: gruppo complesso trasferito su un altro livello insieme alle cinque parti; Annulla ripristina la posizione; clic normale sul livello ancora funzionante. Creata una linea, scelta Bézier dalla combo, selezionata l’estremità e applicato **Ritrai maniglie del punto** dall’inspector.

Verifica sintattica su **58 file JavaScript** riuscita. Aggiornati i test GUI degli stili e aggiunti quattro casi di drag e drop con mouse reale. La sola raccolta Playwright, senza esecuzione della suite, rileva **1354 casi in 31 file** nei due browser configurati.

La prova dello zoom usa eventi sintetici: **il gesto fisico su trackpad macOS nella build desktop resta da verificare**. Non sono state eseguite l’intera suite GUI né una nuova build DMG.

Evidenze: [risultati JSON](test-funzionali/2026-12-07/pannelli-stili-zoom/risultati.json), [driver delle verifiche](test-funzionali/2026-12-07/pannelli-stili-zoom/verifiche.js).

Aggiornamento successivo: [zoom reso fluido e nuova build macOS pronta](REPORT_ZOOM_FLUIDO_BUILD_MACOS_2026-12-07.md), con confronto prima/dopo e DMG per Apple Silicon.
