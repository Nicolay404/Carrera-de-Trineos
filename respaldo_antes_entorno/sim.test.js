import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DT, Race } from '../src/sim.js';
import { at, buildTrack } from '../src/track.js';

const { tracks, drivers } = JSON.parse(readFileSync(new URL('../../assets/game/catalog.json', import.meta.url)));
const MIN_LAP_MS = 40000; // el mismo mínimo que exige el backend

function run(def, player, prepare) {
  const race = new Race(def, drivers.map((d) => d.id), player, 3);
  let spins = 0;
  while (race.finished < 6 && race.time < 420) {
    prepare?.(race);
    race.step(DT);
    for (const e of race.events) if (e.type === 'spin') spins++;
    race.events.length = 0;
  }
  return { race, spins };
}

test('hay 5 circuitos y 6 competidores', () => {
  assert.equal(tracks.length, 5);
  assert.equal(drivers.length, 6);
});

for (const def of tracks) {
  test(`${def.id}: el trazado no se cruza ni se encima`, () => {
    const t = buildTrack(def);
    for (let i = 0; i < t.N; i += 3) {
      assert.ok(Math.abs(t.curv[i]) < 1 / 12, `curva demasiado cerrada en ${i}`);
      for (let j = i + 60; j < t.N && t.N - j + i > 60; j += 3)
        assert.ok(Math.hypot(t.x[i] - t.x[j], t.z[i] - t.z[j]) > 24, `tramos ${i} y ${j} muy juntos`);
    }
  });

  test(`${def.id}: todos terminan y cada vuelta supera el mínimo`, () => {
    const { race, spins } = run(def, -1);
    assert.equal(race.finished, 6, 'alguien no terminó');
    const all = race.karts.flatMap((k) => k.lapTimes);
    assert.equal(all.length, 18);
    assert.ok(Math.min(...all) > MIN_LAP_MS);
    console.log(def.id, 'vueltas', Math.min(...all), '-', Math.max(...all), 'ms; trompos', spins);
  });

  test(`${def.id}: ni conduciendo perfecto se baja de 40 s`, () => {
    // Piloto con monedas al máximo e impulso la mitad del tiempo.
    const { race } = run(def, -1, (r) => {
      const k = r.karts[0];
      k.skill = 1.06; k.coins = 10; k.safe = 1;
      if (r.time > 0 && r.time % 2 < 1) k.boost = Math.max(k.boost, 0.05);
    });
    assert.ok(Math.min(...race.karts[0].lapTimes) > MIN_LAP_MS, `${race.karts[0].lapTimes}`);
  });
}

test('retroceder sobre la meta no regala una vuelta', () => {
  const race = new Race(tracks[0], drivers.map((d) => d.id), 0, 3);
  const k = race.karts[0];
  race.time = 1;
  for (const s of [-3, 3, -3, 3, -3, 3]) {
    const p = at(race.track, s, 0);
    k.x = p.x; k.z = p.z;
    race.locate(k);
  }
  assert.equal(k.lap, 0);
});
