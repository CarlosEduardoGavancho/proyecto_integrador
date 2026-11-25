// Lógica de negocio de Clientes: listado, alta, edición y baja. Cubre RN-03 (documento único)
// y RN-17 (no eliminar clientes con reservas; se desactivan). Recibe ctx, nunca req.
const { forTenant } = require('../../config/prisma');
const { NotFoundError, ConflictError, ValidationError } = require('../../utils/errores');
const { paginar } = require('../../utils/paginacion');
const { mensajeDocumento } = require('./clientes.schemas');

// Listado paginado. query: { page, limit, q?, activo? } ya validado.
async function listar(ctx, query) {
  const db = forTenant(ctx.agenciaId);
  const { q, activo } = query;
  const where = {};
  if (q) {
    where.OR = [
      { nombres: { contains: q } },
      { apellidos: { contains: q } },
      { documento: { contains: q } },
      { email: { contains: q } },
    ];
  }
  if (activo !== undefined) where.activo = activo;

  const { skip, take } = paginar(query);
  const [items, total] = await Promise.all([
    db.cliente.findMany({
      where,
      orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }],
      skip,
      take,
    }),
    db.cliente.count({ where }),
  ]);
  return { items, total };
}

async function obtener(ctx, id) {
  const cliente = await forTenant(ctx.agenciaId).cliente.findFirst({ where: { id } });
  if (!cliente) throw new NotFoundError('Cliente no encontrado');
  return cliente;
}

async function crear(ctx, datos) {
  return forTenant(ctx.agenciaId).cliente.create({ data: datos });
}

// Si el documento o su tipo cambian, se valida el resultado combinado con los valores guardados.
async function actualizar(ctx, id, datos) {
  const actual = await obtener(ctx, id);

  if (datos.tipoDocumento !== undefined || datos.documento !== undefined) {
    const tipo = datos.tipoDocumento ?? actual.tipoDocumento;
    const documento = datos.documento ?? actual.documento;
    const mensaje = mensajeDocumento(tipo, documento);
    if (mensaje) throw new ValidationError([{ campo: 'documento', mensaje }]);
  }

  return forTenant(ctx.agenciaId).cliente.update({ where: { id }, data: datos });
}

// RN-17: un cliente con reservas no se elimina; se responde 409 y se sugiere desactivarlo.
async function eliminar(ctx, id) {
  const db = forTenant(ctx.agenciaId);
  await obtener(ctx, id);
  const reservas = await db.reserva.count({ where: { clienteId: id } });
  if (reservas > 0) {
    throw new ConflictError(
      'TIENE_RESERVAS',
      'El cliente tiene reservas y no puede eliminarse; desactívelo en su lugar',
    );
  }
  await db.cliente.delete({ where: { id } });
}

module.exports = { listar, obtener, crear, actualizar, eliminar };
