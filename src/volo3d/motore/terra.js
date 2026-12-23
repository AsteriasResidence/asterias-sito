  /* ---------- Dintorni: terreno, edifici estrusi, orizzonte ---------- */
  const vao9 = (v, i) => {
    const a = gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 36, k * 12); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW); gl.bindVertexArray(null); return { a, n: i.length };
  };
  const unpack = (u, o, w, h) => {                                     // griglia di interi con predittore planare
    const N = w * h; const q = new Int32Array(N);
    for (let i = 0, y = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const zz = u[o + i] | (u[o + N + i] << 8); q[i] = ((x ? q[i - 1] : 0) + (y ? q[i - w] : 0) - (x && y ? q[i - w - 1] : 0) + ((zz >>> 1) ^ -(zz & 1))) & 0xffff; }
    return q;
  };
  async function loadTerra(name) {
    const { m, u, o: o0 } = await unzip(name); let o = o0; const { nx, ny, passo: P } = m;
    const q = unpack(u, o, nx, ny); o += 2 * nx * ny; const V = new Float32Array(nx * ny * 9); const z = (i) => q[i] / 20 - 20;
    for (let j = 0, i = 0; j < ny; j++) for (let x = 0; x < nx; x++, i++) {
      const k = i * 9; const l = z(x ? i - 1 : i); const r = z(x < nx - 1 ? i + 1 : i); const a = z(j ? i - nx : i); const b = z(j < ny - 1 ? i + nx : i); const n = norm([l - r, b - a, 2 * P]);
      V[k] = m.x0 + x * P; V[k + 1] = m.y1 - j * P; V[k + 2] = z(i); V[k + 3] = n[0]; V[k + 4] = n[1]; V[k + 5] = n[2];
    }
    const I = [];
    for (let j = 0; j < ny - 1; j++) for (let x = 0; x < nx - 1; x++) { const a = j * nx + x; if (max(q[a], q[a + 1], q[a + nx], q[a + nx + 1]) < 376) continue; I.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); }
    m.suolo = vao9(V, new Uint32Array(I)); m.area = [m.x0 + 14, m.y1 - (ny - 1) * P + 14, m.x0 + (nx - 1) * P - 14, m.y1 - 14];
    // edifici: pareti e tetti
    const s16 = (n) => { const r = new Int16Array(u.slice(o, o + n * 2).buffer); o += n * 2; return r; };
    const hd = s16(m.edifici * 8); const vb = s16(m.vert * 2); const tb = u.subarray(o, o + m.tri); o += m.tri; const B = []; const BI = []; let vi = 0; let ti = 0; let k = 0;
    for (let e = 0; e < m.edifici; e++) {
      const [n, nt, za, zb, r, g, b] = hd.subarray(e * 8, e * 8 + 7); const c = [r / 255, g / 255, b / 255]; const z0 = za / 20; const z1 = zb / 20; const p = []; for (let i = 0; i < n; i++) p.push([vb[(vi + i) * 2] / 20, vb[(vi + i) * 2 + 1] / 20]); vi += n;
      for (let i = 0; i < n; i++) { const a = p[i]; const d = p[(i + 1) % n]; const l = hypot(d[0] - a[0], d[1] - a[1]) || 1; const N = [(d[1] - a[1]) / l, -(d[0] - a[0]) / l, 0]; B.push(...a, z0, ...N, ...c, ...d, z0, ...N, ...c, ...d, z1, ...N, ...c, ...a, z1, ...N, ...c); BI.push(k, k + 1, k + 2, k, k + 2, k + 3); k += 4; }
      p.forEach((a) => B.push(...a, z1, 0, 0, 1, ...c)); for (let i = 0; i < nt * 3; i++) BI.push(k + tb[ti + i]); ti += nt * 3; k += n;
    }
    m.case = vao9(new Float32Array(B), new Uint32Array(BI));
    // orizzonte: anelli sempre piu' larghi attorno a Pizzo
    const { nr, na, r } = m.lont; const f = unpack(u, o, na, nr); o += 2 * nr * na; const col = [0, 1, 2].map(() => { const c = new Uint8Array(nr * na); for (let j = 0, i = 0; j < nr; j++) { let a = 0; for (let x = 0; x < na; x++, i++) { a = (a + u[o + i]) & 255; c[i] = a; } } o += nr * na; return c; });
    const F = new Float32Array(nr * na * 9); const pos = (j, x) => { const a = rad(((x % na) + na) % na * 360 / na); return [r[j] * sin(a), r[j] * cos(a), f[j * na + ((x % na) + na) % na] / 4 - 600]; };
    for (let j = 0, i = 0; j < nr; j++) for (let x = 0; x < na; x++, i++) { const p = pos(j, x); let n = norm(cross(sub(pos(j, x + 1), pos(j, x - 1)), sub(pos(min(j + 1, nr - 1), x), pos(max(j - 1, 0), x)))); if (n[2] < 0) n = n.map((v) => -v); F.set([...p, ...n, col[0][i] / 255, col[1][i] / 255, col[2][i] / 255], i * 9); }
    const FI = []; for (let j = 0; j < nr - 1; j++) for (let x = 0; x < na; x++) { const a = j * na + x; const b = j * na + (x + 1) % na; if (max(F[a * 9 + 2], F[b * 9 + 2], F[(a + na) * 9 + 2], F[(b + na) * 9 + 2]) < 0) continue; FI.push(a, a + na, b, b, a + na, b + na); }
    m.colline = vao9(F, new Uint32Array(FI)); return m;
  }
