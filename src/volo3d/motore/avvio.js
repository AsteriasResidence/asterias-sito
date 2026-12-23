  async function loadStaz(k) {
    const n = { cas: 'castello', res: 'residence', pal: 'palazzo' }[k]; const sfx = small ? '-m' : '';
    const [mm, f, ma, li, ci] = await Promise.all([loadModel(`${n}${sfx}.bin`), image(`${n}${sfx}.webp`, { srgb: true }), packed(`${n}-maschere.webp`), k === 'pal' ? image(`${n}-luci.webp`) : null, k === 'res' ? null : image(`${n}-cielo.webp`, { mip: false })]);
    Object.assign(mm, { tF: f, tM: ma, tL: li, tC: ci }); foto[k] = mm; if (solo) staz[k] = mm;
  }

  /* ---------- Avvio ---------- */
  async function init() {
    const sfx = small ? '-m' : '';
    P = { sky: program(VS_SKY, FS_SKY), staz: program(VS_MESH, FS_STAZ) }; tex.noise = generated(FS_NOISE, 512, true); tex.wave = generated(FS_WAVE, 512, true);
    if (solo) {
      await loadStaz(solo);
      if (gl.getError() || gl.isContextLost()) throw new Error('webgl');
      S.ready = true; frame(0); root.classList.add('is-live'); start(); return;
    }
    Object.assign(P, { land: program(VS_MESH, FS_LAND), terra: program(VS_TERRA, FS_TERRA), sea: program(VS_MESH, FS_SEA), obj: program(VS_OBJ, FS_OBJ), glow: program(VS_GLOW, FS_GLOW), comp: program(VS_FULL, FS_COMP), sfoco: program(VS_FULL, FS_SFOCO), veil: program(VS_FULL, FS_VEIL) });
    const [m, a, b, c, d, e, g] = await Promise.all([loadModel(`pizzo${sfx}.bin`), image(`pizzo-giorno${sfx}.webp`, { srgb: true }), packed('pizzo-maschere.webp'), packed('pizzo-ambiente.webp'), image('pizzo-tramonto.webp'), image(`pizzo-notte${sfx}.webp`), image('pizzo-mare.webp', { srgb: true, mip: false })]);
    town = m; staz = m.staz; Object.assign(tex, { foto: a, mask: b, amb: c, gold: d, night: e, ext: g });
    // profondita' della foto aerea, per togliere i volumi che le starebbero davanti
    m.tZ = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, m.tZ); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, m.gw, m.gh, 0, gl.RED, gl.FLOAT, m.Z); texParams(false, false);
    // il mare: un piano fino all'orizzonte, piu' fitto vicino
    const e_ = [-60000, -1800, 1800, 60000]; const q = []; e_.forEach((y) => e_.forEach((x) => q.push(x, y, 0.02, 0, 0))); const ix = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const p = j * 4 + i; ix.push(p, p + 1, p + 4, p + 4, p + 1, p + 5); }
    m.seaVAO = gl.createVertexArray(); gl.bindVertexArray(m.seaVAO); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(q), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); gl.bindVertexArray(null);
    initLights(m.lamps || []); initLife(); measure();
    if (gl.getError() || gl.isContextLost()) throw new Error('webgl');
    S.ready = true; S.T = S.target = timeline(); S.time = 20; frame(S.T);
    root.classList.add('is-live'); start();
    // il resto arriva dopo, senza rallentare l'apertura: prima i dintorni, poi le foto ravvicinate nell'ordine del volo
    const later = async () => {
      const [tm, tt, tb, tr] = await Promise.all([loadTerra(`terra${sfx}.bin`), image(`terra${sfx}.webp`, { srgb: true }), image('bosco.webp', { srgb: true }), image('roccia.webp', { srgb: true })]); for (const t of [tb, tr]) { gl.bindTexture(gl.TEXTURE_2D, t); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((q) => gl.texParameteri(gl.TEXTURE_2D, q, gl.REPEAT)); } tex.terra = tt; tex.bosco = tb; tex.roccia = tr; terra = tm; tex.det = await image(`terra-dettaglio${sfx}.webp`, { srgb: true });
      for (const k of ['cas', 'res', 'pal']) await loadStaz(k).catch(() => {});
    };
    const go = () => later().catch((err) => { if (debug) console.error(err); });
    if (debug) await go(); else if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 900 }); else setTimeout(go, 400);
  }
