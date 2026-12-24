// Construcciones junto a la pista y todo lo que va en el cielo. Los modelos vienen de entorno.glb.
import * as THREE from 'three';
import { at, gap } from './track.js';

// [distancia del centro al frente, radio que ocupa]
const SIZE = { Boxes: [6.6, 11], Gradas: [4, 7.5], Chalet: [6.6, 9.5], Molino: [4.2, 5], Cascada: [6.6, 10], Refugio: [4.2, 6.5], PinosFestivos: [3.8, 6.5] };
const MOVING = {
  Gradas: [['Publico', 0, 0, 0, (g, time, y) => { g.position.y = y + Math.abs(Math.sin(time * 5.5)) * 0.13; }]],
  Molino: [['MolinoAspas', 0, 7.5, 2.45, (g, time) => { g.rotation.z = time * 0.7; }]],
  Refugio: [['Llama', 2.8, 0.25, 1.4, (g, time) => { g.scale.set(1 + Math.sin(time * 11) * 0.08, 1 + Math.sin(time * 17) * 0.16, 1 + Math.cos(time * 13) * 0.08); }]],
};
const ORDER = {
  dia: ['Chalet', 'PinosFestivos', 'Molino', 'Gradas', 'Refugio', 'Cascada', 'Chalet', 'PinosFestivos', 'Molino', 'Refugio'],
  atardecer: ['Refugio', 'Cascada', 'Chalet', 'PinosFestivos', 'Gradas', 'Molino', 'Refugio', 'Cascada', 'Chalet'],
  noche: ['Refugio', 'PinosFestivos', 'Chalet', 'Refugio', 'Cascada', 'PinosFestivos', 'Gradas', 'Chalet', 'Refugio'],
  dulce: ['Chalet', 'Molino', 'Gradas', 'PinosFestivos', 'Chalet', 'Gradas', 'Molino', 'PinosFestivos'],
  ventisca: ['Refugio', 'Cascada', 'Refugio', 'Chalet', 'Cascada', 'Gradas', 'Refugio', 'Cascada'],
};

/** Elige sitios libres al borde de la pista. Es fijo para cada circuito, sin azar. */
export function placeSites(t, el, nearest, blocked, [cx, cz]) {
  const sites = [];
  const fits = (x, z, r) => nearest(x, z)[0] > r + 9.5 && sites.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + r + 1);
  const attempt = (model, i, s) => {
    const [front, r] = SIZE[model];
    if (blocked(i, r)) return false;
    // El centro va lo bastante lejos para que el frente no invada la barrera.
    const p = at(t, i, s * (Math.max(front, r - 1.5) + 11.8));
    if (!fits(p.x, p.z, Math.max(front, r - 1.5) + 0.5)) return false;
    const h = p.h - (s * Math.PI) / 2;
    sites.push({ x: p.x, z: p.z, y: p.y - 0.2, h, r, parts: [{ model, x: p.x, y: p.y - 0.2, z: p.z, h }], moving: MOVING[model] || [] });
    return true;
  };
  const near = (model, target, first = 1) => {
    for (let d = 0; d <= 66; d += 6) for (const q of d ? [d, -d] : [0]) for (const s of [first, -first]) if (attempt(model, Math.round(target + q + t.N) % t.N, s)) return;
  };
  near('Boxes', 16, 1); near('Gradas', 14, -1); near('Gradas', t.N - 22, -1); near('Gradas', t.N - 42, 1);
  const list = ORDER[t.def.theme];
  list.forEach((m, k) => near(m, t.N * (0.07 + (0.84 * k) / (list.length - 1)), k % 2 ? 1 : -1));

  // Pueblo: el claro más cercano a la pista donde quepa entero.
  let best = null;
  for (let i = 0; i < t.N; i += 10) for (const s of [1, -1]) for (const lat of [46, 56, 68]) {
    const p = at(t, i, s * lat), d = nearest(p.x, p.z)[0];
    if (d < 41 || !fits(p.x, p.z, 25) || blocked(i, 30)) continue;
    const score = lat + Math.hypot(p.x - cx, p.z - cz) * 0.05 + gap(t, i, 130) * 0.02;
    if (!best || score < best.score) best = { score, x: p.x, y: p.y + 1.5, z: p.z, h: p.h - (s * Math.PI) / 2 };
  }
  if (best) {
    const { x, y, z, h } = best, parts = [['Iglesia', 0, -6, 0, 1.25], ['Cabana', -10, 0, 0.35, 1.25], ['Cabana', 10, 0, -0.35, 1.2], ['Cabana', -18, 7, 0.7, 1.05], ['Cabana', 18, 7, -0.7, 1.1], ['Cabana', -13, -13, 0.2, 1.2], ['Cabana', 13, -12, -0.2, 1.3]]
      .map(([model, a, b, turn, k]) => ({ model, x: x + a * Math.cos(h) + b * Math.sin(h), y, z: z - a * Math.sin(h) + b * Math.cos(h), h: h + turn, k }));
    sites.push({ x, y, z, h, r: 24, parts, moving: [] });
  }
  return sites;
}

const UP = new THREE.Vector3(0, 1, 0);

function glow(color) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), f = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  f.addColorStop(0, 'rgba(255,255,255,.9)'); f.addColorStop(0.35, 'rgba(255,255,255,.28)'); f.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = f; g.fillRect(0, 0, 128, 128);
  return new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
}

/** Montañas, sol o luna, nubes, globos y fuegos artificiales. Devuelve la función que lanza la celebración. */
export function buildSky(scene, dome, t, el, th, name, { cx, cz, size, r }, live) {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const instances = (model, material, n, place, parent = scene) => {
    const im = new THREE.InstancedMesh(el[model][0].geometry, material, n);
    for (let i = 0; i < n; i++) { const [x, y, z, h, k] = place(i); im.setMatrixAt(i, m4.compose(p.set(x, y, z), q.setFromAxisAngle(UP, h), s.setScalar(k))); }
    im.frustumCulled = false; parent.add(im);
  };
  const snow = new THREE.Color(th.snow), low = new THREE.Color(th.low);

  const rock = new THREE.MeshLambertMaterial({ vertexColors: true, color: low.clone().lerp(snow, 0.6), fog: false });
  instances('Montana', rock, 13, (i) => { const a = (i / 13) * 6.283 + r() * 0.2, R = size * 0.5 + 95 + r() * 50, k = 1.25 + r() * 0.8; return [cx + Math.sin(a) * R, -8, cz + Math.cos(a) * R, a + Math.PI + (r() - 0.5) * 0.8, k]; });

  // Astro: pegado a la cúpula, así nunca se alcanza.
  if (name !== 'ventisca') {
    const night = name === 'noche', dir = new THREE.Vector3(th.dir[0], 0, th.dir[2]).normalize(), up = night ? 0.5 : name === 'atardecer' ? 0.3 : 0.42;
    dir.y = up; dir.normalize().multiplyScalar(560);
    const star = new THREE.Mesh(el[night ? 'Luna' : 'Sol'][0].geometry, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false }));
    star.position.copy(dir); star.scale.setScalar(night ? 6.5 : 6); star.lookAt(0, 0, 0); star.renderOrder = -8;
    const halo = new THREE.Sprite(glow(night ? 0x5f86c8 : name === 'atardecer' ? 0xff9a50 : 0xffe9a8)); halo.position.copy(dir); halo.scale.setScalar(night ? 200 : 330); halo.renderOrder = -9;
    dome.add(halo, star);
    if (!night) live.push((time) => { star.rotateZ(0.0012); });
  }

  // Nubes en dos alturas, girando despacio alrededor del circuito.
  const sky = new THREE.Group(); sky.position.set(cx, 0, cz); scene.add(sky);
  const tint = name === 'noche' ? new THREE.Color(0x3a5680) : low.clone().lerp(new THREE.Color(0xffffff), name === 'ventisca' ? 0.2 : 0.6);
  const cloud = new THREE.MeshLambertMaterial({ vertexColors: true, color: tint, emissive: tint, emissiveIntensity: 0.25, fog: false });
  instances('Nube', cloud, 13, (i) => { const a = (i / 13) * 6.283 + r() * 0.4, R = size * (0.42 + r() * 0.35); return [Math.sin(a) * R, 105 + r() * 55, Math.cos(a) * R, a, 2 + r() * 1.7]; }, sky);
  instances('NubeLigera', cloud, 9, (i) => { const a = (i / 9) * 6.283 + r(), R = size * (0.5 + r() * 0.3); return [Math.sin(a) * R, 165 + r() * 50, Math.cos(a) * R, a, 3 + r() * 2]; }, sky);
  live.push((time) => { sky.rotation.y = time * 0.0035; });

  // Globos y dirigible: con ventisca nadie vuela.
  if (name !== 'ventisca') {
    const flyer = (model) => { const g = new THREE.Group(); for (const m of el[model]) g.add(new THREE.Mesh(m.geometry, m.material)); scene.add(g); return g; };
    for (const [model, f, lat, y] of [['GloboRojo', 0.1, 38, 27], ['GloboVerde', 0.28, -44, 34], ['GloboVerde', 0.55, 40, 30], ['GloboRojo', 0.8, -42, 36]]) {
      const b = at(t, f * t.N, lat), g = flyer(model); g.scale.setScalar(1.5);
      live.push((time) => { g.position.set(b.x + Math.sin(time * 0.13 + lat) * 6, b.y + y + Math.sin(time * 0.5 + f * 20) * 1.6, b.z + Math.cos(time * 0.11 + lat) * 6); g.rotation.y = time * 0.08 + lat; });
    }
    const blimp = flyer('Dirigible'), R = size * 0.24; blimp.scale.setScalar(2);
    live.push((time) => { const a = time * 0.05; blimp.position.set(cx + Math.sin(a) * R, 52 + Math.sin(time * 0.4) * 1.5, cz + Math.cos(a) * R); blimp.rotation.y = a + Math.PI / 2; });
  }

  // Fuegos artificiales: siempre en la carrera nocturna; en las demás, al llegar a la meta.
  const N = 90, B = 3, pos = new Float32Array(N * B * 3).fill(-999), col = new Float32Array(N * B * 3), vel = new Float32Array(N * B * 3), born = Array(B).fill(-9), next = [0, 0.9, 1.7];
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const sparks = new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.3, vertexColors: true, transparent: true, depthWrite: false, blending: name === 'noche' ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false })); sparks.frustumCulled = false; sparks.visible = false; scene.add(sparks);
  const paint = [0xff5a4a, 0xffd25a, 0x5be07a, 0x6cb8ff, 0xff8ad8].map((h) => new THREE.Color(h)), start = at(t, 70);
  let on = name === 'noche', before = 0;
  live.push((time) => {
    if (!on) return;
    const dt = Math.min(0.1, Math.max(0, time - before)); before = time; sparks.visible = true;
    for (let b = 0; b < B; b++) {
      if (time > next[b]) {
        next[b] = time + 2.6 + Math.random() * 1.6; born[b] = time; const c = paint[Math.floor(Math.random() * paint.length)];
        const x = start.x + (Math.random() - 0.5) * 90, y = start.y + 38 + Math.random() * 22, z = start.z + (Math.random() - 0.5) * 60;
        for (let i = b * N; i < (b + 1) * N; i++) {
          const u = Math.random() * 2 - 1, a = Math.random() * 6.283, v = 13 + Math.random() * 4, w = Math.sqrt(1 - u * u);
          pos.set([x, y, z], i * 3); vel.set([Math.cos(a) * w * v, u * v, Math.sin(a) * w * v], i * 3); col.set([c.r, c.g, c.b], i * 3);
        }
      }
      const age = time - born[b], fade = age > 2 ? 0 : 1;
      for (let i = b * N * 3; i < (b + 1) * N * 3; i += 3) {
        if (!fade) { pos[i + 1] = -999; continue; }
        const drag = 1 - 1.3 * dt; vel[i] *= drag; vel[i + 1] = vel[i + 1] * drag - 5 * dt; vel[i + 2] *= drag;
        pos[i] += vel[i] * dt; pos[i + 1] += vel[i + 1] * dt; pos[i + 2] += vel[i + 2] * dt;
      }
    }
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
  });
  return () => { on = true; };
}
