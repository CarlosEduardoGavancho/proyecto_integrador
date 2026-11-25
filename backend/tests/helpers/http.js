// Utilidades HTTP para pruebas de integración: cliente supertest sobre la app, cabeceras de contexto
// (devContext de Fase 2) y limpieza de la BD de pruebas.
const request = require('supertest');
const app = require('../../src/app');
const { prisma } = require('../../src/config/prisma');

// Tablas de negocio y de plataforma, ordenadas de hijo a padre (orden de borrado).
const TABLAS = ['pagos', 'pasajeros', 'reservas', 'salidas', 'paquetes', 'clientes',
  'suscripciones', 'usuarios', 'agencias', 'planes'];

const api = request(app);

// Acepta un usuario (id, agenciaId, rol) o un contexto ({ usuarioId, agenciaId, rol }).
const headersDe = (u) => ({
  'X-Agencia-Id': String(u.agenciaId),
  'X-Usuario-Id': String(u.usuarioId ?? u.id),
  'X-Rol': u.rol,
});

// Vacía todas las tablas y reinicia los identificadores. Usa el cliente base (solo tests).
// MySQL no permite TRUNCATE con claves foráneas: se borra en orden hijo -> padre y se reinicia AUTO_INCREMENT.
const limpiarBD = async () => {
  for (const t of TABLAS) await prisma.$executeRawUnsafe(`DELETE FROM \`${t}\``);
  for (const t of TABLAS) await prisma.$executeRawUnsafe(`ALTER TABLE \`${t}\` AUTO_INCREMENT = 1`);
};

module.exports = { api, headersDe, limpiarBD };
