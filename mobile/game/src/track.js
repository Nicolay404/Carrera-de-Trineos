// Geometría del circuito. Sin three.js: la usan el juego, la IA y las pruebas.

export const HALF_WIDTH = 6.2; // asfalto
export const WALL = 9.2; // borde nevado donde está la barrera

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmull(a, b, c, d, t) {
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
}

/** Convierte los puntos de control en una muestra por metro, con largo exacto. */
export function buildTrack(def) {
  const p = def.points;
  const n = p.length;
  const dense = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [p[(i + n - 1) % n], p[i], p[(i + 1) % n], p[(i + 2) % n]];
    for (let k = 0; k < 60; k++) dense.push([0, 1, 2].map((j) => catmull(a[j], b[j], c[j], d[j], k / 60)));
  }
  const m = dense.length;
  const flat = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  let total = 0;
  for (let i = 0; i < m; i++) total += flat(dense[i], dense[(i + 1) % m]);
  const scale = def.length / total;
  const N = Math.round(def.length);
  const t = { def, N, x: [], z: [], y: [], tx: [], tz: [], curv: [] };
  let seg = 0, acc = 0, len = flat(dense[0], dense[1]);
  for (let i = 0; i < N; i++) {
    const want = (i * total) / N;
    while (acc + len < want) {
      acc += len;
      seg++;
      len = flat(dense[seg % m], dense[(seg + 1) % m]);
    }
    const u = (want - acc) / len, a = dense[seg % m], b = dense[(seg + 1) % m];
    t.x.push((a[0] + (b[0] - a[0]) * u) * scale);
    t.z.push((a[1] + (b[1] - a[1]) * u) * scale);
    t.y.push(a[2] + (b[2] - a[2]) * u);
  }
  for (let i = 0; i < N; i++) {
    const a = (i + N - 1) % N, b = (i + 1) % N;
    const dx = t.x[b] - t.x[a], dz = t.z[b] - t.z[a], l = Math.hypot(dx, dz);
    t.tx.push(dx / l);
    t.tz.push(dz / l);
  }
  for (let i = 0; i < N; i++) {
    const a = (i + N - 4) % N, b = (i + 4) % N;
    // Positiva = curva a la izquierda.
    t.curv.push((t.tz[a] * t.tx[b] - t.tx[a] * t.tz[b]) / 8);
  }
  return t;
}

/** Punto a `lat` metros a la izquierda del centro en la muestra `i`. */
export function at(t, i, lat = 0) {
  i = ((Math.round(i) % t.N) + t.N) % t.N;
  return { x: t.x[i] + t.tz[i] * lat, y: t.y[i], z: t.z[i] - t.tx[i] * lat, h: Math.atan2(t.tx[i], t.tz[i]) };
}

/** Muestra más cercana, buscando solo alrededor de `hint`: así nadie puede atajar. */
export function project(t, x, z, hint, range = 14) {
  let best = hint, bd = Infinity;
  for (let k = -range; k <= range; k++) {
    const i = (hint + k + t.N) % t.N;
    const d = (t.x[i] - x) ** 2 + (t.z[i] - z) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  const dx = x - t.x[best], dz = z - t.z[best];
  return { i: best, lat: dx * t.tz[best] - dz * t.tx[best], along: dx * t.tx[best] + dz * t.tz[best] };
}

/** Distancia en muestras entre dos puntos del circuito, por el camino corto. */
export const gap = (t, a, b) => Math.abs(((a - b + t.N * 1.5) % t.N) - t.N / 2);

/** Tramos más rectos para el puente y el túnel, que no se pueden doblar. */
export function landmarks(t) {
  const straight = (from, to) => {
    let best = 0, score = Infinity;
    for (let s = Math.floor(from * t.N); s < to * t.N; s += 2) {
      let c = 0;
      for (let k = -15; k <= 15; k++) c = Math.max(c, Math.abs(t.curv[(s + k + t.N) % t.N]));
      if (c < score) { score = c; best = s; }
    }
    return best;
  };
  return { puente: straight(0.1, 0.38), tunel: straight(0.55, 0.92) };
}

/** Coloca premios y peligros. Con la misma semilla el circuito es siempre igual. */
export function placeObjects(t) {
  const r = rng(t.def.seed), out = [];
  const add = (type, s, lat) => out.push({ id: out.length, type, s: Math.round(s) % t.N, lat, ...at(t, s, lat), alive: true, timer: 0 });
  const bag = Object.entries(t.def.hazards).flatMap(([k, n]) => Array(n).fill(k));
  for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
  for (const f of [0.14, 0.38, 0.62, 0.86]) for (const lat of [-4, -1.35, 1.35, 4]) add('regalo', f * t.N, lat);
  // Los turbos van en lo más recto de cada tercio.
  for (const [a, b] of [[0.18, 0.34], [0.42, 0.58], [0.66, 0.82]]) {
    let best = 0, score = Infinity;
    for (let s = Math.floor(a * t.N); s < b * t.N; s += 4) {
      let c = 0;
      for (let k = 0; k < 40; k += 4) c += Math.abs(t.curv[(s + k) % t.N]);
      if (c < score) { score = c; best = s; }
    }
    // El del segundo tercio es una rampa: mismo impulso, pero con salto.
    add(a === 0.42 ? 'rampa' : 'turbo', best, (r() - 0.5) * 6);
  }
  const busy = out.map((o) => o.s);
  const free = (s, d) => s > 45 && s < t.N - 25 && busy.every((q) => Math.abs(q - s) > d);
  const slots = [];
  for (let s = 50; s < t.N - 25; s += 9) if (free(s, 13)) slots.push(s);
  const step = slots.length / bag.length;
  bag.forEach((type, k) => {
    const s = slots[Math.floor((k + r() * 0.7) * step)];
    busy.push(s);
    const side = r() < 0.5 ? -1 : 1;
    if (type === 'cono') for (const d of [0, 1.7, 3.4]) add('cono', s + d, side * (1.5 + d));
    else if (type === 'bola') add('bola', s, 0);
    else if (type === 'hielo') { add('hielo', s, side * (1 + r() * 2)); }
    else add(type, s, side * (1.2 + r() * 3));
  });
  for (let s = 60; s < t.N - 25; s += 55 + r() * 30) if (free(s, 9)) {
    const lat = (r() - 0.5) * 8;
    for (let k = 0; k < 4; k++) add('moneda', s + k * 2.6, lat);
  }
  return out;
}
