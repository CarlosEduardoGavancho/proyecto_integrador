// Utilidades HTTP para pruebas de integración: cliente supertest sobre la app, JWT reales firmados con el
// JWT_SECRET de pruebas (headersDe/tokenDe), login por API y limpieza de la BD de pruebas.
const request = require('supertest');
const app = require('../../src/app');
const { prisma } = require('../../src/config/prisma');
const { firmarToken } = require('../../src/modules/auth/tokens');

// Tablas de negocio y de plataforma, ordenadas de hijo a padre (orden de borrado).
const TABLAS = ['pagos', 'pasajeros', 'reservas', 'salidas', 'paquetes', 'clientes',
  'suscripciones', 'usuarios', 'agencias', 'planes'];

const api = request(app);

// JWT real para un usuario (fila de BD) o un contexto ({ usuarioId, agenciaId, rol }). tokenVersion por defecto 0.
const tokenDe = (u) =>
  firmarToken({
    id: u.usuarioId ?? u.id,
    rol: u.rol,
    agenciaId: u.agenciaId ?? null,
    tokenVersion: u.tokenVersion ?? 0,
  }).token;

// Cabecera Authorization con un JWT firmado (misma firma y nombre que en la Fase 2).
const headersDe = (u) => ({ Authorization: `Bearer ${tokenDe(u)}` });

// POST /api/v1/auth/login: devuelve la respuesta de supertest.
const login = (email, password) => api.post('/api/v1/auth/login').send({ email, password });

// Vacía todas las tablas y reinicia los identificadores. Usa el cliente base (solo tests).
// MySQL no permite TRUNCATE con claves foráneas: se borra en orden hijo -> padre y se reinicia AUTO_INCREMENT.
const limpiarBD = async () => {
  for (const t of TABLAS) await prisma.$executeRawUnsafe(`DELETE FROM \`${t}\``);
  for (const t of TABLAS) await prisma.$executeRawUnsafe(`ALTER TABLE \`${t}\` AUTO_INCREMENT = 1`);
};

module.exports = { api, headersDe, tokenDe, login, limpiarBD };
