import api from '../api/cliente.js';

// GET /mi-agencia → { agencia, suscripcion | null, consumo, soloLectura }
export async function obtenerMiAgencia({ signal } = {}) {
  const { data } = await api.get('/mi-agencia', { signal });
  return data.data;
}
