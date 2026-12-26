// Diagrammi UML dell'ottimizzazione (docs/ANALISI_DUE_PRODOTTI.md §8), uno o più per fase.
// Si generano con:  node scripts/refactoring-diagrams.mjs [prefisso]   (es. F1)
// La forma delle descrizioni è quella di docs/refactoring/diagrammi.mjs.

const MOD = '#eef3ff', REG = '#fff6dc', USE = '#eefaf0', OLD = '#f1f1f3';

export const diagrams = [
  /* ---------------- F1 — Transazioni e avvisi ---------------- */
  {
    name: 'F1-transazioni-classi', kind: 'class',
    title: 'F1 · Transazioni e avvisi: chi modifica e chi ascolta',
    note: 'Giallo: il meccanismo nuovo. Blu: chi modifica il documento, solo con edit() e begin(). Verde: chi ascolta. Grigio: il codice non ancora convertito, che usa checkpoint() e changed().',
    classes: [
      { name: 'App (edit.js)', x: 380, y: 60, color: REG, stereotype: 'js/app/edit.js',
        ops: ['+ edit(nome, fn)', '+ begin(nome): Gesto', '+ on(canale, fn): smetti', '+ notify(avviso)', '+ undo()  + redo()', '+ dropStep()', '+ checkpoint()  + changed()'] },
      { name: 'Gesto', x: 760, y: 0, color: REG, ops: ['+ commit()'] },
      { name: 'History', x: 760, y: 110, color: REG, stereotype: 'model.js', attrs: ['+ undo: stato[]', '+ redo: stato[]'], ops: ['+ push(stato)'] },
      { name: 'Avviso document', x: 760, y: 280, color: REG, attrs: ['+ name', '+ step: edit | undo | redo | switch', '+ changes: Cambi'] },
      { name: 'Cambi', x: 1060, y: 280, color: REG, attrs: ['+ all: boolean', '+ added: id[]', '+ changed: id[]', '+ removed: id[]', '+ structure: boolean'] },
      { name: 'Inspector', x: 0, y: 0, color: MOD, stereotype: 'ui-inspector, inspector-schema', ops: ['applyAll, setCanvas, runCmd', 'cursori e quadranti: begin()'] },
      { name: 'Pannelli', x: 0, y: 150, color: MOD, stereotype: 'modern, stylekit, shapelib', ops: ['livelli, stili, sagome', 'parametri dei layout'] },
      { name: 'Computed', x: 0, y: 300, color: MOD, stereotype: 'computed-ui, datasheet', ops: ['proprietà, dati, script'] },
      { name: 'Codice da convertire', x: 0, y: 440, color: OLD, stereotype: 'menu, js/app, js/interact', ops: ['checkpoint() … changed()'] },
      { name: 'Ascoltatori', x: 400, y: 440, color: USE, stereotype: 'ui, modern, imagepan', ops: ['on(\'selection\', …)', 'on(\'view\', …)', 'on(fn): ogni avviso'] },
    ],
    relations: [
      { from: 'Inspector', to: 'App (edit.js)', type: 'dependency' },
      { from: 'Pannelli', to: 'App (edit.js)', type: 'dependency' },
      { from: 'Computed', to: 'App (edit.js)', type: 'dependency' },
      { from: 'Codice da convertire', to: 'App (edit.js)', type: 'dependency' },
      { from: 'App (edit.js)', to: 'Gesto', type: 'dependency' },
      { from: 'App (edit.js)', to: 'History', type: 'dependency' },
      { from: 'App (edit.js)', to: 'Avviso document', type: 'dependency' },
      { from: 'Cambi', to: 'Avviso document', type: 'composition' },
      { from: 'Ascoltatori', to: 'App (edit.js)', type: 'dependency' },
    ],
  },
  {
    name: 'F1-sequenza-spessore', kind: 'sequence',
    title: 'F1 · Cambiare lo spessore dall\'inspector',
    note: 'Prima l\'inspector doveva ricordarsi checkpoint() all\'inizio e changed() alla fine. Ora passa una funzione: se non cambia nulla il passo si toglie, se fallisce il documento torna com\'era.',
    lifelines: ['Inspector', 'edit.js', 'History', 'Documento', 'Disegno', 'Ascoltatori'],
    laneSize: 180,
    messages: [
      { from: 'Inspector', to: 'edit.js', text: 'edit(\'Spessore\', fn)' },
      { from: 'edit.js', to: 'History', text: 'push(stato)' },
      { from: 'edit.js', to: 'Documento', text: 'fn(): stroke.width = 3' },
      { from: 'edit.js', to: 'Documento', text: 'gruppi, layout, area' },
      { from: 'edit.js', to: 'Disegno', text: 'render()' },
      { from: 'edit.js', to: 'Ascoltatori', text: '{ name, step, changes }' },
      { from: 'edit.js', to: 'Inspector', text: 'esito di fn', reply: true },
    ],
  },
];
