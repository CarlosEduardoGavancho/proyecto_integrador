// Lógica de Auth: login, perfil, cambio de contraseña y registro público de agencia.
// Reglas que cubre:
//  - RNF-02 / D6: mismo 401 CREDENCIALES_INVALIDAS (mismo mensaje) si el email no existe o la contraseña no
//    coincide; bcrypt.compare se ejecuta SIEMPRE (hash ficticio si no hay usuario) para igualar los tiempos.
//    Contraseña correcta con usuario inactivo: 403 USUARIO_INACTIVO. Una agencia inactiva NO impide el login.
//  - RNF-02 / D3: passwordHash y tokenVersion nunca salen de este módulo (solo campos de USUARIO_PUBLICO).
//  - D3 / D5: cambiarPassword hashea la nueva, incrementa tokenVersion (invalida los tokens anteriores) y
//    devuelve un token nuevo. La contraseña actual incorrecta es 422 (no 401) para no confundirla con sesión caducada.
//  - RF-02 / D4 / RN-02: el registro público delega en plataforma/agencias.service.crearConAdmin (una sola
//    transacción: agencia + suscripción inicial + primer ADMIN_AGENCIA).
//  - RN-04 / D8: perfil informa soloLectura (agencia inactiva o sin suscripción vigente).
// Usa el cliente base: aquí todavía no hay tenant. Recibe datos ya validados, nunca req.
const { prisma } = require('../../config/prisma');
const env = require('../../config/env');
const { UnauthorizedError, ForbiddenError, ValidationError } = require('../../utils/errores');
const { USUARIO_PUBLICO } = require('../../utils/usuarioPublico');
const { ROLES } = require('../../utils/roles');
const { firmarToken } = require('./tokens');
const { hashPassword, compararPassword } = require('./passwords');
const { suscripcionVigente } = require('../plataforma/limites');
const agenciasService = require('../plataforma/agencias.service');

const CAMPOS_PUBLICOS = Object.keys(USUARIO_PUBLICO);
const SELECT_AGENCIA_BASICA = { select: { id: true, nombre: true, activa: true } };

// Copia solo los campos de UsuarioPublico (descarta passwordHash, tokenVersion o cualquier otro campo).
function aUsuarioPublico(usuario) {
  const publico = {};
  for (const campo of CAMPOS_PUBLICOS) publico[campo] = usuario[campo];
  return publico;
}

const aAgenciaBasica = (agencia) => (agencia ? { id: agencia.id, nombre: agencia.nombre, activa: agencia.activa } : null);

// Sesion = { token, tipo: 'Bearer', expiraEn }
function crearSesion({ id, rol, agenciaId, tokenVersion }) {
  const { token, expiraEn } = firmarToken({ id, rol, agenciaId, tokenVersion });
  return { token, tipo: 'Bearer', expiraEn };
}

// { ...Sesion, usuario: UsuarioPublico & { agencia: { id, nombre, activa } | null } }
async function login({ email, password }) {
  const usuario = await prisma.usuario.findUnique({
    where: { email },
    select: { ...USUARIO_PUBLICO, passwordHash: true, tokenVersion: true, agencia: SELECT_AGENCIA_BASICA },
  });

  // Siempre se compara (contra un hash ficticio si el usuario no existe): mismo costo en ambos casos.
  const coincide = await compararPassword(password, usuario ? usuario.passwordHash : null);
  if (!usuario || !coincide) {
    throw new UnauthorizedError('Correo o contraseña incorrectos', 'CREDENCIALES_INVALIDAS');
  }
  // Solo quien conoce la contraseña llega a ver este 403.
  if (!usuario.activo) {
    throw new ForbiddenError('El usuario está inactivo; contacte al administrador', 'USUARIO_INACTIVO');
  }

  return {
    ...crearSesion({
      id: usuario.id,
      rol: usuario.rol,
      agenciaId: usuario.agenciaId,
      tokenVersion: usuario.tokenVersion,
    }),
    usuario: { ...aUsuarioPublico(usuario), agencia: aAgenciaBasica(usuario.agencia) },
  };
}

// auth = req.auth = { usuarioId, rol, agenciaId, agenciaActiva }.
// → UsuarioPublico & { agencia, soloLectura }. soloLectura = usuario de agencia con agencia inactiva o sin
// suscripción vigente; siempre false para el SUPER_ADMIN.
async function perfil(auth) {
  const usuario = await prisma.usuario.findUnique({
    where: { id: auth.usuarioId },
    select: { ...USUARIO_PUBLICO, agencia: SELECT_AGENCIA_BASICA },
  });
  if (!usuario) throw new UnauthorizedError('Sesión no válida; inicie sesión nuevamente');

  let soloLectura = false;
  if (usuario.rol !== ROLES.SUPER_ADMIN && usuario.agenciaId !== null) {
    const agenciaActiva = usuario.agencia ? usuario.agencia.activa : false;
    soloLectura = !agenciaActiva || !(await suscripcionVigente(prisma, usuario.agenciaId));
  }

  return { ...aUsuarioPublico(usuario), agencia: aAgenciaBasica(usuario.agencia), soloLectura };
}

// → Sesion (token nuevo). El token anterior deja de valer porque tokenVersion se incrementa.
async function cambiarPassword(auth, { passwordActual, passwordNueva }) {
  const usuario = await prisma.usuario.findUnique({
    where: { id: auth.usuarioId },
    select: { id: true, passwordHash: true },
  });
  if (!usuario) throw new UnauthorizedError('Sesión no válida; inicie sesión nuevamente');

  if (!(await compararPassword(passwordActual, usuario.passwordHash))) {
    throw new ValidationError([{ campo: 'passwordActual', mensaje: 'La contraseña actual no es correcta' }]);
  }

  const passwordHash = await hashPassword(passwordNueva);
  const actualizado = await prisma.usuario.update({
    where: { id: usuario.id },
    data: { passwordHash, tokenVersion: { increment: 1 } },
    select: { id: true, rol: true, agenciaId: true, tokenVersion: true },
  });

  return crearSesion({
    id: actualizado.id,
    rol: actualizado.rol,
    agenciaId: actualizado.agenciaId,
    tokenVersion: actualizado.tokenVersion,
  });
}

// body = { agencia, admin } ya validado. → { ...Sesion, usuario, agencia, suscripcion }.
// Los errores (RUC_DUPLICADO, EMAIL_DUPLICADO, PLAN_NO_DISPONIBLE) los lanza crearConAdmin y nada queda creado.
async function registrarAgencia({ agencia, admin }) {
  const resultado = await agenciasService.crearConAdmin({
    agencia,
    admin,
    planNombre: env.PLAN_REGISTRO,
    dias: env.DIAS_SUSCRIPCION_INICIAL,
  });

  const usuario = aUsuarioPublico(resultado.admin);
  // Usuario recién creado: tokenVersion = 0 (valor por defecto de la columna; UsuarioPublico no lo expone).
  const sesion = crearSesion({ id: usuario.id, rol: usuario.rol, agenciaId: usuario.agenciaId, tokenVersion: 0 });

  return { ...sesion, usuario, agencia: resultado.agencia, suscripcion: resultado.suscripcion };
}

module.exports = { login, perfil, cambiarPassword, registrarAgencia };
