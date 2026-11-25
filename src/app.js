// Aplicación Express: /health público, contexto de desarrollo, rutas /api/v1, 404 y errores.
const express = require('express');
const cors = require('cors');
const env = require('./config/env');
const { prisma } = require('./config/prisma');
const devContext = require('./middlewares/devContext');
const notFound = require('./middlewares/notFound');
const errorHandler = require('./middlewares/errorHandler');
const asyncHandler = require('./utils/asyncHandler');
const { ok } = require('./utils/respuesta');
const routes = require('./routes');

const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: env.CORS_ORIGIN }));
app.use(express.json({ limit: '100kb' }));

const health = asyncHandler(async (req, res) => {
  let db = 'ok';
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (e) {
    db = 'error';
  }
  ok(res, { status: 'ok', db, timestamp: new Date().toISOString() });
});
app.get('/health', health);
app.get('/api/v1/health', health);

app.use(devContext); // TEMPORAL FASE 2: en Fase 3 se reemplaza por authenticate + tenant
app.use('/api/v1', routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
