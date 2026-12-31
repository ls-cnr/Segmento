// Sezione 51 – Aggiornamenti: versione unica, controllo di latest.json, pillola, foglio, impostazione,
// installazione dall'app (2026-12-17). latest.json è intercettato: i test non vanno in rete.
import { readFileSync } from 'node:fs';
import { test, expect } from './support/omni.mjs';

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
// versioni nuove rispetto a quella di oggi: una correzione, la minore successiva e quella dopo
const [MAJ, MIN] = pkg.version.split('.').map(Number), FIX = `${MAJ}.${MIN}.99`, NEXT = `${MAJ}.${MIN + 1}`, AFTER = `${MAJ}.${MIN + 2}`;
const LATEST = '**/Segmento/latest.json';
const latest = (version, extra = {}) => ({
  version, notes: '## What\'s new\n- **Bold** item', notes_it: '## Novità\n- Voce in **grassetto**\n- Voce con `codice`',
  release: `https://github.com/ls-cnr/Segmento/releases/tag/v${version}`, web: 'https://ls-cnr.github.io/Segmento/app/9.9/', ...extra,
});
// risponde con il latest.json dato e conta le richieste
async function serve(page, body, status = 200) {
  const seen = { n: 0 };
  await page.unroute(LATEST).catch(() => {});
  await page.route(LATEST, (route) => { seen.n++; route.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) }); });
  return seen;
}
const pill = (page) => page.locator('#update-pill');
// il browser scrive in console le risposte HTTP di errore che il caso provoca apposta
const forgetHttpErrors = (omni) => { for (let i = omni.errors.length - 1; i >= 0; i--) if (/Failed to load resource: the server responded with a status of (404|500)/.test(omni.errors[i])) omni.errors.splice(i, 1); };

test.describe('51 Aggiornamenti', () => {
  test('51.1 la versione è una sola: quella di package.json, nella pagina e nei file salvati', async ({ page }) => {
    const r = await page.evaluate(() => ({ app: window.APP_VERSION, upd: Updater.current }));
    expect(r).toEqual({ app: pkg.version, upd: pkg.version });
    expect(pkg.version).toMatch(/^\d+\.\d+\.\d+(-beta\.\d+)?$/);
    const cargo = readFileSync(new URL('../../src-tauri/Cargo.toml', import.meta.url), 'utf8');
    expect(cargo).toMatch(new RegExp(`^version = "${pkg.version.replace(/\./g, '\\.')}"`, 'm'));
    const conf = JSON.parse(readFileSync(new URL('../../src-tauri/tauri.conf.json', import.meta.url), 'utf8'));
    expect(conf.version).toBe('../package.json');
    expect(conf.plugins.updater.endpoints).toEqual(['https://ls-cnr.github.io/Segmento/latest.json']);
    expect(conf.plugins.updater.pubkey).toBeTruthy();
    expect(conf.bundle.createUpdaterArtifacts).toBe(true);
  });

  test('51.2 confronto delle versioni (SemVer, con le pre-release)', async ({ page }) => {
    const r = await page.evaluate(() => [
      ['2.0.1', '2.0.0'], ['2.0.0', '2.0.0'], ['1.9.9', '2.0.0'], ['2.1.0-beta.1', '2.1.0'], ['2.1.0-beta.2', '2.1.0-beta.10'],
      ['2.1.0-alpha', '2.1.0-beta'], ['2.1.0-rc.1', '2.0.9'], ['v2.10.0', '2.9.0'],
    ].map(([a, b]) => Updater.compare(a, b)).concat([Number.isNaN(Updater.compare('x', '2.0.0'))]));
    expect(r).toEqual([1, 0, -1, -1, -1, -1, 1, 1, true]);
  });

  test('51.3 web: la pillola compare per una versione minore o maggiore nuova, non per una correzione né per una più vecchia', async ({ omni, page }) => {
    await serve(page, latest(FIX));
    expect(await page.evaluate(() => Updater.check())).toBe('none');
    await expect(pill(page)).toBeHidden();
    await serve(page, latest('1.9.0'));
    expect(await page.evaluate(() => Updater.check())).toBe('none');
    await serve(page, latest(NEXT + '.0'));
    expect(await page.evaluate(() => Updater.check())).toBe('found');
    await expect(pill(page)).toBeVisible();
    await expect(pill(page)).toHaveText(NEXT + ' disponibile');
    await serve(page, latest('3.0.0-beta.1'));
    await page.evaluate(() => Updater.check());
    await expect(pill(page)).toHaveText('3.0.0-beta.1 disponibile');
    // un errore (file mancante, JSON sbagliato) non cambia l'ora dell'ultimo controllo
    const before = await page.evaluate(() => localStorage.getItem('segmento.update.lastCheck'));
    await serve(page, 'non è JSON');
    expect(await page.evaluate(() => Updater.check())).toBe('error');
    await serve(page, {}, 404);
    expect(await page.evaluate(() => Updater.check())).toBe('error');
    expect(await page.evaluate(() => localStorage.getItem('segmento.update.lastCheck'))).toBe(before);
    forgetHttpErrors(omni);
  });

  test('51.4 il foglio: note nella lingua dell\'interfaccia, «Più tardi» fino al prossimo controllo, «Salta questa versione» fino alla successiva', async ({ page }) => {
    await serve(page, latest(NEXT + '.0'));
    await page.evaluate(() => Updater.check());
    await pill(page).click();
    const sheet = page.locator('.update-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('#update-title')).toHaveText('È disponibile Segmento ' + NEXT + '.0');
    await expect(sheet).toContainText(`Hai la versione ${pkg.version}.`);
    await expect(sheet.locator('.update-notes h4')).toHaveText('Novità');
    await expect(sheet.locator('.update-notes b')).toHaveText('grassetto');
    await expect(sheet.locator('.update-notes code')).toHaveText('codice');
    await expect(sheet.locator('[data-update="open"]')).toHaveText('Apri Segmento ' + NEXT);
    // Più tardi: sparisce, e resta nascosta anche ricaricando, finché un nuovo controllo non la riporta
    await sheet.locator('[data-update="later"]').click();
    await expect(sheet).toHaveCount(0);
    await expect(pill(page)).toBeHidden();
    await page.evaluate(() => Updater.check());
    await expect(pill(page)).toBeVisible();
    // Salta: non torna con la stessa versione, torna con la successiva
    await pill(page).click();
    await page.locator('[data-update="skip"]').click();
    await expect(pill(page)).toBeHidden();
    expect(await page.evaluate(() => Updater.check())).toBe('none');
    await expect(pill(page)).toBeHidden();
    await serve(page, latest(AFTER + '.0'));
    expect(await page.evaluate(() => Updater.check())).toBe('found');
    await expect(pill(page)).toHaveText(AFTER + ' disponibile');
    // Esc chiude il foglio
    await pill(page).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.update-sheet')).toHaveCount(0);
  });

  test('51.5 una versione trovata resta segnalata alla riapertura, senza un nuovo controllo prima di 24 ore', async ({ page }) => {
    const seen = await serve(page, latest(NEXT + '.0'));
    await page.evaluate(() => Updater.check());
    expect(seen.n).toBe(1);
    page.removeAllListeners('dialog'); page.on('dialog', d => d.accept().catch(() => {}));
    await page.evaluate(() => { window.onbeforeunload = null; localStorage.setItem('segmento.update.local', '1'); });
    await page.reload(); await page.waitForFunction(() => window.ModernUI?.ready);
    await expect(pill(page)).toHaveText(NEXT + ' disponibile');
    await page.waitForTimeout(3500); // il controllo automatico parte dopo 3 s, ma l'ultimo è di poco fa
    expect(seen.n).toBe(1);
  });

  test('51.6 controllo automatico: dopo 3 secondi e solo se attivo; mai sul server locale senza permesso', async ({ page }) => {
    const seen = await serve(page, latest(NEXT + '.0'));
    // sul server di sviluppo non parte
    await page.evaluate(() => { localStorage.removeItem('segmento.update.lastCheck'); Updater.autoCheck(); });
    expect(seen.n).toBe(0);
    // con il permesso dei test parte; spento dalle impostazioni no
    await page.evaluate(() => { localStorage.setItem('segmento.update.local', '1'); Updater.auto = false; Updater.autoCheck(); });
    expect(seen.n).toBe(0);
    await page.evaluate(() => { Updater.auto = true; Updater.autoCheck(); });
    await expect.poll(() => seen.n).toBe(1);
    await expect(pill(page)).toBeVisible();
    // dopo un riavvio della pagina il controllo aspetta 3 s
    page.removeAllListeners('dialog'); page.on('dialog', d => d.accept().catch(() => {}));
    await page.evaluate(() => { window.onbeforeunload = null; localStorage.removeItem('segmento.update.lastCheck'); localStorage.removeItem('segmento.update.found'); });
    await page.reload(); await page.waitForFunction(() => window.ModernUI?.ready);
    const t0 = Date.now();
    await expect.poll(() => seen.n, { timeout: 8000 }).toBe(2);
    expect(Date.now() - t0).toBeGreaterThan(2000);
  });

  test('51.7 Impostazioni ▸ Generale: «Controlla gli aggiornamenti» e «Controlla adesso», con la risposta', async ({ omni, page }) => {
    await serve(page, latest('2.0.0'));
    await page.evaluate(() => Settings.open());
    const box = page.locator('[data-update-settings]');
    await expect(box.locator('label')).toHaveText('Controlla gli aggiornamenti');
    await expect(box.locator('#settings-updates')).toBeChecked();
    await expect(box.locator('#settings-update-status')).toHaveText(`Versione ${pkg.version}`);
    await box.locator('#settings-check-now').click();
    await expect(box.locator('#settings-update-status')).toHaveText(`Segmento ${pkg.version} è aggiornato.`);
    await serve(page, {}, 500);
    await box.locator('#settings-check-now').click();
    await expect(box.locator('#settings-update-status')).toContainText('Non è stato possibile controllare');
    forgetHttpErrors(omni);
    await box.locator('#settings-updates').uncheck();
    expect(await page.evaluate(() => localStorage.getItem('segmento.update.auto'))).toBe('0');
    // una versione nuova trovata da qui apre il foglio
    await serve(page, latest(NEXT + '.0'));
    await box.locator('#settings-check-now').click();
    await expect(page.locator('.update-sheet')).toBeVisible();
    // in inglese
    await page.evaluate(() => { document.querySelector('.update-back')?.remove(); I18n.setLang('en'); });
    await expect(box.locator('label')).toHaveText('Check for updates');
    await expect(box.locator('#settings-check-now')).toHaveText('Check Now');
  });

  test('51.8 Segmento ▸ Controlla aggiornamenti…: risponde sempre, e con una versione nuova mostra il foglio', async ({ page }) => {
    const cmd = await page.evaluate(() => Commands.list().find(c => c.label === 'menu.segmento.checkUpdates')?.id);
    expect(cmd).toBeTruthy();
    await serve(page, latest('2.0.0'));
    await page.evaluate((id) => Commands.run(id), cmd);
    await expect(page.locator('[data-update-status]')).toHaveText(`Segmento ${pkg.version} è aggiornato.`);
    await page.locator('[data-update="close"]').click();
    await serve(page, latest(NEXT + '.0'));
    await page.evaluate((id) => Commands.run(id), cmd);
    await expect(page.locator('#update-title')).toHaveText('È disponibile Segmento ' + NEXT + '.0');
  });

  test('51.9 app: con il pacchetto per questa piattaforma «Installa e riavvia» scarica, installa e riavvia; senza, «Scarica»', async ({ page }) => {
    // il ponte con Tauri simulato: target, avanzamento, riavvio
    await page.evaluate(() => {
      window.__calls = [];
      window.native = {
        isApp: true, openExternal: (u) => window.__calls.push(['open', u]), updateTarget: async () => 'darwin-aarch64',
        updateInstall: async (onProgress) => { onProgress({ done: 1048576, total: 4194304, phase: 'download' }); await new Promise(r => setTimeout(r, 300)); onProgress({ done: 4194304, total: 4194304, phase: 'install' }); window.__calls.push(['install']); },
        updateCancel: () => window.__calls.push(['cancel']), updateRestart: () => window.__calls.push(['restart']),
      };
      Updater.target = 'darwin-aarch64';
    });
    // senza il pacchetto: Scarica, che apre la pagina della release nel browser; una correzione si offre
    await serve(page, latest(FIX));
    expect(await page.evaluate(() => Updater.check())).toBe('found');
    await pill(page).click();
    await page.locator('[data-update="download"]').click();
    expect(await page.evaluate(() => window.__calls)).toEqual([['open', 'https://github.com/ls-cnr/Segmento/releases/tag/v' + FIX]]);
    // con il pacchetto
    await serve(page, latest(FIX, { platforms: { 'darwin-aarch64': { url: 'https://example.invalid/Segmento.app.tar.gz', signature: 'x' } } }));
    await page.evaluate(() => { window.__calls = []; return Updater.check(); });
    await pill(page).click();
    await expect(page.locator('[data-update="install"]')).toHaveText('Installa e riavvia');
    await page.locator('[data-update="install"]').click();
    await expect(page.locator('[data-update-progress]')).toContainText(/Scaricati 1\.0 di 4\.0 MB|Installazione/);
    await expect(page.locator('[data-update="restart"]')).toBeVisible();
    await expect(page.locator('[data-update-progress]')).toContainText('Aggiornamento installato');
    expect(await page.evaluate(() => window.__calls)).toEqual([['install'], ['restart']]);
    // un errore: messaggio e «Scarica» come via d'uscita
    await page.evaluate(() => { document.querySelector('.update-back').remove(); window.native.updateInstall = async () => { throw new Error('signature mismatch'); }; Updater.openSheet(); });
    await page.locator('[data-update="install"]').click();
    await expect(page.locator('[data-update-progress]')).toContainText('signature mismatch');
    await expect(page.locator('[data-update="download"]')).toBeVisible();
  });
});
