# Segmento — zoom fluido e build macOS

7 dicembre 2026.

## Correzione dello zoom

Prima ogni campione del pinch richiamava il rendering completo del disegno SVG e notificava i pannelli. Un gesto produceva quindi ricostruzioni ripetute di forme, testo, miniature e inspector.

Ora i campioni vengono accumulati e applicati con `requestAnimationFrame`. Durante il gesto vengono ridimensionati gli elementi SVG esistenti, con una breve interpolazione della scala, aggiornando righelli e percentuale. Il disegno completo e i controlli in unità di schermo vengono aggiornati una volta alla fine della sequenza.

Il punto del documento sotto il gesto resta fisso come riferimento, evitando la deriva dovuta agli arrotondamenti dello scorrimento. Prima di un clic o di un comando da tastiera viene consolidata la scala esatta. Un cambio di documento invalida i fotogrammi ancora in coda.

Restano supportati WebKit/macOS e Ctrl+wheel/trackpad, i limiti 10%–800% e lo scorrimento normale. Lo zoom non modifica gli oggetti e non aggiunge passi alla cronologia.

## Verifiche

**8/8 verifiche mirate superate**, senza errori runtime rilevati: pinch continuo, campioni wheel ravvicinati, scala intermedia e inversione, ancoraggio, limiti/valori invalidi/scorrimento, consolidamento prima del clic, cambio documento e interruzione con zoom discreto.

Confronto nel browser in-app con la stessa scena di **400 forme e 80 connettori**, 36 campioni di gesto:

| Misura | Prima | Dopo |
|---|---:|---:|
| Ridisegni completi durante il gesto | 36 | 0 |
| Ridisegni completi complessivi, inclusa la fine | 36 | 1 |
| Tempo totale nei ridisegni misurati | 195,6 ms | 7,9 ms |
| Tempo medio nei gestori per coppia di campioni | 20,244 ms | 0,117 ms |
| Intervallo medio osservato tra fotogrammi del driver | 36,03 ms | 19,04 ms |
| Nodi del disegno conservati durante il gesto | No | Sì |

I tempi sono misure di una singola esecuzione locale con eventi sintetici, non una garanzia di FPS. Il confronto dei ridisegni conferma l’eliminazione del lavoro ripetuto. Il gesto fisico sul trackpad resta affidato alla prova dell’utente nella nuova build.

Verifica sintattica su **58 file JavaScript** riuscita. Aggiunto un caso GUI per scala intermedia, conservazione del DOM durante il pinch e unico ridisegno finale. Raccolta Playwright riuscita: **1356 casi in 31 file**, senza esecuzione dell’intera suite.

Evidenze: [prima](test-funzionali/2026-12-07/zoom-fluido/prima.json), [dopo](test-funzionali/2026-12-07/zoom-fluido/dopo.json), [driver](test-funzionali/2026-12-07/zoom-fluido/verifiche.js).

## Build macOS pronta

- **Segmento 1.0.0**, macOS **Apple Silicon / arm64**.
- Include lo zoom fluido, il drag e drop del pannello Livelli e le precedenti rifiniture degli stili e di Bézier.
- Compilazione release offline riuscita con Tauri; prodotti `.app` e `.dmg` generati.
- Firma locale ad hoc verificata con `codesign --verify --deep --strict`; DMG verificato con `hdiutil verify`.
- Firma ad hoc, senza notarizzazione Apple: build locale per la prova richiesta.
- Il primo packaging DMG ha incontrato un locale non supportato; ripetuto con `LC_ALL=C`, completato correttamente. Immagine temporanea del primo tentativo smontata.

Distribuzione: [Segmento-1.0.0-macOS-arm64-zoom-fluido.dmg](../dist/2026-12-07/Segmento-1.0.0-macOS-arm64-zoom-fluido.dmg). App generata: `src-tauri/target/release/bundle/macos/Segmento.app`.

[Metadati e checksum della build](test-funzionali/2026-12-07/zoom-fluido/build-info.json). L’app desktop non è stata avviata per evitare di intervenire sulla sessione dell’utente; pinch fisico e drag e drop nella build appena generata sono pronti per la sua prova.

Aggiornamento successivo: [formato .oc segmento, ottimizzazione ombre e Quick Look](REPORT_OC_OMBRE_QUICKLOOK_2026-12-07.md), con una nuova build che include anche la correzione dello zoom descritta qui.
