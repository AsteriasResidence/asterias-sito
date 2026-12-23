# Asterias Residence & Asterias Palace Suites – sito

Anteprima del nuovo sito di appartamentipizzocalabro.it, pubblicata con GitHub Pages.

- **Link di anteprima:** https://asteriasresidence.github.io/asterias-sito/
- Il sito **non è indicizzato**: ogni pagina ha `noindex, nofollow` e `robots.txt` blocca i motori di ricerca. Lo vede solo chi ha il link o il QR code.

## Come è fatto

Le pagine `.html` nella cartella principale **non si modificano a mano**: le scrive il programma `src/build.py` partendo dai file in `src/`.

```
src/
  data/site.json      nome, telefoni, email, indirizzi, link (prenotazione, social), testo della fascia finale
  data/pages.json     elenco delle pagine: titolo e descrizione per Google, foto di testata, percorso
  data/rooms.json     le 4 sistemazioni del Residence (testi, servizi, foto)
  data/home.json      testi della home, camere delle Palace Suites, offerte, domande frequenti, vantaggi
  data/images.json    le foto e il loro testo alternativo (alt) per chi usa un lettore di schermo
  img/                foto originali (da qui si generano le versioni leggere)
  templates/          struttura delle pagine (base, intestazione, piè di pagina, modulo di prenotazione…)
  lingue/             traduzioni: en.json, de.json, fr.json ("testo italiano": "traduzione")
  build.py            costruisce il sito in tutte le lingue
  lingue.py           il motore delle traduzioni, usato da build.py
en/, de/, fr/         le pagine nelle altre lingue (generate: non si modificano a mano)
prenota-spa/, prenota-barca/  app di prenotazione della spa e del tour in barca (vedi sotto)
css/site.css          stile comune a tutte le pagine (colori e misure in cima, nelle variabili)
css/home.css, css/volo.css    stile della sola home (volo.css: il volo del drone in apertura)
js/site.js            menu del telefono, modulo di prenotazione, carosello, mappa, moduli di contatto
js/volo.js            il volo su Pizzo Marina: foto e video veri del drone, mossi dallo scorrimento della pagina (vedi sotto)
js/cookie.js          banner e preferenze cookie
img/volo/             fotografie e video del volo, più le immagini fisse di riserva
src/volo/             programmi con cui sono stati preparati i file del volo
img/                  foto in formato WebP in più larghezze (generate), img/og/ anteprime per social e WhatsApp
fonts/                caratteri Cormorant Garamond e Jost (nessun collegamento a Google Fonts)
```

### Modificare un testo e ripubblicare

1. Cambiare il testo nel file giusto di `src/data/` (o in `src/templates/pages/` per i testi delle singole pagine).
2. Dalla cartella del sito: `python3 src/build.py --check` (serve Python 3 con `pip install jinja2 pillow`).
   Il programma rigenera le pagine, crea le versioni WebP delle foto nuove, aggiorna `sitemap.xml` e `robots.txt`
   e controlla che non ci siano link o immagini mancanti.
3. Caricare le modifiche su GitHub: il sito si aggiorna da solo in un paio di minuti.

Per aggiungere una foto: metterla in `src/img/`, aggiungerla in `src/data/images.json` con il suo testo alternativo e usarla con il suo nome.

- `fuoco` (in `images.json`, da 0 a 1): dove si trova il soggetto da sinistra a destra. Serve quando il riquadro è più stretto della foto,
  per esempio nelle testate sul telefono. Se manca, si tiene il centro.
- `box` (nei modelli delle pagine, dentro `img(...)`): proporzione del riquadro. Il programma sceglie così una versione con abbastanza pixel per
  gli schermi ad alta definizione.
- `src/img/grandi/`: la stessa foto ingrandita, se l'originale è piccolo. Se c'è, il programma parte da lì.
- Le versioni che nessuna pagina usa più vengono tolte da sole da `img/`.

### Lingue

I testi si scrivono **solo in italiano**. Le versioni in inglese, tedesco e francese nascono dai dizionari di `src/lingue/`:
a sinistra il testo italiano, a destra la traduzione.

- Se cambia un testo italiano, va aggiornata la riga corrispondente nei tre dizionari. Finché manca, su quella pagina resta l'italiano
  e `python3 src/build.py --check` scrive quali testi mancano.
- Se cambia **solo un numero** (un prezzo, un anno, il numero di camere) non serve toccare nulla: la traduzione si adegua da sola.
- `<em>…</em>` è il corsivo; `<1>…</1>` è un link o un elemento dentro la frase: si può spostare, non togliere.
- Anche i testi dei moduli, del banner cookie e i messaggi pronti per WhatsApp sono nella lingua dell'ospite.
- In `src/data/site.json`, voce `lingue`, `prenotazione` è la lingua con cui si apre il motore 5stelle*
  (per il tedesco è impostato l'inglese: se 5stelle* ha il tedesco, mettere `de`).
- Le app di prenotazione di spa e barca sono solo in italiano: nelle altre lingue il pulsante apre WhatsApp.
  Quando un'app sarà tradotta basta aggiungere alla sua voce in `prenotazioni_online`: `"lingue": ["it", "en"]`.

### Vecchi indirizzi

`404.html` riconosce gli indirizzi del sito precedente (ad esempio `/contatti-2` o `/en/residence-asterias/`) e porta il visitatore
alla pagina nuova giusta, nella sua lingua. L'elenco delle parole riconosciute è in `src/templates/pages/404.html`.

### Informazioni ancora da completare

I dati che mancano (prezzi di partenza, CIN delle Palace Suites, indirizzo del palazzo, offerte…) **non compaiono sul sito**:
la parte resta nascosta finché non c'è il dato. L'elenco aggiornato è in `src/da-completare.md`, riscritto a ogni costruzione,
e indica il file e la voce da compilare. Appena il dato c'è, la parte torna visibile da sola.

- **Prezzi:** voce `price_from` di ogni sistemazione (`src/data/rooms.json` per il Residence, `src/data/home.json` → `palace_rooms`
  per le Palace Suites). Finché è vuota si legge "Prezzo in base alle date". I prezzi li inserisce solo chi gestisce le tariffe.
- Per rivedere sul sito tutti i segnaposto fra parentesi quadre: `mostra_testi_mancanti: true` in `src/data/site.json`.
- **Punteggi degli ospiti:** `src/data/home.json` → `reviews` → `punteggi` (voto, fonte, numero di recensioni) e `aggiornato` (il mese in cui sono stati letti).

## Il volo su Pizzo Marina

La home si apre con un volo fatto **solo di riprese vere**, in cinque scene: la fotografia aerea dal mare → il Residence dall'alto → **il video del drone**
(dall'insegna, sopra il tetto, verso il mare, fino al borgo con il castello) → Palazzo Vacatello → di nuovo la Marina. Niente è ricostruito in 3D.

Lo scorrimento della pagina muove la camera: nel video manda avanti e indietro la ripresa, nelle fotografie la avvicina. Il passaggio da una scena
all'altra parte e finisce da solo in un secondo: ovunque ci si fermi si vede un'immagine intera e nitida. `js/volo.js` disegna tutto dal vivo con
WebGL2 e WebCodecs, senza librerie esterne.

- **Testi:** `src/templates/partials/volo.html`. `data-tappa` dice a quale scena appartiene un testo; la scena resta finché il suo testo è sullo schermo.
- **Inquadrature:** in `js/volo.js`, oggetto `quadro` (fotografie) e `src/volo/ritaglio.py` (ritaglio verticale del video per i telefoni).
- **File:** `img/volo/volo-v.bin` (telefono, 14 MB) e `volo-h.bin` (computer, 28 MB) sono in HEVC; `volo-v264.bin` e `volo-h264.bin` sono la riserva in H.264
  per i browser che non leggono l'HEVC. Si scarica un solo file, mentre il visitatore guarda le prime scene; se tarda, al suo posto c'è l'ultima inquadratura del video.
- **Se il dispositivo non regge il volo**, se il visitatore ha chiesto meno animazioni o attivato il risparmio dati, restano le fotografie una sotto l'altra
  (`img/volo/apertura`, `tappa-…`).
- Le testate di Residence e Palace Suites usano le stesse fotografie. La mappa della home è la fotografia aerea; i luoghi si spostano in `src/data/home.json` → `pins`
  (percentuali della foto: `x`, `y` per il computer, `xm`, `ym` per il telefono).
- **Per usare altre riprese** vedi `src/volo/README.md`. Prove: aggiungere `?volo=1` all'indirizzo.

## Moduli (contatti e newsletter)

Il sito non ha un server: quando un visitatore compila il modulo di **Contatti** o della **Newsletter**, il sito
controlla i campi e prepara il messaggio, che il visitatore invia con un clic **su WhatsApp o per email**.
Per una newsletter vera (iscrizioni automatiche e codice sconto) andrà collegato un servizio come Brevo o Mailchimp.

## Prenotazioni online di spa e tour in barca

Le due app di prenotazione sono dentro il sito, ognuna nella sua cartella e indipendente dall'altra:
`prenota-spa/` (percorso spa dell'Asterias Residence) e `prenota-barca/` (tour in barca).
Ogni app ha la parte per i clienti e l'area gestore protetta da PIN (indirizzo dell'app + `#gestore`).

In `src/data/site.json`, sezione `prenotazioni_online`, ogni app ha uno **stato**:

| stato | cosa succede sul sito |
|---|---|
| `nascosta` | nessun pulsante "Prenota online": spa ed escursione si prenotano su WhatsApp |
| `prova` | pulsanti visibili con la scritta *in prova*; l'app funziona ma le richieste restano sul telefono di chi prova |
| `attiva` | pulsanti normali; le richieste arrivano nel Foglio Google del gestore (e per email) |

**Per attivare un'app** (una alla volta, circa 5 minuti ciascuna):
1. Seguire le istruzioni in cima a `prenota-spa/backend.txt` (o `prenota-barca/backend.txt`): Foglio Google → Apps Script → incollare il codice → `setup` → Esegui il deployment come App web, accesso "Chiunque".
2. Copiare l'indirizzo che finisce con `/exec` in `api_url` e mettere `"stato": "attiva"`.
3. `python3 src/build.py --check` e caricare su GitHub: il programma scrive l'indirizzo dentro l'app, aggiorna i pulsanti del sito e l'indirizzo pubblico usato dal QR code dell'area gestore.
4. **Cambiare subito il PIN dell'area gestore** (all'inizio è 1234) dalle Impostazioni dell'app.

I prezzi, gli orari, i tour e gli extra si cambiano dall'area gestore dell'app (non dal sito).

## Virtual tour

In `src/data/site.json`, sezione `virtual_tour`, c'è l'indirizzo Matterport di ogni struttura (per ora anche le Palace Suites usano il tour del Residence).
Il tour compare nelle pagine Residence e Palace Suites e si carica solo quando il visitatore preme "Avvia il tour virtuale 3D";
le pagine delle camere hanno il link "Esplora il virtual tour". Per cambiarlo basta incollare il nuovo indirizzo e rifare la build.

## Cookie

- `js/cookie.js` mostra il banner (Accetta tutti / Rifiuta / Personalizza / X) a ogni nuova visita; `cookie-policy.html` è l'informativa, `privacy.html` la bozza dell'informativa privacy.
- In cima a `js/cookie.js`, `RICORDA_GIORNI = 0` significa "chiedi a ogni visita"; con `180` la scelta viene ricordata per 6 mesi (come indicano le linee guida del Garante: in quel caso aggiornare la tabella in `src/templates/pages/cookie-policy.html`).
- Il sito oggi non usa cookie di statistica o marketing. Per aggiungerli in futuro: `<script type="text/plain" data-cookie-category="statistiche" src="..."></script>` (oppure `marketing`): parte solo con il consenso, e va aggiornata la cookie policy.
- La memoria di sessione del browser conserva solo la scelta sui cookie (`asterias_cookie_consent`) e il fatto che l'animazione di apertura della home è già stata vista (`asterias_intro`).

## Messa online sul dominio definitivo

1. Acquistare il dominio presso un registrar.
2. Nel DNS del dominio: record `CNAME` per `www` → `asteriasresidence.github.io` (e i 4 record `A` di GitHub Pages per il dominio senza www).
3. In GitHub: Settings › Pages › Custom domain → inserire il dominio e attivare "Enforce HTTPS".
4. In `src/data/site.json`: `base_url` con il nuovo indirizzo (es. `https://www.asteriasgroup.it/`) e `"indexable": true`.
   Poi `python3 src/build.py --check`: toglie `noindex` da tutte le pagine, apre `robots.txt` e aggiorna sitemap, link canonici e anteprime social.
5. Registrare il sito in Google Search Console e inviare `sitemap.xml`.
6. Prima del lancio: confermare i dati elencati in `src/da-completare.md`, far verificare privacy e cookie policy a un consulente,
   decidere lo stato delle prenotazioni online di spa e barca (`attiva` oppure `nascosta`, non `prova`).
