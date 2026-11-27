// Aplicación Express: /health y /api-docs públicos, cabeceras de seguridad, rutas /api/v1 (con JWT), 404 y errores.
// Cadena de seguridad (RN-01, RN-04, RNF-02): authenticate -> tenant -> subscription -> authorize -> validate
// (ver routes.js). No existe ningún modo de contexto por cabeceras.
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const swaggerUi = require('swagger-ui-express');
const env = require('./config/env');
const { prisma } = require('./config/prisma');
const notFound = require('./middlewares/notFound');
const errorHandler = require('./middlewares/errorHandler');
const asyncHandler = require('./utils/asyncHandler');
const { ok } = require('./utils/respuesta');
const spec = require('./docs/openapi');
const routes = require('./routes');

const app = express();
app.disable('x-powered-by');

// Swagger UI antes de helmet(): la CSP por defecto bloquea sus recursos (por eso aquí va sin CSP).
app.use('/api-docs', helmet({ contentSecurityPolicy: false }), swaggerUi.serve, swaggerUi.setup(spec));
app.get('/api-docs.json', helmet({ contentSecurityPolicy: false }), (req, res) => res.json(spec));

app.use(helmet());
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

app.use('/api/v1', routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
