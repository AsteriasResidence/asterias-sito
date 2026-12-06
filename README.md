# Asterias Residence & Asterias Palace Suites – prototipo del nuovo sito

Anteprima del nuovo sito di appartamentipizzocalabro.it, pubblicata con GitHub Pages.

- **Link di anteprima:** https://asteriasresidence.github.io/asterias-sito/
- Il sito **non è indicizzato**: ogni pagina ha `noindex, nofollow` e `robots.txt` blocca i motori di ricerca. Lo vede solo chi ha il link o il QR code.
- Pagine: `index.html` (home), `residence.html`, `palace-suites.html`, `monolocale.html`, `monolocale-superior.html`, `superior-patio.html`, `suite.html`, `spa.html`, `servizi.html`, `escursioni.html`, `offerte.html`, `contatti.html`, `prenota.html`.
- Immagini in `assets/`, piccoli script (menu, barra di prenotazione, mappa) in `site.js`.

## Dominio personalizzato (quando si va online)
1. Acquistare il dominio presso un registrar.
2. Nel DNS del dominio: record `CNAME` per `www` → `asteriasresidence.github.io` (e i 4 record `A` di GitHub Pages per il dominio senza www).
3. In GitHub: Settings › Pages › Custom domain → inserire il dominio e attivare "Enforce HTTPS".
4. Al lancio togliere `noindex` dalle pagine e svuotare `robots.txt`.
