# Diario di famiglia

App per figli e familiari che assistono i genitori: tutto in un unico posto,
con una scheda separata per ciascun genitore. I genitori non devono usarla.
Un solo codice Expo (React Native + TypeScript) per **web, Android e iPhone**.

## Struttura (allineata alla versione web)

Barra in basso a quattro voci: **Oggi, Famiglia, Chiedi all'AI, Impostazioni**.
Header compatto, niente footer.

- **Oggi**: filtro Tutti/Mamma/Papà esplicito, selettore
  *Richiede attenzione | Cose da fare*, lista unica senza duplicazioni
  (scadenze, visite di oggi/domani, prossima dose farmaci), righe compatte
  con azioni contestuali (Fatta / Prenotata / Ritirato / Rinnovato) e
  **Annulla**, badge solo per scaduti e oggi, scorciatoia Diario,
  un solo **+ Aggiungi**.
- **Famiglia**: unica scheda con familiari in alto e schede dei genitori.
  Per ciascun genitore: **Diario** (ricerca, note firmate), **Visite**
  (prenotate e da prenotare), **Farmaci** (ricerca AIFA, dose, orari, scorta),
  **Piani terapeutici**, **Anamnesi** (allergie in evidenza, riepilogo per il
  medico), **Referti** (ricerca, categoria, "da mostrare al medico").
- **Chiedi all'AI**: generatore guidato di prompt in 3 passi da copiare nella
  propria AI (es. compatibilità di un nuovo farmaco). Dati inclusi solo se
  scelti (opt-in), opzione senza nomi, riepilogo prima di copiare.
  Non è una chat interna e non dà consigli medici.
- **Impostazioni**: Io sono, Promemoria, Privacy e AI, Dati
  (esporta, dati di esempio, **Parti da zero** che elimina davvero tutto),
  Informazioni.

Principi: **tutto può avere una scadenza** (farmaci da comprare, visite da
prenotare, piani da rinnovare) con responsabile, promemoria e nota automatica
nel diario al completamento; form chiusi all'apertura con campi essenziali e
*Altre opzioni*; eliminazione sempre con conferma; avvisi WhatsApp preparati
dall'app ma inviati solo con conferma manuale in WhatsApp.

## Ricerca farmaci AIFA

Indice ridotto ricavato dagli Open Data AIFA (licenza CC BY 4.0), scaricati il
15 dicembre 2026: 34.875 righe da 160.215 confezioni autorizzate, una per
nome/principio attivo/forma/dosaggio, senza distinguere la dimensione della
confezione. Non è l'anagrafica completa ed è dichiarato in app.
L'inserimento manuale è sempre possibile; dose giornaliera e scorta restano
da confermare su scatola o ricetta.

## Dati e privacy

Nessun backend, account o sincronizzazione: i familiari sono responsabili
locali da un unico accesso.

- **Mobile (Android/iPhone)**: dati in SQLite dentro l'app, allegati locali,
  notifiche locali.
- **Web (GitHub Pages)**: dati nel `localStorage` del browser di quel
  dispositivo; niente notifiche né allegati file (solo metadati dei referti).
  Al primo avvio trovi dati di esempio chiaramente inventati: non inserire
  dati sanitari reali nella versione pubblica di prova.

L'app organizza informazioni, non dà consigli medici. Prima di mostrare o
condividere anamnesi, referti o prompt AI, includi solo il necessario.

## Pubblicazione web su GitHub Pages

La cartella `dist/` **non è nel repository**: la genera GitHub Actions a ogni
push su `main` (o a mano da *Actions → Pubblica su GitHub Pages → Run workflow*)
con `npx expo export --platform web`, e la pubblica su GitHub Pages
(`.github/workflows/pages.yml`). Il base path è `/diario-di-famiglia`
(`experiments.baseUrl` in `app.json`), quindi l'indirizzo sarà
`https://mwzero.github.io/diario-di-famiglia/`.

Per attivarla (una volta sola, dal proprietario della repository):

1. Rendere la repository **pubblica**:
   *Settings → General → Danger Zone → Change visibility → Make public*
   (GitHub Pages gratuito richiede repository pubblica).
2. *Settings → Pages → Build and deployment → Source: **GitHub Actions***.
3. Push su `main` oppure avvio manuale del workflow; a fine corsa il sito è
   all'indirizzo sopra.

Nota sulle icone: le 6 icone PNG in `assets/` non sono nella repository
(caricamento solo testo), quindi `app.json` non le referenzia e la build web
non fallisce. Quando le icone saranno caricate in repository, ripristinare
`icon`, `android.adaptiveIcon` e `web.favicon` in `app.json`.

La cartella `web/` nella repository contiene la precedente versione web di
prova esportata come singolo file; la pubblicazione Pages usa invece la
`dist/` generata da Expo.

## Sviluppo

```bash
npm install
npx expo start          # sviluppo (Expo Go / emulatore / web)
npm run typecheck       # controllo tipi
npm run export:web      # genera dist/ per il web
```

Pubblicazione su App Store / Google Play: passaggio separato e successivo
(account sviluppatore, build firmate, revisione degli store).
