# Analisi — come si costruisce la barra dei Comandi

Data: 2026-12-15 · branch `refactoring` · stato: analisi, nessuna modifica ancora decisa (salvo §5).

## 1. Le parti della barra

La barra sopra il disegno (`#command-bar`, [js/commandbar.js](../js/commandbar.js)) è fatta di quattro righe, in quest'ordine, ognuna prodotta da un modulo diverso:

| Riga | Elemento | Chi la riempie | Da cosa dipende |
|---|---|---|---|
| 0 | `#command-choose` | `Chooser` ([js/chooser.js](../js/chooser.js)) | lo strumento Modello o Computed attivo |
| 1 — **sopra** | `.cb-commands` | `CommandBar.render` dal registro dei comandi ([js/commands.js](../js/commands.js)) | il **tipo della selezione** (`Inspector.context(sel).layout`: `shape`, `line`, `diagram`, `pnode`, `pline`…) |
| 2 — **sotto** | `#layout-bar` | `ModernUI.layoutBar` ([js/modern.js](../js/modern.js)) | il **tipo di layout** dell'oggetto complesso su cui si lavora (`hierarchical`, `radial`, `orthogonal`, `swimlane`) |
| 3 | `.cb-hints` | `CommandBar.render` | il trascinamento in corso (tasti ⇧ ⌥ ⌘) |

Quindi la divisione fra la riga di sopra e quella di sotto non segue il significato dei pulsanti per chi li usa, ma **il modulo che li produce**: sopra quello che dipende dalla selezione, sotto quello che dipende dal layout.

### 1.1 Riga di sopra: i comandi della selezione

1. Ogni tipo di selezione dichiara due elenchi con `Kinds.bar(tipo, { shown, more })`: quelli da mostrare e quelli da mettere in «Altro». Le dichiarazioni sono sparse per dominio: forme, testi, linee, selezione multipla e gruppi in `commandbar.js`; oggetto complesso in `app/diagrams.js`; parti di uno Script (`pnode`, `pline`, `phub`) in `app/script.js`; poi Computed, multipart e UML.
2. `place()` tiene solo i comandi registrati che si applicano alla selezione (`Commands.applies`). Li ordina per `order` e li divide in **pulsanti** e **«Altro»** secondo `important`. Un comando che non dichiara `important` resta dove l'ha messo il suo tipo.
3. In coda ad «Altro» si aggiungono sempre gli stessi comandi (`TAIL`): livelli, Duplica, Copia/Incolla stile, Blocca/Sblocca ed Elimina, salvo `tail: false`.
4. Se si è dentro un oggetto complesso («Modifica parti»), si aggiunge in testa **Esci (Esc)** (`diagram.exitParts`).

### 1.2 Riga di sotto: le operazioni del layout

`layoutBar()` compone l'HTML secondo `L.type`. Sono **operazioni generiche del layout**, uguali per ogni oggetto complesso con quel layout:

- gerarchico e radiale: + Nodo, + Figlio, + Fratello, Comprimi (il radiale anche Fuoco e Asse del ramo);
- ortogonale: Compatta, + Nodo (+ Classe nel diagramma delle classi);
- corsie: + Corsia, + Pool, − Pool, Stacca corsia, + Attività / + Attivazione.

I parametri (direzione, spazi, cursori…) dalla fase U3 sono nell'inspector. Nella barra restano solo le operazioni.

## 2. Da dove vengono «+ Task», «+ Sottogoal»…

Sì, è una funzione automatica del sistema: **il profilo non dichiara pulsanti**. `App.scriptGrowOptions(nodo)` ([js/app/script.js](../js/app/script.js)) legge le **relazioni** (`edges`) del profilo:

- per ogni relazione che può **partire** dal tipo del nodo, ogni tipo concreto che può stare all'altro capo diventa «+ Tipo», e il nuovo nodo va sotto;
- per ogni relazione che può **arrivare** al tipo del nodo, ogni tipo concreto che può esserne l'origine diventa «+ Tipo», e il nuovo nodo va sopra;
- se il tipo è lo stesso e la relazione parte dal nodo, l'etichetta è «+ Sotto‹tipo›» (es. «+ Sottogoal»);
- al massimo sei pulsanti (`script.grow.0…5`), con `important: true` e `order` 30.

Sono comandi del registro legati al **tipo della selezione** (`pnode`), per questo stanno nella riga di sopra.

### 2.1 Esempio reale: goal model (layout ortogonale)

| Selezione | Riga di sopra | Riga di sotto |
|---|---|---|
| lo Script intero | Modifica parti, Primo piano, Sfondo, Modifica profilo…, Stile del tema, Converti in disegno, Elimina | Compatta, + Nodo |
| un Goal (dentro «Modifica parti») | **Esci (Esc)**, + Sottogoal, + Task, + Softgoal, + Risorsa, Primo piano, Sfondo, Elimina | Compatta, + Nodo |
| un Task | Esci (Esc), + Goal, + Softgoal, + Risorsa, Primo piano, Sfondo, Elimina | Compatta, + Nodo |
| una relazione | Esci (Esc), Inverti verso, Primo piano, Sfondo, Elimina | Compatta, + Nodo |

Il caso che crea confusione: sotto c'è un **«+ Nodo»** generico (in un gerarchico anche + Figlio e + Fratello), sopra ci sono **«+ Task / + Sottogoal»**, cioè gli stessi gesti già con il tipo giusto. Dentro uno Script i pulsanti generici scelgono il tipo da soli (`scriptTypeNew`: il tipo del nodo selezionato, oppure quello che il profilo indica come figlio, altrimenti il primo tipo concreto).

## 3. «Esci (Esc)»: a cosa serve

Esce dalla modalità **«Modifica parti»** (`App.exitFocus`), in cui si selezionano i singoli nodi dentro l'oggetto complesso, e riseleziona l'oggetto intero. Fa la stessa cosa del tasto **Esc** e di un clic fuori dall'oggetto. Esiste solo per renderlo visibile: in un layout non aggiunge niente, e occupa il primo posto della riga proprio dove servono i pulsanti del dominio.

## 4. Riorganizzazione: scelte A e C (2026-12-15)

**Decisione:** A e C, fatte. Sotto la descrizione delle tre proposte com'erano; in fondo, cosa è stato fatto davvero.

**A — «Aggiungi» tutto in una riga (consigliata).** Quando l'oggetto complesso è uno Script, la riga del layout mostra i «+ Tipo» del profilo **al posto** di + Nodo, + Figlio e + Fratello generici. La riga di sopra tiene solo i comandi sulla selezione: livelli, stile, Elimina, Inverti verso. Per farlo, `layoutBar()` chiede le opzioni a `scriptGrowOptions` e le disegna come operazioni del layout, e i `script.grow.k` escono da `Kinds.bar('pnode')`. Il registro resta l'unica fonte: menu e pannello Comandi non cambiano. Con lo Script intero selezionato (nessun nodo), la riga del layout offre «+ ‹primo tipo concreto›» al posto di «+ Nodo».

**B — Una riga per soggetto, senza toccare i contenuti.** Sopra «questa parte», sotto «questo diagramma», con un'etichetta a sinistra di ogni riga che lo dice. È più semplice, ma i due tipi di «+» restano separati.

**C — Togliere «Esci (Esc)».** Si tiene il suggerimento «Esc esce» nella riga dei tasti (riga 3), mostrato finché si è in «Modifica parti». È indipendente da A e B.

### 4.1 Fatto

- **C:** il pulsante non c'è più (né in testa ai comandi né nelle barre `pnode`, `pline`, `phub`, `diagram`); la riga dei tasti mostra «Esc torna all'oggetto intero» finché si è dentro l'oggetto. Il comando `diagram.exitParts` resta nei menu e nel pannello Comandi.
- **A:** in uno Script `ModernUI.scriptGrowRow` toglie + Nodo, + Figlio, + Fratello dalla riga del layout e mette in testa a quella riga i comandi del registro che si applicano:
  - con un nodo scelto, `script.grow.k` («+ Sottogoal», «+ Task»…), come prima ma non più nella riga di sopra;
  - con lo Script intero o nessun nodo, i nuovi `script.add.k`: un «+ Tipo» per ciascun tipo concreto del profilo (al massimo sei); il nodo nasce a destra del diagramma, senza collegamenti, un passo di ⌘Z.
  Le altre operazioni del layout (Compatta, Collassa, parametri) restano dove sono. I diagrammi che non sono Script non cambiano.
- **Un pulsante per tipo:** `scriptGrowOptions` dava un «+ Tipo» per relazione e per verso, così la Coda dell'architettura a servizi aveva due «+ Servizio» (`calls` entrante, `consumes` uscente). Ora c'è un pulsante per tipo, nell'ordine delle relazioni del profilo; se il tipo è all'altro capo nei due versi vince il verso uscente, così il nuovo nodo va sotto.

## 5. Già fatto in questo giro: niente cambio di profilo dopo l'inserimento

Uno Script già nel disegno **tiene il suo profilo**:

- tolto il menu «Profilo» (altro profilo della libreria) nell'inspector dello Script;
- tolto il comando «Importa…» sullo Script, che sostituiva il profilo con un file `.ocprofile`. «Importa…» resta nella barra dello strumento Modello e mette il profilo solo nella libreria.

Restano:

- **Aggiorna**: una versione più nuova **dello stesso** profilo (stesso `id`);
- **Modifica profilo…**: chi vuole cambia il testo, a suo rischio.

## 6. Barra a tessere (2026-12-15)

- **Tessere.** Ogni comando è una tessera di 64 px: icona di 22 px sopra, nome corto sotto (al massimo due righe), nome intero nel suggerimento. Le icone mancanti sono in `js/icons.js`; la tabella `ICON` di `js/commandbar.js` le assegna ai comandi che non ne dichiarano una. I nomi corti sono le chiavi `cb.short.<id>` delle lingue; senza, il nome del comando senza il «+» davanti.
- **Larghezza fissa** (640 px, meno se la finestra è stretta). Entrano tante tessere quante ne tiene la riga: prima le importanti, poi le altre, ognuna al suo posto nell'ordine dei comandi. Così «Altro» compare solo quando i comandi non stanno in una riga (una forma, più forme), e contiene meno comandi di prima.
- **«Altro»** è l'ultima tessera e apre una **seconda fila** di tessere nello stesso stile, al posto del menu a tendina. Resta aperta finché la selezione ha gli stessi comandi; una selezione diversa la chiude.
- **Riga del layout.** I «+ Tipo» degli Script e le operazioni (Compatta, Collassa, Corsia, Pool, Stacca…) sono tessere come i comandi; i parametri (cursori, segmenti) restano controlli compatti, e la riga va a capo se serve.
- **Esc** non compare più neppure come suggerimento dentro «Modifica parti».

## 7. Elementi liberi ed elementi vincolati (da fare, 2026-12-16)

Le forme, le linee e i testi di un diagramma con layout (statechart, sequenza, UML, Gantt, profili) non sono liberi:
il layout ne decide la posizione, il percorso, le punte e spesso il testo (una transizione mostra «evento [guardia] /
azione» dai suoi campi). Oggi i comandi e le sezioni che non valgono sono tolti a mano, tipo per tipo: una relazione
di uno Script con un modello d'etichetta non ha «Aggiungi etichetta», né la sezione Etichetta, né le Punte; le linee
UML, di sequenza e del Gantt non hanno le Punte.

Da sistematizzare: due famiglie di elementi, **liberi** (Forma, Linea, Testo) e **vincolati** (Forma, Linea, Testo
vincolati), con un unico registro di ciò che il layout controlla (posizione, misura, percorso, punte, testo, stile) da
cui l'inspector e la barra dei Comandi ricavano da soli cosa mostrare.
