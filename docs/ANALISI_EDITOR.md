# F5: da una sola `App` a un Editor per documento

> **Decisione (2026-12-26):** F5 è rimandata; si prosegue con F6 insieme al prototipo di SegmentoMap.

Spiegazione e valutazione della fase F5 del [piano](ANALISI_DUE_PRODOTTI.md) (§8). È una proposta: il codice non è cambiato. Misure del 2026-12-26 sul ramo `ottimizzazione`, dopo F4. I diagrammi sono fatti in Segmento; accanto a ogni SVG c'è il suo `.oc`.

## 1. Com'è oggi

`App` è un oggetto globale, unico, con 316 metodi e circa 45 campi. Tiene insieme cose di natura diversa:

| Che cosa | Campi | Quanti dovrebbero essercene |
|---|---|---|
| Lavoro su un documento | `doc`, `selection`, `focusGroup`, livello attivo, storia, `dirty`, file | uno per documento |
| Vista | `zoom`, righelli, disegno sullo schermo | uno per finestra o riquadro |
| Applicazione | appunti, preferenze | uno solo |

![Oggi](ottimizzazione/F5-oggi-classi.svg)

Poiché di `App` ce n'è una sola, chi ha bisogno di un secondo documento deve **prestarla**:

- **Le schede** copiano 17 campi e la storia quando si esce da una scheda, e li rimettono quando si rientra (`js/documents.js`).
- **Le anteprime** dello strumento Modello e l'importazione Mermaid mettono da parte il documento vero, lavorano su uno finto e rimettono tutto (`inScratch`).

Ogni campo dimenticato è un difetto. È già successo due volte:

1. **Annulla faceva sparire il disegno** dopo un'anteprima, a storia piena (corretto in F0).
2. **Il gruppo in modifica si perde cambiando scheda:** `focusGroup` non è fra i 17 campi. Tornando alla scheda si è fuori dal gruppo. Corretto nella 2.0.1 aggiungendo il campo che mancava.

## 2. Che trasformazione è

Si passa **da un Singleton a istanze**. Lo stato di lavoro esce da `App` ed entra in un oggetto `Editor`, creato una volta per ogni documento aperto. `App` resta, ma diventa un rimando (Facade) all'editor attivo.

![Domani](ottimizzazione/F5-domani-classi.svg)

```js
// oggi: App.selection è l'unica selezione che esiste
// domani: App.selection porta a quella dell'editor attivo
Object.defineProperty(App, 'selection', { get: () => active.selection, set: v => { active.selection = v; } });

const scratch = createEditor({ document: Model.newDocument() }); // senza vista
scratch.createDiagram('class', { x: 40, y: 40 });
```

- **Non è una riscrittura.** I metodi restano quasi uguali: usano già `this`, che diventa l'editor invece di `App`.
- **Non cambia il formato `.oc`** né ciò che si vede.

### L'esempio dell'anteprima

Oggi, sei passaggi, di cui quattro servono solo a proteggere il documento vero:

![Anteprima oggi](ottimizzazione/F5-sequenza-anteprima-oggi.svg)

Domani, tre passaggi, e l'editor dell'utente non partecipa:

![Anteprima domani](ottimizzazione/F5-sequenza-anteprima-domani.svg)

## 3. Che cosa implica

`App` è usata in 59 file su 86, circa 1 900 volte, e in 92 file di test su 95, circa 2 900 volte. Grazie al rimando non si cambiano tutti insieme:

| Passo | Contenuto | Rischio | Al termine |
|---|---|---|---|
| **F5a** | stato e storia in un `Editor`; `App` rimanda a quello attivo | medio | tutto funziona come prima, con un solo editor |
| **F5b** | ogni scheda ha il suo editor | medio | cambiare scheda è cambiare rimando: spariscono le copie |
| **F5c** | le anteprime usano un editor senza vista | medio | `inScratch` non esiste più |
| **F5d** | i moduli ricevono l'editor invece di leggere `App` | basso per file, lungo in totale | si fa un file alla volta, anche dentro altri lavori |

Ci si può fermare dopo ognuno.

## 4. I rischi

1. **Modificare il documento sbagliato.** È il più serio. Un'operazione che aspetta (salvataggio, immagine, script) e poi legge `App` trova l'editor attivo in quel momento, forse un altro. Il rischio esiste già oggi con le schede. *Difesa:* le operazioni che aspettano prendono l'editor all'inizio; test che cambiano scheda a metà.
2. **Stato nascosto fuori da `App`.** `History`, `Layout.inDiagram`, lo stato degli strumenti, l'editor di testo e alcune memorie temporanee sono unici. Se uno sfugge, due editor si influenzano. *Difesa:* elencarli prima di F5a; un test che lavora su due editor alternandoli.
3. **Difetti sottili in funzioni che oggi vanno.** *Difesa:* suite completa e confronto prima/dopo, come in F1–F4.
4. **Fermarsi a metà.** Il rimando può restare per sempre e il codice avere due modi di fare la stessa cosa. *Difesa:* un conteggio che può solo scendere, come per `checkpoint()`.
5. **Velocità.** Ogni lettura fa un salto in più. L'effetto previsto è trascurabile, ma va misurato.
6. **Tempo tolto alle novità.** Chi usa Segmento non vede quasi nulla.

## 5. I vantaggi

**Subito, per Segmento**

- Finisce una famiglia di difetti: nessuno stato da copiare e rimettere.
- Le anteprime non possono più toccare il documento vero.

**Diventano possibili, ma vanno costruiti a parte**

- due documenti affiancati, o lo stesso in due riquadri con zoom diversi (richiede anche F6);
- prove del motore senza interfaccia, più veloci di quelle nel browser;
- lavori su un documento mentre se ne modifica un altro, per esempio un'esportazione.

**Per SegmentoMap**

- la vista del master e quella dei giocatori sulla stessa mappa (richiede anche F6);
- l'anteprima di un dungeon generato, prima di accettarlo.

## 6. Serve davvero per SegmentoMap?

**Meno di quanto il piano lasciasse intendere.** SegmentoMap è un'applicazione separata: ha la sua pagina e quindi la sua `App`. Può nascere anche con un'`App` unica. Ciò che le serve per avere un'interfaccia propria è **F6**, che stacca il motore dalla finestra di Segmento.

F5 aiuta F6, perché separa lo stato di lavoro dalla vista, ma per questo bastano F5a–F5c.

## 7. Raccomandazione

1. **Consolidare prima:** provare F1–F4 nell'app installata e pubblicarle.
2. **Fare F5a–F5c**, che danno quasi tutto il vantaggio con il rischio più contenuto.
3. **Non fare F5d come fase:** convertire un file quando lo si tocca per altri motivi.
4. **Se SegmentoMap non parte presto,** F5 può aspettare: i difetti noti si correggono anche da soli.
