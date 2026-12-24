// Reglas de la carrera: física, choques, objetos, IA y cronómetro.
// No dibuja nada; el render solo lee este estado.
import { at, buildTrack, HALF_WIDTH, placeObjects, project, rng, WALL } from './track.js';

export const DT = 1 / 60;
export const MAX_SPEED = 26;
const BOOST = 1.36;
const KART_R = 1.0;
const ITEMS = ['bola', 'menta', 'turbo'];
const HIT_R = { regalo: 1.5, moneda: 1.4, turbo: 2.2, cono: 1.2, muneco: 1.45, valla: 1.7, bola: 2.1, menta: 1.8, hielo: 3 };

// Rampa: 6 m de largo; `a` va de -3 (entrada) a 3 (borde). Igual que el modelo de Blender.
const RAMP = { half: 3, width: 2.3, top: 1.35, curve: 1.35 };
const rampHeight = (a) => RAMP.top * ((a + RAMP.half) / (RAMP.half * 2)) ** RAMP.curve;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Race {
  /** `player`: índice del piloto humano, o -1 si todos son IA. */
  constructor(def, driverIds, player = 0, laps = 3, seed = def.seed) {
    this.track = buildTrack(def);
    this.objects = placeObjects(this.track);
    this.shots = [];
    this.laps = laps;
    this.player = player;
    this.random = rng(seed * 7 + 1);
    this.time = -3.6; // semáforo
    this.events = [];
    this.finished = 0;
    // Parrilla: el humano sale último, como se espera en un arcade.
    const order = driverIds.map((_, i) => i).filter((i) => i !== player);
    if (player >= 0) order.push(player);
    this.karts = driverIds.map((id, i) => {
      const slot = order.indexOf(i), s = this.track.N - 7 - slot * 4.2, p = at(this.track, s, slot % 2 ? 2.6 : -2.6);
      return {
        id, index: i, human: i === player, x: p.x, y: p.y, z: p.z, h: p.h, vx: 0, vz: 0, speed: 0, idx: Math.round(s), lat: slot % 2 ? 2.6 : -2.6,
        prog: Math.round(s) - this.track.N, lap: 0, lapStart: 0, lapTimes: [], done: false, place: slot + 1, finishTime: 0,
        coins: 0, item: null, air: 0, vy: 0, boost: 0, spin: 0, safe: 0, ice: 0, drift: 0, driftDir: 0, steer: 0, offroad: false,
        input: { steer: 0, throttle: 0, drift: false, item: false }, itemWas: false,
        skill: 0.93 + 0.012 * ((i * 5 + def.seed) % 6), lane: (this.random() - 0.5) * 5, laneTimer: 0, itemDelay: 0, stuck: 0,
      };
    });
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }

  step(dt = DT) {
    const before = this.time;
    this.time += dt;
    for (const n of [3, 2, 1]) if (before < -n && this.time >= -n) this.emit('count', { n });
    if (before < 0 && this.time >= 0) this.emit('go');
    for (const k of this.karts) {
      if (!k.human || k.done) this.drive(k, dt);
      this.move(k, dt);
      this.fly(k, dt);
    }
    this.collideKarts();
    this.updateObjects(dt);
    this.updateShots(dt);
    this.rank();
  }

  // ---------------------------------------------------------------- física
  move(k, dt) {
    const go = this.time >= 0, inp = k.input;
    k.boost = Math.max(0, k.boost - dt);
    k.safe = Math.max(0, k.safe - dt);
    k.ice = Math.max(0, k.ice - dt);
    k.steer += (clamp(inp.steer, -1, 1) - k.steer) * Math.min(1, dt * 9);
    const fx = Math.sin(k.h), fz = Math.cos(k.h);
    let forward = k.vx * fx + k.vz * fz;
    let grip = k.ice > 0 ? 0.9 : 7;

    if (k.spin > 0) {
      k.spin -= dt;
      k.vx *= 1 - 1.9 * dt; k.vz *= 1 - 1.9 * dt;
      k.drift = 0; k.driftDir = 0;
    } else if (go) {
      let top = MAX_SPEED * (1 + k.coins * 0.006) * (k.human ? 1 : k.pace ?? 1);
      k.offroad = Math.abs(k.lat) > HALF_WIDTH + 0.6;
      if (k.offroad && k.boost <= 0) top *= 0.55;
      if (k.boost > 0) top *= BOOST;
      const gas = k.boost > 0 ? 1 : clamp(inp.throttle, -1, 1);
      if (gas > 0) {
        const target = top * gas;
        forward += forward < target ? Math.min(target - forward, (k.boost > 0 ? 34 : 13 * (1.15 - forward / (top * 1.1))) * dt) : -Math.min(forward - target, 11 * dt);
      } else if (gas < 0) forward = Math.max(-7, forward - (forward > 0 ? 26 : 9) * dt);
      else forward -= Math.sign(forward) * Math.min(Math.abs(forward), 6 * dt);

      // Derrape: se mantiene el botón en curva y al soltarlo da un impulso.
      if (inp.drift && forward > 11 && (k.driftDir || Math.abs(k.steer) > 0.35)) {
        if (!k.driftDir) { k.driftDir = Math.sign(k.steer); k.drift = 0; }
        k.drift += dt;
      } else if (k.driftDir) {
        if (k.drift > 1.7) this.boostKart(k, 1.15); else if (k.drift > 0.8) this.boostKart(k, 0.65);
        k.driftDir = 0; k.drift = 0;
      }
      const s = k.driftDir ? k.driftDir * 0.85 + k.steer * 0.55 : k.steer;
      if (k.driftDir) grip = Math.min(grip, 3.4);
      const authority = clamp(Math.abs(forward) / 7, 0, 1) * (1.95 - 0.62 * clamp(forward / MAX_SPEED, 0, 1));
      k.h = wrap(k.h - s * authority * Math.sign(forward || 1) * dt);
      const nx = Math.sin(k.h), nz = Math.cos(k.h), g = Math.min(1, grip * dt);
      const cur = Math.hypot(k.vx, k.vz) || 1, dirx = k.vx / cur, dirz = k.vz / cur, a = Math.abs(forward);
      const sg = Math.sign(forward) || 1;
      let mx = dirx + (nx * sg - dirx) * g, mz = dirz + (nz * sg - dirz) * g;
      if (cur < 1.5) { mx = nx * sg; mz = nz * sg; }
      const l = Math.hypot(mx, mz) || 1;
      k.vx = (mx / l) * a; k.vz = (mz / l) * a;
    }
    k.x += k.vx * dt; k.z += k.vz * dt;
    this.locate(k);
    k.speed = k.vx * Math.sin(k.h) + k.vz * Math.cos(k.h);
  }

  locate(k) {
    const t = this.track, p = project(t, k.x, k.z, k.idx);
    let d = p.i - k.idx;
    if (d > t.N / 2) d -= t.N; else if (d < -t.N / 2) d += t.N;
    k.idx = p.i; k.prog += d; k.lat = p.lat;
    if (Math.abs(k.lat) > WALL) {
      const s = Math.sign(k.lat), nx = t.tz[p.i] * s, nz = -t.tx[p.i] * s, over = Math.abs(k.lat) - WALL;
      k.x -= nx * over; k.z -= nz * over; k.lat = s * WALL;
      const out = k.vx * nx + k.vz * nz;
      if (out > 0) {
        k.vx -= nx * out * 1.35; k.vz -= nz * out * 1.35;
        // Endereza un poco: rozar la barrera frena, pero no te deja atorado.
        const along = Math.atan2(t.tx[p.i], t.tz[p.i]);
        if (Math.abs(wrap(along - k.h)) < 1.7) k.h = wrap(k.h + wrap(along - k.h) * 0.07);
        const drag = 1 - Math.min(0.05, out * 0.006);
        k.vx *= drag; k.vz *= drag;
        if (out > 5) this.emit('wall', { kart: k.index });
      }
    }
    const j = (p.i + (p.along >= 0 ? 1 : t.N - 1)) % t.N;
    k.y = t.y[p.i] + (t.y[j] - t.y[p.i]) * Math.min(1, Math.abs(p.along));
    // `prog` solo avanza recorriendo la pista, así que cada vuelta es real.
    if (!k.done && k.prog >= (k.lap + 1) * t.N) {
      const ms = Math.round((this.time - k.lapStart) * 1000);
      k.lap++; k.lapStart = this.time; k.lapTimes.push(ms);
      this.emit('lap', { kart: k.index, lap: k.lap, ms });
      if (k.lap >= this.laps) { k.done = true; k.finishTime = this.time; k.place = ++this.finished; this.emit('finish', { kart: k.index, place: k.place }); }
    }
  }

  /** Altura sobre la pista: subir la rampa, volar y caer. No cambia el avance, así que no altera el cronómetro. */
  fly(k, dt) {
    let ride = false;
    for (const o of this.objects) if (o.type === 'rampa') {
      const dx = k.x - o.x, dz = k.z - o.z, a = dx * Math.sin(o.h) + dz * Math.cos(o.h), side = dx * Math.cos(o.h) - dz * Math.sin(o.h);
      if (Math.abs(a) >= RAMP.half || Math.abs(side) > RAMP.width) continue;
      const y = rampHeight(a);
      if (y < k.air - 0.05 || y - k.air > 0.5) continue; // va volando encima, o entró por un costado
      ride = true;
      const along = k.vx * Math.sin(o.h) + k.vz * Math.cos(o.h);
      k.vy = clamp(((y - rampHeight(Math.max(-RAMP.half, a - 0.1))) / 0.1) * along * 0.8, -2, 6.2);
      k.air = y;
      if (along > 6 && k.boost < 0.5) this.boostKart(k, 0.95);
    }
    if (!ride && (k.air > 0 || k.vy > 0)) {
      k.vy -= 20 * dt; k.air += k.vy * dt;
      if (k.air <= 0) { if (k.vy < -3) this.emit('land', { kart: k.index }); k.air = 0; k.vy = 0; }
    }
    k.y += k.air;
  }

  boostKart(k, secs) { k.boost = Math.max(k.boost, secs); this.emit('boost', { kart: k.index }); }

  spinOut(k) {
    if (k.safe > 0 || k.spin > 0) return false;
    k.spin = 1.15; k.safe = 3; k.boost = 0; k.coins = Math.max(0, k.coins - 2);
    this.emit('spin', { kart: k.index });
    return true;
  }

  collideKarts() {
    for (let i = 0; i < this.karts.length; i++) for (let j = i + 1; j < this.karts.length; j++) {
      const a = this.karts[i], b = this.karts[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d >= KART_R * 2 || d < 1e-6 || Math.abs(a.air - b.air) > 1) continue;
      const nx = dx / d, nz = dz / d, push = (KART_R * 2 - d) / 2;
      a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
      const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (rel > 0) {
        a.vx -= nx * rel * 0.6; a.vz -= nz * rel * 0.6; b.vx += nx * rel * 0.6; b.vz += nz * rel * 0.6;
        if (rel > 3 && (a.human || b.human)) this.emit('bump');
      }
    }
  }

  // --------------------------------------------------------------- objetos
  updateObjects(dt) {
    for (const o of this.objects) {
      o.timer = Math.max(0, o.timer - dt);
      if (!o.alive) {
        if (o.type !== 'menta' && o.timer === 0) { o.alive = true; o.hit = null; }
        continue;
      }
      if (o.type === 'bola') { // cruza la pista de lado a lado
        o.lat = Math.sin(this.time * 0.85 + o.id) * 7;
        const p = at(this.track, o.s, o.lat); o.x = p.x; o.z = p.z;
      }
      if (o.type === 'rampa') continue; // la atiende fly()
      for (const k of this.karts) {
        const r = HIT_R[o.type];
        if (k.air > 0.7 && o.type !== 'regalo' && o.type !== 'moneda') continue; // salta por encima
        if ((k.x - o.x) ** 2 + (k.z - o.z) ** 2 < r * r) this.touch(k, o);
        if (!o.alive) break;
      }
    }
    this.objects = this.objects.filter((o) => o.type !== 'menta' || o.alive);
    for (const k of this.karts) {
      const press = k.input.item && !k.itemWas;
      k.itemWas = k.input.item;
      if (press && k.item && k.spin <= 0 && this.time > 0 && !k.done) this.useItem(k);
    }
  }

  touch(k, o) {
    const off = (secs) => { o.alive = false; o.timer = secs; };
    switch (o.type) {
      case 'regalo':
        off(5);
        if (!k.item) {
          k.item = k.place === 1 && this.random() < 0.5 ? 'menta' : ITEMS[Math.floor(this.random() * 3)];
          k.itemDelay = 1.5 + this.random() * 4;
        }
        this.emit('gift', { kart: k.index, x: o.x, y: o.y, z: o.z }); break;
      case 'moneda': off(9); k.coins = Math.min(10, k.coins + 1); this.emit('coin', { kart: k.index }); break;
      case 'turbo': if (k.boost < 0.5) this.boostKart(k, 0.95); break;
      case 'hielo': k.ice = 0.12; break;
      case 'cono': off(8); o.hit = { vx: k.vx, vz: k.vz }; k.vx *= 0.88; k.vz *= 0.88; this.emit('knock', { kart: k.index }); break;
      case 'valla':
        off(10); o.hit = { vx: k.vx, vz: k.vz };
        if (k.boost <= 0) { k.vx *= 0.45; k.vz *= 0.45; }
        this.emit('knock', { kart: k.index }); break;
      case 'muneco': case 'bola': this.spinOut(k); break;
      case 'menta': if (o.timer === 0 && this.spinOut(k)) o.alive = false; break;
    }
  }

  useItem(k) {
    const item = k.item;
    k.item = null;
    if (item === 'turbo') return this.boostKart(k, 1.5);
    if (item === 'menta') {
      const x = k.x - Math.sin(k.h) * 2.8, z = k.z - Math.cos(k.h) * 2.8;
      this.objects.push({ id: 10000 + Math.floor(this.random() * 1e8), type: 'menta', x, y: k.y - k.air, z, s: k.idx, lat: k.lat, h: k.h, alive: true, timer: 0.35 });
    } else {
      this.shots.push({ id: Math.floor(this.random() * 1e9), owner: k.index, x: k.x + Math.sin(k.h) * 2.4, y: k.y, z: k.z + Math.cos(k.h) * 2.4, idx: k.idx, lat: k.lat, life: 5 });
    }
    this.emit('use', { kart: k.index, item });
  }

  updateShots(dt) {
    for (const s of this.shots) {
      s.life -= dt;
      const p = project(this.track, s.x, s.z, s.idx); s.idx = p.i; s.lat = p.lat;
      // Sigue la pista y, cuando hay alguien cerca adelante, se va hacia él.
      let goal = null, best = 30;
      for (const k of this.karts) if (k.index !== s.owner) {
        const d = Math.hypot(k.x - s.x, k.z - s.z), ahead = (k.idx - s.idx + this.track.N) % this.track.N;
        if (d < best && ahead < 40) { best = d; goal = k; }
      }
      if (!goal) goal = at(this.track, s.idx + 10, s.lat * 0.9);
      const dx = goal.x - s.x, dz = goal.z - s.z, d = Math.hypot(dx, dz) || 1, v = 41;
      s.x += (dx / d) * v * dt; s.z += (dz / d) * v * dt; s.y = this.track.y[s.idx];
      for (const k of this.karts) if (k.index !== s.owner && Math.hypot(k.x - s.x, k.z - s.z) < 1.5) {
        this.spinOut(k); s.life = 0; this.emit('splash', { x: s.x, y: s.y, z: s.z }); break;
      }
    }
    this.shots = this.shots.filter((s) => s.life > 0);
  }

  rank() {
    this.karts.filter((k) => !k.done).sort((a, b) => b.prog - a.prog).forEach((k, i) => { k.place = this.finished + i + 1; });
  }

  // -------------------------------------------------------------------- IA
  drive(k, dt) {
    const t = this.track, inp = k.input;
    k.laneTimer -= dt;
    if (k.laneTimer <= 0) { k.lane = (this.random() - 0.5) * 7; k.laneTimer = 2 + this.random() * 3; }
    let lane = k.lane;
    for (const o of this.objects) {
      if (!o.alive || !['cono', 'muneco', 'valla', 'bola', 'menta', 'hielo'].includes(o.type)) continue;
      const ahead = (o.s - k.idx + t.N) % t.N;
      const need = HIT_R[o.type] + 1.3;
      if (ahead < 24 && ahead > 0 && Math.abs(o.lat - lane) < need) {
        const side = o.type === 'bola' ? (o.lat > 0 ? -1 : 1) : (Math.abs(o.lat) > 2 ? -Math.sign(o.lat) : Math.sign(k.lat - o.lat) || 1);
        lane = clamp(o.lat + side * need, -5.4, 5.4);
      }
    }
    const look = 7 + Math.max(0, k.speed) * 0.42, g = at(t, k.idx + look, lane);
    const err = wrap(Math.atan2(g.x - k.x, g.z - k.z) - k.h);
    inp.steer = clamp(-err * 2.6, -1, 1);
    let c = 0;
    for (let i = 4; i < 26; i += 3) c = Math.max(c, Math.abs(t.curv[(k.idx + i) % t.N]));
    const safe = Math.sqrt(19 / Math.max(c, 0.001));
    inp.throttle = k.done ? 0.55 : k.speed > safe * 1.05 ? -0.2 : 1;
    // Goma elástica suave: mantiene la carrera junta sin volverla injusta.
    const me = this.player >= 0 ? this.karts[this.player] : null;
    const gap = me && !me.done ? clamp((me.prog - k.prog) / 120, -1, 1) : 0;
    k.pace = k.skill + gap * 0.055;
    inp.drift = false;
    k.itemDelay -= dt;
    inp.item = !!k.item && k.itemDelay <= 0 && c < 0.03;
    k.stuck = this.time > 2 && Math.abs(k.speed) < 1.5 && k.spin <= 0 ? k.stuck + dt : 0;
    if (k.stuck > 1.5) { const p = at(t, k.idx, 0); Object.assign(k, { x: p.x, z: p.z, h: p.h, vx: 0, vz: 0, stuck: 0 }); }
  }
}
