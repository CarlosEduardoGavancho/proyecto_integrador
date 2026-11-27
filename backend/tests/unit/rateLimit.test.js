// Límite de intentos (D7): tercera petición con max 2 -> 429 DEMASIADAS_SOLICITUDES con el formato estándar.
jest.mock('@prisma/client', () => require('./mocks/prismaClient'));
const express = require('express');
const request = require('supertest');
const { crearLimitadorAuth } = require('../../src/middlewares/rateLimit');
const errorHandler = require('../../src/middlewares/errorHandler');

const crearApp = (opciones) => {
  const app = express();
  app.post('/uno', crearLimitadorAuth(opciones), (req, res) => res.json({ data: 'ok' }));
  app.post('/dos', crearLimitadorAuth(opciones), (req, res) => res.json({ data: 'ok' }));
  app.use(errorHandler);
  return app;
};

describe('crearLimitadorAuth', () => {
  it('con max 2: la tercera petición -> 429 DEMASIADAS_SOLICITUDES', async () => {
    const app = crearApp({ max: 2 });
    expect((await request(app).post('/uno')).status).toBe(200);
    expect((await request(app).post('/uno')).status).toBe(200);
    const res = await request(app).post('/uno');
    expect(res.status).toBe(429);
    expect(res.body).toEqual({
      error: { code: 'DEMASIADAS_SOLICITUDES', message: 'Demasiados intentos; intente más tarde' },
    });
  });

  it('cada instancia tiene su contador (login y registro separados)', async () => {
    const app = crearApp({ max: 1 });
    expect((await request(app).post('/uno')).status).toBe(200);
    expect((await request(app).post('/uno')).status).toBe(429);
    expect((await request(app).post('/dos')).status).toBe(200);
  });

  it('envía cabeceras estándar (RateLimit) y no las heredadas X-RateLimit-*', async () => {
    const res = await request(crearApp({ max: 5 })).post('/uno');
    expect(res.headers['ratelimit'] || res.headers['ratelimit-policy']).toBeDefined();
    expect(res.headers['x-ratelimit-limit']).toBeUndefined();
  });

  it('sin opciones toma AUTH_RATE_LIMIT_MAX del entorno (1000 en pruebas): no bloquea en pocas peticiones', async () => {
    const app = crearApp();
    for (let i = 0; i < 5; i += 1) expect((await request(app).post('/uno')).status).toBe(200);
  });
});
