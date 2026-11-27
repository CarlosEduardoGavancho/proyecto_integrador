// Sustituto de @prisma/client para las pruebas unitarias (sin motor de Prisma ni MySQL).
// Uso en cada prueba que lo necesite (ajustando la ruta relativa):
//   jest.mock('@prisma/client', () => require('../mocks/prismaClient'));
// NO ponerlo en una carpeta __mocks__: Jest lo aplicaría también a las pruebas de integración.
const Decimal = require('decimal.js');

class PrismaClientKnownRequestError extends Error {
  constructor(message, { code, meta, clientVersion } = {}) {
    super(message);
    this.name = 'PrismaClientKnownRequestError';
    this.code = code;
    this.meta = meta;
    this.clientVersion = clientVersion;
  }
}

// Plantilla de Prisma.sql: guarda las partes y los valores para poder inspeccionarlos en las pruebas.
const sql = (strings, ...values) => ({ strings, values });
const empty = { strings: [''], values: [] };

// Modelos y operaciones simulables; cada operación es un jest.fn() (por defecto devuelve undefined).
const MODELOS = ['usuario', 'agencia', 'plan', 'suscripcion', 'cliente', 'paquete', 'salida', 'reserva', 'pasajero', 'pago'];
const OPERACIONES = [
  'findUnique', 'findFirst', 'findMany', 'count', 'create', 'createMany', 'update', 'updateMany', 'delete', 'deleteMany',
  'aggregate', 'groupBy',
]; // T8: se añadió 'createMany' (lo usa reservas.service.crear/actualizar para los pasajeros)

class PrismaClient {
  constructor() {
    for (const modelo of MODELOS) {
      this[modelo] = {};
      for (const op of OPERACIONES) this[modelo][op] = jest.fn();
    }
    this.$queryRaw = jest.fn();
    this.$queryRawUnsafe = jest.fn();
    this.$executeRawUnsafe = jest.fn();
    this.$disconnect = jest.fn();
    this.$transaction = jest.fn((fn) => (typeof fn === 'function' ? fn(this) : Promise.all(fn)));
    this.$extends = jest.fn(() => this);
  }
}

const Prisma = { Decimal, PrismaClientKnownRequestError, sql, empty };

module.exports = { PrismaClient, Prisma };
