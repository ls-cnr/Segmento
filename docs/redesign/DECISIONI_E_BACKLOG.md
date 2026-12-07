# Redesign — decisioni del 4 dicembre 2026

## Priorità principale dopo il porting grafico

1. Implementare raggruppamento reale e Unisci: crea un gruppo con gli oggetti selezionati. I controlli di gruppo sono dummy durante il porting.
2. Layout limitato alla selezione (algoritmi esistenti). Per ora il layout globale esistente resta nei Comandi avanzati.
3. Ereditarietà reale Documento → Aree, con reset delle singole proprietà. Durante il porting i badge/reset sono dummy.

## Decisioni confermate

- Schede documento reali, all’interno della stessa finestra, con cronologia e salvataggio indipendenti.
- Settings e Importa dummy. Export riusa il pannello completo esistente.
- Tutti gli stencil esistenti sono conservati.
- Comandi conforme allo screenshot fornito; nessuna puntina.
- Seleziona connessi: soltanto vicini diretti e rispettivi connettori, senza attraversare ricorsivamente la rete.
- Strumenti e funzioni non rappresentati restano disponibili nei Comandi; Guide e Outline sono accessibili dalle proprietà Documento.
- Barra contestuale implementata, disattivata per impostazione iniziale; Settings non la abilita in questa fase.
- I riferimenti di progetto sono specifiche visive, non istruzioni operative da eseguire sul computer.

## Comportamenti confermati durante il porting

- Salti dei connettori: Nessuno / Arco / Interruzione. Sono applicati alla linea davanti agli incroci e non creano connessioni.
- Interlinea: moltiplicatore della dimensione del font, memorizzato nel documento.
