// authorize (RN-01, RF-03): control por rol; falla al construirse con roles inválidos.
jest.mock('@prisma/client', () => require('../mocks/prismaClient'));
const express = require('express');
const request = require('supertest');
const authorize = require('../../../src/middlewares/authorize');
const errorHandler = require('../../../src/middlewares/errorHandler');
const { ForbiddenError } = require('../../../src/utils/errores');

const ejecutar = (mw, req) => {
  const next = jest.fn();
  mw(req, {}, next);
  return next;
};

describe('authorize: construcción', () => {
  it('sin roles -> lanza', () => {
    expect(() => authorize()).toThrow(/al menos un rol/);
  });

  it('con un rol inventado -> lanza', () => {
    expect(() => authorize('ROOT')).toThrow(/ROOT/);
    expect(() => authorize('ADMIN_AGENCIA', 'admin')).toThrow(/desconocido/);
  });

  // Un rol `undefined` (p. ej. una constante mal escrita: authorize(ROLES.SUPER_ADMN)) debe fallar al construirse.
  it('con un rol undefined -> lanza al construirse', () => {
    expect(() => authorize(undefined)).toThrow();
    expect(() => authorize('AGENTE', undefined)).toThrow();
  });

  it('con roles válidos devuelve un middleware', () => {
    expect(authorize('SUPER_ADMIN')).toEqual(expect.any(Function));
    expect(authorize('ADMIN_AGENCIA', 'AGENTE')).toHaveLength(3);
  });
});

describe('authorize: petición', () => {
  it('rol permitido -> next() sin argumentos', () => {
    const next = ejecutar(authorize('ADMIN_AGENCIA', 'AGENTE'), { auth: { rol: 'AGENTE' } });
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it('rol no permitido -> next(ForbiddenError 403 FORBIDDEN)', () => {
    const next = ejecutar(authorize('ADMIN_AGENCIA'), { auth: { rol: 'AGENTE' } });
    expect(next).toHaveBeenCalledTimes(1);
    const err = next.mock.calls[0][0];
    expect(err).toBeInstanceOf(ForbiddenError);
    expect(err.status).toBe(403);
    expect(err.code).toBe('FORBIDDEN');
    expect(err.message).toBe('No tiene permisos para esta acción');
  });

  it('sin req.auth -> error de programación (Error genérico, no 401/403)', () => {
    const next = ejecutar(authorize('AGENTE'), {});
    const err = next.mock.calls[0][0];
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(ForbiddenError);
    expect(err.message).toMatch(/authorize sin authenticate/);
  });

  it('un rol desconocido en req.auth no pasa', () => {
    const next = ejecutar(authorize('AGENTE'), { auth: { rol: 'ROOT' } });
    expect(next.mock.calls[0][0]).toBeInstanceOf(ForbiddenError);
  });

  describe('integrado con Express y errorHandler', () => {
    const app = express();
    app.use((req, res, next) => {
      req.auth = { rol: req.get('x-rol-prueba') };
      next();
    });
    app.get('/solo-admin', authorize('ADMIN_AGENCIA'), (req, res) => res.json({ data: 'ok' }));
    app.use(errorHandler);

    it('permitido -> 200', async () => {
      const res = await request(app).get('/solo-admin').set('x-rol-prueba', 'ADMIN_AGENCIA');
      expect(res.status).toBe(200);
    });

    it('no permitido -> 403 FORBIDDEN con el formato estándar', async () => {
      const res = await request(app).get('/solo-admin').set('x-rol-prueba', 'SUPER_ADMIN');
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: { code: 'FORBIDDEN', message: 'No tiene permisos para esta acción' } });
    });
  });
});
