// Cliente Prisma y extensión multi-tenant: forTenant(agenciaId) filtra y asigna agenciaId
// automáticamente en todos los modelos de negocio (aislamiento entre agencias, RN-01/RN-02).
const { PrismaClient, Prisma } = require('@prisma/client');

// Los montos Decimal se serializan como string con 2 decimales ("1500.00").
Prisma.Decimal.prototype.toJSON = function toJSON() {
  return this.toFixed(2);
};

// Opciones por defecto de TODAS las transacciones interactivas ($transaction(async tx => ...)),
// también las del cliente extendido forTenant. Los valores por defecto de Prisma (maxWait 2 s,
// timeout 5 s) se quedan cortos cuando varias reservas/pagos esperan el mismo FOR UPDATE o una
// conexión libre del pool (p. ej. las pruebas de concurrencia). READ COMMITTED explícito: cada
// sentencia ve lo confirmado antes de ella, necesario para contar cupos tras el bloqueo (RN-10).
const enteroPositivo = (valor, defecto) => {
  const n = Number.parseInt(valor, 10);
  return Number.isInteger(n) && n > 0 ? n : defecto;
};
const TRANSACCION = {
  maxWait: enteroPositivo(process.env.TX_MAX_WAIT_MS, 10000), // espera máx. por una conexión del pool
  timeout: enteroPositivo(process.env.TX_TIMEOUT_MS, 15000), // duración máx. de la transacción
  isolationLevel: 'ReadCommitted',
};

// Cliente base: lo usan authenticate, el login/registro (auth), los módulos de plataforma (SUPER_ADMIN, sin
// tenant), la verificación de suscripción, el seed y los fixtures de tests. Los servicios de negocio de la
// agencia NO lo usan: operan siempre con forTenant(ctx.agenciaId).
const prisma = new PrismaClient({ transactionOptions: TRANSACCION });

const MODELOS_TENANT = ['Cliente', 'Paquete', 'Salida', 'Reserva', 'Pasajero', 'Pago', 'Usuario'];

const CON_WHERE = new Set([
  'findUnique', 'findUniqueOrThrow', 'findFirst', 'findFirstOrThrow', 'findMany',
  'count', 'aggregate', 'groupBy', 'update', 'updateMany', 'delete', 'deleteMany', 'upsert',
]);

const sinAgencia = (data) => {
  if (!data || typeof data !== 'object') return data;
  const { agenciaId, ...resto } = data; // eslint-disable-line no-unused-vars
  return resto;
};

const conAgencia = (data, agenciaId) => ({ ...(data || {}), agenciaId });

const crearCliente = (agenciaId) =>
  prisma.$extends({
    name: `tenant-${agenciaId}`,
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!MODELOS_TENANT.includes(model)) return query(args);
          const a = { ...(args || {}) };

          if (CON_WHERE.has(operation)) {
            a.where = { ...(a.where || {}), agenciaId };
          }

          switch (operation) {
            case 'create':
              a.data = conAgencia(a.data, agenciaId);
              break;
            case 'createMany':
            case 'createManyAndReturn':
              a.data = Array.isArray(a.data)
                ? a.data.map((d) => conAgencia(d, agenciaId))
                : conAgencia(a.data, agenciaId);
              break;
            case 'update':
            case 'updateMany':
              a.data = sinAgencia(a.data);
              break;
            case 'upsert':
              a.create = conAgencia(a.create, agenciaId);
              a.update = sinAgencia(a.update);
              break;
            default:
              break;
          }
          return query(a);
        },
      },
    },
  });

const cache = new Map();

function forTenant(agenciaId) {
  if (!Number.isInteger(agenciaId) || agenciaId <= 0) {
    throw new Error('forTenant requiere un agenciaId entero positivo');
  }
  if (!cache.has(agenciaId)) cache.set(agenciaId, crearCliente(agenciaId));
  return cache.get(agenciaId);
}

module.exports = { prisma, forTenant, MODELOS_TENANT, Prisma, TRANSACCION };
