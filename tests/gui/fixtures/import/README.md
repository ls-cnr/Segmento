File di prova dell'importazione (tests/gui/62-importazione.spec.mjs).

- `disegno.svg`: SVG scritto a mano (forme, sfumatura, simbolo, marcatore, testo, gruppi nidificati e vuoti, livelli Inkscape, uno script e un'immagine esterna che non devono passare).
- `pianta.dxf`: DXF R12 generato da uno script (livelli con colori e tipo di linea CENTER, blocco PORTA inserito due volte, quota con blocco *D1, tratteggio pieno e a motivo, testi, un livello spento, Paper Space con una finestra).
- `arco-2004.dwg`: `test/test-data/2004/Arc.dwg` di GNU LibreDWG (GPL-3.0), https://github.com/LibreDWG/libredwg — un arco, con il layout Layout1.
- `grafo.dot`: grafo Graphviz (rankdir, attributi di nodo e arco, cluster).
- `flusso.mmd`, `sequenza.mmd`: diagramma di flusso Mermaid; un diagramma di sequenza (non supportato, deve dare errore).
