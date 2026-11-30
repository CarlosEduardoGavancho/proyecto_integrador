// Eventos globales entre la capa HTTP y el contexto de sesión (evita dependencias circulares).
export const EVENTOS = {
  SESION_EXPIRADA: 'vg:sesion-expirada',
  SOLO_LECTURA: 'vg:solo-lectura',
};

export function emitir(nombre, detalle) {
  window.dispatchEvent(new CustomEvent(nombre, { detail: detalle }));
}

// Suscribe un manejador y devuelve la función para cancelar la suscripción.
export function escuchar(nombre, manejador) {
  window.addEventListener(nombre, manejador);
  return () => window.removeEventListener(nombre, manejador);
}
