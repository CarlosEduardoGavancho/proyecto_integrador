// Permisos por rol: acciones (matriz 4.4) y rutas. Fuente única para menú, rutas y botones.
import { matchPath } from 'react-router-dom';

export const SUPER_ADMIN = 'SUPER_ADMIN';
export const ADMIN_AGENCIA = 'ADMIN_AGENCIA';
export const AGENTE = 'AGENTE';

export const ROLES_AGENCIA = [ADMIN_AGENCIA, AGENTE];
export const TODOS_LOS_ROLES = [SUPER_ADMIN, ADMIN_AGENCIA, AGENTE];

const ACCIONES = {
  'clientes.escribir': ROLES_AGENCIA,
  'clientes.eliminar': [ADMIN_AGENCIA],
  'paquetes.escribir': [ADMIN_AGENCIA],
  'salidas.escribir': [ADMIN_AGENCIA],
  'reservas.escribir': ROLES_AGENCIA,
  'reservas.completar': [ADMIN_AGENCIA],
  'reservas.verTodas': [ADMIN_AGENCIA],
  'pagos.registrar': ROLES_AGENCIA,
  'usuarios.gestionar': [ADMIN_AGENCIA],
  'miAgencia.ver': [ADMIN_AGENCIA],
  'plataforma.gestionar': [SUPER_ADMIN],
  'perfil.ver': TODOS_LOS_ROLES,
};

// Roles que pueden entrar a cada ruta (patrón de react-router).
export const ROLES_POR_RUTA = {
  '/panel': ROLES_AGENCIA,
  '/clientes': ROLES_AGENCIA,
  '/clientes/:id': ROLES_AGENCIA,
  '/paquetes': ROLES_AGENCIA,
  '/paquetes/:id': ROLES_AGENCIA,
  '/salidas': ROLES_AGENCIA,
  '/reservas': ROLES_AGENCIA,
  '/reservas/nueva': ROLES_AGENCIA,
  '/reservas/:id': ROLES_AGENCIA,
  '/reservas/:id/editar': ROLES_AGENCIA,
  '/usuarios': [ADMIN_AGENCIA],
  '/mi-agencia': [ADMIN_AGENCIA],
  '/perfil': TODOS_LOS_ROLES,
  '/plataforma': [SUPER_ADMIN],
  '/plataforma/planes': [SUPER_ADMIN],
  '/plataforma/agencias': [SUPER_ADMIN],
  '/plataforma/agencias/nueva': [SUPER_ADMIN],
  '/plataforma/agencias/:id': [SUPER_ADMIN],
  '/sin-permiso': TODOS_LOS_ROLES,
};

const rolDe = (usuarioORol) => (typeof usuarioORol === 'string' ? usuarioORol : usuarioORol?.rol);

// puede(usuario | rol, 'clientes.eliminar') → boolean
export function puede(usuarioORol, accion) {
  const rol = rolDe(usuarioORol);
  return Boolean(rol && ACCIONES[accion] && ACCIONES[accion].includes(rol));
}

export function rutaInicio(rol) {
  return rol === SUPER_ADMIN ? '/plataforma' : '/panel';
}

// ¿Puede este rol entrar a `pathname`? Rutas desconocidas (incluida «/») no se consideran permitidas.
export function rutaPermitida(rol, pathname) {
  if (!rol || typeof pathname !== 'string') return false;
  for (const [patron, roles] of Object.entries(ROLES_POR_RUTA)) {
    if (matchPath({ path: patron, end: true }, pathname)) return roles.includes(rol);
  }
  return false;
}
