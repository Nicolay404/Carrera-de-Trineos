// Único punto de contacto con Flutter. El juego no sabe nada de SQLite ni de la
// red: solo avisa lo que pasó y la app decide qué hacer con ello.
export function send(type, data = {}) {
  const message = JSON.stringify({ type, ...data });
  if (window.Trineos) window.Trineos.postMessage(message);
  else {
    console.log('[Trineos]', message); // abierto en un navegador normal
    if (type === 'exit') location.href = location.pathname; // sin circuito en la dirección se muestra el menú
  }
}
