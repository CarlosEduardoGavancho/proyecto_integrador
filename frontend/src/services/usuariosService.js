import api from '../api/cliente.js';
import { limpiarParams } from '../utils/query.js';

export async function listarUsuarios(params, { signal } = {}) {
  const { data } = await api.get('/usuarios', { params: limpiarParams(params), signal });
  return { items: data.data, meta: data.meta };
}

export async function obtenerUsuario(id, { signal } = {}) {
  const { data } = await api.get(`/usuarios/${id}`, { signal });
  return data.data;
}

// Cuerpo exacto: { nombre, email, password, rol } (nunca activo)
export async function crearUsuario(datos) {
  const { data } = await api.post('/usuarios', datos);
  return data.data;
}

// PUT parcial. Devuelve { usuario, aviso } (aviso = body.meta.aviso, si el backend lo envía).
export async function actualizarUsuario(id, datos) {
  const { data } = await api.put(`/usuarios/${id}`, datos);
  return { usuario: data.data, aviso: data.meta?.aviso ?? null };
}
