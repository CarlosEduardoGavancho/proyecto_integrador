// Lógica de negocio de Usuarios de la agencia. Cubre:
//  - RN-01: todo lo de la agencia va por forTenant(ctx.agenciaId); un usuario de otra agencia (o el SUPER_ADMIN,
//    que no tiene agencia) no se ve: 404.
//  - RN-02: email único en TODA la plataforma (409 EMAIL_DUPLICADO), comprobado con el cliente base porque
//    forTenant no vería los emails de otras agencias; la carrera la cierra la restricción única (P2002 en errorHandler).
//  - RN-05: tope de usuarios activos del plan al crear o reactivar (409 LIMITE_PLAN), con la agencia bloqueada.
//  - RN-19 (2.ª parte): un admin no se desactiva ni se cambia el rol a sí mismo (409 AUTOGESTION_NO_PERMITIDA)
//    y la agencia no queda sin ADMIN_AGENCIA activo (409 ULTIMO_ADMIN).
//  - D3: tokenVersion se incrementa al cambiar la contraseña o el rol, o al desactivar, para invalidar los JWT.
// Recibe ctx = { agenciaId, usuarioId, rol }, nunca req. Siempre devuelve UsuarioPublico (sin passwordHash).
const { prisma, forTenant } = require('../../config/prisma');
const { NotFoundError, ConflictError, ForbiddenError, ValidationError } = require('../../utils/errores');
const { paginar } = require('../../utils/paginacion');
const { USUARIO_PUBLICO } = require('../../utils/usuarioPublico');
const { hashPassword, compararPassword } = require('../auth/passwords');
const { bloquearAgencia, verificarLimite } = require('../plataforma/limites');

const ROLES_ASIGNABLES = ['ADMIN_AGENCIA', 'AGENTE'];

// Defensa en profundidad: el esquema Zod ya rechaza otros roles (422), pero el servicio no confía en ello.
function exigirRolAsignable(rol) {
  if (!ROLES_ASIGNABLES.includes(rol)) {
    throw new ForbiddenError('Solo se pueden asignar los roles ADMIN_AGENCIA y AGENTE');
  }
}

// RN-02: el email es único en toda la plataforma. Usa el cliente base (sin filtro de agencia).
// `idPropio` evita contar como duplicado al propio usuario que se edita.
async function verificarEmailLibre(email, idPropio) {
  const existente = await prisma.usuario.findUnique({ where: { email }, select: { id: true } });
  if (existente && existente.id !== idPropio) {
    throw new ConflictError('EMAIL_DUPLICADO', 'Ya existe un usuario con ese email');
  }
}

// Listado paginado. query: { page, limit, q?, rol?, activo? } ya validado.
async function listar(ctx, query) {
  const db = forTenant(ctx.agenciaId);
  const { q, rol, activo } = query;
  const where = {};
  if (q) where.OR = [{ nombre: { contains: q } }, { email: { contains: q } }];
  if (rol !== undefined) where.rol = rol;
  if (activo !== undefined) where.activo = activo;

  const { page, limit, skip, take } = paginar(query);
  const [items, total] = await Promise.all([
    db.usuario.findMany({
      where,
      select: USUARIO_PUBLICO,
      orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
      skip,
      take,
    }),
    db.usuario.count({ where }),
  ]);
  return { items, page, limit, total };
}

async function obtener(ctx, id) {
  const usuario = await forTenant(ctx.agenciaId).usuario.findFirst({ where: { id }, select: USUARIO_PUBLICO });
  if (!usuario) throw new NotFoundError('Usuario no encontrado');
  return usuario;
}

// RN-05 + RN-02: bloquea la agencia, verifica el tope de usuarios activos, comprueba el email y crea.
// El hash de la contraseña se calcula ANTES de abrir la transacción (bcrypt es lento y no debe retener el bloqueo).
async function crear(ctx, datos) {
  exigirRolAsignable(datos.rol);
  const passwordHash = await hashPassword(datos.password);

  return forTenant(ctx.agenciaId).$transaction(async (tx) => {
    await bloquearAgencia(tx, ctx.agenciaId);
    await verificarLimite(tx, ctx.agenciaId, 'usuarios');
    await verificarEmailLibre(datos.email);
    // agenciaId lo asigna forTenant; el usuario nace activo (el esquema no admite `activo` en el alta).
    return tx.usuario.create({
      data: { nombre: datos.nombre, email: datos.email, passwordHash, rol: datos.rol, activo: true },
      select: USUARIO_PUBLICO,
    });
  });
}

// Orden exacto (dentro de la transacción): bloquearAgencia -> leer (404) -> passwordActual (422, solo si cambia la
// contraseña propia o se envía passwordActual) -> autogestión (409) -> último admin (409) -> LIMITE_PLAN si
// reactiva -> email -> update.
// A1: cambiar la PROPIA contraseña por aquí exige `passwordActual` (se verifica con bcrypt contra el hash guardado);
// cambiar la de OTRO usuario de la agencia no la pide y rechaza `passwordActual` (422) para evitar ambigüedad.
async function actualizar(ctx, id, datos) {
  if (datos.rol !== undefined) exigirRolAsignable(datos.rol);
  const passwordHash = datos.password !== undefined ? await hashPassword(datos.password) : undefined;

  return forTenant(ctx.agenciaId).$transaction(async (tx) => {
    await bloquearAgencia(tx, ctx.agenciaId);

    const actual = await tx.usuario.findFirst({ where: { id }, select: USUARIO_PUBLICO });
    if (!actual) throw new NotFoundError('Usuario no encontrado');

    if (datos.passwordActual !== undefined && id !== ctx.usuarioId) {
      throw new ValidationError([{ campo: 'passwordActual', mensaje: 'Solo se usa al cambiar la propia contraseña' }]);
    }
    if (datos.password !== undefined && id === ctx.usuarioId) {
      if (datos.passwordActual === undefined) {
        throw new ValidationError([
          { campo: 'passwordActual', mensaje: 'Debe indicar la contraseña actual para cambiar la propia' },
        ]);
      }
      // Lectura mínima aparte: USUARIO_PUBLICO no incluye (ni debe incluir) passwordHash.
      const credencial = await tx.usuario.findFirst({ where: { id }, select: { passwordHash: true } });
      if (!(await compararPassword(datos.passwordActual, credencial && credencial.passwordHash))) {
        throw new ValidationError([{ campo: 'passwordActual', mensaje: 'La contraseña actual no es correcta' }]);
      }
    }

    const cambiaRol = datos.rol !== undefined && datos.rol !== actual.rol;
    const desactiva = datos.activo === false && actual.activo;
    const reactiva = datos.activo === true && !actual.activo;

    // RN-19: un admin no puede desactivarse ni cambiarse el rol a sí mismo.
    if (id === ctx.usuarioId && (desactiva || cambiaRol)) {
      throw new ConflictError(
        'AUTOGESTION_NO_PERMITIDA',
        'No puede desactivar su propio usuario ni cambiar su propio rol',
      );
    }

    // RN-19: la agencia debe conservar al menos un ADMIN_AGENCIA activo (defensivo: el que edita ya es uno).
    if (actual.rol === 'ADMIN_AGENCIA' && actual.activo && (desactiva || cambiaRol)) {
      const otrosAdmins = await tx.usuario.count({
        where: { rol: 'ADMIN_AGENCIA', activo: true, id: { not: id } },
      });
      if (otrosAdmins === 0) {
        throw new ConflictError('ULTIMO_ADMIN', 'La agencia debe conservar al menos un administrador activo');
      }
    }

    // RN-05: reactivar un usuario ocupa una plaza del plan (la agencia ya está bloqueada).
    if (reactiva) await verificarLimite(tx, ctx.agenciaId, 'usuarios');

    // RN-02: solo si el email realmente cambia.
    if (datos.email !== undefined && datos.email !== actual.email) {
      await verificarEmailLibre(datos.email, id);
    }

    // Lista blanca de campos: nada de agenciaId, passwordHash ni tokenVersion procedentes del cliente.
    const data = {};
    if (datos.nombre !== undefined) data.nombre = datos.nombre;
    if (datos.email !== undefined) data.email = datos.email;
    if (datos.rol !== undefined) data.rol = datos.rol;
    if (datos.activo !== undefined) data.activo = datos.activo;
    if (passwordHash !== undefined) data.passwordHash = passwordHash;

    // D3: invalida los JWT vigentes si cambia la contraseña o el rol, o si se desactiva el usuario.
    if (passwordHash !== undefined || cambiaRol || desactiva) {
      data.tokenVersion = { increment: 1 };
    }

    return tx.usuario.update({ where: { id }, data, select: USUARIO_PUBLICO });
  });
}

module.exports = { listar, obtener, crear, actualizar };
