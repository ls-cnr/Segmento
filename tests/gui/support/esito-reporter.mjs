// Reporter Playwright che classifica ogni caso di test come OK, DIFETTO o NON IMPL
// e scrive un rapporto Markdown gerarchico (progetto ▸ file ▸ gruppo ▸ caso).
//
//  - OK        il test è passato;
//  - NON IMPL  il test è stato saltato con nonImpl(...) (funzione assente o dummy);
//  - DIFETTO   il test è fallito: la causa è il messaggio dell'asserzione che non è stata rispettata.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, basename } from 'node:path';

const clean = (s) => {
  const lines = String(s || '').replace(/\u001b\[[0-9;]*m/g, '').split('\n').map(l => l.trim()).filter(Boolean);
  const keep = lines.filter((l, i) => i === 0 || /^(Expected|Received|[+-] (?!Expect|waiting|locator))/.test(l));
  return keep.slice(0, 6).join(' — ').replace(/^Error:\s*/, '').slice(0, 500);
};

export default class EsitoReporter {
  constructor(options = {}) { this.output = process.env.ESITI_OUT || options.output || 'test-results/gui-esiti.md'; this.rows = []; }

  onTestEnd(test, result) {
    const path = test.titlePath().filter(Boolean);
    const project = path.shift();
    const file = basename(path.shift() || '');
    const title = path.pop();
    const esitoNote = test.annotations.concat(result.annotations || []).find(a => a.type === 'esito');
    const notes = test.annotations.concat(result.annotations || []).filter(a => a.type === 'nota').map(a => a.description);
    let esito, causa = '';
    if (result.status === 'passed') esito = 'OK';
    else if (result.status === 'skipped') { esito = esitoNote?.description?.startsWith('NON IMPL') ? 'NON IMPL' : 'SALTATO'; causa = (esitoNote?.description || '').replace(/^NON IMPL:\s*/, ''); }
    else { esito = 'DIFETTO'; causa = clean(result.error?.message || result.errors?.[0]?.message || result.status); }
    if (notes.length) causa = [causa, ...notes].filter(Boolean).join(' · ');
    // l'ultimo tentativo vince (retry)
    this.rows = this.rows.filter(r => !(r.project === project && r.id === test.id));
    this.rows.push({ id: test.id, project, file, groups: path, title, esito, causa: causa.replace(/\|/g, '\\|') });
  }

  onEnd() {
    const by = (k) => (a, b) => (a[k] > b[k]) - (a[k] < b[k]);
    const projects = [...new Set(this.rows.map(r => r.project))];
    const count = (rows, e) => rows.filter(r => r.esito === e).length;
    let md = `# Esiti dei test GUI\n\nGenerato il ${new Date().toLocaleString('it-IT')}.\n\n`;
    md += '| Browser | OK | DIFETTO | NON IMPL | Totale |\n|---|---:|---:|---:|---:|\n';
    for (const p of projects) { const rs = this.rows.filter(r => r.project === p); md += `| ${p} | ${count(rs, 'OK')} | ${count(rs, 'DIFETTO')} | ${count(rs, 'NON IMPL')} | ${rs.length} |\n`; }
    for (const p of projects) {
      const rs = this.rows.filter(r => r.project === p).sort(by('title')).sort(by('file'));
      md += `\n## ${p}\n`;
      let lastFile = '', lastGroup = '';
      for (const r of rs) {
        if (r.file !== lastFile) { md += `\n### ${r.file}\n`; lastFile = r.file; lastGroup = ''; }
        const group = r.groups.join(' ▸ ');
        if (group !== lastGroup) { md += `\n**${group || '—'}**\n\n| Caso | Esito | Causa / note |\n|---|---|---|\n`; lastGroup = group; }
        md += `| ${r.title} | ${r.esito === 'OK' ? 'OK' : r.esito === 'DIFETTO' ? '**DIFETTO**' : '_' + r.esito + '_'} | ${r.causa} |\n`;
      }
    }
    mkdirSync(dirname(this.output), { recursive: true });
    writeFileSync(this.output, md);
    const all = this.rows;
    console.log(`\nEsiti: OK ${count(all, 'OK')} · DIFETTO ${count(all, 'DIFETTO')} · NON IMPL ${count(all, 'NON IMPL')} → ${this.output}`);
  }
}
