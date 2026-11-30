import api from '../api/cliente.js';

// POST /auth/login → { token, tipo, expiraEn, usuario: UsuarioPublico & { agencia } }
export async function login({ email, password }) {
  const { data } = await api.post('/auth/login', { email, password });
  return data.data;
}

// POST /auth/register-agencia → { token, tipo, expiraEn, usuario, agencia, suscripcion }
export async function registrarAgencia({ agencia, admin }) {
  const { data } = await api.post('/auth/register-agencia', { agencia, admin });
  return data.data;
}

// GET /auth/me → UsuarioPublico & { agencia | null, soloLectura }
export async function obtenerPerfil({ signal } = {}) {
  const { data } = await api.get('/auth/me', { signal });
  return data.data;
}

// PATCH /auth/password → { token, tipo, expiraEn }
export async function cambiarPassword({ passwordActual, passwordNueva }) {
  const { data } = await api.patch('/auth/password', { passwordActual, passwordNueva });
  return data.data;
}
