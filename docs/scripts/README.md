# Script di esempio per le Computed shape

Quattordici script Lua di difficoltà crescente. Ognuno introduce qualcosa di nuovo e lo spiega nei commenti in testa al file. Sono pensati per essere provati in Segmento e poi usati nel manuale.

Il contratto completo degli script è in [ANALISI_COMPUTED_SHAPE.md](../ANALISI_COMPUTED_SHAPE.md) (§3 e §5). Il formato nel file `.oc` è in [FORMATO_OGCLONE.md](../FORMATO_OGCLONE.md) §16.

## Come provarli
1. Nella barra a sinistra scegli **Computed** (l'icona del foglio con `< >`, subito sotto Oggetto).
2. Fai clic sul disegno, oppure trascina per scegliere la misura: si apre l'editor con uno script vuoto.
3. Sostituisci tutto il testo con quello dell'esempio (⌘A, poi incolla).
4. L'anteprima a destra si aggiorna mentre scrivi; le proprietà e la tabella dati compaiono sotto.
5. **Applica** (⌘Invio) porta lo script sulla forma. Da lì le proprietà si cambiano anche dall'inspector.

Per gli esempi con una tabella dati, copia le righe qui sotto (sono separate da tabulazioni) e incollale nella prima cella della tabella, nell'editor o nell'inspector. Per gli esempi 13 e 14 aggiungi prima le colonne che mancano.

## Gli esempi

| # | File | Cosa disegna | Cosa introduce |
|---|---|---|---|
| 01 | [01-rettangolo.lua](01-rettangolo.lua) | un rettangolo | la tabella `shape`, la funzione `render(ctx)`, `ctx.w` e `ctx.h`, i colori `fill` e `stroke` |
| 02 | [02-etichetta-e-magneti.lua](02-etichetta-e-magneti.lua) | un cerchio con un'etichetta | le ellissi, i testi in `labels`, `anchor` e `baseline`, i magneti |
| 03 | [03-proprieta.lua](03-proprieta.lua) | un distintivo | le proprietà nell'inspector: testo, numero, colore, casella, menu con etichette tradotte |
| 04 | [04-griglia.lua](04-griglia.lua) | una griglia a scacchiera | i cicli `for`, le proprietà intere, il colore `muted` |
| 05 | [05-poligono.lua](05-poligono.lua) | un poligono regolare | `math.cos` e `math.sin`, le polilinee, un magnete per vertice |
| 06 | [06-spirale.lua](06-spirale.lua) | una spirale | il costruttore `path()` e il campionamento di una curva |
| 07 | [07-orologio.lua](07-orologio.lua) | un orologio | molte primitive insieme, funzioni locali, `ctx.measure` |
| 08 | [08-tartaruga-koch.lua](08-tartaruga-koch.lua) | il fiocco di Koch | una "tartaruga" come in Logo, la ricorsione |
| 09 | [09-albero-frattale.lua](09-albero-frattale.lua) | un albero frattale | `math.random` ripetibile e la proprietà `seed` |
| 10 | [10-barre-dai-dati.lua](10-barre-dai-dati.lua) | un grafico a barre semplice | la tabella dati (`shape.data`, `ctx.data`) e `ctx.format` |
| 11 | [11-indicatore.lua](11-indicatore.lua) | un indicatore con soglie | la libreria: `chart.arc` e `chart.scale` |
| 12 | [12-gantt.lua](12-gantt.lua) | un diagramma di Gantt | `chart.nice`, `chart.ticks`, `chart.band`, `chart.axis` |
| 13 | [13-mappa-di-calore.lua](13-mappa-di-calore.lua) | una mappa di calore | colonne aggiunte dall'utente (`data.extra`), `ctx.columns`, colori calcolati, testo ruotato |
| 14 | [14-componente-con-porte.lua](14-componente-con-porte.lua) | un componente con porte | una forma da collegare: porte lette dai dati, un magnete per porta |

## Dati per gli esempi

**10 · Barre semplici** (colonne `label`, `value`)
```
Lun	12,5
Mar	8
Mer	15,2
Gio	4
Ven	10
```

**12 · Diagramma di Gantt** (colonne `task`, `start`, `finish`, `done`)
```
Analisi	0	5	1
Progetto	4	12	0,6
Sviluppo	10	26	0,2
Test	22	30	0
Rilascio	29	32	0
```

**13 · Mappa di calore**: aggiungi prima cinque serie con «Aggiungi serie» e rinominale `Lun`, `Mar`, `Mer`, `Gio`, `Ven`. Una cella vuota resta tratteggiata.
```
Mattina	3	8	12	5	2
Pomeriggio	14	20		18	9
Sera	6	4	2	11	22
```

**14 · Componente** (colonne `port`, `side`: `in` a sinistra, `out` a destra)
```
ordini	in
pagamenti	in
spedizioni	out
notifiche	out
audit	out
```

## Regole da ricordare
- Lo script non vede il resto del documento: riceve solo misura, proprietà e dati, e restituisce cosa disegnare nel proprio riquadro.
- Ci sono solo `math`, `string`, `table` e `utf8`. Non ci sono file, rete, ora corrente né `load`; le formule passano per `chart.formula`.
- Limiti per ogni esecuzione: 200 ms, 20 000 primitive, 32 MB di memoria. Se uno script li supera, la forma tiene l'ultimo disegno riuscito e mostra l'errore.
- Lo stesso script con gli stessi ingressi disegna sempre la stessa cosa, anche con `math.random`.

Questi file sono controllati dal test GUI 10.31 (`tests/gui/80-computed.spec.mjs`). Se ne cambi uno, rilancia quel test.
