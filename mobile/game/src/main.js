import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as audio from './audio.js';
import { send } from './bridge.js';
import { createInput } from './input.js';
import { showMenu } from './menu.js';
import { DT, Race } from './sim.js';
import { buildWorld, dot } from './world.js';

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const fmt = (ms) => (ms == null ? '--' : `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(Math.floor(ms) % 1000).padStart(3, '0')}`);
const ITEM = { bola: 'Bola', menta: 'Menta', turbo: 'Turbo' };
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

let loaded = 0; const TOTAL = 18;
const tick = () => { $('bar').firstElementChild.style.width = `${Math.min(100, (++loaded / TOTAL) * 100)}%`; };
const gltf = (f) => new GLTFLoader().loadAsync(f).then((g) => (tick(), g.scene));
const texture = (f) => new THREE.TextureLoader().loadAsync(f).then((t) => { tick(); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return t; });

/** Los GLB no llevan textura: un solo kart sirve para los seis cambiando el atlas. */
function materials(map) {
  return {
    Mate: new THREE.MeshLambertMaterial({ map }),
    Metal: new THREE.MeshPhongMaterial({ map, shininess: 45, specular: 0x555c66 }),
    Luz: new THREE.MeshBasicMaterial({ map }),
    Vidrio: new THREE.MeshPhongMaterial({ color: 0xa8c8ea, transparent: true, opacity: 0.16, shininess: 90, depthWrite: false }),
  };
}
function dress(root, mats, shadow) {
  root.traverse((o) => { if (o.isMesh) { const k = o.material.name.split('_')[1]; o.material = mats[k] || mats.Mate; o.castShadow = shadow && k !== 'Vidrio'; if (o.isSkinnedMesh) o.frustumCulled = false; } });
  return root;
}
/** entorno.glb trae el color en los vértices: no necesita textura. */
const sceneryMaterials = () => ({
  Mate: new THREE.MeshLambertMaterial({ vertexColors: true }),
  Color: new THREE.MeshLambertMaterial({ vertexColors: true }),
  Brillo: new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x6f93a8 }),
  Luz: new THREE.MeshBasicMaterial({ vertexColors: true }),
});
/** elementos.glb → { Regalo: [{geometry, material}], … } */
function elements(scene, mats) {
  const out = {};
  for (const n of scene.children) {
    const list = [];
    n.traverse((o) => { if (o.isMesh) list.push({ geometry: o.geometry, material: mats[o.material.name.split('_')[1]] || mats.Mate }); });
    out[n.name.replace(/[._]?\d+$/, '')] = list;
  }
  return out;
}
const build = (parts, shadow = true) => { const g = new THREE.Group(); for (const p of parts) { const m = new THREE.Mesh(p.geometry, p.material); m.castShadow = shadow; g.add(m); } return g; };

async function boot() {
  const catalog = await (await fetch('catalog.json')).json();
  const def = catalog.tracks.find((t) => t.id === Q.get('track')) || catalog.tracks[0];
  const me = Math.max(0, catalog.drivers.findIndex((d) => d.id === Q.get('driver')));
  const laps = Math.min(9, Math.max(1, Number(Q.get('laps')) || 3)), demo = Q.has('demo');
  $('loadtext').textContent = `Preparando ${def.name}`;

  const [elScene, elTex, kart, farScene, envScene, ...rest] = await Promise.all([
    gltf('elementos.glb'), texture('tex_elementos.png'), gltf('kart.glb'), gltf('lejos.glb'), gltf('entorno.glb'),
    ...catalog.drivers.flatMap((d) => [gltf(`piloto_${d.id}.glb`), texture(`tex_${d.id}.png`)]),
  ]);

  const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance' });
  let ratio = Math.min(devicePixelRatio, 1.75);
  renderer.setPixelRatio(ratio); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const camera = new THREE.PerspectiveCamera(64, 1, 0.3, 900);
  const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();

  const scene = new THREE.Scene();
  const elMats = materials(elTex);
  const el = { ...elements(elScene, elMats), ...elements(envScene, sceneryMaterials()) }, far = elements(farScene, elMats);
  // Lo que se repite mucho usa su versión ligera; de cerca casi no se nota.
  for (const n of Object.keys(far)) if (n.startsWith('Ligero_')) el[n.slice(7)] = far[n];
  const race = new Race(def, catalog.drivers.map((d) => d.id), me, laps, (Date.now() % 100000) + def.seed);
  const world = buildWorld(scene, race.track, el), th = world.theme;
  const sun = new THREE.DirectionalLight(th.sun, th.sunI); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 10, far: 260 }); sun.shadow.bias = -0.002; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  // ------------------------------------------------------------- karts
  const flameGeo = new THREE.ConeGeometry(0.13, 0.9, 7).translate(0, 0.45, 0).rotateX(-Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa62b }), coreMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
  // Las sombras se proyectan con el modelo ligero, invisible en pantalla.
  const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const views = race.karts.map((k, i) => {
    const mats = materials(rest[i * 2 + 1]), g = new THREE.Group(), body = new THREE.Group(), car = dress(kart.clone(true), mats, false), pilot = dress(rest[i * 2], mats, false);
    const low = new THREE.Mesh(far[`Lejos_${k.id}`][0].geometry, mats.Mate); low.castShadow = true;
    body.add(car, pilot, low); g.add(body); scene.add(g);
    const find = (n) => { let r; car.traverse((o) => { if (o.name.includes(n)) r ??= o; }); return r; };
    const bones = {}; pilot.traverse((o) => { if (o.isBone) bones[o.name] = { b: o, q: o.quaternion.clone() }; });
    const front = ['Del_Izq', 'Del_Der'].map(find), rear = ['Tra_Izq', 'Tra_Der'].map(find), wheel = find('Volante');
    for (const w of front) w.rotation.order = 'YXZ';
    const flames = [0.62, -0.62].map((x) => { const f = new THREE.Group(); f.add(new THREE.Mesh(flameGeo, flameMat), new THREE.Mesh(flameGeo, coreMat)); f.children[1].scale.set(0.55, 0.55, 0.6); f.position.set(x, 0.8, -1.3); f.visible = false; body.add(f); return f; });
    return { g, body, car, pilot, low, mate: mats.Mate, bones, front, rear, wheel, wq: wheel.quaternion.clone(), flames, roll: 0, spinA: 0, pitch: 0 };
  });

  // ------------------------------------------------------------ objetos
  const NODE = { regalo: 'Regalo', moneda: 'Moneda', turbo: 'Turbo', rampa: 'Rampa', cono: 'ConoNaranja', muneco: 'Muneco', valla: 'Valla', bola: 'BolaGigante', menta: 'Menta', hielo: 'Hielo' };
  const CONES = ['ConoNaranja', 'ConoGorro', 'ConoBaston'];
  const props = new Map(), shots = new Map();
  const slope = (i) => { const t = race.track; return Math.atan2(t.y[(i + 2) % t.N] - t.y[(i + t.N - 2) % t.N], 4); };
  const propFor = (o) => {
    let v = props.get(o.id);
    if (!v) {
      v = build(el[o.type === 'cono' ? CONES[o.id % 3] : NODE[o.type]], !['turbo', 'hielo', 'menta'].includes(o.type));
      v.rotation.order = 'YXZ'; v.rotation.y = o.h + (['muneco', 'valla', 'turbo'].includes(o.type) ? Math.PI : 0);
      if (o.type === 'turbo') v.rotation.x = slope(o.s); else if (['hielo', 'menta', 'rampa'].includes(o.type)) v.rotation.x = -slope(o.s);
      if (o.type === 'cono') v.scale.setScalar(1.15);
      if (o.type === 'hielo') { const s = build(el.LetreroHielo); s.position.set(o.lat > 0 ? 3.4 : -3.4, 0, -1); s.rotation.y = Math.PI; v.add(s); }
      props.set(o.id, v); scene.add(v);
    }
    return v;
  };

  // Partículas de nieve y chispas
  const PN = 260, pp = new Float32Array(PN * 3).fill(-999), pc = new Float32Array(PN * 3), parts = Array.from({ length: PN }, () => ({ life: 0, v: new THREE.Vector3() })); let pi = 0;
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('color', new THREE.BufferAttribute(pc, 3));
  const cloud = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.24, map: dot(), alphaTest: 0.3, vertexColors: true, transparent: true, opacity: 0.95 })); cloud.frustumCulled = false; scene.add(cloud);
  const col = new THREE.Color();
  const spawn = (x, y, z, color, n = 1, s = 2) => { for (let q = 0; q < n; q++) { const i = pi = (pi + 1) % PN, p = parts[i]; p.life = 0.5 + Math.random() * 0.4; p.v.set((Math.random() - 0.5) * s * 2, Math.random() * s * 1.3 + 0.6, (Math.random() - 0.5) * s * 2); pp.set([x, y, z], i * 3); col.set(color); pc.set([col.r, col.g, col.b], i * 3); } };

  // --------------------------------------------------------------- HUD
  $('load').remove(); $('hud').hidden = false;
  const controls = createInput(), hero = race.karts[me];
  let toastT, msgT;
  const toast = (t) => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), 2600); };
  const say = (t, ms = 800) => { $('msg').textContent = t; $('msg').classList.add('on'); clearTimeout(msgT); msgT = setTimeout(() => $('msg').classList.remove('on'), ms); };
  window.trineosToast = toast; // Flutter confirma aquí que la vuelta quedó en SQLite

  const map = $('map'), mc = map.getContext('2d'), T = race.track, x0 = Math.min(...T.x), x1 = Math.max(...T.x), z0 = Math.min(...T.z), z1 = Math.max(...T.z);
  map.width = map.height = 280; const ms = 240 / Math.max(x1 - x0, z1 - z0), mx = (x) => 140 - (x - (x0 + x1) / 2) * ms, mz = (z) => 140 - (z - (z0 + z1) / 2) * ms;
  const path = new Path2D(); for (let i = 0; i <= T.N; i += 6) path.lineTo(mx(T.x[i % T.N]), mz(T.z[i % T.N])); path.closePath();
  const drawMap = () => {
    mc.clearRect(0, 0, 280, 280); mc.lineJoin = 'round'; mc.strokeStyle = 'rgba(22,50,74,.75)'; mc.lineWidth = 20; mc.stroke(path); mc.strokeStyle = '#f4f9fd'; mc.lineWidth = 10; mc.stroke(path);
    [...race.karts].sort((a) => (a.human ? 1 : -1)).forEach((k) => { mc.beginPath(); mc.arc(mx(k.x), mz(k.z), k.human ? 15 : 10, 0, 7); mc.fillStyle = catalog.drivers[k.index].color; mc.fill(); mc.strokeStyle = k.human ? '#ffc23d' : '#16324a'; mc.lineWidth = k.human ? 6 : 3; mc.stroke(); });
  };
  const set = (id, v) => { if ($(id).textContent !== v) $(id).textContent = v; };

  let paused = false, ended = false;
  const pause = (v) => { if (ended) return; paused = v; controls.release(); $('paused').classList.toggle('show', v); };
  window.trineosPause = () => pause(true);
  $('pause').onclick = () => pause(true); $('resume').onclick = () => pause(false);
  $('quit').onclick = $('exit').onclick = () => send('exit'); $('again').onclick = () => location.reload();
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
  addEventListener('pointerdown', audio.start); addEventListener('keydown', audio.start);

  const showResults = () => {
    ended = true;
    $('rtitle').textContent = hero.place === 1 ? 'Ganaste la carrera' : `Terminaste en ${hero.place}.º lugar`;
    $('rows').replaceChildren(...[...race.karts].sort((a, b) => a.place - b.place).map((k) => {
      const tr = document.createElement('tr'); tr.className = k.human ? 'me' : '';
      for (const c of [`${k.place}.º`, catalog.drivers[k.index].name, k.lapTimes.length ? fmt(Math.min(...k.lapTimes)) : 'En pista']) { const td = document.createElement('td'); td.textContent = c; tr.append(td); }
      return tr;
    }));
    $('results').classList.add('show');
  };

  const onEvent = (e) => {
    const mine = e.kart === undefined || e.kart === me;
    if (e.type === 'count') { say(String(e.n)); audio.sfx.count(); } else if (e.type === 'go') { say('¡Ya!', 900); audio.sfx.go(); }
    else if (e.type === 'lap') {
      if (!mine) return;
      // Solo las vueltas del jugador salen del juego: las de la IA no son telemetría real.
      send('lap', { driverId: catalog.drivers[me].id, trackId: def.id, lapMs: e.ms, lap: e.lap });
      audio.sfx.lap(); if (e.lap === laps - 1) say('Última vuelta', 1500);
    } else if (e.type === 'finish') { if (mine) { world.celebrate(); audio.sfx.finish(); say('Meta', 1600); setTimeout(showResults, 2400); } }
    else if (e.type === 'splash') { spawn(e.x, e.y + 0.6, e.z, 0xffffff, 26, 4); audio.sfx.splash(); }
    else if (e.type === 'land') { const k = race.karts[e.kart]; spawn(k.x, k.y + 0.2, k.z, 0xffffff, 14, 2.4); if (mine) audio.sfx.bump?.(); }
    else if (e.type === 'gift') { spawn(e.x, e.y + 0.8, e.z, 0xffc23d, 10, 3); if (mine) audio.sfx.gift(); }
    else if (mine) audio.sfx[e.type]?.();
  };

  // -------------------------------------------------------------- cámara
  const cam = { x: 0, y: 0, z: 0, h: hero.h, fov: 64 }; let intro = true;
  const follow = (dt) => {
    const k = hero, travel = Math.abs(k.speed) > 4 && k.spin <= 0 ? Math.atan2(k.vx, k.vz) : k.h;
    const goal = k.speed < -1 ? k.h : travel; let d = Math.atan2(Math.sin(goal - cam.h), Math.cos(goal - cam.h));
    cam.h += d * (intro ? 1 : Math.min(1, dt * 5)); intro = false;
    const dist = 5.9 + (k.boost > 0 ? 0.9 : 0), portrait = camera.aspect < 1 ? 1.25 : 1;
    camera.position.set(k.x - Math.sin(cam.h) * dist * portrait, k.y - k.air * 0.45 + 2.95 * portrait, k.z - Math.cos(cam.h) * dist * portrait);
    camera.lookAt(k.x + Math.sin(cam.h) * 5, k.y + 1.15, k.z + Math.cos(cam.h) * 5);
    cam.fov += ((k.boost > 0 ? 76 : 62 + Math.max(0, k.speed) * 0.2) - cam.fov) * Math.min(1, dt * 4); camera.fov = cam.fov; camera.updateProjectionMatrix();
  };

  const E = new THREE.Euler(), qq = new THREE.Quaternion(), tilt = new THREE.Quaternion(), steerQ = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0.6, -0.8);
  const bone = (v, n, x, y, z) => { const b = v.bones[n]; if (b) b.b.quaternion.copy(b.q).multiply(qq.setFromEuler(E.set(x, y, z))); };
  const drawKarts = (time, dt) => race.karts.forEach((k, i) => {
    const v = views[i], sp = Math.abs(k.speed), t = race.track;
    v.g.position.set(k.x, k.y + 0.02, k.z);
    v.spinA = k.spin > 0 ? (1 - k.spin / 1.15) * Math.PI * 4 : 0;
    const j = slope(k.idx) * Math.cos(k.h - Math.atan2(t.tx[k.idx], t.tz[k.idx])); v.pitch += (-j - (k.air > 0 ? k.vy * 0.045 : 0) - v.pitch) * Math.min(1, dt * 8);
    v.g.rotation.set(v.pitch, k.h + v.spinA, 0, 'YXZ');
    v.roll += ((k.driftDir ? k.driftDir * 0.09 : k.steer * 0.045) * Math.min(1, sp / 12) - v.roll) * Math.min(1, dt * 7);
    v.body.rotation.z = v.roll; v.body.rotation.y = -k.driftDir * 0.28; v.body.position.y = sp > 3 ? Math.sin(time * 31 + i) * 0.012 : 0;
    const near = v.g.position.distanceTo(camera.position) < (i === me ? 99 : 15);
    v.car.visible = v.pilot.visible = near; v.low.material = near ? ghost : v.mate; v.low.renderOrder = near ? 5 : 0;
    for (const w of v.front) { w.rotation.y = -k.steer * 0.42; w.rotation.x += (k.speed / 0.25) * dt; }
    for (const w of v.rear) w.rotation.x += (k.speed / 0.29) * dt;
    v.wheel.quaternion.copy(v.wq).premultiply(steerQ.setFromAxisAngle(Z, k.steer * 0.55));
    if (near) {
      const wv = 0.1 + sp * 0.006;
      bone(v, 'head', 0, -k.steer * 0.3, k.steer * 0.1); bone(v, 'spine', 0, 0, k.steer * 0.1);
      for (const s of ['a', 'b']) for (let n = 1; n < 4; n++) bone(v, `scarf_${s}${n}`, Math.sin(time * 9 + n + (s === 'a' ? 0 : 2)) * wv * 1.4, 0, Math.sin(time * 7 + n * 0.9) * wv);
      for (let n = 1; n < 4; n++) bone(v, `hat_${n}`, Math.sin(time * 6 + n) * wv * 0.6, 0, k.steer * 0.12);
      bone(v, 'jaw', k.boost > 0 || k.spin > 0 ? 0.12 : 0, 0, 0);
    }
    v.flames.forEach((f, q) => { f.visible = k.boost > 0; f.scale.setScalar(0.85 + Math.sin(time * 60 + q * 2) * 0.25); });
    if (!paused && sp > 9 && k.air < 0.1 && v.g.position.distanceTo(camera.position) < 70) {
      const bx = k.x - Math.sin(k.h) * 0.9, bz = k.z - Math.cos(k.h) * 0.9, rx = Math.cos(k.h) * 0.7, rz = -Math.sin(k.h) * 0.7, s = Math.random() < 0.5 ? 1 : -1;
      if (k.driftDir) spawn(bx + rx * s, k.y + 0.1, bz + rz * s, k.drift > 1.7 ? 0xff7a35 : k.drift > 0.8 ? 0x35c8ff : 0xffffff, 1, 1.4);
      else if (k.offroad || Math.random() < 0.18) spawn(bx + rx * s, k.y + 0.1, bz + rz * s, 0xffffff, 1, 1.2);
    }
  });
  const drawProps = (time, dt) => {
    const alive = new Set();
    for (const o of race.objects) {
      alive.add(o.id); const v = propFor(o); let y = o.y;
      if (o.hit && !o.alive) { // cono o valla que sale volando
        const age = (o.type === 'cono' ? 8 : 10) - o.timer; v.visible = age < 1.6;
        v.position.set(o.x + o.hit.vx * age * 0.7, y + Math.max(0, 5 * age - 5.5 * age * age), o.z + o.hit.vz * age * 0.7); v.rotation.x = age * 7; continue;
      }
      if (o.type === 'cono' || o.type === 'valla') v.rotation.x = 0;
      v.visible = o.alive;
      if (o.type === 'regalo') { y += 0.35 + Math.sin(time * 2.4 + o.id) * 0.12; v.rotation.y = time * 1.2; }
      if (o.type === 'moneda') { y += 0.3; v.rotation.y = time * 3 + o.id; }
      if (o.type === 'bola') { y += 1.3; v.rotation.set(0, o.h, -o.lat / 1.3, 'YXZ'); }
      v.position.set(o.x, y + 0.05, o.z);
    }
    for (const [id, v] of props) if (!alive.has(id)) { scene.remove(v); props.delete(id); }
    const live = new Set();
    for (const s of race.shots) { live.add(s.id); let v = shots.get(s.id); if (!v) { v = build(el.BolaMisil); shots.set(s.id, v); scene.add(v); } v.position.set(s.x, s.y + 0.15, s.z); v.rotation.y += dt * 3; v.scale.setScalar(1.35); if (!paused) spawn(s.x, s.y + 0.4, s.z, 0xffffff, 1, 0.8); }
    for (const [id, v] of shots) if (!live.has(id)) { scene.remove(v); shots.delete(id); }
  };
  const hud = () => {
    const p = `${hero.place}º`; if ($('place').dataset.v !== p) { $('place').dataset.v = p; $('place').innerHTML = `${p}<small>/6</small>`; }
    set('lap', `Vuelta ${Math.min(hero.lap + 1, laps)} de ${laps}`); set('coins', `Monedas ${hero.coins}`);
    set('time', fmt(hero.done ? hero.lapTimes.at(-1) : Math.max(0, (race.time - hero.lapStart) * 1000))); set('best', hero.lapTimes.length ? `Mejor ${fmt(Math.min(...hero.lapTimes))}` : '');
    set('item', hero.item ? ITEM[hero.item] : 'Objeto'); $('item').classList.toggle('full', !!hero.item);
  };

  let prev = performance.now(), acc = 0, frames = 0, slow = 0, since = prev, clock = 0;
  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - prev) / 1000); prev = now;
    if (!paused) {
      clock += dt; acc += dt;
      if (!hero.done && !demo) Object.assign(hero.input, controls.read());
      hero.human = !demo; // en demo maneja la IA
      while (acc >= DT) { race.step(DT); acc -= DT; for (const e of race.events) onEvent(e); race.events.length = 0; }
      for (let i = 0; i < PN; i++) { const p = parts[i]; if (p.life <= 0) continue; p.life -= dt; p.v.y -= 6 * dt; pp[i * 3] += p.v.x * dt; pp[i * 3 + 1] += p.v.y * dt; pp[i * 3 + 2] += p.v.z * dt; if (p.life <= 0) pp[i * 3 + 1] = -999; }
      pg.attributes.position.needsUpdate = pg.attributes.color.needsUpdate = true;
    }
    follow(dt); drawKarts(clock, paused ? 0 : dt); drawProps(clock, dt); world.update(clock, paused ? 0 : dt, camera);
    sun.position.set(hero.x + th.dir[0], hero.y + th.dir[1], hero.z + th.dir[2]); sun.target.position.set(hero.x + Math.sin(cam.h) * 14, hero.y, hero.z + Math.cos(cam.h) * 14);
    renderer.render(scene, camera); hud(); if (frames % 3 === 0) drawMap();
    audio.motor(Math.abs(hero.speed), hero.boost > 0, !paused && !ended);
    // Si el teléfono no da abasto, baja calidad en vez de perder fluidez.
    if (++frames % 90 === 0) { const fps = 90000 / (now - since); since = now; window.trineosFps = fps; if (fps < 42 && !paused && !document.hidden) { slow++; if (slow === 2) sun.castShadow = false; else if (slow > 2 && ratio > 0.8) { ratio *= 0.8; renderer.setPixelRatio(ratio); resize(); } } }
  };
  window.trineosDebug = { race, renderer, scene, camera, views };
  requestAnimationFrame((n) => { prev = since = n; frame(n); });
  send('ready');
}

(window.Trineos || Q.has('track') ? boot() : showMenu()).catch((e) => { console.error(e); $('loadtext').textContent = 'No se pudo cargar la carrera. Vuelve al menú e intenta de nuevo.'; send('error', { message: String(e) }); });
