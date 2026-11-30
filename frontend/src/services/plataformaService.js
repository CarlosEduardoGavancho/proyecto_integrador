import api from '../api/cliente.js';

// GET /panel/plataforma → { agencias, suscripciones, planes, usuariosActivos, ingresoMensualEstimado }
export async function obtenerPanelPlataforma({ signal } = {}) {
  const { data } = await api.get('/panel/plataforma', { signal });
  return data.data;
}
