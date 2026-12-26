# Segmento: regole di lavoro

## Il core

I file elencati in `core.json` sono il **core di disegno**, usato anche da SegmentoMap (repository `ls-cnr/SegmentoMap`, in locale
`../segmento_map`), che lo importa con `npm run core:update` e non lo modifica mai.

- **Una funzione o una correzione del core si fa qui**, anche quando nasce lavorando alle mappe. Dopo commit e push si importa in SegmentoMap e si lanciano anche i suoi test.
- **Un file del core non nomina nulla che stia fuori dal core.** Ciò che gli serve dall'applicazione passa da `Shell` (`js/shell.js`); le risposte di Segmento sono in `js/segmento-shell.js`. Lo controlla il test 71.6.
- **Nome, estensione e chiavi delle preferenze** vengono da `Product` (`js/product.js`), mai scritti a mano nel core.
- **Un file nuovo del core** va aggiunto a `core.json`, nello stesso ordine di `index.html`.
- **Gli stili dell'area di disegno** stanno in `css/core.css`.

## Lavoro

- Si parla in italiano. Ogni pezzo finito ha i test GUI, la suite completa in Chromium e WebKit, `docs/REPORT_TEST_GUI_2026-12-04.md` e `docs/PIANO_TEST_GUI.md` aggiornati, commit e push.
- Le modifiche al documento passano da `App.edit(nome, fn)`.
- Piano e decisioni: `docs/ANALISI_DUE_PRODOTTI.md`.
