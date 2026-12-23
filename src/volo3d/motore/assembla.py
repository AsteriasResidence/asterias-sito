import re
V=open('vecchio.js',encoding='utf-8').read().split('\n'); L=lambda a,b: '\n'.join(V[a-1:b])+'\n'      # righe comprese
R=lambda n: open(n,encoding='utf-8').read()
def sost(s,a,b,n=1): assert s.count(a)>=1,('manca',a[:90]); return s.replace(a,b) if n==0 else s.replace(a,b,n)
testa=L(1,47)
testa=sost(testa,""" * La veduta aerea reale è stata trasformata in un modello tridimensionale (img/3d/pizzo.bin):
 * quote, tetti, facciate, alberi, molo e scogliera. Qui il modello viene disegnato dal vivo con
 * WebGL2, senza librerie esterne: camera in volo guidata dallo scorrimento, mare in movimento,
 * barche, gabbiani, auto, luce che passa dal giorno al tramonto alla notte.""",""" * Pizzo com'è: le quote vengono dal rilievo laser del Ministero dell'Ambiente, le piante degli edifici
 * da OpenStreetMap, i colori dalla veduta aerea reale e dall'ortofoto ufficiale. La camera resta
 * vicina al punto di scatto, così in ogni momento si vede la foto vera, con la profondità vera.
 * Le fotografie ravvicinate (castello, Marina, Residence, palazzo) si vedono intere e non ritoccate,
 * alla piena definizione dello schermo; da una scena all'altra si passa in un secondo, da soli.
 * Unità: metri, x est, y nord, z quota. Disegnato dal vivo con WebGL2, senza librerie esterne:
 * mare in movimento, barche, gabbiani, auto, luce che va dal giorno al tramonto all'ora blu.""")
mare=L(91,137)
a=mare.index("vec3 sky(vec3 d){"); b=mare.index("vec2 sl(vec2 q)"); mare=mare[:a]+mare[b:]
mare=sost(mare,"${COMMON}\n","${COMMON}${SKY}\n")
mare=sost(mare,"texture(uExt,clamp((t-uExtR.xy)/uExtR.zw,0.,1.)).rgb","texture(uExt,clamp((p-uExtR.xy)*uExtR.zw,0.,1.)).rgb")
mare=sost(mare,"vec2 lng=sl(p/210.","if(px<.35)s+=sl(p/2.7+uTime*vec2(.070,.050))*.55*(1.-px/.35);vec2 lng=sl(p/210.")
mare=sost(mare,"*mix(.50,1.,sh);","*mix(.50,1.,sh);{float calma=mix(.30,1.,smoothstep(.02,.34,normalize(uCam-vP).z))/(1.+px*.50);s*=calma;}")
mare=sost(mare,"c+=uSunCol*g1*1.7*cl","c+=uSunCol*g1*smoothstep(.17,.44,px)*1.7*cl")
i=mare.index("float F=.02+.98*pow(1.-max(dot(N,Vv),0.),5.);"); mare=sost(mare,"float F=.02+.98*pow(1.-max(dot(N,Vv),0.),5.);","float Fm=.02+.56*pow(1.-clamp(Vv.z+.05,0.,1.),5.);float F=mix(Fm*(1.+clamp(rip*1.6,-.55,1.1)),.02+.98*pow(1.-max(dot(N,Vv),0.),5.),smoothstep(.22,.55,px)*smoothstep(.16,.42,Vv.z)*.6);")      # riflesso medio di una superficie increspata
mezzo1=L(138,168); velo=L(181,187); util=L(188,264); modello=L(265,361)
modello=sost(modello,"""  async function loadModel(name) {
    const r = await fetch(base + name + ver);
    if (!r.ok) throw new Error(name);
    const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const n = new DataView(buf).getUint32(0, true);
    const m = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
    const u = new Uint8Array(buf);
    let o = 4 + n;""","""  async function unzip(name) {
    const r = await fetch(base + name + ver);
    if (!r.ok) throw new Error(name);
    const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const n = new DataView(buf).getUint32(0, true);
    return { m: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), u: new Uint8Array(buf), o: 4 + n };
  }
  async function loadModel(name) {
    const { m, u, o: o0 } = await unzip(name); let o = o0;""")
# niente piu' bordi specchiati: oltre la foto ci sono i dintorni veri
a=modello.index("    // oltre i bordi della foto il terreno prosegue specchiato"); b=modello.index("    const V = new Float32Array((N + extra) * 5);"); modello=modello[:a]+modello[b:]
modello=sost(modello,"new Float32Array((N + extra) * 5)","new Float32Array(N * 5)"); modello=sost(modello,"new Uint32Array((nb + extraQ) * 6)","new Uint32Array(nb * 6)")
a=modello.index("    let at = N;\n    sides.forEach((e) => {"); b=modello.index("    const vao = (v, i) => {"); modello=modello[:a]+modello[b:]
modello=sost(modello,"    m.tS = t;\n    return m;","    m.tS = t; m.Z = Z;\n    m.R3 = new Float32Array([m.R[0][0], m.R[1][0], m.R[2][0], m.R[0][1], m.R[1][1], m.R[2][1], m.R[0][2], m.R[1][2], m.R[2][2]]);\n    return m;")
cam=L(362,377)
cam=sost(cam,"const hw = hh * asp; const n = 4; const fa = 9000;","const hw = hh * asp; const n = 1.5; const fa = 90000;")
cam=sost(cam,"return { pos, F, r, u: d.map((v) => -v), f, hh,","return { pos, F, r, u: d.map((v) => -v), f, hh, fr: [hw / f, hh / f, xc / f, yc / f],")
cam=sost(cam,"   * pos: posizione; az/el: direzione dello sguardo; sx, sy: spostamento dell'inquadratura in pixel della foto; hh: mezza altezza inquadrata */","   * pos: posizione; yaw, pitch, roll: sguardo; f: focale; xc, yc: decentramento e hh: mezza altezza inquadrata, nelle stesse unità di f */")
solidi=L(378,471)
solidi=sost(solidi,"let P; let tex = {}; let town; let foto = {}; let solids; let lights = []; let roads = []; let glowVAO; let fboA; let regia;","let P; let tex = {}; let town; let terra = null; const foto = {}; let solids; let lights = []; let roads = []; let glowVAO; let fboA;")
luce=L(472,479)
luce=sost(luce,"const haze = [mix(mix(0.62, 0.62, g), 0.012, n) + 0.05 * dusk, mix(mix(0.74, 0.47, g), 0.020, n) + 0.06 * dusk, mix(mix(0.84, 0.44, g), 0.048, n) + 0.12 * dusk];","const haze = [mix(mix(0.60, 0.62, g), 0.012, n) + 0.05 * dusk, mix(mix(0.755, 0.47, g), 0.020, n) + 0.06 * dusk, mix(mix(0.88, 0.44, g), 0.048, n) + 0.12 * dusk];")
vita=L(535,568)
vita=sost(vita,"[[1156, 277], [1205, 295], [1262, 315], [1300, 325], [1334, 335], [1377, 348], [1415, 361], [1455, 374], [1505, 391]]","[[1156, 277], [1205, 295], [1262, 315], [1300, 325], [1330, 334]]")
vita=sost(vita,"[1150, 524], [1230, 541], [1320, 560], [1420, 583]]","[1150, 524], [1230, 541], [1326, 561]]")
vita=sost(vita,"function updateGlow() {","function updateGlow(auto) {"); vita=sost(vita,"    cars.forEach((c) => { if (!c.on) return; const f = c.d;","    if (auto) cars.forEach((c) => { if (!c.on) return; const f = c.d;")
tempo=L(714,742); print(V[741][:80]); print(V[742][:80]); print(V[743][:80])
fine=L(783,len(V)); print(V[784][:80],'|',V[785][:80],'|',V[786][:90])
fine=sost(fine,"keys.find((q) => q[1] > 1.5)","keys.find((q) => q[1] > 0.9)")
fine=sost(fine,"const k = keys.find((q) => q[1] > 0.9); if (!S.ready || !k) return;","if (!S.ready || !zone.length) return; const arrivo = mix(zone[0][0], zone[0][1], 0.45);")
fine=sost(fine,"+ scrollY + k[0]; const t0","+ scrollY + arrivo; const t0")
fine=sost(fine,"get town() { return town; }, get foto() { return foto; }, stop, start, tex, gl };","get town() { return town; }, get terra() { return terra; }, get chiavi() { return chiavi; }, foto, stop, start, tex, gl, regia, direct, SCENE, segui, scenaDi };")
a=fine.index("  const vista = (o) => {"); b=fine.index("  if (debug) window.volo"); fine=fine[:a]+'''  const vista = (o) => {                                               // hh, x, y in pixel della foto aerea; h: ora (0 giorno, 1 tramonto, 2 notte)
    resize(); live(S.time); const asp = S.W / S.H; const m = town; const L = light(o.h);
    const cam = inquadra([m.C[0] + (o.dx || 0), m.C[1] + (o.dy || 0), m.C[2] + (o.dz || 0), m.yaw + rad(o.az || 0), m.pitch + rad(o.el || 0), m.roll, log(o.hh / m.f), (o.x - m.cx) / m.f, (o.y - m.cy) / m.f, log(560), 0, 0, 0], asp, 0, 0, 0); S.cam = cam;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, S.W, S.H); gl.clearColor(...L.haze.map((q) => q ** (1 / 2.2)), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); drawTown(cam, L, 1); gl.finish();
    return (o.pins || []).map(([x, y, up]) => { const w = m.at(x, y); w[2] += up; const p = project(cam, w); return [(p[0] * 0.5 + 0.5) * 100, (0.5 - p[1] * 0.5) * 100]; });
  };
'''+fine[b:]
sky="  const VS_SKY = `out vec2 vT;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vT=p*.5+.5;gl_Position=vec4(p,1.,1.);}`;\n"
out=testa+R('shader_nuovi.js')+"\n"+mare+mezzo1+sky+R('shader_foto.js')+velo+util+modello+"\n"+R('terra.js')+"\n"+cam+solidi+luce+R('disegno.js')+R('foto.js')+"\n"+vita+"\n"+R('regia.js')+R('tempo.js')+"\n"+R('avvio.js')+"\n"+fine
open('pizzo3d.js','w',encoding='utf-8').write(out); print(len(out))
