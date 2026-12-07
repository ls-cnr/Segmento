# Porting grafico e verifiche funzionali — 4 dicembre 2026

Aggiornamento successivo: [correzioni dei sei punti sull’inspector delle linee e nuovi risultati](REPORT_INSPECTOR_LINEE_2026-12-04.md).

## Esito

Interfaccia moderna implementata nel sorgente e nella copia `web-dist`, mantenendo il motore di diagrammi e il pannello Export esistenti. Le schede documento sono reali. I comportamenti rimandati restano riconoscibili e disabilitati.

| Esecuzione | Casi | Superati | Falliti | Errori runtime |
|---|---:|---:|---:|---:|
| App Tauri / WebKit macOS, copia isolata | 154 | 153 | 1 | 0 |
| Browser Chromium, localhost, copia isolata | 143 | 142 | 1 | 0 |
| Decodifica e rendering indipendente export nativi | 44 | 44 | 0 | – |
| Decodifica e rendering indipendente export web | 44 | 44 | 0 | – |

L’unico fallimento in entrambe le matrici è **F22 / TXT-07**, già presente prima del porting: entrare nell’editor di testo e uscire senza cambiamenti può impostare lo stato “modificato”. Resta aperto a priorità bassa; non risultano ulteriori fallimenti nelle matrici eseguite.

## Interfaccia e funzionalità consegnate

- Barra superiore da 42 px, rail da 60 px, pannello opzionale da 264 px e inspector da 292 px; superficie puntinata, foglio, etichetta area e controllo zoom.
- Icone Material Symbols Rounded locali, senza richiesta di rete per caricare le icone.
- Pannelli Livelli, Stencil e Comandi alternativi; ricerca, categorie e comandi di file/modifica/selezione; puntina rimossa.
- Tutti i **44 stencil in cinque categorie** già presenti, con ricerca, trascinamento e doppio clic per inserire.
- Inspector contestuale per Documento, Area, forma, testo, linea, stencil e selezioni multiple; sezioni richiudibili, proprietà aggiuntive, valori misti e filtri per tipo.
- Selezioni con otto maniglie anche sul riquadro multiplo; ridimensionamento proporzionale della selezione, guide rosse e quote magenta; Alt crea dal centro, Cmd esclude lo snap, Escape annulla la creazione.
- Seleziona connessi limitato ai vicini diretti e ai rispettivi connettori.
- Strumenti e comandi avanzati esistenti mantenuti accessibili; Guide e Outline raggiungibili anche dalle proprietà Documento.
- Pannello Export completo riutilizzato. Le finestre e i controlli avanzati conservano parte della terminologia inglese precedente.

## Schede documento

Verificate indipendenza di contenuti, stili degli strumenti, cronologia annulla/ripeti e zoom; apertura senza perdere il documento modificato; riapertura dello stesso percorso senza duplicare la scheda; chiusura con Annulla/Non salvare; chiusura dell’ultima scheda con creazione di un documento vuoto; salvataggio di tutte le schede modificate prima della chiusura nativa. Nuovo e apertura dal sistema vengono instradati alle schede della finestra esistente.

## Salti e interlinea

**Salti:** Nessuno / Arco / Interruzione. Il percorso della linea davanti cambia agli incroci con linee visibili sottostanti. Il riordino cambia la linea che può mostrare il salto; le linee senza tratto non partecipano. Gli incroci non aggiungono punti o collegamenti al modello. Il rilevamento sui percorsi curvi usa un campionamento adattivo: non costituisce una prova esaustiva di ogni possibile geometria o densità di incroci.

**Interlinea:** moltiplicatore del font applicato a testo libero, testo delle forme ed etichette delle linee, salvato nel documento. Verificata una distanza di 40 pt fra baseline con font di 20 pt e moltiplicatore 2; verificata anche la persistenza sulle etichette.

SVG, PDF, PNG ed EPS generati per il caso combinato. Un parser XML verifica arco e baseline; PDFium e Ghostscript renderizzano indipendentemente PDF ed EPS e confrontano il risultato col PNG. Queste verifiche si aggiungono ai precedenti controlli su immagini, etichette, Unicode, trasparenze e livelli PSD.

## Ispezione visiva e correzioni durante la verifica

Ispezionati nel browser il foglio, la selezione, l’inspector, Comandi e Stencil su un diagramma di esempio. Le dimensioni fisse della shell sono anche verificate automaticamente. La matrice nativa usa una superficie di 1440 × 863 px, quella web 1280 × 720 px.

Corretto un problema rilevato nell’ispezione: aprendo un pannello, il foglio largo poteva essere centrato con una porzione sinistra irraggiungibile. Ora lo stage cresce con il foglio e consente lo scorrimento. Verifica visiva e geometrica successiva: stage 880 px entro un viewport di disegno di 664 px, margine sinistro 60 px e larghezza scrollabile corretta. Questa ultima modifica riguarda solo il CSS: non è stata rieseguita l’intera matrice dopo di essa; sono stati ricontrollati la resa e lo scorrimento interessati.

Superati controllo sintattico dei moduli JavaScript modificati, `cargo check --offline` e compilazione/esecuzione della copia Tauri isolata. La distribuzione web è stata rigenerata. Non è stato prodotto un nuovo pacchetto DMG di distribuzione.

## Dummy e lavoro rimandato

| Elemento | Stato concordato |
|---|---|
| Raggruppamento e **Unisci** | Dummy; **priorità principale dopo il porting**. Unisci dovrà creare un gruppo. |
| Layout della selezione | Rimandato; il layout globale precedente resta nei Comandi. |
| Ereditarietà Documento → Aree e reset | Dummy. Dimensioni/unità/griglia/sfondo del master Documento sono anteprime disabilitate; le proprietà delle singole Aree restano operative. |
| Settings | Dummy. |
| Importa | Dummy. |
| Barra contestuale | Implementata, inizialmente disattivata; interruttore Settings disabilitato. |

Non sono stati introdotti altri nuovi comportamenti di gruppo o importazione. I limiti dei formati di esportazione già descritti nei report precedenti restano applicabili: fra questi rasterizzazione di effetti particolari e appiattimento EPS nei casi complessi.

## Evidenze e riproducibilità

- [Decisioni e backlog](DECISIONI_E_BACKLOG.md)
- [Risultati nativi](../test-funzionali/2026-12-04/redesign/native-results.json) e [riepilogo](../test-funzionali/2026-12-04/redesign/native-complete.json)
- [Risultati web](../test-funzionali/2026-12-04/redesign/web-results.json) e [riepilogo](../test-funzionali/2026-12-04/redesign/web-complete.json)
- [Decoder export nativi](../test-funzionali/2026-12-04/redesign/native-decoder-results.json) e [web](../test-funzionali/2026-12-04/redesign/web-decoder-results.json)
- [Esempio PDF renderizzato indipendentemente](../test-funzionali/2026-12-04/redesign/salti-interlinea-pdf.png)
- [Hash dei sorgenti finali](../test-funzionali/2026-12-04/redesign/source-sha256.json)

Regressioni specifiche in `scripts/tests/redesign.js`, richiamate dalla matrice funzionale. Avvio: `node scripts/test-functional.mjs`; variante web: `FUNCTIONAL_WEB_ONLY=1 FUNCTIONAL_PORT=0 node scripts/test-functional.mjs`, quindi aprire l’URL localhost stampato. Il runner tollera soltanto il fallimento noto TXT-07; altri fallimenti o errori runtime fanno fallire l’esecuzione.

Verifica indipendente: eseguire `scripts/tests/validate-exports.py` con Python dotato di Pillow, pypdf e pypdfium2, passando la directory dei risultati e indicando Ghostscript nella variabile `GS`.
