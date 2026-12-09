# Asterias Residence & Asterias Palace Suites – prototipo del nuovo sito

Anteprima del nuovo sito di appartamentipizzocalabro.it, pubblicata con GitHub Pages.

- **Link di anteprima:** https://asteriasresidence.github.io/asterias-sito/
- Il sito **non è indicizzato**: ogni pagina ha `noindex, nofollow` e `robots.txt` blocca i motori di ricerca. Lo vede solo chi ha il link o il QR code.
- Pagine: `index.html` (home), `residence.html`, `palace-suites.html`, `monolocale.html`, `monolocale-superior.html`, `superior-patio.html`, `suite.html`, `spa.html`, `servizi.html`, `escursioni.html`, `offerte.html`, `contatti.html`, `prenota.html`.
- Immagini in `assets/`, piccoli script (menu, barra di prenotazione, mappa) in `site.js`, caratteri tipografici in `fonts/` (nessun collegamento a Google Fonts).

## Cookie
- `cookie.js` mostra il banner (Accetta tutti / Rifiuta / Personalizza / X) a ogni nuova visita; la pagina `cookie-policy.html` è l'informativa.
- In cima a `cookie.js`, `RICORDA_GIORNI = 0` significa "chiedi a ogni visita"; con `180` la scelta viene ricordata per 6 mesi (se si cambia, aggiornare la tabella in `cookie-policy.html`).
- Il sito oggi non usa cookie di statistica o marketing. Per aggiungerli in futuro: `<script type="text/plain" data-cookie-category="statistiche" src="..."></script>` (oppure `marketing`): parte solo con il consenso, e va aggiornata la cookie policy.

## Dominio personalizzato (quando si va online)
1. Acquistare il dominio presso un registrar.
2. Nel DNS del dominio: record `CNAME` per `www` → `asteriasresidence.github.io` (e i 4 record `A` di GitHub Pages per il dominio senza www).
3. In GitHub: Settings › Pages › Custom domain → inserire il dominio e attivare "Enforce HTTPS".
4. Al lancio togliere `noindex` dalle pagine e svuotare `robots.txt`.
