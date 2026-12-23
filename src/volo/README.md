# Come sono stati preparati i file del volo

Qui ci sono i programmi che trasformano le riprese del drone nei file di `img/volo/`. Servono solo per cambiare o aggiungere riprese:
il sito funziona senza. Le riprese originali, i pesi dei modelli e i file intermedi non sono in questo archivio.

## Che cosa è vero e che cosa è ingrandito

- **Video del drone** (4K, maggio 2025): fotogrammi veri, solo ridotti e ritagliati. Sul telefono si vede un ritaglio verticale alla piena altezza della ripresa.
- **Fotografia aerea** (drone, novembre 2025): ingrandita due volte. Mare, cielo e tetto del Residence sono quelli dello scatto; su case, rocce e
  vegetazione il dettaglio più fine è ricostruito. Il file ricevuto è largo 2576 pixel: **con lo scatto originale del drone l'ingrandimento non servirebbe.**
- **Residence dall'alto** (800 × 1311) e **facciata del Palazzo** (1320 × 990): originali piccoli, ingranditi quattro volte e poi ridotti. Colori e forme sono quelli dello scatto.

## Passaggi

Da eseguire in questa cartella, con le riprese in `riprese/` (`video-drone.mp4`, `marina-dal-drone.jpg`) e i modelli in `pesi/`.
Servono ffmpeg, `opencv-python`, `numpy`, `scipy`, `pillow`; per l'ingrandimento anche `torch`, `spandrel`, `safetensors`.

1. `moto.py`: misura il movimento della camera fra un fotogramma e il successivo (`H960.npy`). Serve a rendere fluido anche lo scorrimento più lento.
2. `ritaglio.py`: percorso del ritaglio verticale per i telefoni (secondo del video, centro in frazioni della larghezza).
3. `prepara_video.py v`, `v264`, `h`, `h264`: sceglie i fotogrammi, codifica e scrive `volo-*.bin`, da copiare in `img/volo/`.
4. `punti.json`: dove si trovano il castello e il Palazzo nel video, secondo per secondo (`h` ripresa intera, `v` ritaglio verticale): servono ai cartellini.
5. `ingrandisci.py` e `aerea.py`: la fotografia aerea.
6. `fissi.py`: le immagini fisse di riserva e quella della mappa, prese dalle stesse inquadrature.
7. `foto_sito.py`: le altre fotografie del sito ricavate dalle riprese (il mare dal Residence, la spiaggia, il castello).
8. `ingrandisci.py` e `grandi.py`: versioni più grandi delle fotografie del sito nate piccole (camere, piscina, castello), in `src/img/grandi/`. Le fotografie con
   persone riconoscibili non passano dal modello: hanno solo un ingrandimento classico, così i visi restano identici.

## Formato dei file `.bin`

`[lunghezza, 4 byte][JSON][omografie: 8 numeri per fotogramma][fotogrammi compressi, uno dopo l'altro]`. Nel JSON: misure, codec, un fotogramma completo ogni `g`,
il secondo del video di ogni fotogramma (`t`), i byte di ognuno (`s`), lo scarto del ritaglio (`dx`) e i punti dei cartellini.
Niente fotogrammi bidirezionali: così si va avanti e indietro senza attese.

## Crediti

Riprese fornite dalle due strutture. Ingrandimenti con 4xNomosWebPhoto_RealPLKSR e 4xRealWebPhoto_v4_dat2 di Philip Hofmann (CC BY 4.0), con la libreria spandrel (MIT).
