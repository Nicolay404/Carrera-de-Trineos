// Escenario: cielo, terreno, pista y decoración de cada tema.
import * as THREE from 'three';
import { at, gap, HALF_WIDTH, landmarks, rng } from './track.js';
import { buildSky, placeSites } from './scenery.js';

export const THEMES = {
  dia: { top: 0x4d9fdc, low: 0xd6ecfa, fog: 0xd3e8f6, near: 90, far: 330, sun: 0xfff1d6, sunI: 2.5, amb: 1.5, skyC: 0xdcefff, ground: 0x9fb9d0, snow: 0xf2f8fd, road: 0x69727f, dir: [60, 90, 30], flakes: 260 },
  atardecer: { top: 0x5a5fae, low: 0xffb98a, fog: 0xf0b9a0, near: 80, far: 310, sun: 0xffb070, sunI: 2.7, amb: 1.25, skyC: 0xffd9c4, ground: 0x8a86b8, snow: 0xf6e9ec, road: 0x7b8fa6, dir: [80, 38, -50], flakes: 160 },
  noche: { top: 0x0a1535, low: 0x27507c, fog: 0x1d3c62, near: 60, far: 260, sun: 0xa9c8ff, sunI: 1.5, amb: 1.25, skyC: 0x8fb4ff, ground: 0x2b4468, snow: 0xb9cfe8, road: 0x46536b, dir: [-50, 80, 40], flakes: 320 },
  dulce: { top: 0xb06fd0, low: 0xffcfe2, fog: 0xf7c6dc, near: 80, far: 300, sun: 0xfff0e0, sunI: 2.4, amb: 1.45, skyC: 0xffe4f2, ground: 0xc79ac6, snow: 0xfff0f6, road: 0x8a5a78, dir: [40, 80, 60], flakes: 200 },
  ventisca: { top: 0x8fa5b8, low: 0xdfe8ef, fog: 0xd4dfe8, near: 35, far: 170, sun: 0xeaf2ff, sunI: 1.5, amb: 1.75, skyC: 0xe8f1fa, ground: 0x8ea4b8, snow: 0xeaf1f7, road: 0x667281, dir: [30, 90, -20], flakes: 1100 },
};

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

let dotTex;
/** Textura redonda para copos y chispas. */
export function dot() {
  if (dotTex) return dotTex;
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.arc(16, 16, 14, 0, 7); g.fill();
  return (dotTex = new THREE.CanvasTexture(c));
}

/** Agrupa copias por tramos para que la cámara descarte lo que no ve. */
export function scatter(scene, source, spots, { shadow = false, sector = 90 } = {}) {
  const groups = new Map();
  for (const s of spots) {
    const key = `${Math.floor(s.x / sector)},${Math.floor(s.z / sector)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  for (const list of groups.values()) for (const mesh of source) {
    const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, list.length);
    list.forEach((s, i) => im.setMatrixAt(i, _m.compose(_p.set(s.x, s.y, s.z), _q.setFromAxisAngle(UP, s.h || 0), _s.setScalar(s.k || 1))));
    im.castShadow = shadow; im.computeBoundingSphere(); im.matrixAutoUpdate = false;
    scene.add(im);
  }
}

function ribbon(t, rows, colorOf, skip) {
  // Vértices propios por metro de pista: así cada banda de color queda nítida.
  const pos = [], col = [], idx = [], c = new THREE.Color(), w = rows.length;
  for (let i = 0; i < t.N; i++) {
    if (skip?.(i)) continue;
    const v0 = pos.length / 3;
    for (const k of [i, (i + 1) % t.N]) for (let j = 0; j < w; j++) {
      const p = at(t, k, rows[j][0]);
      pos.push(p.x, p.y + rows[j][1], p.z); c.set(colorOf(i, j)); col.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < w - 1; j++) { const a = v0 + j, b = a + w; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function buildWorld(scene, t, el) {
  const th = THEMES[t.def.theme], r = rng(t.def.seed * 13);
  scene.fog = new THREE.Fog(th.fog, th.near, th.far);
  scene.add(new THREE.HemisphereLight(th.skyC, th.ground, th.amb));

  // Cielo
  const sky = new THREE.SphereGeometry(700, 24, 12), sc = [], a = new THREE.Color(th.low), b = new THREE.Color(th.top), c = new THREE.Color();
  for (let i = 0; i < sky.attributes.position.count; i++) { c.lerpColors(a, b, Math.min(1, Math.max(0, sky.attributes.position.getY(i) / 330)) ** 0.7); sc.push(c.r, c.g, c.b); }
  sky.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
  const dome = new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  dome.renderOrder = -10; scene.add(dome);
  const live = []; // lo que se anima

  // Centro y tamaño
  const xs = [Math.min(...t.x), Math.max(...t.x)], zs = [Math.min(...t.z), Math.max(...t.z)];
  const cx = (xs[0] + xs[1]) / 2, cz = (zs[0] + zs[1]) / 2, size = Math.max(xs[1] - xs[0], zs[1] - zs[0]) + 260;

  // Terreno: sigue la altura de la pista más cercana y se ondula al alejarse.
  const coarse = []; for (let i = 0; i < t.N; i += 5) coarse.push(i);
  const nearest = (x, z) => { let d = Infinity, k = 0; for (const i of coarse) { const q = (t.x[i] - x) ** 2 + (t.z[i] - z) ** 2; if (q < d) { d = q; k = i; } } return [Math.sqrt(d), k]; };
  const { puente, tunel } = landmarks(t), bridge = at(t, puente), inBridge = (i, m = 12) => gap(t, i, puente) <= m, inTunnel = (i, m = 14) => gap(t, i, tunel) <= m;
  const sites = placeSites(t, el, nearest, (i, m) => inBridge(i, 16 + m) || inTunnel(i, 14 + m), [cx, cz]);
  const smooth = (v) => { const q = Math.min(1, Math.max(0, v)); return q * q * (3 - 2 * q); };
  const ground = (x, z) => {
    const g = hill(x, z);
    // Explanada bajo cada construcción, para que ninguna quede colgando.
    for (const s of sites) { const q = Math.hypot(x - s.x, z - s.z); if (q < s.r + 16) g.y += (s.y - 0.3 - g.y) * smooth((s.r + 16 - q) / 12); }
    // Cañón bajo el puente.
    if (gap(t, g.k, puente) < 60) {
      const dx = x - bridge.x, dz = z - bridge.z, a = Math.abs(dx * t.tx[puente] + dz * t.tz[puente]), l = Math.abs(dx * t.tz[puente] - dz * t.tx[puente]);
      g.y += (bridge.y - 7.5 - g.y) * smooth((15 - a) / 7) * smooth((62 - l) / 18);
    }
    return g;
  };
  const hill = (x, z) => {
    const [d, k] = nearest(x, z), f = Math.min(1, Math.max(0, (d - 14) / 60));
    const hills = 5 + 6 * Math.sin(x * 0.021 + 1) * Math.cos(z * 0.024) + 3 * Math.sin(x * 0.06 + z * 0.045);
    return { d, k, y: t.y[k] - 1.1 * (1 - f) + (th === THEMES.atardecer ? Math.max(0, d - 70) * 0.05 : hills) * f * f };
  };
  const cells = 110, geo = new THREE.PlaneGeometry(size, size, cells, cells).rotateX(-Math.PI / 2), pa = geo.attributes.position;
  for (let i = 0; i < pa.count; i++) { const x = pa.getX(i) + cx, z = pa.getZ(i) + cz; pa.setXYZ(i, x, ground(x, z).y + (r() - 0.5) * 0.35, z); }
  const flat = geo.toNonIndexed(); flat.computeVertexNormals();
  const land = new THREE.Mesh(flat, new THREE.MeshLambertMaterial({ color: th.snow })); land.receiveShadow = true; scene.add(land);

  // Pista, bordillos de caramelo, hombro y banco de nieve
  const road = new THREE.Color(th.road), road2 = road.clone().multiplyScalar(0.93), W = HALF_WIDTH;
  const planks = [0x9a6a3e, 0x86572f, 0xa87546].map((h) => new THREE.Color(h).lerp(road, 0.15));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const add = (g) => { const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m); };
  add(ribbon(t, [[W, 0.02], [W * 0.5, 0.03], [0, 0.04], [-W * 0.5, 0.03], [-W, 0.02]], (i) => (inBridge(i) ? planks[i % 3] : Math.floor(i / 6) % 2 ? road : road2)));
  for (const s of [1, -1]) {
    const e = (list) => (s > 0 ? list : list.reverse());
    add(ribbon(t, e([[s * (W + 0.75), 0.02], [s * (W + 0.55), 0.13], [s * (W + 0.1), 0.13], [s * (W - 0.05), 0.03]]), (i) => (Math.floor(i / 3) % 2 ? 0xd62f2c : 0xf7f3ec)));
    add(ribbon(t, e([[s * 14.5, -1.6], [s * 11.4, 0.5], [s * 10.6, 1.05], [s * 9.9, 0.85], [s * 9.2, 0.02], [s * (W + 0.7), 0.0]]), (i, j) => new THREE.Color(th.snow).multiplyScalar(0.97 + (j % 2) * 0.02), (i) => inBridge(i, 11)));
    const line = new THREE.Color(0xf4f7fa);
    add(ribbon(t, e([[s * (W - 0.35), 0.055], [s * (W - 0.55), 0.055]]), () => line));
  }
  // Línea de meta
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 32; const g2 = cv.getContext('2d');
  for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g2.fillStyle = (i + j) % 2 ? '#1c1c20' : '#f5f5f5'; g2.fillRect(i * 8, j * 8, 8, 8); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter;
  const meta = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, 3).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex }));
  const p0 = at(t, 0); meta.position.set(p0.x, p0.y + 0.075, p0.z); meta.rotation.y = p0.h; meta.receiveShadow = true; scene.add(meta);
  scatter(scene, el.Arco, [{ ...p0, y: p0.y - 0.2, h: p0.h + Math.PI, k: 1.42 }], { shadow: true });

  // Decoración junto a la pista
  const side = (i, lat, face = 0) => { const p = at(t, i, lat); return { x: p.x, y: p.y, z: p.z, h: p.h + face }; };
  const clear = (x, z, d) => nearest(x, z)[0] > d;
  const free = (x, z, m = 1) => sites.every((s) => Math.hypot(x - s.x, z - s.z) > s.r + m);
  const fences = [], tyres = [], signs = [], poles = [], fest = [], pines = [];
  for (let i = 30; i < t.N - 20; i += 4) {
    if (inBridge(i, 14) || inTunnel(i, 15)) continue;
    const k = t.curv[i], s = -Math.sign(k) || 1;
    if (Math.abs(k) > 0.022) { if (i % 8 === 2 || i % 8 === 6) tyres.push({ ...side(i, s * 10.1), y: t.y[i] + 0.5 }); }
    else if (Math.floor(i / 60) % 2) fences.push({ ...side(i, 10.3, -Math.PI / 2), y: t.y[i] + 0.75 }, { ...side(i, -10.3, Math.PI / 2), y: t.y[i] + 0.75 });
  }
  let last = -99;
  for (let i = 40; i < t.N - 40; i++) if (Math.abs(t.curv[i]) > 0.024 && Math.abs(t.curv[i - 1]) <= 0.024 && i - last > 70 && !inBridge(i - 14, 16) && !inTunnel(i - 14, 18)) {
    last = i; const s = Math.sign(t.curv[i]), p = side(i - 14, -s * 11.4, Math.PI);
    signs.push({ ...p, left: s > 0, y: p.y + 0.3, k: 1.25 });
  }
  for (let i = 25; i < t.N; i += 75) { if (inBridge(i, 16) || inTunnel(i, 17)) continue; const s = (i / 25) % 2 ? 1 : -1, p = side(i, s * 12.2, s > 0 ? -Math.PI / 2 : Math.PI / 2); if (free(p.x, p.z, 0.5)) poles.push(p); }
  for (const f of [0.25, 0.5, 0.75]) for (const s of [1, -1]) if (!inBridge(f * t.N, 16) && !inTunnel(f * t.N, 18) && free(at(t, f * t.N, s * 13).x, at(t, f * t.N, s * 13).z)) fest.push({ ...side(f * t.N, s * 13), y: t.y[Math.round(f * t.N)] - 0.5, k: 1.35 });
  for (let n = 0; n < 2500 && pines.length < (t.def.theme === 'noche' ? 330 : 250); n++) {
    const i = Math.floor(r() * t.N), p = at(t, i, (r() < 0.5 ? -1 : 1) * (16 + r() ** 2.2 * 62));
    if (clear(p.x, p.z, 15) && free(p.x, p.z, 2) && !inBridge(i, 17) && !(inTunnel(i, 20) && nearest(p.x, p.z)[0] < 22)) pines.push({ x: p.x, z: p.z, y: ground(p.x, p.z).y - 0.7, h: r() * 6, k: 0.8 + r() * 0.9 });
  }
  scatter(scene, el.Cerca, fences); scatter(scene, el.Llantas, tyres); scatter(scene, el.Farolas, poles); scatter(scene, el.ArbolFestivo, fest, { shadow: true }); scatter(scene, el.Pino, pines);
  // La flecha del modelo apunta a la derecha del que llega; a la izquierda se refleja.
  scatter(scene, el.Flecha, signs.filter((s) => !s.left));
  const mirror = el.Flecha.map((m) => {
    const g = m.geometry.clone(), P = g.attributes.position, Nn = g.attributes.normal, ix = g.index.array.slice();
    // Se reflejan solo la tabla y las luces; el texto se quita para no leerse al revés.
    for (let i = 0; i < P.count; i++) { P.setX(i, -P.getX(i)); Nn.setX(i, -Nn.getX(i)); }
    for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
    const uv = g.attributes.uv, keep = [], inArrow = (v) => uv.getX(v) > 0.25 && uv.getX(v) < 0.5 && uv.getY(v) < 0.125;
    for (let i = 0; i < ix.length; i += 3) if (!(inArrow(ix[i]) && inArrow(ix[i + 1]) && inArrow(ix[i + 2]))) keep.push(ix[i], ix[i + 1], ix[i + 2]);
    g.setIndex(keep); return { geometry: g, material: m.material };
  });
  scatter(scene, mirror, signs.filter((s) => s.left));

  // Puente sobre el río congelado, túnel de hielo y arcos de luces
  scatter(scene, el.PuenteTramo, [-10, -6, -2, 2, 6, 10].map((k) => at(t, puente + k)), { shadow: true });
  // Montículos que rematan el banco de nieve donde empieza el puente.
  const heap = new THREE.IcosahedronGeometry(1, 1).scale(2.6, 2, 3); { const P = heap.attributes.position; for (let i = 0; i < P.count; i++) { const n = 1 + 0.12 * Math.sin(P.getX(i) * 3.1 + P.getZ(i) * 2.3); P.setXYZ(i, P.getX(i) * n, P.getY(i) * n, P.getZ(i) * n); } heap.computeVertexNormals(); }
  scatter(scene, [{ geometry: heap, material: new THREE.MeshLambertMaterial({ color: th.snow }) }], [-13.5, 13.5].flatMap((k) => [12.1, -12.1].map((lat) => { const p = at(t, puente + k, lat); return { ...p, y: p.y - 0.7 }; })), { shadow: true });
  const river = new THREE.Mesh(new THREE.PlaneGeometry(128, 34).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color: new THREE.Color(0x8fd4ec).lerp(new THREE.Color(th.low), 0.2), specular: 0x9fc4d8, shininess: 60 }));
  river.position.set(bridge.x, bridge.y - 5.6, bridge.z); river.rotation.y = bridge.h; scene.add(river);
  scatter(scene, el.TunelHielo, [at(t, tunel)], { shadow: true });
  scatter(scene, el.ArcoLuces, [0.05, 0.3, 0.5, 0.72, 0.95].map((f) => Math.round(f * t.N)).filter((i) => !inBridge(i, 18) && !inTunnel(i, 26)).map((i) => at(t, i)));

  // Construcciones, y sus partes móviles
  const byModel = new Map(); for (const s of sites) for (const p of s.parts) byModel.set(p.model, [...(byModel.get(p.model) || []), p]);
  for (const [n, list] of byModel) scatter(scene, el[n], list, { shadow: n !== 'Cabana' && n !== 'Iglesia' });
  for (const s of sites) for (const [model, x, y, z, move] of s.moving) {
    const g = new THREE.Group(); for (const m of el[model]) g.add(new THREE.Mesh(m.geometry, m.material));
    g.position.set(s.x + x * Math.cos(s.h) + z * Math.sin(s.h), s.y + y, s.z - x * Math.sin(s.h) + z * Math.cos(s.h)); g.rotation.y = s.h; scene.add(g);
    const y0 = g.position.y, k = s.x; live.push((time) => move(g, time + k, y0));
  }

  // Detalles propios de cada circuito
  const name = t.def.theme;
  if (name === 'atardecer') {
    const lake = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0x9fd3ea, specular: 0xffd0a8, shininess: 60 }));
    let far = [cx, cz, 0]; for (let q = 0; q < 900; q++) { const x = xs[0] + r() * (xs[1] - xs[0]), z = zs[0] + r() * (zs[1] - zs[0]), d = nearest(x, z)[0]; if (d > far[2] && free(x, z, Math.max(10, d - 16))) far = [x, z, d]; }
    lake.scale.setScalar(Math.max(10, far[2] - 16)); lake.position.set(far[0], ground(far[0], far[1]).y + 1.3, far[1]); scene.add(lake);
  }
  if (name === 'noche') {
    const st = []; for (let i = 0; i < 500; i++) { const q = r() * 6.283, e = 0.12 + r() * 1.3; st.push(Math.cos(q) * Math.cos(e) * 640, Math.sin(e) * 640, Math.sin(q) * Math.cos(e) * 640); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(st, 3)); scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false })));
    for (let k = 0; k < 3; k++) {
      const ag = new THREE.PlaneGeometry(760, 150, 60, 4), ac = [];
      for (let i = 0; i < ag.attributes.position.count; i++) { const row = Math.round((75 - ag.attributes.position.getY(i)) / 37.5), g = [0, 0.15, 0.4, 0.8, 0][row]; const e = 1 - Math.abs(ag.attributes.position.getX(i)) / 380; [g * 0.12 * e, g * 0.75 * e, g * 0.5 * e].forEach((v) => ac.push(v)); }
      ag.setAttribute('color', new THREE.Float32BufferAttribute(ac, 3)); const base = ag.attributes.position.array.slice();
      const am = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      am.position.set(cx + (k - 1) * 90, 190 + k * 22, cz + 330 - k * 40); am.lookAt(cx, 190, cz); scene.add(am);
      live.push((time) => { const A = ag.attributes.position; for (let i = 0; i < A.count; i++) A.setZ(i, base[i * 3 + 2] + Math.sin(base[i * 3] * 0.016 + time * 0.5 + k * 2) * 34); A.needsUpdate = true; });
    }
  }
  if (name === 'dulce') {
    const canes = []; for (let i = 20; i < t.N; i += 52) { const s = (i / 4) % 2 ? 1 : -1, p = side(i, s * 13.5, s > 0 ? Math.PI : 0); if (clear(p.x, p.z, 12.5) && !inBridge(i, 16) && !inTunnel(i, 18)) canes.push({ ...p, y: p.y - 1.2, k: 7 }); }
    scatter(scene, el.ConoBaston, canes.filter((p) => free(p.x, p.z)), { shadow: true });
    const pops = []; for (let i = 45; i < t.N; i += 64) { const s = (i % 3) - 1 || 1, p = side(i, s * 17); if (clear(p.x, p.z, 15) && free(p.x, p.z, 3) && !inBridge(i, 18) && !inTunnel(i, 20)) pops.push(p); }
    const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.18, 6, 6), new THREE.MeshLambertMaterial({ color: 0xffffff }), pops.length);
    pops.forEach((p, i) => pm.setMatrixAt(i, _m.makeTranslation(p.x, p.y + 2, p.z))); scene.add(pm);
    const pc = document.createElement('canvas'); pc.width = pc.height = 128; const pg = pc.getContext('2d');
    for (let q = 0; q < 12; q++) { // espiral de caramelo
      pg.fillStyle = q % 2 ? '#fff4f7' : '#e0356b'; pg.beginPath(); pg.moveTo(64, 64);
      for (const [from, to, o] of [[0, 64, 0], [64, 0, 1]]) for (let k = 0; k <= 16; k++) { const R = from + ((to - from) * k) / 16, w = ((q + o) / 12) * 6.283 + R * 0.028; pg.lineTo(64 + Math.cos(w) * R, 64 + Math.sin(w) * R); }
      pg.fill();
    }
    const pt = new THREE.CanvasTexture(pc); pt.colorSpace = THREE.SRGBColorSpace;
    const disc = new THREE.CylinderGeometry(2.1, 2.1, 0.55, 22).rotateX(Math.PI / 2);
    scatter(scene, [{ geometry: disc, material: new THREE.MeshLambertMaterial({ map: pt }) }], pops.map((p) => ({ ...p, y: p.y + 6 })));
  }
  if (name === 'ventisca') {
    const rocks = []; for (let n = 0; n < 60; n++) { const p = at(t, Math.floor(r() * t.N), (r() < 0.5 ? -1 : 1) * (18 + r() * 30)); if (clear(p.x, p.z, 17) && free(p.x, p.z, 4)) rocks.push({ x: p.x, z: p.z, y: ground(p.x, p.z).y, h: r() * 6, k: 1.5 + r() * 3.5 }); }
    const rg = new THREE.DodecahedronGeometry(1, 0).scale(1, 1.3, 0.9); scatter(scene, [{ geometry: rg, material: new THREE.MeshLambertMaterial({ color: 0x7d8b99 }) }], rocks);
  }

  // Nieve que cae alrededor de la cámara
  const fl = new Float32Array(th.flakes * 3); for (let i = 0; i < fl.length; i++) fl[i] = r() * 50;
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fl, 3));
  const flakes = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.2, map: dot(), alphaTest: 0.3, transparent: true, opacity: 0.9 })); flakes.frustumCulled = false; scene.add(flakes);
  const wind = name === 'ventisca' ? 13 : 1.5, mod = (v) => ((v % 50) + 50) % 50;

  const party = buildSky(scene, dome, t, el, th, name, { cx, cz, size, r }, live);

  return {
    theme: th,
    celebrate: party,
    update(time, dt, cam) {
      dome.position.copy(cam.position);
      for (let i = 0; i < fl.length; i += 3) {
        fl[i] = cam.position.x - 25 + mod(fl[i] + wind * dt - cam.position.x + 25); fl[i + 1] = cam.position.y - 25 + mod(fl[i + 1] - (3 + (i % 5) * 0.5) * dt - cam.position.y + 25); fl[i + 2] = cam.position.z - 25 + mod(fl[i + 2] - cam.position.z + 25);
      }
      fg.attributes.position.needsUpdate = true;
      for (const f of live) f(time);
    },
  };
}
