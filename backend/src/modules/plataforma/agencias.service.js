// Servicio de agencias (SUPER_ADMIN, cliente base: la plataforma no usa forTenant). Cubre RF-06, RN-01
// (el SUPER_ADMIN gestiona agencias, no sus datos de negocio), RN-02 (email de usuario único en toda la
// plataforma), RUC único y RN-04 (alta con suscripción inicial ACTIVA).
// crearConAdmin lo consumen POST /agencias (SUPER_ADMIN) y POST /auth/register-agencia (público).
const { prisma } = require('../../config/prisma');
const { NotFoundError, ConflictError } = require('../../utils/errores');
const { paginar } = require('../../utils/paginacion');
const { hoyISO, aFechaDB } = require('../../utils/fechas');
const { USUARIO_PUBLICO } = require('../../utils/usuarioPublico');
const { hashPassword } = require('../auth/passwords');
const { consumo } = require('./limites');
const { agenciaDTO, suscripcionDTO, elegirSuscripcionActual } = require('./plataforma.dto');
const { sumarDias, suscripcionActualDe } = require('./suscripciones.service');
const { DIAS_DEFECTO } = require('./suscripciones.schemas');

const ORDEN_RECIENTE = [{ createdAt: 'desc' }, { id: 'desc' }];

const noEncontrada = () => new NotFoundError('Agencia no encontrada');

async function buscar(id) {
  const agencia = await prisma.agencia.findUnique({ where: { id } });
  if (!agencia) throw noEncontrada();
  return agencia;
}

// Listado: Agencia (con suscripcionActual) y usuariosActivos. q busca en nombre, RUC o email.
async function listar(query) {
  const where = {};
  if (query.q) {
    where.OR = [
      { nombre: { contains: query.q } },
      { ruc: { contains: query.q } },
      { email: { contains: query.q } },
    ];
  }
  if (query.activa !== undefined) where.activa = query.activa;

  const { page, limit, skip, take } = paginar(query);
  const [total, agencias] = await Promise.all([
    prisma.agencia.count({ where }),
    prisma.agencia.findMany({ where, orderBy: [{ nombre: 'asc' }, { id: 'asc' }], skip, take }),
  ]);
  if (agencias.length === 0) return { items: [], page, limit, total };

  // Dos consultas para toda la página (sin N+1): suscripciones con plan y usuarios activos por agencia.
  const ids = agencias.map((a) => a.id);
  const [suscripciones, usuarios] = await Promise.all([
    prisma.suscripcion.findMany({
      where: { agenciaId: { in: ids } }, include: { plan: true }, orderBy: ORDEN_RECIENTE,
    }),
    prisma.usuario.groupBy({
      by: ['agenciaId'], where: { agenciaId: { in: ids }, activo: true }, _count: { _all: true },
    }),
  ]);
  const usuariosPorAgencia = new Map(usuarios.map((u) => [u.agenciaId, u._count._all]));
  const items = agencias.map((a) => ({
    ...agenciaDTO(a, elegirSuscripcionActual(suscripciones.filter((s) => s.agenciaId === a.id))),
    usuariosActivos: usuariosPorAgencia.get(a.id) || 0,
  }));
  return { items, page, limit, total };
}

// Detalle: Agencia & { suscripciones (createdAt desc), consumo } (RN-05).
async function obtener(id) {
  const agencia = await buscar(id);
  const suscripciones = await prisma.suscripcion.findMany({
    where: { agenciaId: id }, include: { plan: true }, orderBy: ORDEN_RECIENTE,
  });
  return {
    ...agenciaDTO(agencia, elegirSuscripcionActual(suscripciones)),
    suscripciones: suscripciones.map(suscripcionDTO),
    consumo: await consumo(prisma, id),
  };
}

// Edición parcial; el RUC no se edita. Desactivar (activa:false) deja la agencia en solo lectura (RN-04).
async function actualizar(id, datos) {
  await buscar(id);
  const agencia = await prisma.agencia.update({ where: { id }, data: datos });
  return agenciaDTO(agencia, await suscripcionActualDe(prisma, id));
}

// Contrato con auth (registro público) y POST /agencias. Exactamente uno de planId / planNombre.
//  - planId: inexistente -> 404; inactivo -> 409 PLAN_INACTIVO.
//  - planNombre: inexistente o inactivo -> 409 PLAN_NO_DISPONIBLE.
// El hash de la contraseña se calcula ANTES de abrir la transacción (bcrypt es lento y no debe retener
// conexión ni bloqueos). Una sola transacción: si algo falla no queda nada creado.
async function crearConAdmin({ agencia, admin, planId, planNombre, dias = DIAS_DEFECTO }) {
  if ((planId === undefined || planId === null) === (planNombre === undefined || planNombre === null)) {
    throw new Error('crearConAdmin requiere exactamente uno de planId o planNombre');
  }
  if (!Number.isInteger(dias) || dias < 1 || dias > 366) {
    throw new Error('crearConAdmin: dias debe ser un entero entre 1 y 366');
  }
  const email = String(admin.email).trim().toLowerCase(); // RN-02
  const passwordHash = await hashPassword(admin.password);
  const hoy = hoyISO();

  return prisma.$transaction(async (tx) => {
    let plan;
    if (planId !== undefined && planId !== null) {
      plan = await tx.plan.findUnique({ where: { id: planId } });
      if (!plan) throw new NotFoundError('Plan no encontrado');
      if (!plan.activo) throw new ConflictError('PLAN_INACTIVO', 'El plan está inactivo y no puede asignarse');
    } else {
      plan = await tx.plan.findUnique({ where: { nombre: planNombre } });
      if (!plan || !plan.activo) {
        throw new ConflictError('PLAN_NO_DISPONIBLE', 'El plan de registro no está disponible');
      }
    }

    // La comprobación previa usa el cliente base (toda la plataforma); la restricción única cierra la carrera.
    if (await tx.agencia.findUnique({ where: { ruc: agencia.ruc }, select: { id: true } })) {
      throw new ConflictError('RUC_DUPLICADO', 'Ya existe una agencia con ese RUC');
    }
    if (await tx.usuario.findUnique({ where: { email }, select: { id: true } })) {
      throw new ConflictError('EMAIL_DUPLICADO', 'Ya existe un usuario con ese email');
    }

    const creada = await tx.agencia.create({
      data: {
        nombre: agencia.nombre,
        ruc: agencia.ruc,
        email: agencia.email,
        telefono: agencia.telefono ?? null,
      },
    });
    const suscripcion = await tx.suscripcion.create({
      data: {
        agenciaId: creada.id,
        planId: plan.id,
        estado: 'ACTIVA',
        fechaInicio: aFechaDB(hoy),
        fechaFin: aFechaDB(sumarDias(hoy, dias)),
      },
      include: { plan: true },
    });
    const usuario = await tx.usuario.create({
      data: { agenciaId: creada.id, nombre: admin.nombre, email, passwordHash, rol: 'ADMIN_AGENCIA' },
      select: USUARIO_PUBLICO,
    });

    return {
      agencia: agenciaDTO(creada, suscripcion),
      admin: usuario,
      suscripcion: suscripcionDTO(suscripcion),
    };
  });
}

module.exports = { listar, obtener, actualizar, crearConAdmin };
