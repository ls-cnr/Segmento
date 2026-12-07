# Segmento — formato .oc, ombre e Quick Look

7 dicembre 2026.

## Formato dei documenti .oc

Il writer conservava `"format": "omniclone"` nel manifest. Corretto a **`"format": "segmento"`** per i nuovi salvataggi, con aggiornamento della documentazione e delle aspettative GUI.

Verificati nuovo documento, lettura di un `.oc` precedente con identificatore `omniclone` e risalvataggio con identificatore `segmento`. Versione strutturale del formato ancora 1.0; MIME e struttura ZIP mantenuti per la compatibilità. Nessun documento personale è stato riscritto.

## Rallentamento delle ombre

Riprodotto lo stato descritto: 100 quadrati da 12 × 12 punti, disposti in griglia 10 × 10, selezionati insieme, con ombra esterna standard. Confronto con la stessa geometria senza ombra durante lo spostamento.

| Scenario | Prima: intervallo medio tra fotogrammi | Dopo: intervallo medio tra fotogrammi |
|---|---:|---:|
| 100 quadrati senza ombra | 7,97 ms | 7,77 ms |
| 100 quadrati con ombra | 45,39 ms | 8,99 ms |

**Le ombre contribuivano al rallentamento.** Durante ogni spostamento venivano ricostruiti il disegno e i 100 filtri SVG, impedendo il riuso delle superfici già calcolate dal motore grafico.

Correzione applicata alle traslazioni libere:

- nodi delle forme e filtri conservati, aggiornando le posizioni;
- quando si sposta un intero livello di sole forme, traslazione composita del gruppo temporaneo per riusare anche le ombre rasterizzate;
- percorsi dei connettori aggiornati, comprese etichette e incroci;
- rendering completo alla fine del trascinamento, senza memorizzare il gruppo temporaneo nel documento;
- duplicazioni e layout automatici continuano a usare il percorso completo quando necessario.

Nessuna riduzione della qualità o modifica dei parametri delle ombre. Verificati conservazione dei filtri, correttezza delle posizioni rispetto al rendering completo, spostamento parziale e aggiornamento di un connettore etichettato.

I tempi sono di singole esecuzioni locali con eventi/scene di prova: indicano il miglioramento del caso riprodotto, non un limite garantito per tutti i diagrammi. Questa revisione ottimizza lo spostamento; il costo della prima generazione o del ridimensionamento delle ombre rimane presente.

## Quick Look su macOS

Implementata l’estensione nativa **Segmento Quick Look**, inclusa nella build macOS e associata al tipo documento `app.segmento.document`.

Nel Finder, selezionando un `.oc` e premendo **Spazio**, appare l’immagine salvata della **prima area**, senza avviare Segmento. **Verificato direttamente nel Finder** sul documento di prova, con visualizzazione della griglia e dell’etichetta; non soltanto l’icona del file.

- L’estensione legge soltanto indice ZIP e `preview.png`, senza estrarre le immagini del documento.
- Gestiti preview PNG memorizzati o compressi nell’archivio.
- Anteprima salvata dall’app portata da 512 a **1024 pixel** sul lato lungo.
- Per i vecchi `.oc` senza `preview.png` occorre aprire e salvare il documento con Segmento. Non viene rigenerato il diagramma dentro Quick Look.
- L’estensione di prova è stata registrata e attivata localmente. Per l’utilizzo normale installare la nuova app in Applicazioni; se macOS richiede l’abilitazione del provider Quick Look, scegliere **Segmento Quick Look**.
- Implementata l’anteprima rapida; questa modifica non aggiunge una distinta estensione per le miniature del Finder.

Riferimento: [Quick Look, documentazione Apple](https://developer.apple.com/documentation/quicklook/).

## Verifiche e build

- **6/6 verifiche mirate** nel browser in-app: formato nuovo/precedente, due scenari prestazionali, riuso filtri e geometria, connessioni, salvataggio con anteprima.
- **5 verifiche native**: PNG memorizzato e compresso letti correttamente (805 × 1024 pixel); preview corrotto, ZIP troncato e documento privo di preview gestiti come non disponibili.
- Anteprima reale nel Finder verificata dopo l’attivazione del provider.
- **60 file JavaScript** verificati sintatticamente; raccolta Playwright riuscita con **1358 casi in 32 file**. L’intera suite GUI non è stata eseguita.
- Nuova build **Segmento 1.0.0, macOS Apple Silicon / arm64**. Firma locale ad hoc di app ed estensione verificata con `codesign --verify --deep --strict`; DMG verificato con `hdiutil verify`. Nessuna notarizzazione Apple.

**[DMG aggiornato](../dist/2026-12-07/Segmento-1.0.0-macOS-arm64-oc-ombre-quicklook.dmg)**.

Evidenze: [confronto prima](test-funzionali/2026-12-07/oc-ombre-quicklook/ombre-prima.json), [verifiche dopo](test-funzionali/2026-12-07/oc-ombre-quicklook/verifiche-dopo.json), [driver](test-funzionali/2026-12-07/oc-ombre-quicklook/verifiche.js), [documento di prova](test-funzionali/2026-12-07/oc-ombre-quicklook/diagramma-test.oc), [metadati build](test-funzionali/2026-12-07/oc-ombre-quicklook/build-info.json).

Test nativo riproducibile con `xcrun clang -fobjc-arc -framework Cocoa -framework QuickLookUI -framework ImageIO -lz src-tauri/quicklook/Preview.m tests/native/quicklook.m -o /tmp/segmento-quicklook-test`, poi `/tmp/segmento-quicklook-test <documento.oc>`.
