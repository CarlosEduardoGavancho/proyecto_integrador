import api from '../api/cliente.js';

// GET /panel/resumen → { reservasPorEstado, ingresosMes, salidasProximas }
export async function obtenerResumen({ signal } = {}) {
  const { data } = await api.get('/panel/resumen', { signal });
  return data.data;
}
