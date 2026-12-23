/* Asterias · il volo su Pizzo Marina
 * ---------------------------------------------------------------------------------------------
 * Solo riprese vere: la fotografia aerea e il video girati con il drone, la foto del Residence dall'alto, la facciata del Palazzo.
 * Cinque scene, una dopo l'altra: la Marina dal mare → il Residence → il video, dall'insegna fino al borgo → il Palazzo → la Marina.
 * Lo scorrimento della pagina muove la camera dentro la scena (nel video manda avanti e indietro la ripresa); il passaggio alla scena
 * dopo parte da solo e finisce da solo in un secondo, quindi ovunque ci si fermi si vede un'immagine intera e nitida.
 *
 * Il video è in img/volo/volo-*.bin: fotogrammi compressi uno per uno (src/volo/prepara_video.py), decodificati con WebCodecs dal
 * processore video del dispositivo e disegnati con WebGL2. Senza WebCodecs o WebGL2, con il risparmio dati o con le animazioni
 * ridotte restano le fotografie, una sotto l'altra. */
(() => {
  'use strict';
  const root = document.querySelector('[data-volo]');
  if (!root) return;

  const { sin, abs, min, max, exp, floor, round } = Math;
  const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };

  const canvas = root.querySelector('canvas');
  const stage = root.querySelector('[data-volo-stage]');
  const debug = new URLSearchParams(location.search).has('volo');        // ?volo=1 solo per le prove
  const rete = navigator.connection || {};
  const lento = rete.saveData || /(^|-)2g$/.test(rete.effectiveType || '');
  const off = () => { stop(); root.classList.add('is-static'); root.classList.remove('is-live'); document.documentElement.classList.remove('volo-ok'); };
  let running = false; const stop = () => { running = false; };
  if (!canvas || lento || matchMedia('(prefers-reduced-motion: reduce)').matches || !('VideoDecoder' in window)) { off(); return; }
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: debug });
  if (!gl) { off(); return; }
  const info = gl.getExtension('WEBGL_debug_renderer_info');             // senza una vera scheda grafica andrebbe a scatti: meglio le fotografie
  if (!debug && info && /swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) || '')) { off(); return; }

  const small = min(innerWidth, innerHeight) < 700;
  const verticale = innerHeight > innerWidth * 1.15;                     // schermo alto: ritagli verticali
  const base = new URL('../img/volo/', document.currentScript.src).href;
  const ver = root.dataset.v ? `?v=${root.dataset.v}` : '';

  /* ---------- Stato ---------- */
  const S = { ready: false, visible: true, time: 0, T: 0, sc: 0, pas: null, W: 0, H: 0, dpr: 0, q: min(devicePixelRatio || 1, small ? 3 : 2), px: 0, py: 0, tx: 0, ty: 0 };
  const AEREA = 0; const RES = 1; const FILM = 2; const PAL = 3; const FINE = 4;
  const scenaDi = (T) => clamp(floor((T + 0.5) / 2), 0, 4);               // la scena i va da T = 2i a 2i + 1; in mezzo c'e' il passaggio
  const DURATA = 1;                                                      // secondi di un passaggio

  /* ---------- Fotografie ----------
   * n: file; v: ritaglio per gli schermi alti [inizio, larghezza] in frazioni della foto intera; r: larghezza/altezza della foto intera */
  const FOTO = {
    [AEREA]: { n: 'aerea', v: [0.26, 0.74], r: 2576 / 1393 },
    [RES]: { n: 'residence', r: 2160 / 3540 },
    [PAL]: { n: 'palazzo', v: [0.20, 0.58], r: 3600 / 2700 },
    borgo: { n: 'borgo', v: [0.224, 0.2958], r: 16 / 9 },                 // l'ultima inquadratura del video: serve solo se il video tarda ad arrivare
  };
  const foto = {};
  const texture = (mip) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    return t;
  };
  async function carica(k) {
    if (foto[k]) return;
    const f = FOTO[k]; const v = f.v && verticale;
    const r = await fetch(`${base}${f.n}${v ? '-v' : ''}.webp${ver}`); if (!r.ok) throw new Error(f.n);
    const b = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const t = texture(true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, b); gl.generateMipmap(gl.TEXTURE_2D);
    foto[k] = { t, w: b.width, h: b.height, r: f.r, rit: v ? f.v : [0, 1] }; b.close();
  }

  /* ---------- Il video ----------
   * Un solo fotogramma alla volta sulla scheda grafica. In avanti si decodifica in fila; per tornare indietro, o per un salto, si riparte
   * dal fotogramma completo piu' vicino (uno ogni `g`). Fra un fotogramma e il successivo l'immagine segue il movimento della camera
   * misurato sul video (H): anche lo scorrimento piu' lento resta fluido. */
  const film = { su: -1, meta: -1, dato: -1, fuori: 0, fin: 0, conta: 0, coda: new Map(), nuovo: null, errori: 0 };
  async function apriFilm() {
    for (const nome of verticale ? ['v', 'v264'] : ['h', 'h264']) if (await scaricaFilm(`volo-${nome}.bin`)) return;
    throw new Error('video');
  }
  async function scaricaFilm(nome) {
    const r = await fetch(base + nome + ver); if (!r.ok) return false;
    const rd = r.body.getReader(); let b = new Uint8Array(1 << 18); let n = 0;
    const leggi = async () => {
      const { done, value } = await rd.read(); if (done) return false;
      if (n + value.length > b.length) { const c = new Uint8Array(max(b.length * 2, n + value.length)); c.set(b.subarray(0, n)); b = c; }
      b.set(value, n); n += value.length; return true;
    };
    const finoA = async (k) => { while (n < k) if (!await leggi()) throw new Error(nome); };
    await finoA(4); const lj = new DataView(b.buffer).getUint32(0, true); await finoA(4 + lj);
    const j = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + lj))); const N = j.t.length;
    const conf = { codec: j.codec, codedWidth: j.w, codedHeight: j.h, description: Uint8Array.from(atob(j.desc), (c) => c.charCodeAt(0)), optimizeForLatency: true };
    const ok = await VideoDecoder.isConfigSupported(conf).catch(() => null);
    if (!ok || !ok.supported) { rd.cancel().catch(() => {}); return false; }
    const h0 = 4 + lj; const d0 = h0 + N * 32; await finoA(d0);
    const o = new Uint32Array(N + 1); o[0] = d0; for (let i = 0; i < N; i++) o[i + 1] = o[i] + j.s[i];
    const c = new Uint8Array(o[N]); c.set(b.subarray(0, min(n, o[N]))); b = c;           // da qui la misura e' nota: un solo blocco, senza copie
    Object.assign(film, { ...j, N, o, b, conf, H: new Float32Array(b.buffer.slice(h0, d0)), da: j.t[0], a: j.t[N - 1], tex: film.tex || texture(false), chiave: j.g });
    const segna = () => { while (film.fin < N && o[film.fin + 1] <= n) film.fin++; }; segna();
    film.scarico = (async () => { while (n < o[N] && await leggi()) segna(); })();
    film.scarico.catch(() => {});
    await new Promise((si, no) => { const t = setInterval(() => { if (film.fin >= min(N, 2 * j.g)) { clearInterval(t); si(); } else if (film.rotto) { clearInterval(t); no(new Error('rete')); } }, 60); });
    film.pronto = true; return true;
  }
  function accendi() {                                                  // il decodificatore; se il sistema lo chiude (scheda in secondo piano) se ne apre un altro
    const d = new VideoDecoder({
      output: (f) => {
        if (film.d !== d) { f.close(); return; }
        const e = film.coda.get(f.timestamp); film.coda.delete(f.timestamp); film.fuori--;
        if (!e || !e.mostra) { f.close(); return; }
        if (film.nuovo) film.nuovo.f.close(); film.nuovo = { f, i: e.i };
      },
      error: (err) => { if (film.d === d) { film.d = null; if (++film.errori > 6) { film.pronto = false; film.rotto = true; } if (debug) console.warn('video', err); } },
    });
    d.configure(film.conf); film.d = d; film.dato = film.meta = -1; film.fuori = 0; film.coda.clear();
  }
  function chiedi(k) {                                                   // fai vedere il fotogramma k, appena puoi
    k = clamp(k, 0, film.fin - 1); if (k === film.meta || (k === film.su && film.fuori === 0)) return;
    if (!film.d || film.d.state === 'closed') accendi();
    if (film.fuori > 7) return;                                          // sta ancora lavorando: al prossimo giro si chiede quello che serve allora
    const g = floor(k / film.chiave) * film.chiave; const fila = film.dato >= 0 && k > film.dato && film.dato >= g - 1;
    try {
      for (let i = fila ? film.dato + 1 : g; i <= k; i++) {
        const ts = ++film.conta * 1000; film.coda.set(ts, { i, mostra: fila || i === k }); film.fuori++;
        film.d.decode(new EncodedVideoChunk({ type: i % film.chiave ? 'delta' : 'key', timestamp: ts, duration: 1000, data: film.b.subarray(film.o[i], film.o[i + 1]) }));
      }
      film.dato = film.meta = k;
    } catch (err) { film.d = null; film.errori++; }
  }
  // Al primo fotogramma si controlla che la scheda grafica lo legga davvero: lo stesso fotogramma, in piccolo, dalle due strade.
  // -> 0 si passa direttamente a WebGL; 1 si passa da una tela 2D; 2 non si vede niente: meglio la fotografia
  function strada(f) {
    const n = 16; const c = Object.assign(document.createElement('canvas'), { width: n, height: n }); const x = c.getContext('2d'); x.drawImage(f, 0, 0, n, n); const A = x.getImageData(0, 0, n, n).data; const B = new Uint8Array(n * n * 4);
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    const u = P.u; gl.bindTexture(gl.TEXTURE_2D, film.tex); gl.viewport(0, 0, n, n); gl.disable(gl.BLEND); gl.uniformMatrix3fv(u.uM, true, UNO); gl.uniform4f(u.uQ, 0.5, 0.5, 0.5, -0.5); gl.uniform2f(u.uPx, 1 / film.w, 1 / film.h); gl.uniform2f(u.uRit, 0, 1); gl.uniform1f(u.uA, 1); gl.uniform1f(u.uLato, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, B); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(t); gl.bindTexture(gl.TEXTURE_2D, film.tex);
    const medie = (D) => { const m = new Float32Array(48); for (let y = 0; y < n; y++) for (let k = 0; k < n; k++) for (let q = 0; q < 3; q++) m[((y >> 2) * 4 + (k >> 2)) * 3 + q] += D[(y * n + k) * 4 + q] / 16; return m; };     // colore medio di sedici riquadri
    const a = medie(A); const b = medie(B); const luce = (m) => m.reduce((s, v) => s + v, 0) / 48; const scarto4 = (cap) => a.reduce((s, v, i) => s + abs(v - b[cap ? (3 - floor(i / 12)) * 12 + (i % 12) : i]), 0) / 48;
    film.esito = [luce(a), luce(b), scarto4(false), scarto4(true)]; const [la, lb, dritto, capovolto] = film.esito;
    if (lb > 6 && (la <= 6 || (dritto < 40 && dritto <= capovolto + 6))) return 0; return la > 6 ? 1 : 2;
  }
  let tela;                                                              // riserva per i browser che non passano il fotogramma direttamente a WebGL
  function appendi() {
    const n = film.nuovo; if (!n) return; film.nuovo = null; gl.bindTexture(gl.TEXTURE_2D, film.tex);
    try {
      if (tela) throw 0; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, n.f); if (gl.getError()) throw 0;
      if (film.via === undefined) film.via = strada(n.f); if (film.via) throw 0;
    } catch (e) {
      if (film.via === 2) { n.f.close(); film.pronto = false; film.rotto = true; carica('borgo').catch(() => {}); return; }
      tela = tela || Object.assign(document.createElement('canvas'), { width: film.w, height: film.h }); tela.getContext('2d').drawImage(n.f, 0, 0, film.w, film.h);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tela);
    }
    n.f.close(); film.su = n.i; film.errori = 0;
    if (film.mip === undefined) film.mip = !small && S.W < film.w * 0.8;
    if (film.mip) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
  }
  const tempoFilm = (T) => mix(film.da, film.a, clamp(T - 2 * FILM));     // secondi del video a cui si e' arrivati
  function posto(t) {                                                    // secondi -> fotogramma (con la frazione)
    const L = film.t; let a = 0; let b = L.length - 1; if (t >= L[b]) return b;
    while (b - a > 1) { const m = (a + b) >> 1; if (L[m] <= t) a = m; else b = m; }
    return a + clamp((t - L[a]) / (L[b] - L[a]));
  }
  const inversa = (m) => {
    const [a, b, c, d, e, f, g, h, i] = m; const A = e * i - f * h; const B = f * g - d * i; const C = d * h - e * g; const k = 1 / (a * A + b * B + c * C);
    return [A * k, (c * h - b * i) * k, (b * f - c * e) * k, B * k, (a * i - c * g) * k, (c * d - a * f) * k, C * k, (b * g - a * h) * k, (a * e - b * d) * k];
  };
  const UNO = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const versoN = (i) => { const H = film.H; const o = i * 8; return [H[o], H[o + 1], H[o + 2], H[o + 3], H[o + 4], H[o + 5], H[o + 6], H[o + 7], 1]; };
  function scarto(F) {                                                   // da dove va letta l'immagine quando si e' fra un fotogramma e l'altro
    const d = clamp(F - film.su, -1, 1); if (abs(d) < 0.002 || (d > 0 && film.su >= film.N - 1) || (d < 0 && film.su < 1)) return UNO;
    const M = d > 0 ? versoN(film.su) : inversa(versoN(film.su - 1)); return inversa(M.map((v, i) => UNO[i] + abs(d) * (v / M[8] - UNO[i])));
  }

  // il ritaglio verticale si sposta a passi interi: qui torna al percorso esatto, senza tremolii
  const ritocco = (F) => { const L = film.dx; if (!L) return 0; const i = clamp(floor(F), 0, L.length - 2); return mix(L[i], L[i + 1], F - i); };

  /* ---------- Disegno ---------- */
  const VS = '#version 300 es\nout vec2 v;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);v=vec2(p.x,-p.y);gl_Position=vec4(p,0.,1.);}';
  // ingrandimento morbido e nitido (Catmull-Rom in cinque letture); se l'immagine va rimpicciolita, la lettura normale
  const FS = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D uF;uniform vec4 uQ;uniform vec2 uPx;uniform mat3 uM;uniform vec2 uRit;uniform float uA,uLato;
vec3 leggi(vec2 t){
 vec2 g=max(abs(dFdx(t)),abs(dFdy(t)))/uPx;if(max(g.x,g.y)>1.02)return texture(uF,t,-.35).rgb;
 vec2 p=t/uPx,c=floor(p-.5)+.5,f=p-c;vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),s=w1+w2;
 vec2 a=(c-1.)*uPx,b=(c+w2/s)*uPx,d=(c+2.)*uPx;
 vec3 r=textureLod(uF,vec2(b.x,b.y),0.).rgb*s.x*s.y;float k=s.x*s.y;
 r+=textureLod(uF,vec2(b.x,a.y),0.).rgb*s.x*w0.y;k+=s.x*w0.y;r+=textureLod(uF,vec2(a.x,b.y),0.).rgb*w0.x*s.y;k+=w0.x*s.y;
 r+=textureLod(uF,vec2(d.x,b.y),0.).rgb*w3.x*s.y;k+=w3.x*s.y;r+=textureLod(uF,vec2(b.x,d.y),0.).rgb*s.x*w3.y;k+=s.x*w3.y;return clamp(r/k,0.,1.);}
void main(){vec2 t=uQ.xy+v*uQ.zw;vec3 h=uM*vec3(t,1.);t=h.xy/h.z;float x=t.x;t.x=(t.x-uRit.x)/uRit.y;
 vec3 c=leggi(t);if(uLato>0.)c=mix(vec3(.027,.082,.114),c,smoothstep(0.,uLato,x));o=vec4(c,uA);}`;
  let P;
  function programma() {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(([k, src]) => { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); });
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('programma');
    const u = {}; ['uF', 'uQ', 'uPx', 'uM', 'uRit', 'uA', 'uLato'].forEach((n) => { u[n] = gl.getUniformLocation(p, n); });
    gl.useProgram(p); gl.uniform1i(u.uF, 0); gl.bindVertexArray(gl.createVertexArray()); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST);
    return { p, u };
  }
  function resize() {
    const r = stage.getBoundingClientRect(); const q = S.dpr || S.q; const w = max(1, round(r.width * q)); const h = max(1, round(r.height * q));
    if (w !== S.W || h !== S.H) { canvas.width = S.W = w; canvas.height = S.H = h; }
  }

  /* ---------- Inquadrature ----------
   * Centro e mezza altezza del quadro, in frazioni della foto intera (0 in alto a sinistra). s: 0 arrivo nella scena, 1 partenza. */
  const LUOGHI = { res: [0.954, 0.634], pal: [0.587, 0.547], cas: [0.487, 0.427] };                   // sulla fotografia aerea
  const quadro = {
    [AEREA]: (s, largo, k) => (largo ? [mix(0.43, 0.72, s), mix(0.5, 0.58, s), k * mix(1, 0.72, s)] : [mix(0.435, 0.90, s), mix(0.5, 0.57, s), mix(0.5, 0.40, s)]),
    [RES]: (s, largo, k, asp, R) => { const hh = largo ? mix(0.43, 0.33, s) : mix(0.45, 0.375, s); return largo ? [1 - hh * asp / R, mix(0.44, 0.55, s), hh] : [mix(0.43, 0.58, s), mix(0.45, 0.52, s), hh]; },
    [PAL]: (s, largo, k) => (largo ? [0.5, mix(0.54, 0.44, s), k * mix(0.97, 0.88, s)] : [mix(0.42, 0.55, s), mix(0.52, 0.47, s), mix(0.475, 0.415, s)]),
    [FINE]: (s, largo, k) => (largo ? [mix(0.66, 0.57, s), mix(0.57, 0.5, s), k * mix(0.74, 1, s)] : [mix(0.86, 0.475, s), mix(0.56, 0.5, s), mix(0.42, 0.5, s)]),
    borgo: (s, largo, k) => (largo ? [0.5, 0.5, k * mix(0.97, 0.90, s)] : [0.375, 0.5, mix(0.49, 0.45, s)]),
  };
  const sorgente = (i) => (i === FINE ? AEREA : i === FILM && (film.su < 0 || S.riserva) ? 'borgo' : i);     // S.riserva: la scena del video e' cominciata con la fotografia, perche' il video non c'era ancora
  // verso dove si entra quando si lascia la scena: un punto del suo quadro
  function fuoco(i) {
    if (i === AEREA) return LUOGHI.res;
    if (i === FILM) { const p = film.su >= 0 && punto('pal', film.a); return p || [0.36, 0.5]; }
    return null;
  }
  function inquadra(i, T, spinta, k = sorgente(i)) {                     // -> rettangolo della scena, in frazioni della sua immagine
    const asp = S.W / S.H; const vid = i === FILM && k === FILM;
    const R = vid ? film.w / film.h : foto[k].r; const rit = vid ? [0, 1] : foto[k].rit; const tutta = min(0.5, 0.5 * R * rit[1] / asp); const largo = asp > 1; const s = ease(clamp(T - 2 * i));
    let x; let y; let hh;
    if (vid) { x = 0.5 + ritocco(posto(tempoFilm(T))); y = 0.5; hh = tutta * 0.985; } else {
      [x, y, hh] = quadro[i === FILM ? 'borgo' : i](i === AEREA || i === FINE ? clamp(T - 2 * i) : s, largo, tutta, asp, R); const m = 1 + 0.004 * sin(S.time * 0.21) - 0.004; hh *= m; x += 0.0022 * sin(S.time * 0.17);
    }
    if (spinta) { const f = fuoco(i); if (f) { x = mix(x, f[0], spinta * 0.42); y = mix(y, f[1], spinta * 0.42); } hh *= 1 - (f ? 0.30 : 0.10) * spinta; }
    const lato = i === RES && largo; const hw = hh * asp / R; const libero = vid ? 0.006 : 0.010;
    x += S.px * libero; y += S.py * libero * 0.6; y = clamp(y, hh, 1 - hh); x = lato ? min(x, 1 - hw) : clamp(x, rit[0] + hw, rit[0] + rit[1] - hw);
    return { x, y, hw, hh, k, vid, rit, lato };
  }
  function disegna(i, T, alfa, spinta, k) {
    const q = inquadra(i, T, spinta, k); const f = q.vid ? { t: film.tex, w: film.w, h: film.h } : foto[q.k]; const u = P.u;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, f.t);
    const M = q.vid ? scarto(posto(tempoFilm(T))) : UNO;
    gl.uniformMatrix3fv(u.uM, true, M); gl.uniform4f(u.uQ, q.x, q.y, q.hw, q.hh); gl.uniform2f(u.uPx, 1 / f.w, 1 / f.h); gl.uniform2f(u.uRit, q.rit[0], q.rit[1]); gl.uniform1f(u.uA, alfa); gl.uniform1f(u.uLato, q.lato ? 0.24 : 0);
    if (alfa < 1) gl.enable(gl.BLEND); else gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES, 0, 3); return q;
  }

  /* ---------- Cartellini ---------- */
  const labels = Array.from(root.querySelectorAll('[data-pin]')).map((el) => ({ el, k: el.dataset.pin, lab: el.querySelector('.volo__lab') }));
  function punto(k, t) {                                                 // dove si trova il luogo nel video, seguito fotogramma per fotogramma
    const L = film.punti && film.punti[k]; if (!L || t < L[0][0]) return null; let i = 0; while (i < L.length - 2 && L[i + 1][0] < t) i++;
    const [a, b] = [L[i], L[i + 1]]; const x = clamp((t - a[0]) / (b[0] - a[0]), 0, 1.6); return [mix(a[1], b[1], x), mix(a[2], b[2], x)];
  }
  function cartellini(i, T, q, forza) {
    const s = clamp(T - 2 * i); const t = q.vid ? tempoFilm(T) : 0;
    const quando = {
      [AEREA]: { res: ease((s - 0.62) / 0.25) },
      [FILM]: q.vid ? { cas: ease((t - 38.4) / 0.8), pal: ease((t - 39) / 0.8) } : { cas: 1, pal: 1 },
      [FINE]: verticale ? { res: 1 - ease((s - 0.15) / 0.2), pal: ease((s - 0.80) / 0.18) } : { res: ease((s - 0.3) / 0.3), pal: ease((s - 0.1) / 0.3) },
    }[i] || {};
    labels.forEach((l) => {
      const o = (quando[l.k] || 0) * forza; const w = o > 0.01 && (i === FILM ? (q.vid ? punto(l.k, t) : { cas: [0.44, 0.26], pal: [0.336, 0.502] }[l.k]) : LUOGHI[l.k]);
      let x; let y; let vis = !!w; if (vis) { x = (w[0] - q.x) / q.hw; y = (w[1] - q.y) / q.hh; vis = abs(x) < 0.97 && abs(y) < 0.97; }
      if (!vis) { if (l.vis !== false) { l.vis = false; l.el.style.opacity = 0; } return; }
      if (!l.vis) l.lab.classList.toggle('volo__lab--l', x > 0.2); l.vis = true;                       // il cartellino si apre dal lato dove c'e' posto
      l.el.style.opacity = (o * clamp((0.97 - abs(x)) / 0.08)).toFixed(3); l.el.style.transform = `translate3d(${((x * 0.5 + 0.5) * 100).toFixed(3)}cqw,${((y * 0.5 + 0.5) * 100).toFixed(3)}cqh,0)`;
    });
  }

  /* ---------- Tempo: lo scorrimento della pagina decide la scena e il punto del volo ---------- */
  const testo = (n) => root.querySelector(`[data-tappa="${n}"]`); const T_ = { res: testo('res'), borgo: testo('borgo'), pal: testo('pal'), fine: testo('fine') };
  const BORGO = 39.4;                                                    // secondi del video: da qui il castello e il borgo sono in quadro e arriva il testo
  let keys = []; let zone = {};
  function measure() {                                                   // una fotografia resta finche' il suo testo e' sullo schermo
    const top = root.getBoundingClientRect().top; const vh = innerHeight; const prima = innerWidth <= 900 || innerWidth < vh * 0.8 ? 0.18 : 0;
    const z = (el, p) => { const r = el.getBoundingClientRect(); return [r.top - top - vh * (0.95 + p), r.bottom - top - vh * 0.04]; };
    zone = { res: z(T_.res, prima), borgo: z(T_.borgo, 0), pal: z(T_.pal, prima) }; const fine = T_.fine.getBoundingClientRect().top - top;
    const b = S.b = 2 * FILM + clamp((BORGO - (film.da || 5.4)) / ((film.a || 43.2) - (film.da || 5.4)));
    keys = [[0, 0], [zone.res[0], 1], [zone.res[0], 2], [zone.res[1], 3], [zone.res[1], 4], [zone.borgo[0], b], [zone.pal[0], 5], [zone.pal[0], 6], [zone.pal[1], 7], [zone.pal[1], 8], [max(fine, zone.pal[1] + vh * 0.2), 9]];
    S.fo = null;
  }
  function timeline(d = 0) {
    const y = d - root.getBoundingClientRect().top; if (!keys.length || y <= 0) return 0;
    for (let i = 1; i < keys.length; i++) if (y < keys[i][0]) return mix(keys[i - 1][1], keys[i][1], (y - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));
    return 9;
  }
  const cera = (i) => (i === FILM ? film.su >= 0 || (!!foto.borgo && (!film.pronto || S.sc === FILM)) : !!foto[sorgente(i)]);
  function pronta(i, T) {                                                // si entra in una scena solo quando la sua immagine c'e' gia'; fino ad allora si resta su quella prima
    if (i === FILM && film.pronto && (i !== S.sc || S.pas)) chiedi(round(posto(tempoFilm(T))));
    if (cera(i)) return [i, T]; if (i === FILM && S.sc !== FILM) attesa(); let j = i - 1; while (j > 0 && !cera(j)) j--; return [j, 2 * j + 1];
  }
  function segui(dt) {
    let T = timeline(); let i = scenaDi(T); if (i !== S.sc) { T = timeline(innerHeight * (i > S.sc ? -0.012 : 0.012)); i = scenaDi(T); }         // un piccolo gioco, per non rimbalzare sul confine
    [i, T] = pronta(i, T);
    if (!S.pas && i !== S.sc) { S.pas = { da: S.sc, a: i, Ta: S.T, p: 0 }; S.sc = i; S.T = T; } else if (i === S.sc) {
      let d = (T - S.T) * (1 - exp(-dt * (i === FILM ? 6.5 : 5.2))); if (i === FILM && film.pronto) { const v = 13 * dt / (film.a - film.da); d = clamp(d, -v, v); }       // nel video la camera non supera una certa velocita'
      S.T += d; if (abs(T - S.T) < 1e-5) S.T = T;
    }
    if (S.pas) { S.pas.p += dt / DURATA * (i !== S.sc ? 2 : 1); if (S.pas.p >= 1) S.pas = null; }
    if (S.sc === FILM && film.su < 0) { S.riserva = true; S.scio = 0; } else if (S.riserva && !S.pas) {                                                // il video e' arrivato: prende il posto della fotografia in dissolvenza
      S.scio = S.sc === FILM ? S.scio + dt / 0.9 : 1; if (S.scio >= 1) S.riserva = false;
    }
    if (S.sc === FILM && film.pronto) { const F = posto(tempoFilm(S.T)); chiedi(clamp(round(F), 0, film.fin - 1)); }
  }
  // il video tarda: intanto si prepara la sua ultima inquadratura, cosi' il racconto va avanti lo stesso
  let att = 0; function attesa() { if (!att) att = performance.now(); else if (performance.now() - att > 1800 && !foto.borgo) { att = Infinity; carica('borgo').catch(() => {}); } }

  function frame() {
    resize(); appendi(); gl.viewport(0, 0, S.W, S.H);
    let forti; const pas = S.pas;
    if (pas) {                                                           // la scena prima avanza verso il suo soggetto mentre l'altra compare; all'indietro, lo stesso al contrario
      const giu = pas.a > pas.da; const q = giu ? pas.p : 1 - pas.p; const [lo, hi] = giu ? [pas.da, pas.a] : [pas.a, pas.da]; const [Tl, Th] = giu ? [pas.Ta, S.T] : [S.T, pas.Ta]; const w = ease((q - 0.32) / 0.36);
      const ql = disegna(lo, Tl, 1, ease(q)); const qh = w > 0 ? disegna(hi, Th, w, 0) : null;
      forti = w < 0.5 ? [lo, Tl, ql, clamp(1 - w * 4)] : [hi, Th, qh, clamp(w * 4 - 3)];
    } else {
      forti = [S.sc, S.T, disegna(S.sc, S.T, 1, 0), 1];
      if (S.riserva && S.scio > 0 && film.su >= 0) { const w = ease(S.scio); const q = disegna(FILM, S.T, w, 0, FILM); forti = w < 0.5 ? [...forti.slice(0, 3), 1 - w * 2] : [FILM, S.T, q, w * 2 - 1]; }
    }
    cartellini(...forti);
    const st = root.style; const ombra = (S.sc === AEREA && !pas ? 1 - ease((S.T - 0.35) / 0.5) : 0).toFixed(3); const w = pas ? ease((pas.p - 0.32) / 0.36) : 1; const con = (i) => (i === PAL ? 1 : i === FILM ? ease((S.T - S.b + 0.04) / 0.04) : 0);
    const lato = ((con(S.sc) * w) + (pas ? con(pas.da) * (1 - w) : 0)).toFixed(3); const fine = (S.sc === FINE ? w * ease((S.T - 8.3) / 0.4) : 0).toFixed(3);
    if (S.om !== ombra) { S.om = ombra; st.setProperty('--ombra', ombra); } if (S.la !== lato) { S.la = lato; st.setProperty('--lato', lato); } if (S.fi !== fine) { S.fi = fine; st.setProperty('--fine', fine); }
    const salta = S.sc === FILM && !(pas && pas.p < 0.6); if (salta !== S.sa) { S.sa = salta; root.classList.toggle('in-volo', salta); }
  }

  // se il dispositivo fatica si riduce un poco la definizione; se pero' ridurla non serve (per esempio con il risparmio energetico, che dimezza
  // da solo i fotogrammi) si torna subito alla definizione piena e non se ne parla piu'
  function adatta(ms) {
    if (ms > 90 && ++S.lenti > 2) { off(); return; } if (S.fisso) return;
    if (S.prova) { const { q, ms: m0 } = S.prova; S.prova = null; if (ms > m0 * 0.86) { S.q = q; S.fisso = true; return; } }
    if (ms > 24 && S.q > 1.3) { S.prova = { q: S.q, ms }; S.q = max(1.2, S.q * (ms > 45 ? 0.7 : 0.82)); }
  }
  let last = 0; let hist = [];
  function tick(now) {
    if (!running) return; requestAnimationFrame(tick);
    const raw = now - last; const dt = min(0.1, raw / 1000 || 0.016); last = now; S.time += dt; const kk = 1 - exp(-dt * 3.2); S.px += (S.tx - S.px) * kk; S.py += (S.ty - S.py) * kk;
    const prima = S.pas; segui(dt); frame();
    if (raw > 0 && raw < 400 && !prima) { hist.push(raw); if (hist.length >= 50) { const a = hist.sort((p, q) => p - q)[25]; hist = []; adatta(a); } } else if (prima) hist = [];
  }
  S.lenti = 0;
  const start = () => { if (running || !S.ready || document.hidden || !S.visible) return; running = true; last = performance.now(); hist = []; requestAnimationFrame(tick); };

  // il titolo sfuma appena si parte
  const titolo = root.querySelector('.volo__title'); const piede = root.querySelector('.volo__hero .bb-foot');
  const fade = () => { if (!root.classList.contains('is-live')) return; const y = clamp(scrollY / innerHeight); const o = (1 - ease((y - 0.16) / 0.34)).toFixed(3); if (o === S.fo) return; S.fo = o; [titolo, innerWidth > 900 && innerWidth > innerHeight * 0.8 ? piede : null].forEach((el) => { if (el) { el.style.opacity = o; el.style.visibility = o < 0.01 ? 'hidden' : ''; } }); };
  addEventListener('scroll', fade, { passive: true });

  /* ---------- "Vola sulla Marina": la pagina scorre da sola lungo tutto il volo; qualsiasi gesto la ferma ---------- */
  const cue = root.querySelector('.volo__cue');
  if (cue) cue.addEventListener('click', (e) => {
    if (!S.ready || !keys.length) return; e.preventDefault();
    const y0 = root.getBoundingClientRect().top + scrollY; const da = scrollY; const [r0, r1] = zone.res; const b = mix(zone.borgo[0], zone.borgo[1], 0.40);
    const passi = [[mix(r0, r1, 0.42), 3.4, 1.5], [r1 + innerHeight * 0.03, 1.6, 0.6], [zone.borgo[0], 19, 0], [b, 3.2, 0]].map(([y, d, h]) => [y0 + y, d, h]);     // dove, in quanti secondi, quanto ci si ferma
    let go = true; const gesti = ['wheel', 'touchstart', 'keydown', 'pointerdown']; const halt = () => { go = false; gesti.forEach((n) => removeEventListener(n, halt)); }; gesti.forEach((n) => addEventListener(n, halt, { passive: true }));
    let i = 0; let a = da; let t = 0; let l = performance.now();
    const passo = (now) => {
      if (!go) return; t += min(0.05, (now - l) / 1000); l = now; const [y, d, h] = passi[i]; const x = clamp(t / d); const dolce = i === 2 ? (x < 0.08 ? x * x / 0.16 : x - 0.04) / 0.96 : i === 3 ? 1 - (1 - x) ** 2 : ease(x);
      scrollTo({ top: mix(a, y, dolce), behavior: 'instant' }); if (t >= d + h) { a = y; t = 0; i++; } if (i < passi.length) requestAnimationFrame(passo); else halt();
    };
    requestAnimationFrame(passo);
  });

  /* ---------- Avvio ---------- */
  async function init() {
    P = programma(); await carica(AEREA); measure(); if (gl.getError() || gl.isContextLost()) throw new Error('webgl');
    S.ready = true; [S.sc, S.T] = pronta(scenaDi(timeline()), timeline()); S.time = 20; frame(); root.classList.add('is-live'); start();
    const resto = async () => { await carica(RES).catch(() => {}); const v = apriFilm().then(measure).catch((err) => { film.rotto = true; if (debug) console.error(err); return carica('borgo'); }); await carica(PAL).catch(() => {}); await v; if (debug) await film.scarico; S.tutto = true; };
    if (debug) await resto(); else if ('requestIdleCallback' in window) requestIdleCallback(resto, { timeout: 900 }); else setTimeout(resto, 400);
  }
  if (matchMedia('(pointer: fine)').matches) root.addEventListener('pointermove', (e) => { const r = stage.getBoundingClientRect(); S.tx = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1); S.ty = clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1); }, { passive: true });
  new IntersectionObserver(([e]) => { S.visible = e.isIntersecting; if (S.visible) start(); else stop(); }, { rootMargin: '10% 0px' }).observe(root);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
  addEventListener('resize', () => { measure(); if (S.ready && !running) frame(); });
  addEventListener('load', measure); if ('ResizeObserver' in window) new ResizeObserver(measure).observe(root);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); off(); });
  if (debug) window.volo = { S, film, foto, FOTO, frame, segui, timeline, measure, scenaDi, chiedi, posto, tempoFilm, inquadra, LUOGHI, stop, start, gl, get zone() { return zone; }, get keys() { return keys; } };
  const boot = () => init().catch((err) => { if (debug) console.error(err); off(); });
  if (debug || document.readyState === 'complete') boot(); else addEventListener('load', () => setTimeout(boot, 60));
})();
