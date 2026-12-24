// Joystick táctil flotante + botones. También teclado, para probar en la PC.
const $ = (id) => document.getElementById(id);
const R = 56;

export function createInput() {
  const state = { steer: 0, throttle: 0, drift: false, item: false };
  const stick = $('stick'), base = $('base'), knob = $('knob');
  const keys = new Set();
  let id = null, cx = 0, cy = 0, sx = 0, sy = 0, dBtn = false, iBtn = false;

  const place = (el, x, y) => { el.style.left = `${x}px`; el.style.top = `${y}px`; };
  const rest = () => { const b = stick.getBoundingClientRect(); place(base, 112, b.height - 100); place(knob, 112, b.height - 100); };
  const move = (e) => {
    const b = stick.getBoundingClientRect();
    let dx = e.clientX - b.left - cx, dy = e.clientY - b.top - cy;
    const l = Math.hypot(dx, dy);
    if (l > R) { dx *= R / l; dy *= R / l; }
    place(knob, cx + dx, cy + dy);
    sx = dx / R; sy = -dy / R;
  };
  stick.addEventListener('pointerdown', (e) => {
    // Manda el toque más nuevo: si el sistema se quedó con el anterior (un aviso
    // encima, por ejemplo), el joystick no puede quedar trabado.
    id = e.pointerId; stick.setPointerCapture(id);
    const b = stick.getBoundingClientRect(); cx = e.clientX - b.left; cy = e.clientY - b.top;
    place(base, cx, cy); move(e);
  });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  const release = () => { id = null; sx = sy = 0; dBtn = iBtn = false; keys.clear(); rest(); };
  const end = (e) => { if (e.pointerId === id) { id = null; sx = sy = 0; rest(); } };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(n, end);
  const hold = (el, set) => {
    el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); el.classList.add('down'); set(true); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, () => { el.classList.remove('down'); set(false); });
  };
  hold($('drift'), (v) => { dBtn = v; }); hold($('item'), (v) => { iBtn = v; });
  addEventListener('keydown', (e) => keys.add(e.code)); addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', release); addEventListener('resize', rest);
  rest();

  const read = () => {
    const k = (...c) => c.some((x) => keys.has(x));
    const kx = (k('ArrowRight', 'KeyD') ? 1 : 0) - (k('ArrowLeft', 'KeyA') ? 1 : 0), ky = (k('ArrowUp', 'KeyW') ? 1 : 0) - (k('ArrowDown', 'KeyS') ? 1 : 0);
    // Zona muerta pequeña y respuesta suave cerca del centro para dirigir con precisión.
    const dead = Math.abs(sx) < 0.1 ? 0 : Math.sign(sx) * ((Math.abs(sx) - 0.1) / 0.9) ** 1.35;
    state.steer = kx || dead;
    // Mientras el pulgar esté puesto se acelera; solo tirar claramente hacia abajo frena.
    state.throttle = ky || (id === null ? 0 : sy < -0.55 ? -1 : 1);
    state.drift = dBtn || k('Space', 'ShiftLeft'); state.item = iBtn || k('KeyX', 'Enter');
    return state;
  };
  return { read, release };
}
