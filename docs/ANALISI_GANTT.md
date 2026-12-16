# Gantt predefinito — analisi

Stato: **tutte e cinque le fasi fatte** (2026-12-15/16). Fase 5: file `.oc` 1.2 con un Gantt, dati non validi sistemati al primo layout (`Gantt.tidy`), griglia e nomi nelle esportazioni (PDF con la linea di base esplicita; `.graffle` e «Converti in disegno» come forme, `App.ganttAsShapes`), profilo `gantt.yaml` tolto dai modelli inclusi (resta in `docs/profili` come esempio del linguaggio; gli Script che lo usano si aprono come prima).

## 1. Da dove partiamo

Oggi il Gantt è un **profilo di dominio** (`docs/profili/gantt.yaml`, compreso fra i metamodelli di Modello): uno Script
che estende le corsie di Attività in orizzontale.

- **Righe:** sono le *fasi* (`lane_by: phase`), cioè corsie; più barre stanno nella stessa corsia.
- **Tempo:** date vere (`start: 2027-01-04`), un'origine del tempo (`layout.timeOrigin`) e un righello con le date
  (`layout.time`, ricavato dopo ogni layout).
- **Interazione:** trascinare o allungare una barra cambia `start` e `duration`; portarla in un'altra corsia cambia la fase.
- **Dipendenze:** una sola relazione `depends`, sempre dal centro al centro, instradata come le linee delle Attività.
- **Mancano:** attività di riepilogo, avanzamento, i quattro tipi di dipendenza, il routing a gradini, il collasso.

Il profilo spinge già il linguaggio dei profili oltre quello per cui è fatto (posizioni e lunghezze calcolate da
attributi, righello del tempo). Le regole della specifica — estremi derivati del riepilogo, trascinamento in blocco,
routing FS a 3 o 5 segmenti — sono comportamento, non dichiarazioni: un diagramma predefinito, come le classi UML, è la
strada giusta.

## 2. Il modello

Un nuovo diagramma predefinito **Gantt**: un oggetto complesso con `layout.type: "gantt"` (come `orthogonal` con
`kind: "class"` per l'UML), in Modello accanto a Classi, Attività e Sequenza.

**Elementi** (forme dell'oggetto complesso) con un campo `gantt`:

| Campo | Significato |
|---|---|
| `kind` | `"task"` \| `"summary"` \| `"milestone"` |
| `start` | intero, in unità dall'avvio (0 = avvio). Del riepilogo è derivato |
| `duration` | intero ≥ 0; ≥ 1 per un task; 0 per un traguardo; del riepilogo è derivato |
| `progress` | 0–100 (task); del riepilogo è derivato (media pesata sulle durate) |
| `order` | indice della riga fra i fratelli |
| `parent` | id del riepilogo che lo contiene, oppure assente |
| `collapsed` | solo riepilogo: figli nascosti |

La **fine non si salva mai**: è sempre `start + duration`. Il nome è il testo della forma, come per ogni forma.

**Dipendenze:** linee fra due elementi con `ganttDep: "FS" | "SS" | "FF" | "SF"` (predefinito FS). L'aspetto
(ortogonale, punta piena) viene dal diagramma, come per le relazioni UML e i messaggi di sequenza.

**Diagramma** (`layout`): `unit` (`day` \| `week` \| `month`), `unitWidth` (pt per unità, es. 24), `rowHeight`
(es. 28), `stub` (12 pt), `origin` (dove sta lo 0 sulla pagina).

## 3. Il disegno

- **Righe:** una per elemento, dall'alto in basso nell'ordine dell'albero (riepilogo, poi i suoi figli, in `order`);
  un riepilogo chiuso nasconde le righe dei figli.
- **Griglia:** una linea verticale a ogni tick, una fascia di intestazione con 0, 1, 2… (ogni k unità quando le
  etichette non ci starebbero).
- **Task:** barra da `start` a `start + duration`, alta ~60% della riga; una barra interna più scura per l'avanzamento;
  il nome sulla barra o, se non ci sta, alla sua destra.
- **Riepilogo:** barra più alta e più scura, estesa da min(inizi) a max(fini) dei figli; un triangolo ▸/▾ per aprirlo e
  chiuderlo.
- **Traguardo:** rombo ◆ col centro esattamente sul tick di `start`; etichetta a destra.

## 4. Le interazioni

| Gesto | Effetto |
|---|---|
| Trascinare una barra in orizzontale | scatti di 1 unità: cambia `start`, la durata resta |
| Trascinare in verticale | scatti di una riga: cambia `order` e, se la riga di arrivo è dentro un riepilogo, `parent` |
| Allungare (maniglie solo a destra e a sinistra) | cambia `duration` (≥ 1 per un task); un riepilogo non si allunga |
| Trascinare un riepilogo | sposta di Δ tutto ciò che contiene |
| Clic sul triangolo del riepilogo | apre o chiude il gruppo |
| Linea da un elemento a un altro | nuova dipendenza FS; il tipo si cambia nell'inspector |

L'**inspector** mostra un riquadro «Gantt»: tipo (Task / Riepilogo / Traguardo), Inizio, Durata, Avanzamento (i campi
derivati del riepilogo sono in sola lettura). La **barra dei Comandi** del diagramma: + Task, + Traguardo, + Riepilogo
(come «+ Nodo»), Rientra / Esci dal riepilogo (cambia `parent`), Apri tutto / Chiudi tutto.

## 5. Dipendenze e routing

Estremi:

| Tipo | Da A | A B |
|---|---|---|
| FS | bordo destro | bordo sinistro |
| SS | bordo sinistro | bordo sinistro |
| FF | bordo destro | bordo destro |
| SF | bordo sinistro | bordo destro |

Un traguardo espone il vertice sinistro e quello destro del rombo.

Percorso, sempre a tratti orizzontali e verticali, con uno **stub** fisso (12 pt) in uscita e in entrata:

- **FS con spazio** (B inizia dopo la fine di A + 2 stub): 3 segmenti, a «Z» — fuori a destra, giù alla riga di B, dentro.
- **FS senza spazio** (B.start ≤ A.end): 5 segmenti — fuori a destra di uno stub, giù a metà fra le due righe, a
  sinistra fino a uno stub prima di B, giù alla riga di B, dentro. Così la linea non attraversa le barre.
- **SS** e **FF:** a «C» sul lato comune, alla distanza di uno stub dal più esterno dei due bordi.
- **SF:** come FS, specchiato (esce a sinistra, entra a destra).

**Collasso:** una dipendenza che entra o esce da un riepilogo chiuso si aggancia al suo bordo (sinistro o destro,
secondo il tipo); le dipendenze tutte interne al gruppo spariscono con le righe.

## 6. Cosa resta uguale

- È un oggetto complesso come gli altri: si sposta intero, «Modifica parti» per entrare, «Converti in disegno».
- Le forme si colorano, si cambia il font, ecc.: il Gantt decide solo posizione, misura e forma (rettangolo/rombo).
- Esportazioni: SVG, PDF, PNG come ogni disegno; `.graffle` come forme e linee normali (con «Converti in disegno»).

## 7. Fasi proposte

1. Modello, layout e disegno: righe, griglia, task, traguardi, riepiloghi derivati (senza interazioni nuove).
2. Interazioni: trascinamento a scatti, ridimensionamento orizzontale, trascinamento in blocco, riordino e `parent`.
3. Dipendenze: i quattro tipi, routing a 3/5 segmenti, inspector.
4. Collasso con le dipendenze reindirizzate; comandi della barra.
5. Formato `.oc` (§ nuovo in FORMATO), esportazioni, migrazione o ritiro del profilo Gantt.

Ogni fase con i suoi test GUI, PIANO e REPORT, come al solito.

## 8. Decisioni (prese il 2026-12-15)

1. **Date:** data d'avvio **facoltativa** del diagramma (`layout.startDate`). Gli elementi salvano solo `start` e
   `duration` relativi; con la data d'avvio l'intestazione mostra le date calcolate, senza mostra 0, 1, 2…
2. **Nomi:** una **colonna a sinistra** con i nomi rientrati per livello e il triangolo ▸/▾ dei riepiloghi. Sulla barra
   nessun testo (il traguardo tiene la sua etichetta a destra solo se la colonna è nascosta).
3. **Profilo Gantt di oggi:** **ritirato** da Modello. I file che lo usano restano Script e si aprono come prima; nessuna
   conversione.
4. **Avanzamento:** **solo dall'inspector** (campo 0–100 nel riquadro Gantt).

## 9. Dopo le cinque fasi (2026-12-16)

- **Nome:** campo «Nome» nel riquadro Elemento del Gantt; nella colonna dei nomi un clic seleziona l'elemento e un secondo clic (o il doppio clic) lo modifica sul posto, su una riga: Invio conferma. Con i nomi nelle barre il doppio clic sulla barra lo modifica.
- **Risorse:** solo dei task; elenco nel riquadro Elemento (Invio aggiunge, anche più nomi separati da virgola; × toglie; il campo propone le risorse già usate nel Gantt). Colonna facoltativa «Risorse» fra i nomi e le barre (`resources`, `resourceWidth`).
- **Linea scura:** `majorOn` e `major`. Periodi possibili: giorno → settimana, mese, trimestre, anno; settimana → mese, trimestre, anno; mese → trimestre, anno. Con la data d'avvio la linea cade sul calendario (settimane dal lunedì), senza a lunghezze fisse (7/30/91/365 giorni, 4/13/52 settimane, 3/12 mesi).
- **Nomi nelle barre:** `barLabels`. Il nome sta nella barra se ci sta (bianco sul riepilogo), altrimenti subito dopo; il traguardo lo ha dopo il rombo. In .graffle e Converti in disegno i nomi sono forme di testo davanti alle barre.

## 10. Colonne, intestazione ed Excel (2026-12-16)

- **Triangolo del riepilogo** dentro la sua barra, a sinistra, in bianco (non più nella colonna dei nomi).
- **Colonna Attività** (`nameCol`) separata da **Nomi nelle barre** (`barLabels`): i nomi nelle barre non tolgono più la colonna.
- **Durata progetto** (`totalUnits`): il diagramma è lungo almeno tante unità, anche senza elementi fin lì.
- **Colonne** facoltative, nell'ordine: Attività, Risorse, Inizio · Fine · Durata (insieme, `dates`), % (`percent`). Senza data d'avvio Inizio e Fine sono numeri di unità; con la data sono date (gg/mm/aa, mm/aaaa per i mesi). La Fine è inizio + durata.
- **Intestazione a due righe:** sopra i periodi (settimane per i giorni, mesi per le settimane, anni per i mesi), sotto le unità. Con la data d'avvio: settimane dal lunedì con la data del primo giorno, lettere dei giorni e fine settimana in grigio; mesi e anni dal calendario. Senza: «Sett. 1», «Mese 1», «Anno 1» a lunghezze fisse e unità numerate.
- **Disegno unico:** `Gantt.picture` descrive griglia, intestazione e colonne una volta sola; lo usano lo schermo, le esportazioni, «Converti in disegno» e il `.graffle`.
- **Esporta come Excel** (barra dei Comandi): un `.xlsx` (`js/gantt-xlsx.js`) con ID gerarchico (1, 1.1…), attività rientrata, risorse, inizio, fine (date vere con la data d'avvio), durata, %, poi una colonna per unità con le barre del colore dell'elemento (◆ per il traguardo), le due righe d'intestazione, i fine settimana, i livelli di struttura (si possono richiudere in Excel) e i riquadri bloccati.

