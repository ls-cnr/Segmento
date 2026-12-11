// Diagrammi UML del refactoring (docs/ANALISI_REFACTORING.md §10), uno o più per fase.
// Si generano con:  node scripts/refactoring-diagrams.mjs [prefisso]   (es. C1)
// Ogni voce diventa <name>.oc (da aprire in Segmento) e <name>.svg (da leggere su GitHub).
//
// Classi:   { name, kind: 'class', title, note?, classes: [{ name, x, y, type?, stereotype?, attrs?, ops?, color? }],
//             relations: [{ from, to, type: association|aggregation|composition|generalization|realization|dependency, ends? }] }
// Sequenza: { name, kind: 'sequence', title, note?, lifelines: [...], messages: [{ from, to, text, reply? }] }

const MOD = '#eef3ff', REG = '#fff6dc', USE = '#eefaf0', TRAIT = '#f6efff';

export const diagrams = [
  /* ---------------- C1 — Registro dei tipi ---------------- */
  {
    name: 'C1-registro-classi', kind: 'class',
    title: 'C1 · Registro dei tipi: chi scrive e chi legge',
    note: 'Giallo: il registro. Blu: i moduli che vi scrivono all\'avvio. Verde: chi gli fa domande invece di controllare i campi degli oggetti.',
    classes: [
      { name: 'Kinds', x: 330, y: 150, color: REG, stereotype: 'registro (js/kinds.js)',
        attrs: ['- kinds: Kind[]', '- traits: Map<Trait>', '- groups: GroupKind[]'],
        ops: ['+ kind(name, spec)', '+ trait(name, spec)', '+ group(name, spec)', '+ of(o): Kind', '+ is(o, nome): boolean', '+ can(o, capacità): boolean', '+ why(o, capacità): string[]', '+ ofGroup(g): GroupKind', '+ canGroup(g, capacità): boolean'] },
      { name: 'Kind', x: 720, y: 60, color: REG, attrs: ['+ name', '+ order: number', '+ match(o): boolean', '+ layout: sezioni inspector'] },
      { name: 'Trait', x: 720, y: 230, color: REG, attrs: ['+ name', '+ match(o): boolean', '+ caps: capacità tolte'] },
      { name: 'GroupKind', x: 720, y: 400, color: REG, attrs: ['+ name', '+ order: number', '+ match(g): boolean', '+ caps'] },

      { name: 'kinds.js', x: 0, y: 0, type: 'class', stereotype: 'modulo', color: MOD, ops: ['line, text, shape, compound', 'tratti: line, text, locked, grouped', 'gruppi: group, diagram'] },
      { name: 'computed.js', x: 0, y: 160, stereotype: 'modulo', color: MOD, ops: ['tipo e tratto: computed'] },
      { name: 'shapelib.js', x: 0, y: 290, stereotype: 'modulo', color: MOD, ops: ['tratti: sagoma, sagomaPart', 'gruppo: sagomaRef'] },
      { name: 'app.js', x: 0, y: 430, stereotype: 'modulo (fino a C6)', color: MOD, ops: ['hub, umlclass, umlline', 'pnode, pline, phub'] },

      { name: 'App', x: 330, y: 560, color: USE, ops: ['beginTextEdit()', 'pointTarget()', 'shapeOpTargets()', 'enterFocus()', 'freeDropTarget()'] },
      { name: 'Inspector', x: 560, y: 560, stereotype: 'modern.js + ui.js', color: USE, ops: ['sezioni per tipo', 'operazioni con le forme', 'cosa si può modificare'] },
      { name: 'StyleKit', x: 800, y: 560, color: USE, ops: ['Salva come sagoma'] },
      { name: 'Render / Model', x: 1010, y: 560, color: USE, ops: ['disegno e magneti', 'di una Computed shape'] },
    ],
    relations: [
      { from: 'Kinds', to: 'Kind', type: 'composition' },
      { from: 'Kinds', to: 'Trait', type: 'composition' },
      { from: 'Kinds', to: 'GroupKind', type: 'composition' },
      { from: 'kinds.js', to: 'Kinds', type: 'dependency' },
      { from: 'computed.js', to: 'Kinds', type: 'dependency' },
      { from: 'shapelib.js', to: 'Kinds', type: 'dependency' },
      { from: 'app.js', to: 'Kinds', type: 'dependency' },
      { from: 'App', to: 'Kinds', type: 'dependency' },
      { from: 'Inspector', to: 'Kinds', type: 'dependency' },
      { from: 'StyleKit', to: 'Kinds', type: 'dependency' },
      { from: 'Render / Model', to: 'Kinds', type: 'dependency' },
    ],
  },
  {
    name: 'C1-tratti-capacita', kind: 'class',
    title: 'C1 · Tratti e capacità che tolgono',
    note: 'Una capacità vale per un oggetto se nessuno dei suoi tratti la toglie (Kinds.can). In alto i tipi, dal più specifico: decidono le sezioni dell\'inspector.',
    classes: [
      { name: 'Tipi (Kinds.of)', x: 0, y: 0, stereotype: 'il primo che corrisponde', color: REG,
        attrs: ['100 compound', '90 hub', '80 computed', '70 umlclass', '60 phub · pline', '59 pnode', '50 umlline', '0 line · text', '-1 shape'] },
      { name: 'line', x: 250, y: 0, stereotype: 'tratto', color: TRAIT, attrs: ['− pointEdit', '− operand', '− adopt', '− asSagoma', '− asSagomaPart'] },
      { name: 'text', x: 450, y: 0, stereotype: 'tratto', color: TRAIT, attrs: ['− pointEdit', '− operand', '− adopt', '− asSagoma'] },
      { name: 'computed', x: 650, y: 0, stereotype: 'tratto', color: TRAIT, attrs: ['− textEdit', '− pointEdit', '− adopt', '− asSagoma', '− asSagomaPart'] },
      { name: 'locked', x: 850, y: 0, stereotype: 'tratto', color: TRAIT, attrs: ['− textEdit', '− pointEdit', '− modify', '− adopt'] },
      { name: 'sagoma', x: 250, y: 210, stereotype: 'tratto', color: TRAIT, attrs: ['− pointEdit'] },
      { name: 'sagomaPart', x: 450, y: 210, stereotype: 'tratto', color: TRAIT, attrs: ['− textEdit', '− pointEdit', '− modify'] },
      { name: 'grouped', x: 650, y: 210, stereotype: 'tratto', color: TRAIT, attrs: ['− adopt'] },
      { name: 'hub · uml', x: 850, y: 210, stereotype: 'tratti', color: TRAIT, attrs: ['− pointEdit'] },
      { name: 'Gruppi (Kinds.ofGroup)', x: 0, y: 260, stereotype: 'il primo che corrisponde', color: REG, attrs: ['90 sagomaRef  − enter', '80 diagram', '-1 group'] },
    ],
    relations: [],
  },
  {
    name: 'C1-sequenza-testo', kind: 'sequence',
    title: 'C1 · Doppio clic su una Computed shape: il testo non si apre',
    note: 'Prima: beginTextEdit controllava shape === \'Computed\' e refGroup(o). Ora chiede al registro la capacità textEdit.',
    lifelines: ['Utente', 'App', 'Kinds', 'tratto computed'],
    laneSize: 200,
    messages: [
      { from: 'Utente', to: 'App', text: 'doppio clic → beginTextEdit(o)' },
      { from: 'App', to: 'Kinds', text: 'can(o, \'textEdit\')' },
      { from: 'Kinds', to: 'tratto computed', text: 'match(o)' },
      { from: 'tratto computed', to: 'Kinds', text: 'sì: toglie textEdit', reply: true },
      { from: 'Kinds', to: 'App', text: 'false', reply: true },
      { from: 'App', to: 'Utente', text: 'niente modifica del testo', reply: true },
    ],
  },
];
