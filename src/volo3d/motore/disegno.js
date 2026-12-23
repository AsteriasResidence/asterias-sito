  /* ---------- Disegno di Pizzo ---------- */
  const setTex = (u, list) => list.forEach(([n, t], i) => { const k = i < 7 ? i : i + 1; if (u[n] && t) { bind(k, t); gl.uniform1i(u[n], k); } });
  const foto_ = (u, m, w) => { gl.uniformMatrix3fv(u.uPR, false, m.R3); if (u.uPC) gl.uniform3fv(u.uPC, m.C); gl.uniform4f(u.uPK, m.f, m.cx + 0.5, m.cy + 0.5, w); gl.uniform2f(u.uPx, 1 / m.W, 1 / m.H); };
  const cielo = (cam, L, fade, m, modo, expo, peso = 1) => {      // modo 1: solo il cielo della foto; 2: il cielo della foto sopra quello calcolato
    const u = use(P.sky, cam, L, fade); gl.uniform3fv(u.uR_, cam.r); gl.uniform3fv(u.uD_, cam.u.map((v) => -v)); gl.uniform3fv(u.uF_, cam.F); gl.uniform4fv(u.uFr, cam.fr); gl.uniform1f(u.uCielo, modo); gl.uniform1f(u.uPeso, peso);
    if (modo) { bind(0, m.tC); gl.uniform1i(u.uC, 0); foto_(u, m, expo); }
    gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  function drawTown(cam, L, fade, ospite) {
    const m = town; const rotta = (atan2(cam.F[0], cam.F[1]) * 180 / PI + 360) % 360; const ved = 1 - ease((rotta - 128) / 18) * (1 - ease((rotta - 300) / 20));      // visto da dietro, il modello pulito con la foto proiettata
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
    let u = use(P.land, cam, L, fade);
    setTex(u, [['uF', tex.foto], ['uS', m.tS], ['uMask', tex.mask], ['uAmb', tex.amb], ['uGold', tex.gold], ['uNight', tex.night]]);
    gl.uniform2f(u.uPx, 1 / m.W, 1 / m.H); gl.uniform1f(u.uR, m.sdfPx); gl.uniform1f(u.uVed, terra ? ved : 1); if (ved > 0.001 || !terra) parts(u, m, true);
    if (terra) {
      u = use(P.terra, cam, L, fade); setTex(u, [['uF', tex.terra], ['uZf', m.tZ], ['uMask', tex.mask], ['uDet', tex.det || tex.terra], ['uFo', tex.foto], ['uGold', tex.gold], ['uBo', tex.bosco], ['uRo', tex.roccia]]); foto_(u, m, 0.9); gl.uniform4fv(u.uGr, terra.area); gl.uniform1f(u.uVed, ved); gl.uniform4fv(u.uDb, tex.det ? [-150, 250, 1 / 420, -1 / 420] : [0, 0, 0, 0]); gl.uniform4f(u.uTb, terra.x[0], terra.y[1], 1 / (terra.x[1] - terra.x[0]), -1 / (terra.y[1] - terra.y[0])); gl.uniform3fv(u.uSun, L.sun);
      gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.uniform1i(u.uK, 0); gl.bindVertexArray(terra.suolo.a); gl.drawElements(gl.TRIANGLES, terra.suolo.n, gl.UNSIGNED_INT, 0); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      [[1, terra.case], [2, terra.colline]].forEach(([k, v]) => { gl.uniform1i(u.uK, k); gl.bindVertexArray(v.a); gl.drawElements(gl.TRIANGLES, v.n, gl.UNSIGNED_INT, 0); });
    }
    // mare
    u = use(P.sea, cam, L, fade); setTex(u, [['uF', tex.foto], ['uMask', tex.mask], ['uExt', tex.ext], ['uWave', tex.wave]]); foto_(u, m, 0); gl.uniform4f(u.uExtR, -700, 700, 1 / 1400, -1 / 1300);
    gl.uniform3fv(u.uSun, L.sun); gl.uniform3fv(u.uSunCol, L.sunCol); gl.uniform3f(u.uMoon, 0.93, -0.36, 0.62);
    const B = []; const D = [];
    boats.slice(0, 3).forEach((b) => { B.push(b.p[0], b.p[1], 0, b.wake); D.push(b.d[0], b.d[1], b.len, b.v); });
    gl.uniform4fv(u.uB, B); gl.uniform4fv(u.uBd, D); gl.bindVertexArray(m.seaVAO); gl.drawElements(gl.TRIANGLES, 54, gl.UNSIGNED_SHORT, 0);
    gl.depthFunc(gl.LEQUAL); if (ospite && ospite.m.tC) cielo(cam, L, fade, ospite.m, 2, ospite.expo, ospite.x); else cielo(cam, L, fade, null, 0, 1); gl.depthFunc(gl.LESS);
    // barche, auto, gabbiani
    u = use(P.obj, cam, L, fade); gl.uniform3fv(u.uSun, L.sun); gl.uniform1f(u.uFlap, 0); gl.uniform1f(u.uGlow, 0); gl.uniform3f(u.uTint, 1, 1, 1);
    const obj = (s, p, d, up, scale) => {
      const z = norm(up); const y = norm(cross(z, d)); const x = cross(y, z);
      gl.uniform3fv(u.uO, p); gl.uniform3fv(u.uX, x.map((v) => v * scale)); gl.uniform3fv(u.uY, y.map((v) => v * scale)); gl.uniform3fv(u.uZ, z.map((v) => v * scale));
      gl.bindVertexArray(s.a); gl.drawArrays(gl.TRIANGLES, 0, s.n);
    };
    const lontane = cam.pos[2] > 58;
    boats.forEach((b) => { if (lontane || !b.moor) obj(solids[b.s], b.p, b.d, b.up, b.k || 1); });
    if (lontane) cars.forEach((c) => { if (!c.on) return; gl.uniform3fv(u.uTint, c.tint); obj(solids.auto, c.p, c.d, [0, 0, 1], 0.92); });
    gl.uniform3f(u.uTint, 1, 1, 1);
    if (L.night < 0.6) gulls.forEach((g) => { if (hypot(...sub(g.p, cam.pos)) < 42) return; gl.uniform1f(u.uFlap, g.flap); obj(solids.gabbiano, g.p, g.d, g.up, g.k); });
    // luci
    if (L.lights > 0) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      u = use(P.glow, cam, L, fade); bind(0, tex.wave); gl.uniform1i(u.uWave, 0); gl.uniform3fv(u.uR_, cam.r); gl.uniform3fv(u.uU_, cam.u); gl.uniform1f(u.uScale, 1);
      updateGlow(lontane); gl.bindVertexArray(glowVAO.a); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, glowVAO.n);
      gl.disable(gl.BLEND); gl.depthMask(true);
    }
  }

  /* ---------- Riprese ravvicinate ----------
   * opt.pieno: la foto riempie il quadro; altrimenti si disegna con trasparenza, da sovrapporre alla veduta */
  function drawStaz(k, cam, L, fade, opt) {
    const m = foto[k]; if (!m) return;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
    if (m.tC) cielo(cam, L, fade, m, opt.pieno ? 2 : 1, opt.expo * (opt.cielo || 1));
    const u = use(P.staz, cam, L, fade); setTex(u, [['uF', m.tF], ['uS', m.tS], ['uMask', m.tM], ['uLit', m.tL || m.tM], ['uWave', tex.wave], ['uC', m.tC || m.tM]]);
    gl.uniform2f(u.uPx, 1 / m.W, 1 / m.H); gl.uniform1f(u.uR, m.sdfPx); gl.uniform3fv(u.uGrade, opt.grade); gl.uniform1f(u.uLitK, m.tL ? opt.lit : 0); gl.uniform4fv(u.uWat, k === 'cas' ? [0.20, 6, 1, 1] : [110, 2.2, 0, m.tC ? 1 : 0]); gl.uniform1f(u.uExpo, opt.expo); gl.uniform2fv(u.uBordo, opt.pieno ? [1e4, 1e4] : [14, 14 * m.H / m.W]);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // dietro i buchi, la stessa foto su un piano: vale solo vicino al punto di scatto
    const off_ = hypot(...sub(cam.pos, m.C)); gl.uniform3fv(u.uPC, m.C); gl.uniform1f(u.uLont, k === 'pal' && !opt.pieno ? ease((off_ - 2) / 8) : 0); gl.uniform4f(u.uRag, 21, 27, 50, 62); gl.uniform1f(u.uAcq, k === 'cas' && !opt.pieno ? 1 - ease((off_ - 10) / 16) : 1); const fondo = opt.pieno ? 1 : 1 - ease((off_ - m.focus * 0.02) / (m.focus * 0.07));
    const dietro = opt.pieno ? 1 : 1 - ease((off_ - m.focus * 0.07) / (m.focus * 0.18));
    if (fondo > 0.01) {
      if (!m.back) { const z = m.focus * 1.05; const q = []; [[0, 0], [0, 1], [1, 0], [1, 1]].forEach(([a, b]) => { const d = m.ray(a * m.W - 0.5, b * m.H - 0.5); q.push(m.C[0] + d[0] * z, m.C[1] + d[1] * z, m.C[2] + d[2] * z, a, b); }); m.back = gl.createVertexArray(); gl.bindVertexArray(m.back); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(q), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12); }
      gl.uniform1f(u.uFondo, fondo); gl.uniform1i(u.uK, 0); gl.bindVertexArray(m.back); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.enable(gl.DEPTH_TEST);
    for (const [kk, v] of m.parts) { if (kk === 2 && dietro < 0.01) continue; gl.uniform1f(u.uFondo, kk === 2 ? dietro : 0); gl.uniform1i(u.uK, kk); gl.bindVertexArray(v.a); gl.drawElements(gl.TRIANGLES, v.n, gl.UNSIGNED_INT, 0); }
    gl.disable(gl.BLEND);
  }
