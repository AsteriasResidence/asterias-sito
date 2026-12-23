  /* ---------- Fotografie delle tappe ----------
   * Restano come sono state scattate: niente filtri, niente luci aggiunte. n: file; m: maschera di acqua e foglie, che si muovono appena; v: sui telefoni si carica il ritaglio verticale (inizio e larghezza, in frazioni della foto intera) */
  const FOTO = { cas: { n: 'marina', v: [0.50, 0.48] }, bel: { n: 'belvedere', v: [0.24, 0.48] }, res: { n: 'residence', m: 1 }, pal: { n: 'palazzo', m: 1, v: [0.20, 0.58] } };
  const verticale = small && innerHeight > innerWidth;
  // che parte della fotografia si inquadra (s: 0 arrivo, 1 partenza): centro e mezza altezza, in frazioni della foto intera
  function riquadro(k, s, asp) {
    const R = foto[k].R; const largo = asp > 1; const e = ease(s); const tutta = min(0.5, 0.5 * R / asp); let hh; let x; let y;
    if (k === 'cas') { hh = largo ? tutta * mix(0.985, 0.88, s) : mix(0.485, 0.450, s); x = largo ? mix(0.50, 0.555, s) : mix(0.805, 0.665, e); y = largo ? mix(0.50, 0.46, s) : 0.5; }
    else if (k === 'bel') { hh = largo ? tutta * mix(0.985, 0.90, s) : mix(0.485, 0.450, s); x = largo ? mix(0.50, 0.465, s) : mix(0.41, 0.55, e); y = largo ? mix(0.50, 0.47, s) : 0.5; }
    else if (k === 'res') {
      const lato = largo && !solo;                                     // sul computer la foto, che e' verticale, sta a destra tutta intera: struttura e piscina insieme
      hh = lato ? mix(0.41, 0.315, e) : largo ? 0.47 * R / asp : mix(0.45, 0.36, s); y = lato ? mix(0.43, 0.545, e) : largo ? mix(0.20, 0.545, ease(s * 1.45)) : mix(0.45, 0.53, e); x = lato ? 0.985 - hh * asp / R : largo ? 0.5 : mix(0.42, 0.60, e);
    } else { hh = largo ? tutta * mix(0.97, 0.87, s) : mix(0.475, 0.410, s); y = largo ? mix(0.54, 0.43, e) : mix(0.52, 0.47, e); x = largo ? 0.5 : mix(0.42, 0.56, e); }
    return { x, y, hh };
  }
  function drawFoto(k, s, zoom) {
    const m = foto[k]; const asp = S.W / S.H; const q = riquadro(k, s, asp); const t = S.time; const [r0, rw] = m.rit; const lato = k === 'res' && asp > 1 && !solo;
    let hh = q.hh * exp(zoom + 0.006 * sin(t * 0.21)); if (!lato) hh = min(hh, 0.5 * rw * m.R / asp, 0.5); const hw = hh * asp / m.R; let x = q.x + S.px * 0.010 + 0.003 * sin(t * 0.17); const y = clamp(q.y + S.py * 0.006, hh, 1 - hh);
    if (!lato) x = clamp(x, r0 + hw, r0 + rw - hw); else x = min(x, 1 - hw);
    const u = P.foto.u; gl.useProgram(P.foto.p); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    setTex(u, [['uF', m.tF], ['uMask', m.tM], ['uWave', tex.wave], ['uNoise', tex.noise]]);
    gl.uniform4f(u.uQ, (x - r0) / rw, y, hw / rw, hh); gl.uniform2f(u.uRit, r0, rw); gl.uniform2f(u.uPx, 1 / m.W, 1 / m.H); gl.uniform2f(u.uFx, k === 'res' ? 1 : 0, m.tM ? 2.2 : 0); gl.uniform1f(u.uSfuma, lato ? 0.24 : 0); gl.uniform1f(u.uTime, t);
    gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  async function loadFoto(k) {
    const f = FOTO[k]; const v = f.v && verticale; const [i, ma] = await Promise.all([image(`${f.n}${v ? '-v' : !f.v && leggero ? '-m' : ''}.webp`, { srgb: true, size: true }), f.m ? packed(`${f.n}-maschere.webp`) : null]);
    const rit = v ? f.v : [0, 1]; const [W, H] = i.size; foto[k] = { tF: i.t, W, H, R: W / H / rit[1], rit, tM: ma };
  }

