# Diario di famiglia

App per Android e iPhone pensata per figli e familiari che assistono i genitori.
I genitori non devono usare l’app: serve a tenere tutto in un unico posto, con una scheda separata per ciascun genitore.

## Cosa include

- **Oggi**: appuntamenti di oggi e domani, scadenze ordinate, attività assegnate a te e ultime note. Filtro Tutti / Mamma / Papà.
- **Diario**: note datate e firmate, separate per genitore o per tutta la famiglia.
- **Agenda**: visite ed esami prenotati, visite da prenotare entro una data, chi accompagna e promemoria. Quando una visita viene prenotata, diventa un appuntamento.
- **Salute**:
  - Farmaci con dose, orari, scorta e avviso quando sta per finire.
  - Piani terapeutici con medico, struttura, farmaci collegati, controlli, scadenza, rinnovo e allegato.
  - Anamnesi con patologie, allergie in evidenza, farmaci attuali collegati automaticamente, interventi, esami rilevanti, ausili, medici e note.
  - Riepilogo per il medico a caratteri grandi, condivisibile o copiabile tramite la condivisione del telefono.
  - Referti con ricerca, categoria, documento o foto allegata e marca “da mostrare al medico”.
- **Cose da fare**: attività assegnate ai familiari, con scadenza e responsabile.
- **Scadenze unificate**: farmaci da comprare, visite da prenotare, piani da rinnovare, ricette, controlli e attività hanno responsabile, anticipo del promemoria e stato. Completarle aggiorna l’elemento collegato e lascia una nota nel diario.
- **Avvisi WhatsApp assistiti**: l’app prepara il messaggio e apre WhatsApp verso il familiare responsabile, oppure la condivisione del telefono se manca il numero. L’invio va sempre confermato manualmente in WhatsApp. L’app registra solo che l’avviso è stato preparato/aperto, non che è stato inviato o consegnato.
- **Famiglia e impostazioni**: nomi dei genitori modificabili, familiari locali con telefono facoltativo e ruolo locale, notifiche, ripristino esempi e partenza da zero.

## Dati e privacy

Per ora non c’è nessun server, account o sincronizzazione: i dati e gli allegati restano **solo sul telefono**, nello spazio privato dell’app.
I familiari sono nomi locali a cui assegnare attività e scadenze; non ricevono automaticamente i dati e non vedono le modifiche fatte su un altro telefono.
La condivisione tra più utenti verrà valutata in seguito.

Prima di mostrare o condividere anamnesi e referti, controlla sempre che servano davvero alla persona che li riceve.
L’app non dà consigli medici.

## Come provarla

Serve un computer con Node.js. Nella cartella del progetto:

```bash
npm install
npx expo start
```

Poi apri il progetto con Expo Go sul telefono, oppure con un emulatore/simulatore Android/iOS se è già configurato sul computer.
Al primo avvio trovi dati di esempio chiaramente marcati. Da **Oggi → Famiglia** puoi rinominare genitori e familiari, ripristinare gli esempi oppure partire da zero.

Verifiche di sviluppo:

```bash
npm run typecheck
npm run export:check
```

## Limiti di questa versione

- Dati solo su un telefono: nessuna sincronizzazione tra familiari.
- Avvisi WhatsApp assistiti, mai automatici: conferma manuale in WhatsApp.
- Notifiche generate localmente dal telefono.
- La pubblicazione su App Store e Google Play richiede account sviluppatore, build firmate e revisione degli store: è un passaggio separato e successivo.
- Prima dell’uso reale vanno provati su telefoni veri: notifiche, apertura WhatsApp, scelta e apertura di documenti/foto.
