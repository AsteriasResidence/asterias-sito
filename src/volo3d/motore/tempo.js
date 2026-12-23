  /* ---------- Tempo: lo scorrimento della pagina decide la scena e il punto del volo ---------- */
  const marks = Array.from(root.querySelectorAll('[data-t]')); const testi = marks.filter((el) => el.dataset.t.includes(' ')); const ultimo = marks.find((el) => +el.dataset.t > 1);
  let keys = []; let zone = [];
  function measure() {                                                 // la fotografia di una tappa resta finche' il suo testo e' sullo schermo; fra un testo e l'altro c'e' la veduta aerea
    if (solo || !ultimo) return;
    const top = root.getBoundingClientRect().top; const vh = innerHeight;
    const prima = innerWidth <= 900 || innerWidth < vh * 0.8 ? 0.18 : 0;                                      // dove il testo sta su un cartoncino, prima si vede la fotografia intera e pulita
    zone = testi.map((el) => { const r = el.getBoundingClientRect(); return [r.top - top - vh * (0.95 + prima), r.bottom - top - vh * 0.04]; });
    for (let i = 1; i < zone.length; i++) zone[i - 1][1] = max(zone[i - 1][0] + vh * 0.3, min(zone[i - 1][1], zone[i][0] - vh * 0.25));
    keys = [[0, SCENE[0].t[0]]]; zone.forEach(([a, b], i) => keys.push([a, SCENE[2 * i].t[1]], [a, SCENE[2 * i + 1].t[0]], [b, SCENE[2 * i + 1].t[1]], [b, SCENE[2 * i + 2].t[0]])); keys.push([max(ultimo.getBoundingClientRect().top - top, keys[keys.length - 1][0] + vh * 0.2), SCENE[SCENE.length - 1].t[1]]);
  }
  function timeline(d = 0) {
    const y = d - root.getBoundingClientRect().top; if (!keys.length) return 0; if (y <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) if (y < keys[i][0]) return mix(keys[i - 1][1], keys[i][1], (y - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));
    return keys[keys.length - 1][1];
  }
  const pronta = (i, T) => { if (!SCENE[i].k || foto[SCENE[i].k]) return [i, T]; let j = i - 1; while (SCENE[j].k && !foto[SCENE[j].k]) j--; return [j, SCENE[j].t[1]]; };          // finche' la fotografia non e' arrivata si aspetta sulla veduta aerea
  function segui(dt) {
    let T = timeline(); let i = scenaDi(T); if (i !== S.sc) { T = timeline(innerHeight * (i > S.sc ? -0.012 : 0.012)); i = scenaDi(T); }                                  // un piccolo gioco, per non rimbalzare sul confine
    [i, T] = pronta(i, T); S.target = T;
    if (!S.pas && i !== S.sc) { S.pas = { da: S.sc, a: i, Ta: S.T, p: 0, verso: i > S.sc ? 1 : -1 }; S.sc = i; S.T = T; } else if (i === S.sc) { S.T += (T - S.T) * (1 - exp(-dt * 5.2)); if (abs(T - S.T) < 1e-4) S.T = T; }
    if (S.pas) { S.pas.p += dt / DURATA * (i !== S.sc ? 2 : 1); if (S.pas.p >= 1) S.pas = null; }
  }
  let last = 0; let running = false; let hist = [];
  function tick(now) {
    if (!running) return;
    requestAnimationFrame(tick);
    const dt = min(0.1, (now - last) / 1000 || 0.016); const raw = now - last; last = now; S.time += dt;
    if (!solo) segui(dt);
    const kk = 1 - exp(-dt * 3.2); S.px += (S.tx - S.px) * kk; S.py += (S.ty - S.py) * kk; if (!S.drag) S.dragX *= exp(-dt * 1.6);
    const prima = S.pas; frame(S.T);
    // qualità adattiva: se il dispositivo fatica, si riduce la risoluzione di quel tipo di scena
    if (raw > 0 && raw < 400 && !prima) { hist.push(raw); if (hist.length >= 45) { const a = hist.sort((p, q) => p - q)[22]; hist = []; const c = inFoto() ? 'dprF' : 'dprA'; if (a > 24 && S[c] > 0.8) { S[c] = max(0.8, S[c] * (a > 48 ? 0.66 : 0.82)); } else if (a > 80 && ++S.slow > 1) { running = false; off(); root.classList.remove('is-live'); } } } else if (prima) hist = [];
  }
  // il titolo sfuma appena si parte, cosi' non resta sopra i tetti
  const titolo = root.querySelector('.volo__title'); const piede = root.querySelector('.volo__hero .bb-foot');
  const fade = () => { if (!root.classList.contains('is-live')) return; const y = clamp(scrollY / innerHeight); const o = (1 - ease((y - 0.16) / 0.34)).toFixed(3); if (o === S.fo) return; S.fo = o; [titolo, innerWidth > 900 && innerWidth > innerHeight * 0.8 ? piede : null].forEach((el) => { if (el) { el.style.opacity = o; el.style.visibility = o < 0.01 ? 'hidden' : ''; } }); };
  if (!solo) addEventListener('scroll', fade, { passive: true });
  const start = () => { if (running || !S.ready || document.hidden || !S.visible) return; running = true; last = performance.now(); hist = []; requestAnimationFrame(tick); };
  const stop = () => { running = false; };

