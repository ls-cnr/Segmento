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

  /* ---------------- C2 — Registro dei comandi ---------------- */
  {
    name: 'C2-registro-comandi', kind: 'class',
    title: 'C2 · Registro dei comandi: chi scrive e chi legge',
    note: 'Giallo: il registro. Blu: i moduli che dichiarano i comandi all\'avvio. Verde: le parti dell\'interfaccia che li eseguono con Commands.run(id) invece di chiamare il codice direttamente.',
    classes: [
      { name: 'Commands', x: 330, y: 150, color: REG, stereotype: 'registro (js/commands.js)',
        attrs: ['- all: Map<id, Command>'],
        ops: ['+ define(id, spec)', '+ adoptMenus(MENUS)', '+ get(id) / has(id)', '+ applies(id, sel)', '+ enabled(id, sel)', '+ run(id, ...args): boolean', '+ list({ group, applies })'] },
      { name: 'Command', x: 720, y: 150, color: REG,
        attrs: ['+ id  (es. computed.convert)', '+ label: chiave di lingua', '+ icon, sc, scWeb', '+ group: file · edit · arrange · domain …', '+ applies(sel)', '+ enabled(sel)', '+ run(sel, ...args)'] },

      { name: 'ui.js', x: 0, y: 0, stereotype: 'modulo', color: MOD, ops: ['le voci dei menu (adoptMenus)', 'i pulsanti data-cmd dell\'inspector', 'Editor punti, Linee guida'] },
      { name: 'computed-ui.js', x: 0, y: 150, stereotype: 'modulo', color: MOD, ops: ['computed.editScript', 'computed.convert'] },
      { name: 'profile-ui.js', x: 0, y: 270, stereotype: 'modulo', color: MOD, ops: ['script.editProfile, updateProfile', 'saveToLibrary, export/importProfile', 'script.restyle'] },
      { name: 'app.js', x: 0, y: 420, stereotype: 'modulo (fino a C6)', color: MOD, ops: ['line.detachFrom/To', 'multipart.addBranch, join', 'shape.union …, diagram.*'] },
      { name: 'modern.js', x: 0, y: 560, stereotype: 'modulo', color: MOD, ops: ['layer.*, sidebar.*', 'inheritance.*, document.newTab'] },

      { name: 'Barra dei menu', x: 300, y: 520, stereotype: 'web e nativa', color: USE, ops: ['voci = comandi', 'scorciatoie da tastiera'] },
      { name: 'Inspector', x: 510, y: 520, color: USE, ops: ['data-modern-action → id', 'data-cmd → id'] },
      { name: 'Barra Strumenti', x: 710, y: 520, color: USE, ops: ['Editor punti, Primo piano', 'Oggetti simili/connessi'] },
      { name: 'Pannello Comandi', x: 920, y: 520, color: USE, ops: ['righe = comandi', 'enabled dal registro'] },
    ],
    relations: [
      { from: 'Commands', to: 'Command', type: 'composition' },
      { from: 'ui.js', to: 'Commands', type: 'dependency' },
      { from: 'computed-ui.js', to: 'Commands', type: 'dependency' },
      { from: 'profile-ui.js', to: 'Commands', type: 'dependency' },
      { from: 'app.js', to: 'Commands', type: 'dependency' },
      { from: 'modern.js', to: 'Commands', type: 'dependency' },
      { from: 'Barra dei menu', to: 'Commands', type: 'dependency' },
      { from: 'Inspector', to: 'Commands', type: 'dependency' },
      { from: 'Barra Strumenti', to: 'Commands', type: 'dependency' },
      { from: 'Pannello Comandi', to: 'Commands', type: 'dependency' },
    ],
  },
  {
    name: 'C2-sequenza-converti', kind: 'sequence',
    title: 'C2 · Clic su «Converti in disegno»',
    note: 'Prima: una catena di if in modern.js chiamava App.convertComputed. Ora il pulsante dice solo quale comando eseguire; il registro controlla se riguarda la selezione e se si può eseguire.',
    lifelines: ['Utente', 'Inspector', 'Commands', 'computed.convert', 'App'],
    laneSize: 190,
    messages: [
      { from: 'Utente', to: 'Inspector', text: 'clic su «Converti in disegno»' },
      { from: 'Inspector', to: 'Commands', text: 'run(\'computed.convert\')' },
      { from: 'Commands', to: 'computed.convert', text: 'applies(sel) · enabled(sel)' },
      { from: 'computed.convert', to: 'Commands', text: 'sì', reply: true },
      { from: 'Commands', to: 'computed.convert', text: 'run(sel)' },
      { from: 'computed.convert', to: 'App', text: 'convertComputed(o)' },
      { from: 'App', to: 'Utente', text: 'gruppo di forme, un passo di ⌘Z', reply: true },
    ],
  },

  /* ---------------- C3 — Catalogo dei campi ---------------- */
  {
    name: 'C3-catalogo-campi', kind: 'class',
    title: 'C3 · Catalogo dei campi: un costruttore per tipo di campo',
    note: 'Giallo: il catalogo (js/fields.js). Verde: chi costruisce i campi chiedendoli al catalogo invece di ricopiarne il markup. Prima: il selettore di colore scritto in quattro punti di tre file, i campioni della tavolozza in sei, il cursore in nove.',
    classes: [
      { name: 'Fields', x: 380, y: 140, color: REG, stereotype: 'catalogo (js/fields.js)',
        attrs: ['+ PALETTE, CANVAS_PALETTE'],
        ops: ['colore: colorInput, well, miniWell', 'tavolozza: swatches, swatchItems', 'numeri: num, len, range, dial', 'scelte: popup, check', 'moduli: form(o, schema, get, set)', 'tabelle: table(o, cols, rows, …)', 'valori: parseNum, showNum'] },
      { name: 'Computed', x: 760, y: 160, stereotype: 'js/computed.js', color: MOD, ops: ['propLabel, valueLabel', 'validValue, columnLabel'] },

      { name: 'Inspector', x: 0, y: 60, stereotype: 'ui.js', color: USE, ops: ['Riempimento, Tratto, Ombra', 'Testo, Immagine, Area', 'Linee guida (miniWell)'] },
      { name: 'Pannello Stili', x: 0, y: 260, stereotype: 'stylekit.js', color: USE, ops: ['campioni con il nome del colore', 'selettore di sistema', 'colori di partenza (PALETTE)'] },
      { name: 'Computed shape', x: 260, y: 470, stereotype: 'computed-ui.js', color: USE, ops: ['proprietà dichiarate (form)', 'tabella dei dati (table)'] },
      { name: 'Profilo di uno Script', x: 560, y: 470, stereotype: 'profile-ui.js', color: USE, ops: ['attributi del nodo (form)', 'liste (table)'] },
    ],
    relations: [
      { from: 'Inspector', to: 'Fields', type: 'dependency' },
      { from: 'Pannello Stili', to: 'Fields', type: 'dependency' },
      { from: 'Computed shape', to: 'Fields', type: 'dependency' },
      { from: 'Profilo di uno Script', to: 'Fields', type: 'dependency' },
      { from: 'Fields', to: 'Computed', type: 'dependency' },
    ],
  },

  /* ---------------- C4 — Inspector descritto ---------------- */
  {
    name: 'C4-inspector-descritto', kind: 'class',
    title: 'C4 · Inspector descritto: sezioni e disposizioni',
    note: 'Giallo: i registri. Le sezioni (js/inspector.js) dicono come è fatta una sezione; le disposizioni (registro dei tipi) dicono quali sezioni mostra ogni tipo di selezione, in che ordine, e la sua intestazione. Blu: i moduli che scrivono. Verde: l\'inspector, che non conosce più nessun tipo di oggetto.',
    classes: [
      { name: 'Inspector', x: 330, y: 120, color: REG, stereotype: 'registro (js/inspector.js)',
        attrs: ['- sections: Map<id, Section>'],
        ops: ['+ section(id, spec)', '+ list({ page })', '+ html(page, render)', '+ context(sel): layout', '+ heading(ctx)', '+ build(id)', '+ update(ctx, paneOf, late)', '+ dispatch(type, e)'] },
      { name: 'Section', x: 720, y: 60, color: REG,
        attrs: ['+ id, title', '+ page, icon  (pannelli classici)', '+ body(): html  (campi di Fields)', '+ update(pane, ctx)', '+ on: { change, click }', '+ late'] },
      { name: 'Kinds', x: 330, y: 420, color: REG, stereotype: 'registro dei tipi',
        attrs: ['- layouts: Map<nome, Layout>'],
        ops: ['+ layout(nome, spec)', '+ layoutOf(nome)', '+ of(o).layout, ofGroup(g)'] },
      { name: 'Layout', x: 720, y: 400, color: REG,
        attrs: ['+ sections: [[id, open|closed|opt, condizione]]', '+ heading(ctx): titolo, sottotitolo, icona'] },

      { name: 'inspector.js', x: 0, y: 0, stereotype: 'modulo', color: MOD, ops: ['forma, linea, testo, più oggetti', 'connessioni, livello, ereditarietà'] },
      { name: 'ui.js', x: 0, y: 150, stereotype: 'modulo', color: MOD, ops: ['i pannelli classici delle 4 pagine'] },
      { name: 'computed-ui.js', x: 0, y: 260, stereotype: 'modulo', color: MOD, ops: ['sezione e disposizione computed'] },
      { name: 'profile-ui.js', x: 0, y: 370, stereotype: 'modulo', color: MOD, ops: ['sezione ptype', 'profilo nella sezione diagram'] },
      { name: 'inspector-sections.js', x: 0, y: 490, stereotype: 'modulo (fino a C6)', color: MOD, ops: ['UML, multipart, gruppi', 'oggetti complessi, sagome', 'parti di uno Script'] },

      { name: 'ModernUI.inspector()', x: 330, y: 640, stereotype: 'modern.js', color: USE, ops: ['ctx = context(sel)', 'intestazione = heading(ctx)', 'sezioni = layoutOf(ctx.layout)', 'update(ctx) · dispatch(e)'] },
    ],
    relations: [
      { from: 'Inspector', to: 'Section', type: 'composition' },
      { from: 'Kinds', to: 'Layout', type: 'composition' },
      { from: 'Layout', to: 'Section', type: 'association' },
      { from: 'Inspector', to: 'Kinds', type: 'dependency' },
      { from: 'inspector.js', to: 'Inspector', type: 'dependency' },
      { from: 'ui.js', to: 'Inspector', type: 'dependency' },
      { from: 'computed-ui.js', to: 'Inspector', type: 'dependency' },
      { from: 'profile-ui.js', to: 'Inspector', type: 'dependency' },
      { from: 'inspector-sections.js', to: 'Kinds', type: 'dependency' },
      { from: 'ModernUI.inspector()', to: 'Inspector', type: 'dependency' },
    ],
  },
  {
    name: 'C4-sequenza-selezione', kind: 'sequence',
    title: 'C4 · Selezionare una torta: come si compone l\'inspector',
    note: 'Prima: modern.js sapeva che una torta è una Computed shape, ne scriveva intestazione, sezioni e valori. Ora chiede tutto ai registri; la sezione computed, descritta in computed-ui.js, mostra i suoi valori da sé.',
    lifelines: ['ModernUI', 'Inspector', 'Kinds', 'Layout computed', 'Sezione computed'],
    laneSize: 190,
    messages: [
      { from: 'ModernUI', to: 'Inspector', text: 'context(sel)' },
      { from: 'Inspector', to: 'Kinds', text: 'of(torta).layout' },
      { from: 'Kinds', to: 'Inspector', text: '\'computed\'', reply: true },
      { from: 'ModernUI', to: 'Inspector', text: 'heading(ctx)' },
      { from: 'Inspector', to: 'Layout computed', text: 'heading(ctx)' },
      { from: 'Layout computed', to: 'ModernUI', text: '«Grafico a torta», dashboard', reply: true },
      { from: 'ModernUI', to: 'Kinds', text: 'layoutOf(\'computed\').sections' },
      { from: 'Kinds', to: 'ModernUI', text: 'computed, geometry, fill, …', reply: true },
      { from: 'ModernUI', to: 'Inspector', text: 'update(ctx)' },
      { from: 'Inspector', to: 'Sezione computed', text: 'update(pane, ctx)' },
      { from: 'Sezione computed', to: 'ModernUI', text: 'stato, proprietà, dati', reply: true },
    ],
  },

  /* ---------------- C5 — Interazione a gestori ---------------- */
  {
    name: 'C5-gestori', kind: 'class',
    title: 'C5 · Interazione a gestori: un gestore per tipo di trascinamento',
    note: 'Giallo: il registro dei gestori e le intenzioni. Blu: i file dei gestori. Verde: app.js, che quando il puntatore scende sceglie il tipo di trascinamento e poi passa soltanto il puntatore al suo gestore. I tasti modificatori si leggono in un punto solo (Interact.intents), con la mappa di oggi.',
    classes: [
      { name: 'Interact', x: 360, y: 120, color: REG, stereotype: 'registro (js/interact/interact.js)',
        attrs: ['- handlers: Map<tipo, Handler>'],
        ops: ['+ handler(tipo, spec)', '+ intents(e): Intenzioni', '+ move(drag, p, e, I, K)', '+ end(d, p, e, I, K)', '+ hints(tipo)', '+ list()'] },
      { name: 'Handler', x: 760, y: 90, color: REG,
        attrs: ['+ kind  (move, resize, newline…)', '+ hints: { constrain, alternate, free, special }'],
        ops: ['+ move(drag, p, e, I, K)', '+ end(d, p, e, I, K)'] },
      { name: 'Intenzioni', x: 760, y: 330, color: REG, stereotype: 'Interact.intents(e)',
        attrs: ['+ constrain  ⇧', '+ alternate  ⌥', '+ free  ⌘ o Ctrl', '+ special  ⇧⌥', '+ meta  ⌘ da solo'] },

      { name: 'view.js', x: 0, y: 0, stereotype: 'gestori', color: MOD, ops: ['pan, marquee', 'guide, guide-rotate, guide-new, newguide'] },
      { name: 'create.js', x: 0, y: 150, stereotype: 'gestori', color: MOD, ops: ['create, newline'] },
      { name: 'edit.js', x: 0, y: 270, stereotype: 'gestori', color: MOD, ops: ['move, resize, multi-resize, rotate', 'label, label-anchor', 'vertex, point, bz, pull'] },
      { name: 'layout.js', x: 0, y: 440, stereotype: 'gestori', color: MOD, ops: ['layout-move, layout-resize, layout-seg', 'layout-lane, layout-lane-order', 'layout-reparent'] },

      { name: 'app.js', x: 360, y: 470, stereotype: 'smistamento', color: USE,
        ops: ['onPointerDown: sceglie il tipo', 'onPointerMove → Interact.move', 'onPointerUp → Interact.end', 'kit K: snap, snapPt, resizeTo…'] },
    ],
    relations: [
      { from: 'Interact', to: 'Handler', type: 'composition' },
      { from: 'Interact', to: 'Intenzioni', type: 'dependency' },
      { from: 'view.js', to: 'Interact', type: 'dependency' },
      { from: 'create.js', to: 'Interact', type: 'dependency' },
      { from: 'edit.js', to: 'Interact', type: 'dependency' },
      { from: 'layout.js', to: 'Interact', type: 'dependency' },
      { from: 'app.js', to: 'Interact', type: 'dependency' },
    ],
  },
  {
    name: 'C5-sequenza-ridimensiona', kind: 'sequence',
    title: 'C5 · Ridimensionare una forma tenendo premuto ⇧',
    note: 'Prima: un grande switch in app.js, e ogni caso leggeva e.shiftKey per conto suo. Ora app.js legge i tasti una volta, li trasforma in intenzioni e passa il puntatore al gestore resize, che chiede «constrain» invece di «Shift».',
    lifelines: ['Utente', 'app.js', 'Interact', 'gestore resize', 'resizeTo'],
    laneSize: 190,
    messages: [
      { from: 'Utente', to: 'app.js', text: 'giù sulla maniglia' },
      { from: 'app.js', to: 'app.js', text: 'drag = { kind: \'resize\' }' },
      { from: 'Utente', to: 'app.js', text: 'si muove con ⇧' },
      { from: 'app.js', to: 'Interact', text: 'intents(e)' },
      { from: 'Interact', to: 'app.js', text: '{ constrain: true, … }', reply: true },
      { from: 'app.js', to: 'Interact', text: 'move(drag, p, e, I, K)' },
      { from: 'Interact', to: 'gestore resize', text: 'move(…)' },
      { from: 'gestore resize', to: 'resizeTo', text: 'resizeTo(drag, p, I)' },
      { from: 'resizeTo', to: 'Utente', text: 'proporzioni mantenute', reply: true },
    ],
  },
];
