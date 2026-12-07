# Segmento 1.0 — identità e licenza

Aggiornamento del 7 dicembre 2026.

## Modifiche

- Nome prodotto, menu nativi, dialoghi, titolo HTML e metadati degli export aggiornati a **Segmento**.
- Versione applicazione **1.0.0** nei pacchetti Node/Rust, nella configurazione Tauri e nel generatore dei documenti `.oc`.
- Presentazione rapida aggiornata con il testo richiesto:

  Segmento - a cross operating System vectorial diagram application (1.0) designed and modeled by Luca Sabatucci, developed by ChatGPT e Claude Code.

- **GNU GPL v3.0 o successive**, confermata dall’utente: testo integrale in `LICENSE`, indicatore `GPL-3.0-or-later` nei pacchetti e avvisi nei sorgenti originali. Licenze e attribuzioni delle dipendenze conservate; riepilogo in `NOTICE.md`.
- Rimossi nome del prodotto di riferimento e descrizione di studio/clone dall’interfaccia, dai messaggi, dal README e dalla documentazione attiva del formato. Import/export compatibile indicato come formato `.graffle`.
- `LICENSE` e `NOTICE.md` inclusi nella distribuzione web e nel frontend impacchettato da Tauri.

Per non perdere la compatibilità sono mantenuti l’identificatore tecnico dell’app già usato per i dati locali, le chiavi delle preferenze, il MIME e la firma del formato `.oc`, gli identificatori di test e il MIME esterno del formato `.graffle`. I documenti preesistenti restano leggibili. Non sono stati riscritti i file originali delle fixture, le evidenze storiche o le attribuzioni di terze parti.

## Verifiche eseguite

- `cargo check --offline`: superato per `segmento v1.0.0`.
- Sintassi JavaScript verificata su **51 file**, senza errori.
- Metadati Node, lockfile, Cargo e Tauri coerenti; distribuzione `web-dist` rigenerata e confrontata con i sorgenti.
- **7/7 verifiche mirate** nella copia isolata, senza errori runtime: presentazione/crediti, menu prodotto, GPL inclusa, documento `.oc` precedente, nuovo salvataggio Segmento 1.0, lettura/resoconto `.graffle`, export e riapertura del relativo formato, generazione PDF/EPS/SVG.
- Presentazione rapida aperta manualmente da Comandi e controllata visivamente.
- PDF letto indipendentemente con pypdf: Producer e Creator `Segmento`. EPS verificato con Creator `Segmento`.

Non è stata rieseguita l’intera suite GUI e non è stato prodotto un nuovo DMG. I riferimenti testuali delle aspettative GUI interessate sono aggiornati; i runner storici basati sul precedente formato JSON non sono stati usati per dichiarare regressioni funzionali attuali.

Evidenze: [verifiche identità](test-funzionali/2026-12-07/segmento-1.0/verifiche-identita.json), [metadati export](test-funzionali/2026-12-07/segmento-1.0/metadati-export.json).
