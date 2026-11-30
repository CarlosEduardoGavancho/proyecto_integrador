import api from '../api/cliente.js';

// POST /agencias/:id/suscripciones → 201 con la Suscripcion creada. `dias` es opcional (defecto 30 en el backend).
export async function asignarSuscripcion(agenciaId, { planId, dias }) {
  const cuerpo = { planId };
  if (dias !== undefined && dias !== null) cuerpo.dias = dias;
  const { data } = await api.post(`/agencias/${agenciaId}/suscripciones`, cuerpo);
  return data.data;
}

// PATCH /suscripciones/:id → Suscripcion. estado: 'SUSPENDIDA' | 'ACTIVA'
export async function cambiarEstadoSuscripcion(id, estado) {
  const { data } = await api.patch(`/suscripciones/${id}`, { estado });
  return data.data;
}
