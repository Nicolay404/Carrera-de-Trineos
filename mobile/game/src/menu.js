// Menú para jugar en un navegador. En la app no aparece: allí el menú es de Flutter,
// que abre el juego con el piloto y el circuito ya elegidos en la dirección.
const KEY = 'trineos-menu';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const save = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* sin almacenamiento: solo no recuerda */ } };
const node = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

/** Miniatura del circuito, en el mismo sentido que el minimapa de la carrera. */
function shape(points) {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]), n = points.length;
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = 50 / Math.max(x1 - x0, y1 - y0);
  const at = (i) => { const p = points[(i + n) % n]; return [31 - (p[0] - (x0 + x1) / 2) * k, 31 - (p[1] - (y0 + y1) / 2) * k]; };
  let d = `M${at(0)}`;
  for (let i = 0; i < n; i++) { const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; d += `C${b.map((v, j) => v + (c[j] - a[j]) / 6)} ${c.map((v, j) => v - (e[j] - b[j]) / 6)} ${c}`; }
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path'), dot = document.createElementNS(ns, 'circle');
  svg.setAttribute('viewBox', '0 0 62 62'); svg.setAttribute('aria-hidden', 'true'); path.setAttribute('d', `${d}Z`);
  dot.setAttribute('cx', at(0)[0]); dot.setAttribute('cy', at(0)[1]); dot.setAttribute('r', 5); svg.append(path, dot);
  return svg;
}

export async function showMenu() {
  const { drivers, tracks } = await (await fetch('catalog.json')).json(), last = load();
  let driver = drivers.find((d) => d.id === last.driver) || drivers[0], track = tracks.find((t) => t.id === last.track) || tracks[0];
  const $ = (id) => document.getElementById(id), pilots = [], tiles = [];
  // Texto oscuro sobre colores claros, como en la app.
  const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); return 0.2126 * r ** 2.2 + 0.7152 * g ** 2.2 + 0.0722 * b ** 2.2 > 0.4; };

  const paint = () => {
    const card = $('mpilot'); card.style.background = driver.color; card.style.color = light(driver.color) ? '#16324a' : '#fff';
    $('mnumber').textContent = driver.number; $('mname').textContent = driver.name; $('mspecies').textContent = driver.species;
    const img = $('mphoto'); img.src = `retrato_${driver.id}.png`; img.alt = `${driver.name} en su trineo`;
    img.classList.remove('in'); void img.offsetWidth; img.classList.add('in');
    pilots.forEach((b, i) => b.setAttribute('aria-pressed', drivers[i] === driver)); tiles.forEach((b, i) => b.setAttribute('aria-pressed', tracks[i] === track));
    save({ driver: driver.id, track: track.id });
  };
  for (const d of drivers) {
    const b = node('button'), img = node('img'); b.type = 'button'; b.style.setProperty('--c', d.color); b.setAttribute('aria-label', `${d.name}, ${d.species}`);
    img.src = `retrato_${d.id}.png`; img.alt = ''; b.append(img); b.onclick = () => { driver = d; paint(); }; pilots.push(b);
  }
  for (const t of tracks) {
    const b = node('button'), text = node('span', 'mt'); b.type = 'button'; text.append(node('b', '', t.name), node('small', '', t.description));
    b.append(shape(t.points), text, node('em', '', `Nivel ${t.level}`)); b.onclick = () => { track = t; paint(); }; tiles.push(b);
  }
  $('mdrivers').replaceChildren(...pilots); $('mtracks').replaceChildren(...tiles);
  $('mstart').onclick = () => { location.href = `${location.pathname}?${new URLSearchParams({ track: track.id, driver: driver.id })}`; };
  paint(); $('load').remove(); $('menu').hidden = false; $('mstart').focus({ preventScroll: true });
}
