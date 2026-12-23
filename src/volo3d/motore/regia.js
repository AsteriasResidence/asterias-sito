  /* ---------- Regia: un solo volo continuo nello spazio vero ----------
   * Le quattro fotografie hanno posizione e direzione reali (metri, nord in alto): la camera passa dai punti di scatto
   * e tra l'uno e l'altro vola sul modello. Ogni chiave: posizione, sguardo, campo, spostamento del quadro, perno, ora. */
  let staz = {};
  function finestra(k, s, asp) {                                       // quale parte della foto si inquadra (s: 0 arrivo, 1 partenza)
    const { W, H } = staz[k]; const land = asp > 1; const e = ease(s); let hh; let x; let y; let d;
    if (k === 'cas') {
      hh = land ? min(H * 0.465, W * 0.465 / asp) : H * mix(0.470, 0.445, s); x = land ? W * mix(0.49, 0.51, s) : W * mix(0.83, 0.50, e); y = H * 0.5; d = [mix(-2.4, 2.8, s), mix(0.4, -0.7, s), mix(0, 8, s)];
    } else if (k === 'res') {
      const z = solo ? 1 : ease(s * 1.25); hh = land ? mix(H * 0.355, W * 0.47 / asp, z) : H * mix(0.44, 0.36, s); y = land ? H * (solo ? mix(0.20, 0.545, ease(s * 1.45)) : mix(0.425, 0.545, z)) : H * mix(0.44, 0.53, e); x = land ? W * mix(0.27, 0.5, z) : W * mix(0.42, 0.60, e);     // in orizzontale: prima tutta la struttura, poi la piscina
      d = [mix(-2.0, 2.2, s), mix(1.2, -1.5, s), mix(0, 3.6, s)];
    } else {
      hh = land ? min(H * 0.47, W * 0.47 / asp) : H * mix(0.46, 0.40, s); y = land ? H * mix(0.56, 0.42, e) : H * mix(0.54, 0.47, e); x = land ? W * 0.5 : W * mix(0.42, 0.56, e); d = [mix(0.42, -0.38, s), mix(0.16, -0.24, s), mix(0, 1.1, s)];
    }
    const hw = hh * asp; return { x: hw * 2 > W ? x : clamp(x, hw, W - hw), y: clamp(y, hh, max(hh, H - hh)), hh, d };
  }
  // stato della camera: x y z · rotta · picchiata · rollio · log(tangente mezza altezza) · spostamento quadro · log(perno) · ora · ampiezza del movimento · del trascinamento
  const daStaz = (k, s, asp, h) => {
    const m = staz[k]; const w = finestra(k, s, asp); const F = m.focus; const [a, b, c] = w.d; const R = m.R;
    return [0, 1, 2].map((i) => m.C[i] + R[0][i] * a + R[1][i] * b + R[2][i] * c).concat([m.yaw < 0 ? m.yaw + 2 * PI : m.yaw, m.pitch, m.roll, log(w.hh / m.f), ((w.x - m.cx) / m.f * F - a) / (F - c), ((w.y - m.cy) / m.f * F - b) / (F - c), log(F), h, { cas: 0.6, res: 0.8, pal: 0.42 }[k], { cas: 0.22, res: 0.35, pal: 0.2 }[k]]);
  };
  const inquadra = (v, asp, ox, oy, dr) => {                           // stato -> camera; il puntatore fa girare la camera attorno al soggetto
    const D = exp(v[9]); const az = (ox * v[11] + dr * v[12]); const el = oy * v[11]; const dir = (y, p) => [sin(y) * cos(p), cos(y) * cos(p), -sin(p)]; const f0 = dir(v[3], v[4]); const f1 = dir(v[3] + az, v[4] + el);
    const pos = [0, 1, 2].map((i) => v[i] + (f0[i] - f1[i]) * D); let hh = exp(v[6]) * 1000; return camera(pos, v[3] + az, v[4] + el, v[5], 1000, v[7] * 1000, v[8] * 1000, hh, asp);
  };
  let chiavi = [];
  function direct(asp) {
    const m = town; const w = clamp((asp - 0.62) / (1.25 - 0.62)); const q = (p, l) => mix(p, l, w);
    const aer = (t, dx, dy, dz, daz, del, h, pv = [560, 600, 644]) => {                      // tutta la veduta aerea: il borgo in alto, il mare sotto
      const hl = min(m.W * 0.478 / max(asp, 1.2), 420); const hh = q(pv[0], hl); const x = q(pv[1], m.W * 0.5); const y = q(pv[2], 38 + hl);
      return { t, v: [m.C[0] + dx, m.C[1] + dy, m.C[2] + dz, m.yaw + rad(daz), m.pitch + rad(del), m.roll, log(hh / m.f), (x - m.cx) / m.f, (y - m.cy) / m.f, log(560), h, 1, 1] };
    };
    const lib = (t, x, y, z, yaw, pitch, vl, vp, sx, syl, syp, D, h, sxp = sx) => ({ t, v: [x, y, z, rad(yaw), rad(pitch), 0, log(q(vp, vl)), q(sxp, sx), q(syp, syl), log(D), h, 1, 0.7] });    // vl, syl: schermo largo; vp, syp, sxp: telefono in verticale
    const sta = (k, t0, t1, h0, h1) => [0, 0.34, 0.67, 1].map((s) => ({ t: mix(t0, t1, s), v: daStaz(k, s, asp, mix(h0, h1, s)) }));
    chiavi = [
      aer(0, 0, 0, 0, 0, 0, 0),
      lib(0.40, -372, 238, 293, 106.6, 27.0, 0.205, 0.33, -0.045, 0.075, 0.200, 510, 0.03),
      lib(0.72, -285, 208, 172, 95, 20.5, 0.236, 0.42, -0.020, 0.030, 0.130, 400, 0.05),
      lib(0.95, -168, 156, 70, 75, 8.5, 0.284, 0.47, 0, 0, 0.060, 280, 0.07),
      // si entra e si esce da ogni foto lungo il suo asse: la prospettiva cambia poco e il modello resta coperto dalla foto
      lib(1.12, -60, 91, 15, 56, -1.5, 0.280, 0.50, 0, 0, -0.120, 210, 0.08),
      ...sta('cas', 1.26, 1.74, 0.08, 0.10),
      lib(1.89, -78, 98, 40, 66, 7, 0.300, 0.50, 0, 0, 0.040, 200, 0.11),
      // fra una tappa e l'altra si resta alti e lontani: e' la distanza a cui la foto aerea e' nitida
      lib(2.02, -196, 138, 122, 100, 22, 0.285, 0.48, 0, 0, 0.040, 300, 0.12),
      lib(2.15, -190, 134, 178, 124, 36, 0.270, 0.47, 0, 0, 0.020, 290, 0.14),
      lib(2.28, -58, 102, 138, 163, 44, 0.270, 0.48, 0, -0.020, 0, 170, 0.155),
      lib(2.38, 30, 52, 66, 199, 33, 0.235, 0.48, 0, -0.110, -0.030, 80, 0.16),
      ...sta('res', 2.46, 3.02, 0.18, 0.30),
      lib(3.12, 31, 42, 67, 200, 44, 0.235, 0.48, 0, 0, 0.010, 75, 0.38),
      lib(3.24, -52, 98, 142, 160, 45, 0.280, 0.48, 0, 0, 0.010, 170, 0.52),
      lib(3.40, -226, 176, 172, 117, 28, 0.265, 0.47, 0, 0, 0.050, 330, 0.82, -0.27),
      lib(3.56, -196, 178, 100, 107, 16, 0.280, 0.46, 0, 0, 0.050, 300, 1.02, -0.18),
      lib(3.70, -84, 168, 44, 100, 7, 0.300, 0.46, 0, 0, 0.040, 190, 1.16),
      lib(3.82, 26, 158, 11, 94, -6, 0.330, 0.46, 0, 0.010, 0.020, 80, 1.25),
      ...sta('pal', 3.94, 4.62, 1.30, 1.50),
      lib(4.78, 34, 162, 18, 96, -2, 0.330, 0.46, 0, 0, 0.030, 85, 1.66),
      lib(5.20, -160, 198, 136, 108, 20, 0.250, 0.44, -0.020, 0.040, 0.130, 330, 1.86),
      aer(6, -8, 14, 6, 1.0, 0.6, 2, [860, 866, 560]),
    ];
  }
  const regia = (T, asp, ox, oy, dr) => {                              // Hermite con tangenti limitate: passa per ogni ripresa senza scatti
    const L = chiavi; let i = 0; while (i < L.length - 2 && T > L[i + 1].t) i++;
    const a = L[i]; const b = L[i + 1]; const h = b.t - a.t; const x = clamp((T - a.t) / h); const n = a.v.length; const v = new Array(n);
    const slope = (k, j) => { const p = L[k - 1]; const c = L[k]; const q = L[k + 1]; if (!p || !q) return 0; const d0 = (c.v[j] - p.v[j]) / (c.t - p.t); const d1 = (q.v[j] - c.v[j]) / (q.t - c.t); return d0 * d1 <= 0 ? 0 : 2 * d0 * d1 / (d0 + d1); };
    const h00 = (1 + 2 * x) * (1 - x) ** 2; const h10 = x * (1 - x) ** 2; const h01 = x * x * (3 - 2 * x); const h11 = x * x * (x - 1);
    for (let j = 0; j < n; j++) v[j] = h00 * a.v[j] + h10 * h * slope(i, j) + h01 * b.v[j] + h11 * h * slope(i + 1, j);
    return { cam: inquadra(v, asp, ox, oy, dr), h: v[10] };
  };
  // la foto riempie davvero tutto il quadro?
  const pieno = (k, cam) => {
    const m = foto[k]; return [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([x, y]) => {
      const d = [0, 1, 2].map((i) => cam.F[i] + cam.r[i] * (x * cam.fr[0] + cam.fr[2]) - cam.u[i] * (cam.fr[3] - y * cam.fr[1])); const o = sub(cam.pos, m.C); const n = m.R[2]; const s = (m.focus - dot(o, n)) / dot(d, n); const p = [0, 1, 2].map((i) => o[i] + d[i] * s); const z = dot(p, n);
      const u = (m.f * dot(p, m.R[0]) / z + m.cx + 0.5) / m.W; const v = (m.f * dot(p, m.R[1]) / z + m.cy + 0.5) / m.H; return u > 0.001 && u < 0.999 && v > 0.001 && v < 0.999;
    });
  };
  const resa = (k, L, h) => {                                          // colore di ogni foto secondo l'ora
    if (k === 'cas') return { grade: [1.05, 1.0, 0.95], lit: 0, expo: 1.05 };
    if (k === 'res') return { grade: [1.02 * (L.day + L.gold * 0.96), L.day + L.gold * 0.76, 0.97 * (L.day + L.gold * 0.60)], lit: 0, expo: 1.04 };
    const e = ease((h - 1.20) / 0.26); return { grade: [mix(1.02, 0.62, e), mix(0.95, 0.64, e), mix(0.88, 0.78, e)], lit: 0.15 + 1.25 * e, expo: 1, cielo: mix(0.95, 0.52, e) };
  };

  /* ---------- Testata con una sola foto in rilievo ---------- */
  function frameSolo() {
    resize();
    const asp = S.W / S.H; const t = S.time; const b = stage.getBoundingClientRect(); const sc = clamp(-b.top / max(b.height, 1));
    const s = solo === 'res' ? clamp(0.60 - 0.30 * sin(t * 0.075) - 0.35 * sc) : clamp(0.42 + 0.30 * sin(t * 0.085) + 0.35 * sc);
    const cam = inquadra(daStaz(solo, s, asp, 0), asp, S.px * rad(2.6) + sin(t * 0.13) * rad(0.6), S.py * rad(1.6), 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, S.W, S.H); gl.clearColor(0.02, 0.05, 0.08, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawStaz(solo, cam, light(0), 1, solo === 'res' ? { pieno: true, grade: [1.02, 1.0, 0.97], lit: 0, expo: 1.04 } : { pieno: true, grade: [0.80, 0.80, 0.88], lit: 1.05, expo: 1, cielo: 0.8 });
  }

  /* ---------- Cambio di messa a fuoco ---------- */
  function sfoca(livello) {
    gl.activeTexture(gl.TEXTURE0);
    if (!S.sf || S.sf.w !== S.W || S.sf.h !== S.H) { if (S.sf) gl.deleteTexture(S.sf.t); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 6, gl.RGB8, S.W, S.H); texParams(false, true); S.sf = { t, w: S.W, h: S.H }; }
    gl.bindTexture(gl.TEXTURE_2D, S.sf.t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, S.W, S.H); gl.generateMipmap(gl.TEXTURE_2D);
    stendi(livello);
  }
  const stendi = (livello) => { gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(P.sfoco.p); gl.uniform1i(P.sfoco.u.uA, 0); gl.uniform1f(P.sfoco.u.uL, min(livello, 4.5)); gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  // quando e' gia' ben sfocata, la veduta si disegna a meta' risoluzione: stesso aspetto, meno lavoro per il telefono
  function meta() {
    const w = Math.ceil(S.W / 2); const h = Math.ceil(S.H / 2); let q = S.meta; if (q && q.w === w && q.h === h) return q; if (q) { gl.deleteTexture(q.t); gl.deleteRenderbuffer(q.d); gl.deleteFramebuffer(q.f); }
    q = { w, h, t: gl.createTexture(), d: gl.createRenderbuffer(), f: gl.createFramebuffer() }; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, q.t); gl.texStorage2D(gl.TEXTURE_2D, 5, gl.RGBA8, w, h); texParams(false, true);
    gl.bindRenderbuffer(gl.RENDERBUFFER, q.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, q.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, q.t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, q.d); S.meta = q; return q;
  }

  /* ---------- Fotogramma ---------- */
  const labels = Array.from(root.querySelectorAll('[data-pin]')).map((el) => ({ el, kind: el.dataset.pin, x: +el.dataset.x, y: +el.dataset.y, up: +(el.dataset.up || 10) }));
  const pulse = (T, a, b, w) => ease((T - a) / w) * (1 - ease((T - b) / w));
  const TAPPE = { cas: [0.84, 1.74, 0.26], res: [2.22, 3.02, 0.24], pal: [3.70, 4.62, 0.24] };
  const FUOCO = { cas: [0.98, 1.74, 0.28, 2.2], res: [2.18, 3.02, 0.26, 2.8], pal: [3.62, 4.64, 0.26, 3.9] };       // quando la veduta esce di fuoco, e quanto
  function frame(T) {
    if (solo) { frameSolo(); return; }
    resize();
    const asp = S.W / S.H; const t = S.time; if (abs(asp - S.asp) > 0.004) { S.asp = asp; direct(asp); }
    const ox = rad(1.0) * sin(t * 0.11) + S.px * rad(3.2); const oy = rad(0.5) * sin(t * 0.14 + 1) + S.py * rad(1.7);
    live(t);
    let k = ''; let x = 0; for (const n in TAPPE) { const y = foto[n] ? pulse(T, ...TAPPE[n]) : 0; if (y > x) { x = y; k = n; } }
    const r = regia(T, asp, ox, oy, S.dragX); const L = light(r.h); S.cam = r.cam;
    const tutto = x >= 0.999 && pieno(k, r.cam);
    if (x > 0.001 && !tutto) {                                         // la foto vera si disegna a parte e si posa sul modello, nello stesso punto dello spazio
      if (!fboA) fboA = makeFbo();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fboA.ms); gl.viewport(0, 0, S.W, S.H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); drawStaz(k, r.cam, L, 1, resa(k, L, r.h));
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fboA.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fboA.rs); gl.blitFramebuffer(0, 0, S.W, S.H, 0, 0, S.W, S.H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    let sf = 0; for (const n in FUOCO) if (foto[n]) { const [a, b, w, q] = FUOCO[n]; sf = max(sf, q * pulse(T, a, b, w)); }
    sf = sf > 0.04 ? max(0, sf + Math.log2(S.H / 900)) : 0; const mz = !tutto && sf > 1.15 ? meta() : null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, mz ? mz.f : null); gl.viewport(0, 0, mz ? mz.w : S.W, mz ? mz.h : S.H); gl.clearColor(...L.haze.map((v) => v ** (1 / 2.2)), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (tutto) drawStaz(k, r.cam, L, 1, { ...resa(k, L, r.h), pieno: true });
    else {
      const C = x > 0.001 ? resa(k, L, r.h) : null; drawTown(r.cam, L, 1, C && { m: foto[k], x, expo: C.expo * (C.cielo || 1) });
      if (mz) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, S.W, S.H); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, mz.t); gl.generateMipmap(gl.TEXTURE_2D); stendi(sf - 1); } else if (sf > 0) sfoca(sf);
      if (x > 0.001) { gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(P.comp.p); bind(0, fboA.t); gl.uniform1i(P.comp.u.uA, 0); gl.uniform1f(P.comp.u.uX, x); gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); }
    }
    // velo di nuvole e bordi
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(P.veil.p); const v = P.veil.u;
    bind(0, tex.noise); gl.uniform1i(v.uNoise, 0); gl.uniform1f(v.uTime, t); gl.uniform1f(v.uAsp, asp); gl.uniform1f(v.uVig, 0.30); gl.uniform2f(v.uDrift, r.cam.pos[0] * 0.0012, r.cam.pos[1] * 0.0012);
    gl.uniform1f(v.uCloud, (1 - x) * (0.55 * (1 - ease(T / 0.6)) + 0.30 * ease((T - 5.3) / 0.6))); const toni = (d, g, u, n) => d.map((q, i) => (r.h < 1 ? mix(q, g[i], L.gold) : L.night < 0.5 ? mix(g[i], u[i], L.night * 2) : mix(u[i], n[i], L.night * 2 - 1)));
    gl.uniform3fv(v.uCol, toni([0.93, 0.95, 0.97], [0.97, 0.83, 0.71], [0.50, 0.50, 0.66], [0.10, 0.13, 0.22]));
    gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND);
    // dietro i testi delle tappe l'immagine si scurisce appena, per leggere bene
    const lato = max(pulse(T, 1.06, 1.72, 0.24), pulse(T, 2.30, 2.98, 0.24), pulse(T, 3.78, 4.56, 0.24)).toFixed(3); const ombra = (0.35 + 0.65 * max(1 - ease((T - 0.3) / 0.5), ease((T - 5.2) / 0.5))).toFixed(3); if (lato + ombra !== S.lato) { S.lato = lato + ombra; stage.style.setProperty('--lato', lato); stage.style.setProperty('--ombra', ombra); }
    // cartellini agganciati ai palazzi
    const show = { cas: pulse(T, 0.86, 1.00, 0.08), res: pulse(T, 2.12, 2.24, 0.05) + pulse(T, 5.74, 9, 0.12), pal: pulse(T, 3.40, 3.62, 0.08) + pulse(T, 5.74, 9, 0.12) };
    labels.forEach((l) => {
      const o = clamp(show[l.kind] || 0) * (1 - x); if (!l.w) { l.w = town.at(l.x, l.y); l.w[2] += l.up; }
      const q = project(r.cam, l.w); const bordo = clamp((0.94 - abs(q[0])) / 0.1); const vis = o * bordo > 0.01 && q[2] > 1 && abs(q[1]) < 1;
      if (vis && !l.vis) l.el.querySelector('.volo__lab').classList.toggle('volo__lab--l', q[0] > 0.25); l.vis = vis;                    // il cartellino si apre dal lato dove c'e' posto
      l.el.style.opacity = vis ? (o * bordo).toFixed(3) : 0; if (vis) l.el.style.transform = `translate3d(${((q[0] * 0.5 + 0.5) * 100).toFixed(3)}cqw,${((0.5 - q[1] * 0.5) * 100).toFixed(3)}cqh,0)`;
    });
  }

