  /* ---------- Regia ----------
   * La camera della veduta aerea resta vicina al punto da cui la foto fu scattata: le case sono quelle vere, dritte e nitide.
   * Ogni chiave: posizione, sguardo, campo, spostamento del quadro, perno, ora. */
  // stato della camera: x y z · rotta · picchiata · rollio · log(tangente mezza altezza) · spostamento quadro · log(perno) · ora · ampiezza del movimento · del trascinamento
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
    // inquadra un luogo restando vicino al punto di scatto della foto aerea: da li' le case sono quelle vere, nitide e dritte
    // d: spostamento della camera; hl, hp: mezza altezza del quadro in pixel della foto (schermo largo, telefono); pl, pp: dove cade il luogo nel quadro; gira: rotta e picchiata in piu'
    const luogo = (x, y) => { const p = m.at(x, y); p[2] += 6; return p; }; const CAS = luogo(306, 131); const RES = luogo(1184, 384); const PAL = luogo(572, 284);
    const mira = (t, d, L, hl, hp, pl, pp, h, gira = [0, 0]) => {
      const C = [0, 1, 2].map((i) => m.C[i] + d[i]); const yaw = m.yaw + rad(gira[0]); const pitch = m.pitch + rad(gira[1]); const c = camera(C, yaw, pitch, m.roll, 1000, 0, 0, 300, asp); const v = sub(L, C); const z = dot(v, c.F); const hh = q(hp, hl) / m.f;
      return { t, v: [...C, yaw, pitch, m.roll, log(hh), dot(v, c.r) / z - q(pp[0], pl[0]) * hh * asp, -dot(v, c.u) / z + q(pp[1], pl[1]) * hh, log(hypot(...v)), h, 1, 1] };
    };
    chiavi = [                                                       // il bordo alto della foto resta sempre appena fuori dal quadro: si vede solo cio' che la foto ha visto
      aer(0, 0, 0, 0, 0, 0, 0),
      mira(0.45, [22, -7, -22], PAL, 350, 520, [-0.05, 0.24], [0.13, 0.54], 0.03),
      mira(0.97, [36, -11, -36], CAS, 300, 405, [-0.42, 0.60], [0.05, 0.73], 0.06),
      mira(1.10, [80, -24, -78], CAS, 215, 300, [-0.30, 0.55], [0.04, 0.66], 0.07, [-1, 0]),
      mira(3.42, [36, -11, -37], PAL, 335, 455, [-0.12, 0.20], [0.16, 0.52], 0.86),
      mira(3.62, [58, -16, -60], PAL, 295, 405, [-0.08, 0.14], [0.05, 0.50], 1.02, [-0.6, 0]),
      mira(3.75, [95, -24, -100], PAL, 215, 300, [-0.04, 0.10], [0.03, 0.46], 1.12, [-1.6, -0.5]),
      mira(4.92, [85, -22, -90], PAL, 225, 310, [-0.04, 0.12], [0.04, 0.46], 1.46, [-1.6, -0.5]),
      mira(5.05, [52, -14, -54], PAL, 315, 430, [-0.10, 0.18], [0.05, 0.50], 1.52),
      aer(6, -5, 9, 4, 0.6, 0.3, 1.70, [700, 880, 694]),
    ];
  }
  const regia = (T, asp, ox, oy, dr, zoom = 0) => {                              // Hermite con tangenti limitate: passa per ogni ripresa senza scatti
    const L = chiavi; let i = 0; while (i < L.length - 2 && T > L[i + 1].t) i++;
    const a = L[i]; const b = L[i + 1]; const h = b.t - a.t; const x = clamp((T - a.t) / h); const n = a.v.length; const v = new Array(n);
    const slope = (k, j) => { const p = L[k - 1]; const c = L[k]; const q = L[k + 1]; if (!p || !q) return 0; const d0 = (c.v[j] - p.v[j]) / (c.t - p.t); const d1 = (q.v[j] - c.v[j]) / (q.t - c.t); return d0 * d1 <= 0 ? 0 : 2 * d0 * d1 / (d0 + d1); };
    const h00 = (1 + 2 * x) * (1 - x) ** 2; const h10 = x * (1 - x) ** 2; const h01 = x * x * (3 - 2 * x); const h11 = x * x * (x - 1);
    for (let j = 0; j < n; j++) v[j] = h00 * a.v[j] + h10 * h * slope(i, j) + h01 * b.v[j] + h11 * h * slope(i + 1, j);
    v[6] += zoom; return { cam: inquadra(v, asp, ox, oy, dr), h: v[10] };
  };
  /* ---------- Testata con una sola foto ---------- */
  function frameSolo() {
    resize(); const t = S.time; const b = stage.getBoundingClientRect(); const sc = clamp(-b.top / max(b.height, 1));
    const s = solo === 'res' ? clamp(0.56 - (S.W > S.H ? 0.05 : 0.14) * sin(t * 0.075) - 0.20 * sc) : clamp(0.42 + 0.30 * sin(t * 0.085) + 0.35 * sc);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, S.W, S.H); drawFoto(solo, s, 0);
  }

  /* ---------- Scene ----------
   * Sette scene, sempre intere e nitide: tre sulla veduta aerea in rilievo e quattro fotografie. Lo scorrimento muove la camera dentro la scena;
   * il passaggio dall'una all'altra parte da solo e si completa da solo in un secondo: ovunque ci si fermi si vede una foto intera, mai un'immagine a meta'. */
  const labels = Array.from(root.querySelectorAll('[data-pin]')).map((el) => ({ el, kind: el.dataset.pin, x: +el.dataset.x, y: +el.dataset.y, up: +(el.dataset.up || 10) }));
  const didascalie = Array.from(root.querySelectorAll('[data-scena]'));
  const SCENE = [{ t: [0, 0.97] }, { t: [1.26, 1.74], k: 'cas' }, { t: [2.08, 2.20], k: 'bel' }, { t: [2.46, 3.02], k: 'res' }, { t: [3.42, 3.62] }, { t: [3.94, 4.62], k: 'pal' }, { t: [5.05, 6] }];
  const scenaDi = (T) => { let i = 0; while (i < SCENE.length - 1 && T >= (SCENE[i].t[1] + SCENE[i + 1].t[0]) / 2) i++; return i; };
  const DURATA = 1.0;                                                 // secondi
  const inFoto = () => !!solo || (!S.pas && !!SCENE[S.sc].k);
  function disegna(i, T, avanti, zoom, ox, oy) {                       // avanti: quanto la camera sta gia' partendo (o deve ancora arrivare) lungo il volo
    const q = SCENE[i]; const asp = S.W / S.H; gl.viewport(0, 0, S.W, S.H);
    if (q.k) { const s = clamp((T - q.t[0]) / (q.t[1] - q.t[0])); const h = q.k === 'pal' ? 1.4 : 0.1; drawFoto(q.k, s, zoom); return { cam: null, h, L: light(h) }; }
    const r = regia(clamp(T, ...q.t) + avanti, asp, ox, oy, S.dragX, zoom); const L = light(r.h); S.cam = r.cam;
    gl.clearColor(...L.haze.map((v) => v ** (1 / 2.2)), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); drawTown(r.cam, L, 1);
    return { cam: r.cam, h: r.h, L };
  }
  function frame(T) {
    if (solo) { frameSolo(); return; }
    const pas = S.pas; if (!pas) S.sc = scenaDi(T);
    resize();
    const asp = S.W / S.H; const t = S.time; if (abs(asp - S.asp) > 0.004) { S.asp = asp; direct(asp); }
    const ox = rad(1.0) * sin(t * 0.11) + S.px * rad(3.2); const oy = rad(0.5) * sin(t * 0.14 + 1) + S.py * rad(1.7);
    live(t);
    const i = S.sc; const w = pas ? ease((pas.p - 0.28) / 0.44) : 1; let A = null; let B = null;
    if (pas && w < 1) {                                                // la scena che lascia: si avvicina ancora un poco mentre sfuma
      const e = pas.p * pas.p; const dopo = w > 0; if (dopo) { if (!fboA || fboA.w !== S.W || fboA.h !== S.H) { freeFbo(); fboA = makeFbo(); } }
      gl.bindFramebuffer(gl.FRAMEBUFFER, dopo ? fboA.ms : null); A = disegna(pas.da, pas.Ta, pas.verso * 0.10 * e, (SCENE[pas.da].k ? -0.07 : -0.20) * e, ox, oy);
      if (dopo) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fboA.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fboA.rs); gl.blitFramebuffer(0, 0, S.W, S.H, 0, 0, S.W, S.H, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
    }
    if (w > 0) {
      const e = pas ? (1 - pas.p) ** 2 : 0; gl.bindFramebuffer(gl.FRAMEBUFFER, null); B = disegna(i, T, pas ? -pas.verso * 0.10 * e : 0, (SCENE[i].k ? 0.04 : -0.20) * e, ox, oy);
      if (A) { gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(P.comp.p); bind(0, fboA.t); gl.uniform1i(P.comp.u.uA, 0); gl.uniform1f(P.comp.u.uX, 1 - w); gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); }
    }
    const r = B && (w > 0.5 || !A) ? B : A; const L = r.L; const foto_w = (B && SCENE[i].k ? w : 0) + (A && SCENE[pas.da].k ? 1 - w : 0);                        // quanto pesa la fotografia nel quadro
    // velo di nuvole (solo sulla veduta aerea) e bordi appena piu' scuri
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(P.veil.p); const v = P.veil.u;
    bind(0, tex.noise); gl.uniform1i(v.uNoise, 0); gl.uniform1f(v.uTime, t); gl.uniform1f(v.uAsp, asp); gl.uniform1f(v.uVig, 0.20 - 0.12 * foto_w); gl.uniform2f(v.uDrift, r.cam ? r.cam.pos[0] * 0.0012 : 0, r.cam ? r.cam.pos[1] * 0.0012 : 0);
    gl.uniform1f(v.uCloud, (1 - foto_w) * (0.45 * (1 - ease(T / 0.6)) + 0.30 * ease((T - 5.3) / 0.6))); const toni = (d, g, u, n) => d.map((q, j) => (r.h < 1 ? mix(q, g[j], L.gold) : L.night < 0.5 ? mix(g[j], u[j], L.night * 2) : mix(u[j], n[j], L.night * 2 - 1)));
    gl.uniform3fv(v.uCol, toni([0.93, 0.95, 0.97], [0.97, 0.83, 0.71], [0.50, 0.50, 0.66], [0.10, 0.13, 0.22]));
    gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND);
    // dietro i testi delle tappe l'immagine si scurisce appena, per leggere bene
    const scritta = (j) => (SCENE[j].k && SCENE[j].k !== 'bel' ? 1 : 0); const lato = ((B ? w * scritta(i) : 0) + (A ? (1 - w) * scritta(pas.da) : 0)).toFixed(3); const ombra = (0.35 + 0.65 * max(1 - ease((T - 0.3) / 0.5), ease((T - 5.2) / 0.5))).toFixed(3); if (lato + ombra !== S.lato) { S.lato = lato + ombra; stage.style.setProperty('--lato', lato); stage.style.setProperty('--ombra', ombra); }
    // cartellini agganciati ai palazzi, solo sulla veduta aerea
    const ar = B && !SCENE[i].k ? [B, i, T, w * w] : A && !SCENE[pas.da].k ? [A, pas.da, pas.Ta, (1 - w) ** 2] : null; const n = ar ? ar[1] : -1; const fin = n === 6 ? ease((ar[2] - 5.70) / 0.12) : 0;
    const show = { cas: n === 0 ? ease((ar[2] - 0.80) / 0.09) : 0, res: fin, pal: n === 4 ? 1 : fin };
    didascalie.forEach((d) => { const o = (B && SCENE[i].k === d.dataset.scena ? w * w : A && SCENE[pas.da].k === d.dataset.scena ? (1 - w) ** 2 : 0).toFixed(3); if (o !== d.o) { d.o = o; d.style.opacity = o; d.style.visibility = +o ? 'visible' : 'hidden'; } });
    labels.forEach((l) => {
      if (!ar || !show[l.kind]) { if (l.vis !== false) { l.vis = false; l.el.style.opacity = 0; } return; }
      if (!l.w) { l.w = town.at(l.x, l.y); l.w[2] += l.up; }
      const q = project(ar[0].cam, l.w); const o = show[l.kind] * ar[3] * clamp((0.94 - abs(q[0])) / 0.1); const vis = o > 0.01 && q[2] > 1 && abs(q[1]) < 1;
      if (vis && !l.vis) l.el.querySelector('.volo__lab').classList.toggle('volo__lab--l', q[0] > 0.25); l.vis = vis;                    // il cartellino si apre dal lato dove c'e' posto
      l.el.style.opacity = vis ? o.toFixed(3) : 0; if (vis) l.el.style.transform = `translate3d(${((q[0] * 0.5 + 0.5) * 100).toFixed(3)}cqw,${((0.5 - q[1] * 0.5) * 100).toFixed(3)}cqh,0)`;
    });
  }

