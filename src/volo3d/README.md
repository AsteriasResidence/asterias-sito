# Come è fatto il volo 3D

Qui ci sono i programmi che costruiscono i file di `img/3d/` e il motore `js/pizzo3d.js`. Servono solo a chi vuole rifare o migliorare
la ricostruzione: il sito funziona senza. Le fotografie in piena risoluzione, i dati scaricati e i file intermedi non sono in questo archivio.

## Come si comporta

Sette scene, sempre intere e nitide: tre sulla veduta aerea in rilievo (giorno, tramonto, ora blu) e quattro fotografie (castello, Marina,
Residence, Palazzo). Lo scorrimento muove la camera dentro la scena; il passaggio alla scena dopo parte da solo e finisce da solo in un secondo,
quindi ovunque ci si fermi si vede una foto intera. Regole da non rompere:

- le fotografie si disegnano piatte, senza filtri e alla piena definizione dello schermo (tre pixel per punto sui telefoni recenti);
- la camera della veduta aerea resta vicina al punto di scatto e il bordo alto della foto resta fuori dal quadro: si vede solo ciò che la foto ha visto;
- i volumi ricostruiti stanno sempre dietro la fotografia; le fessure dovute alla prospettiva si chiudono con i colori della foto stessa.

## Da dove vengono i dati

| Cosa | Fonte | Uso |
| --- | --- | --- |
| Rilievo laser (LiDAR) e ortofoto 2012 | Ministero dell'Ambiente, Geoportale Nazionale | altezze di terreno ed edifici, colori fuori dalle foto |
| Piante degli edifici, strade | © OpenStreetMap contributors, ODbL | muri dei dintorni |
| Copernicus DEM GLO-30 | © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved | colline all'orizzonte |
| "Pizzo - Marina" | Benjamin Smith, Wikimedia Commons, CC BY-SA 4.0 | tappa del castello |
| "Pizzo - Vista dalla Piazza della Repubblica" | Benjamin Smith, Wikimedia Commons, CC BY-SA 4.0 | la Marina vista dall'alto |
| "Pizzo - Vista della città vecchia" | Benjamin Smith, Wikimedia Commons, CC BY-SA 4.0 | roccia dei versanti |
| Veduta aerea, drone sul Residence, facciata del Palazzo | fotografie fornite dalle due strutture | tutto il resto |

**Licenze dei file derivati.** `marina*.webp`, `belvedere*.webp`, `roccia.webp` e `tappa-borgo*.webp` in `img/3d/` derivano dalle foto di
Benjamin Smith (ridotte e ritagliate) e hanno la stessa licenza, CC BY-SA 4.0. Le piante degli edifici dentro `terra*.bin` derivano da
OpenStreetMap e sono disponibili con licenza ODbL. Nei file non c'è alcuna immagine di Google Maps o Google Earth.

## Che cosa è vero e che cosa è ricostruito

- Veri: le fotografie, posizione e altezza di terreno ed edifici (laser), il punto da cui fu scattata la veduta aerea (`camere.json`).
- Stimato: la profondità di ogni punto della veduta aerea, calcolata da un modello e corretta sul rilievo laser.
- Ingrandite: la veduta aerea (1334 × 784 pixel), il drone sul Residence (800 × 1311) e la facciata del Palazzo (1320 × 990).
  Colori e forme sono quelli dello scatto; il dettaglio più fine è ricostruito. **Con i file originali sarebbero più nitide e tutte vere:**
  basta sostituirli e rifare i passaggi 3, 4 e 5.
- Ricostruiti: ciò che la veduta aerea non mostra (dietro le case, oltre i bordi), il mare in movimento, le barche, le luci della sera.

## Ordine dei passaggi

I percorsi delle cartelle sono quelli della macchina su cui è stato fatto il lavoro e vanno adattati; i file `.c` si compilano con
`gcc -O3 -march=native -ffast-math -fopenmp -shared -fPIC` (`luce.c` è un programma a sé).

1. `scarica_lidar.py`, `quote.py`, `lontano.py`: rilievo laser e orizzonte.
2. `allinea.py`, `loftr.py`: posizione della veduta aerea rispetto al rilievo (risultato in `camere.json`).
3. `ingrandisci.py` (Real-ESRGAN x4plus, BSD-3) e `sr_tutte.py` (4xRealWebPhoto_v4_dat2 di Philip Hofmann, CC BY 4.0, con la libreria
   spandrel): ingrandimento ×4. `pda.py`, `fine.py`: profondità (Prompt Depth Anything, Apache-2.0).
4. `raddrizza.py` → `aerea_nitida.py` → `mappe_r.py aerea4.png` → `esporta_r.py foto luci mare` → `dintorni.py` → `esporta_terra.py` → `tessiture.py` → `fai_aerea.py`.
5. `foto_tappe.py`: le quattro fotografie, intere per il computer e in verticale per i telefoni.
6. `motore/assembla.py` unisce i pezzi del motore in `pizzo3d.js`.
