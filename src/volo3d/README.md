# Come è fatto il volo 3D

Qui ci sono i programmi che costruiscono i file di `img/3d/` e il motore `js/pizzo3d.js`. Servono solo a chi vuole rifare o migliorare
la ricostruzione: il sito funziona senza. Le fotografie in piena risoluzione, i dati scaricati e i file intermedi non sono in questo archivio.

## Da dove vengono i dati

| Cosa | Fonte | Uso |
| --- | --- | --- |
| Rilievo laser (LiDAR) e ortofoto 2012 | Ministero dell'Ambiente, Geoportale Nazionale | altezze di terreno ed edifici, colori fuori dalle foto |
| Piante degli edifici, strade | © OpenStreetMap contributors, ODbL | muri dei dintorni |
| Copernicus DEM GLO-30 | © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved | colline all'orizzonte |
| "Pizzo - Vista della città vecchia" | Benjamin Smith, Wikimedia Commons, CC BY-SA 4.0 | tappa del castello, roccia dei versanti |
| Veduta aerea, drone sul Residence, facciata del Palazzo | fotografie fornite dalle due strutture | tutto il resto |

**Licenze dei file derivati.** `castello*.webp`, `castello*.bin`, `castello-cielo.webp`, `castello-maschere.webp`, `roccia.webp` e `tappa-borgo*.webp`
in `img/3d/` derivano dalla foto di Benjamin Smith e hanno la stessa licenza, CC BY-SA 4.0. Le piante degli edifici dentro `terra*.bin`
derivano da OpenStreetMap e sono disponibili con licenza ODbL. Nei file non c'è alcuna immagine di Google Maps o Google Earth.

## Che cosa è vero e che cosa è ricostruito

- Veri: posizione e altezza di terreno ed edifici (laser), le quattro fotografie, la posizione da cui sono state scattate (`camere.json`).
- Stimato: la profondità di ogni punto delle foto, calcolata da un modello e corretta sul rilievo laser.
- Ingrandita: la veduta aerea di partenza è di 1334 × 784 pixel; un ingrandimento fedele la porta a quattro volte tanto.
- Ricostruiti: i muri e le finestre che nessuna foto mostra (tenuti in secondo piano, nella foschia), gli alberi e la roccia fuori dalle foto
  (cuciti da ritagli veri del posto), il mare, le barche, le luci della sera.

Con il file originale della veduta aerea, o con un video dal drone, i passaggi fra una tappa e l'altra diventerebbero molto più nitidi:
basta rifare la catena qui sotto.

## Ordine dei passaggi

I percorsi delle cartelle sono quelli della macchina su cui è stato fatto il lavoro e vanno adattati; i file `.c` si compilano con
`gcc -O3 -march=native -ffast-math -fopenmp -shared -fPIC` (`luce.c` è un programma a sé).

1. `scarica_lidar.py`, `quote.py`, `lontano.py`: rilievo laser e orizzonte.
2. `allinea.py`, `stazione.py`, `loftr.py`: posizione delle foto rispetto al rilievo (risultato in `camere.json`).
3. `ingrandisci.py`: ingrandimento ×4 (Real-ESRGAN x4plus, BSD-3). `pda.py`, `fine.py`, `staz_*.py`: profondità (Prompt Depth Anything, Apache-2.0).
4. `raddrizza.py` → `mappe_r.py aerea4.png` → `esporta_r.py foto luci mare` → `dintorni.py` → `esporta_terra.py` → `tessiture.py`.
5. `esporta_foto.py` → `fai_stazioni.py` → `fai_aerea.py` (per ultimo: contiene le posizioni delle foto).
6. `motore/assembla.py` unisce i pezzi del motore in `pizzo3d.js`.
