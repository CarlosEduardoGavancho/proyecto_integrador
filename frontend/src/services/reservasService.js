import api from '../api/cliente.js';
import { limpiarParams } from '../utils/query.js';

export async function listarReservas(params, { signal } = {}) {
  const { data } = await api.get('/reservas', { params: limpiarParams(params), signal });
  return { items: data.data, meta: data.meta };
}

export async function obtenerReserva(id, { signal } = {}) {
  const { data } = await api.get(`/reservas/${id}`, { signal });
  return data.data;
}

// Cuerpo: { clienteId, salidaId, observaciones?, pasajeros: [{ tipoDocumento, documento, nombres, apellidos, fechaNacimiento? }] }
export async function crearReserva(datos) {
  const { data } = await api.post('/reservas', datos);
  return data.data;
}

// Cuerpo: { observaciones?: string | null, pasajeros? } (al menos uno; los pasajeros van sin id)
export async function actualizarReserva(id, datos) {
  const { data } = await api.put(`/reservas/${id}`, datos);
  return data.data;
}

export async function eliminarReserva(id) {
  await api.delete(`/reservas/${id}`);
}

export async function cambiarEstadoReserva(id, estado) {
  const { data } = await api.patch(`/reservas/${id}/estado`, { estado });
  return data.data;
}
