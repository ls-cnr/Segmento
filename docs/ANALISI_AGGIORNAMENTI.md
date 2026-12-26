# Analisi: aggiornamento automatico

Stato: **fatto per la 2.0.0** (2026-12-17): avviso e installazione dall'app, tutti e due prima di pubblicare la 2.0. Le scelte sono in §8, come pubblicare in §10.

## 1. Da dove si parte

| Cosa | Oggi |
|---|---|
| App | Tauri 2 (`src-tauri/`), solo macOS arm64, `.app` + `.dmg`; firma **ad-hoc** (`signingIdentity: "-"`), non notarizzata; identificativo `local.omniclone.app` |
| Web | statica, su GitHub Pages (branch `gh-pages`): `https://ls-cnr.github.io/Segmento/app/1.0/`; `scripts/build-pages.mjs` la copia in `app/<major.minor>/` |
| Rilascio | a mano su GitHub Releases (`v1.0.0`: dmg, zip web, manuale, `SHA256SUMS`); le build si fanno in locale |
| Versione | scritta in quattro posti: `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `APP_VERSION` in `js/ogclone.js` |
| Rete | l'app oggi non fa nessuna richiesta di rete |

Conseguenze:
- un utente della web su `/app/1.0/` riceve da solo le correzioni 1.0.x (la cartella viene sostituita), ma non vede mai la 1.1, che finisce in `/app/1.1/`;
- un utente dell'app oggi deve accorgersi da solo che c'è un `.dmg` nuovo, scaricarlo e passare dall'avviso di Gatekeeper («sviluppatore non identificato»), perché la firma è ad-hoc.

## 2. Due livelli di «aggiornamento»

**A. Avviso.** L'app sa che c'è una versione nuova, lo mostra in modo discreto e offre «Scarica», che apre la pagina della release nel browser. L'installazione resta manuale. È semplice, funziona su ogni piattaforma e non esegue niente di scaricato.

**B. Installazione dall'app.** L'app scarica l'aggiornamento, ne verifica la firma, sostituisce sé stessa e si riavvia. Si fa con il plugin ufficiale `tauri-plugin-updater`:
- ogni build produce, oltre al `.dmg`, un pacchetto di aggiornamento (`.app.tar.gz` su macOS, l'installer NSIS/MSI su Windows, l'AppImage su Linux) firmato con una **chiave di aggiornamento** (minisign, generata con `tauri signer generate`). La chiave pubblica sta dentro l'app, quella privata solo in chi fa le build (in locale o nei segreti di GitHub);
- l'app scarica solo pacchetti con la firma giusta, quindi un file manomesso non si installa;
- questa firma non è quella di Apple: funziona anche con la firma ad-hoc. Un aggiornamento scaricato dall'app non ha la «quarantena» del browser, quindi **non ripresenta l'avviso di Gatekeeper**. Il passaggio manuale dal `.dmg` resta solo per la prima installazione;
- `.deb` e `.rpm` (Linux) non si aggiornano così: lì resta l'avviso (A).

Proposta iniziale: A subito, B come seconda fase. **Deciso:** tutti e due nella 2.0, perché l'aggiornatore deve essere già nella versione installata: chi ha la 1.0 installa la 2.0 a mano in ogni caso, e da lì in poi aggiorna dall'app. A ha bisogno solo del file di versione; B ha bisogno anche della chiave e di build che producano i pacchetti firmati. Il codice di A (controllo, indicatore, finestra) resta tale e quale anche dopo: B cambia solo cosa fa il pulsante.

## 3. Il file della versione

Un solo file, `latest.json`, pubblicato su Pages: `https://ls-cnr.github.io/Segmento/latest.json`.

```json
{
  "version": "1.1.0",
  "pub_date": "2027-01-20T10:00:00Z",
  "notes": "testo della release (Markdown)",
  "release": "https://github.com/ls-cnr/Segmento/releases/tag/v1.1.0",
  "web": "https://ls-cnr.github.io/Segmento/app/1.1/",
  "manual": "https://ls-cnr.github.io/Segmento/1.1/",
  "platforms": {
    "darwin-aarch64": { "url": "https://github.com/.../Segmento.app.tar.gz", "signature": "…" }
  }
}
```

- `version`, `pub_date`, `notes`, `platforms` sono il formato che legge `tauri-plugin-updater` (fase B); `platforms` manca finché non c'è B. I campi in più (`release`, `web`, `manual`) servono all'avviso e alla web. Che il plugin ignori i campi che non conosce è **da verificare** prima della fase B; se non li ignorasse, basta un secondo file.
- **Perché su Pages e non come allegato della release:** la web legge il file con `fetch`, e Pages risponde con `Access-Control-Allow-Origin: *`, mentre i download delle release di GitHub no. Così un solo file serve sia all'app sia alla web. Per la web è anche lo stesso sito da cui è stata caricata, quindi il controllo non rivela niente di nuovo.

## 4. Il controllo

- **Quando:** 3 secondi dopo l'avvio, per non rallentare la prima apertura, e solo se dall'ultimo controllo sono passate 24 ore (`segmento.update.lastCheck`). Nell'app vale anche per un'app che resta aperta per giorni: un controllo ogni 24 ore.
- **Come:** `fetch` con un timeout di 5 secondi (`AbortController`) e `cache: 'no-store'`. Un errore (niente rete, file mancante, JSON sbagliato) si ignora in silenzio e non sposta `lastCheck`, così si riprova al prossimo avvio.
- **Confronto:** SemVer, comprese le pre-release (`1.1.0-beta.1 < 1.1.0`). C'è una versione nuova se `remote.version > APP_VERSION` ed è diversa da `segmento.update.skipped`.
- **Impostazione:** in Impostazioni ▸ Generale, «Controlla gli aggiornamenti» (attiva) e il pulsante «Controlla adesso». Il controllo a mano mostra sempre una risposta, anche «Segmento è aggiornato», perché l'ha chiesto l'utente.
- **Menu dell'app:** «Controlla aggiornamenti…». Su macOS sta nel menu Segmento, sotto «Informazioni su Segmento», come vuole la convenzione del Mac; su Windows e Linux sta nel menu Aiuto.

## 5. Come si presenta (mai una finestra all'improvviso)

**Indicatore.** Nella barra in alto, accanto a Impostazioni, compare una piccola pillola «1.1 disponibile», con un punto colorato. Non copre niente e non ruba il fuoco. Resta finché l'utente non sceglie qualcosa.

**Finestra, solo se l'utente clicca la pillola.** È un foglio come quello delle Impostazioni, con:
- la versione nuova e quella installata;
- le note della release, disegnate con il nostro Markdown;
- i pulsanti:
  - fase A: «Scarica» (apre la pagina della release), «Più tardi», «Salta questa versione»;
  - fase B: «Installa e riavvia» al posto di «Scarica». Prima del riavvio passa dal solito controllo dei documenti non salvati: se ce ne sono, chiede come alla chiusura dell'app. Mentre scarica mostra l'avanzamento, e lo scaricamento si può annullare.

«Più tardi» nasconde la pillola fino al prossimo controllo; «Salta questa versione» fino alla versione dopo.

**Web.**
- Mai una finestra all'apertura della pagina.
- La pillola compare solo quando cambia la versione maggiore o minore (1.0 → 1.1), perché le correzioni 1.0.x arrivano già da sole con il ricaricamento.
- Il pulsante della finestra è «Apri Segmento 1.1», che apre `/app/1.1/` (il campo `web` del file). L'indirizzo `/app/1.0/` resta valido: i vecchi segnalibri continuano a funzionare.
- Per una pagina tenuta aperta a lungo, quando c'è una correzione 1.0.x più nuova di quella caricata, basta una riga nel foglio delle Impostazioni: «Ricarica la pagina per la 1.0.3».

**Edizione web scaricata (lo zip, aperta da file).** Si comporta come la web, ma con «Scarica».

## 6. Una sola versione

Oggi la versione è scritta in quattro posti e prima o poi due diranno cose diverse. Proposta:
- la fonte è `package.json`;
- `tauri.conf.json` la legge da lì (Tauri 2 accetta `"version": "../package.json"`);
- `scripts/stage-web.mjs` scrive `js/version.js` (`window.APP_VERSION = '…'`), che `js/ogclone.js` usa al posto della costante;
- `Cargo.toml` resta a mano: è solo il nome del pacchetto Rust e l'app non lo mostra;
- un test controlla che `APP_VERSION` sia la versione di `package.json`.

## 7. Pubblicazione

**Fase A, con le build in locale come oggi.** `scripts/build-pages.mjs` scrive anche `latest.json` nella cartella di Pages: versione da `package.json`, note da `docs/release-notes/<versione>.md`, gli indirizzi da questi. Il rilascio resta quello di oggi più quel file, che va su `gh-pages` insieme alla web.

**Fase B, con GitHub Actions.** Serve un flusso che parte quando si pubblica una release (`release: published`):
- costruisce l'app per ogni piattaforma voluta (macOS arm64 e x64, Windows, Linux) con `tauri-apps/tauri-action`, firmando i pacchetti di aggiornamento con la chiave nei segreti (`TAURI_SIGNING_PRIVATE_KEY`);
- allega i pacchetti alla release;
- scrive `latest.json` con le firme e le note della release e lo pubblica su `gh-pages`.

Questa è anche la strada naturale per arrivare a Windows e Linux. In alternativa si possono tenere le build in locale anche per B: la chiave sta sul tuo Mac e uno script prepara `latest.json`. È più semplice, ma resta solo macOS.

**Firma Apple (fuori da questo lavoro).** Con un account Apple Developer si potrebbe firmare e notarizzare l'app. Sparirebbe l'avviso di Gatekeeper anche alla prima installazione, ma non è necessario per l'aggiornamento automatico.

## 8. Scelte da prendere

1. **Livello.** A subito e B dopo (proposta), oppure solo A, oppure direttamente B.
2. **Dove sta `latest.json`.** Su Pages (proposta), oppure come allegato della release, che però è valido solo per l'app.
3. **Build della fase B.** In locale (solo macOS) oppure con GitHub Actions (tutte le piattaforme).
4. **Controllo automatico nell'app.** Attivo di partenza, disattivabile (proposta), oppure spento di partenza.
5. **Web.** Avviso solo per una nuova versione minore o maggiore (proposta), oppure mai.

**Decise** (2026-12-17): A e B nella 2.0.0; `latest.json` su Pages; build in locale per ora (solo macOS), GitHub Actions più avanti; controllo automatico attivo e disattivabile; nella web avviso solo per una versione minore o maggiore nuova. La versione dell'app è 2.0.0, il formato dei file resta `.oc` 1.2.

## 9. Fasi, dopo le scelte

1. Versione unica (§6), `latest.json` scritto da `build-pages.mjs`, controllo e indicatore, foglio dell'aggiornamento con «Scarica» e «Salta», impostazione e voce di menu; test con un `latest.json` finto servito in locale.
2. `tauri-plugin-updater`, chiave di aggiornamento, pacchetti firmati, «Installa e riavvia»: da provare a mano con due build vere, la vecchia installata e la nuova pubblicata su un `latest.json` di prova.
3. Facoltativa: GitHub Actions multi-piattaforma.

## 10. Com'è fatto e come si pubblica una versione

**Codice**
- `package.json` è l'unica fonte della versione. `node scripts/sync-version.mjs` la scrive in `js/version.js` (`window.APP_VERSION`) e in `src-tauri/Cargo.toml`; `tauri.conf.json` la legge da `package.json`; `stage-web.mjs` si ferma se una copia è vecchia.
- `js/updater.js`: controllo, pillola (`#update-pill`, accanto a Impostazioni), foglio, Impostazioni ▸ Generale, Segmento ▸ «Controlla aggiornamenti…». Chiavi in `localStorage`: `segmento.update.auto`, `.lastCheck`, `.found`, `.later`, `.skipped`.
- `src-tauri/src/update.rs`: `tauri-plugin-updater` usato da Rust (comandi `update_target`, `update_install`, `update_cancel`, `open_external`); `update_restart` (in `main.rs`) chiude le finestre con le solite domande sui documenti non salvati e riavvia l'app. Se l'utente annulla, la nuova versione parte al prossimo avvio.
- `tauri.conf.json`: `plugins.updater` (endpoint e chiave pubblica), `bundle.createUpdaterArtifacts`.

**Chiave di aggiornamento.** Generata il 2026-12-17 in `~/.tauri/segmento-updater.key` (senza password; la pubblica è in `tauri.conf.json`). **Va conservata in un posto sicuro (copia di backup)**: se si perde, le versioni installate non accettano più aggiornamenti e bisogna reinstallare a mano. Prima di pubblicare la 2.0 si può rigenerarla con una password (`npx tauri signer generate -w ~/.tauri/segmento-updater.key`, poi la nuova pubblica in `tauri.conf.json` e `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` al momento della build).

**Pubblicare la versione X.Y.Z**
1. `package.json` → X.Y.Z; `node scripts/sync-version.mjs`; note in `docs/release-notes/X.Y.Z.md` e `X.Y.Z.it.md`.
2. `npm run dist` (`scripts/dist.mjs`): con la chiave produce `.app`, `.dmg` e il pacchetto firmato `Segmento.app.tar.gz(.sig)`.
3. `python3 scripts/package-web.py`, poi `node scripts/build-pages.mjs <cartella di gh-pages>`: copia web e manuale e scrive `latest.json`; il pacchetto, rinominato `Segmento-X.Y.Z-macOS-arm64.app.tar.gz`, va in `dist/release-vX.Y.Z/`. Un pacchetto di un'altra versione o di una build di prova non entra in `latest.json`. La home del sito sta in `gh-pages` e lo script non la sostituisce: lì si aggiornano a mano la versione e i link di download.
4. Release `vX.Y.Z` su GitHub con dmg, zip web, manuale e il `.app.tar.gz`; **poi** il push di `gh-pages` con `latest.json` (prima la release, altrimenti l'app scarica un indirizzo che non c'è ancora).

**Provare un aggiornamento prima di pubblicarlo.** `SEGMENTO_UPDATE_URL=<latest.json di prova> SEGMENTO_BUILD_VERSION=<versione> npm run dist` costruisce un'app che legge quel file (anche `http://` locale) e ha un identificativo suo (`local.omniclone.app.updatetrial`), quindi non tocca i dati dell'app vera; con `SEGMENTO_UPDATE_AUTOINSTALL=1` installa da sola quello che trova.

## 11. Pacchetti per tutte le piattaforme (2026-12-22)

`.github/workflows/release.yml` compila per macOS (Apple e Intel), Windows (installer NSIS) e Linux (AppImage e `.deb`), e prova ogni app compilata.
- **Prova senza pubblicare:** `git push origin refactoring:release-trial`. Pacchetti e immagini restano fra gli «artifacts» dell'esecuzione.
- **Pubblicazione:** il tag `vX.Y.Z` (uguale alla versione di `package.json`, con `docs/release-notes/X.Y.Z.md`) prepara una release in **bozza**; la si pubblica a mano. Un trattino nella versione (`-beta.1`) la segna come versione di prova.
- **Firma degli aggiornamenti:** con il segreto `TAURI_SIGNING_PRIVATE_KEY` nel repository i pacchetti sono firmati e la bozza contiene `latest.json`, da copiare in `gh-pages` **dopo** aver pubblicato la release. Senza segreto i pacchetti si fanno lo stesso, ma chi ha già l'app non li riceve come aggiornamento.
- **Windows:** l'installer chiude subito l'app; per questo il pacchetto si scarica prima e si installa solo dopo le domande sui documenti non salvati.
- **Linux:** si aggiorna da sola solo l'AppImage; il `.deb` avvisa e apre la pagina della release.
- **Menu:** solo il Mac ha la barra dei menu nativa. Altrove comandi e scorciatoie sono nella pagina, come nel web.
