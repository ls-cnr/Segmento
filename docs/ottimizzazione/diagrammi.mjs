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
  /* ---------------- F2 — Immagini e ridisegno ---------------- */
  {
    name: 'F2-disegno-classi', kind: 'class',
    title: 'F2 · Immagini condivise e ridisegno a pezzi',
    note: 'Giallo: i due moduli nuovi. Blu: chi li usa. Il documento e i file tengono le immagini come prima; lo schermo e la storia di Annulla ne usano solo il nome.',
    classes: [
      { name: 'App.render', x: 0, y: 220, color: MOD, stereotype: 'js/app.js', ops: ['render()', 'renderTranslation(oggetti)'] },
      { name: 'App (edit.js)', x: 0, y: 440, color: MOD, stereotype: 'js/app/edit.js', ops: ['stato()  ripristina()', 'forgetImages(schede)'] },
      { name: 'Render', x: 340, y: 220, color: MOD, stereotype: 'js/render.js', ops: ['canvasParts(area): Pezzo[]', 'canvasSVG(area): testo'] },
      { name: 'Images', x: 340, y: 440, color: REG, stereotype: 'js/images.js', ops: ['+ pack(doc, fn)', '+ unpack(doc)', '+ url(src)', '+ prune(doc[], passi[])'] },
      { name: 'Scene', x: 340, y: 20, color: REG, stereotype: 'js/scene.js', ops: ['+ draw(radice, Pezzo[])', '+ move(id, transform)', '+ replace(id, svg)', '+ reset()'] },
      { name: 'Pezzo', x: 720, y: 220, color: REG, attrs: ['+ key: string', '+ svg: string', '+ parts: Pezzo[]'] },
      { name: 'Immagine', x: 720, y: 440, color: REG, attrs: ['+ name: shared-image:n', '+ src: data:…', '+ url: blob:…'] },
      { name: 'Documents', x: 0, y: 620, color: USE, stereotype: 'js/documents.js', ops: ['close(scheda)'] },
    ],
    relations: [
      { from: 'App.render', to: 'Scene', type: 'dependency' },
      { from: 'App.render', to: 'Render', type: 'dependency' },
      { from: 'Render', to: 'Pezzo', type: 'dependency' },
      { from: 'Scene', to: 'Pezzo', type: 'dependency' },
      { from: 'Render', to: 'Images', type: 'dependency' },
      { from: 'App (edit.js)', to: 'Images', type: 'dependency' },
      { from: 'Immagine', to: 'Images', type: 'composition' },
      { from: 'Documents', to: 'App (edit.js)', type: 'dependency' },
    ],
  },
  {
    name: 'F2-sequenza-colore', kind: 'sequence',
    title: 'F2 · Cambiare il colore di un oggetto su cento',
    note: 'Prima si riscriveva tutto l\'SVG. Ora si confronta ogni pezzo con quello già sullo schermo e si sostituisce solo quello diverso.',
    lifelines: ['edit.js', 'Images', 'App.render', 'Render', 'Scene', 'Schermo'],
    laneSize: 180,
    messages: [
      { from: 'edit.js', to: 'Images', text: 'pack(doc, fn)' },
      { from: 'edit.js', to: 'App.render', text: 'render()' },
      { from: 'App.render', to: 'Render', text: 'canvasParts(area)' },
      { from: 'Render', to: 'App.render', text: '100 pezzi', reply: true },
      { from: 'App.render', to: 'Scene', text: 'draw(pezzi)' },
      { from: 'Scene', to: 'Schermo', text: 'sostituisce 1 nodo' },
    ],
  },
];
