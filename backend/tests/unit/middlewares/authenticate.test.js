// authenticate (D3, RN-01, RNF-02): JWT en Authorization: Bearer contrastado con la BD en cada petición.
// Mini app de Express + supertest con prisma.usuario.findUnique simulado.
jest.mock('@prisma/client', () => require('../mocks/prismaClient'));
const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const { prisma } = require('../../../src/config/prisma');
const env = require('../../../src/config/env');
const authenticate = require('../../../src/middlewares/authenticate');
const errorHandler = require('../../../src/middlewares/errorHandler');
const { firmarToken, EMISOR, AUDIENCIA } = require('../../../src/modules/auth/tokens');
const { reiniciar } = require('../mocks/utilesPrisma');

const app = express();
app.use(authenticate);
app.get('/privado', (req, res) => res.json({ auth: req.auth ?? null, context: req.context ?? null }));
app.use(errorHandler);

const USUARIO_BD = {
  id: 7, rol: 'AGENTE', agenciaId: 3, activo: true, tokenVersion: 0, agencia: { id: 3, activa: true },
};
const tokenDe = (u = {}) => firmarToken({
  id: 7, rol: 'AGENTE', agenciaId: 3, tokenVersion: 0, ...u,
}).token;
const bearer = (token) => `Bearer ${token}`;

const esperar401 = (res) => {
  expect(res.status).toBe(401);
  expect(res.body.error.code).toBe('UNAUTHENTICATED');
  expect(res.body.error.message).toEqual(expect.any(String));
};

beforeEach(() => {
  reiniciar(prisma);
  prisma.usuario.findUnique.mockResolvedValue({ ...USUARIO_BD });
});

describe('authenticate: encabezado Authorization', () => {
  it('sin cabecera -> 401 y no consulta la BD', async () => {
    const res = await request(app).get('/privado');
    esperar401(res);
    expect(prisma.usuario.findUnique).not.toHaveBeenCalled();
  });

  it('esquema Basic -> 401', async () => {
    esperar401(await request(app).get('/privado').set('Authorization', 'Basic dXNlcjpwYXNz'));
  });

  it('"Bearer" sin token -> 401', async () => {
    esperar401(await request(app).get('/privado').set('Authorization', 'Bearer'));
    esperar401(await request(app).get('/privado').set('Authorization', 'Bearer '));
  });

  it('esquema en minúsculas o con un token mal formado -> 401', async () => {
    esperar401(await request(app).get('/privado').set('Authorization', `bearer ${tokenDe()}`));
    esperar401(await request(app).get('/privado').set('Authorization', 'Bearer solo.dos'));
    esperar401(await request(app).get('/privado').set('Authorization', `Bearer ${tokenDe()}.extra`));
    esperar401(await request(app).get('/privado').set('Authorization', `Bearer ${tokenDe()} x`));
  });

  it('el token por query string o cookie no se acepta', async () => {
    const t = tokenDe();
    esperar401(await request(app).get(`/privado?token=${t}`));
    esperar401(await request(app).get(`/privado?access_token=${t}`));
    esperar401(await request(app).get('/privado').set('Cookie', `token=${t}`));
    expect(prisma.usuario.findUnique).not.toHaveBeenCalled();
  });

  it('token vencido -> 401 "expirado"', async () => {
    const vencido = jwt.sign(
      { rol: 'AGENTE', agenciaId: 3, tv: 0 },
      env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '-1m', issuer: EMISOR, audience: AUDIENCIA, subject: '7' },
    );
    const res = await request(app).get('/privado').set('Authorization', bearer(vencido));
    esperar401(res);
    expect(res.body.error.message).toMatch(/expirado/);
  });

  it('firma inválida -> 401', async () => {
    const [h, p] = tokenDe().split('.');
    esperar401(await request(app).get('/privado').set('Authorization', bearer(`${h}.${p}.firmaFalsa`)));
    expect(prisma.usuario.findUnique).not.toHaveBeenCalled();
  });
});

describe('authenticate: contraste con la BD (D3)', () => {
  it('token válido con usuario inexistente -> 401', async () => {
    prisma.usuario.findUnique.mockResolvedValue(null);
    esperar401(await request(app).get('/privado').set('Authorization', bearer(tokenDe())));
  });

  it('usuario inactivo -> 401', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ ...USUARIO_BD, activo: false });
    esperar401(await request(app).get('/privado').set('Authorization', bearer(tokenDe())));
  });

  it('tokenVersion distinto de tv -> 401 (token anterior a un cambio de contraseña o rol)', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ ...USUARIO_BD, tokenVersion: 1 });
    esperar401(await request(app).get('/privado').set('Authorization', bearer(tokenDe({ tokenVersion: 0 }))));
  });

  it('rol en BD distinto del rol del token -> 401', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ ...USUARIO_BD, rol: 'ADMIN_AGENCIA' });
    esperar401(await request(app).get('/privado').set('Authorization', bearer(tokenDe({ rol: 'AGENTE' }))));
  });

  it('agenciaId en BD distinto del token -> 401', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ ...USUARIO_BD, agenciaId: 4 });
    esperar401(await request(app).get('/privado').set('Authorization', bearer(tokenDe({ agenciaId: 3 }))));
  });

  it('SUPER_ADMIN en BD con agencia pero token sin agencia -> 401', async () => {
    prisma.usuario.findUnique.mockResolvedValue({
      id: 1, rol: 'SUPER_ADMIN', agenciaId: 3, activo: true, tokenVersion: 0, agencia: null,
    });
    esperar401(await request(app).get('/privado').set('Authorization', bearer(tokenDe({ id: 1, rol: 'SUPER_ADMIN', agenciaId: null }))));
  });

  it('una falla de la BD no se convierte en 401 (llega al errorHandler como 500)', async () => {
    prisma.usuario.findUnique.mockRejectedValue(new Error('BD caída'));
    const res = await request(app).get('/privado').set('Authorization', bearer(tokenDe()));
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
  });
});

describe('authenticate: éxito', () => {
  it('token válido -> req.auth correcto y sin req.context', async () => {
    const res = await request(app).get('/privado').set('Authorization', bearer(tokenDe()));
    expect(res.status).toBe(200);
    expect(res.body.auth).toEqual({ usuarioId: 7, rol: 'AGENTE', agenciaId: 3, agenciaActiva: true });
    expect(res.body.context).toBeNull();
  });

  it('consulta por id con el cliente base y un select acotado (una sola consulta)', async () => {
    await request(app).get('/privado').set('Authorization', bearer(tokenDe()));
    expect(prisma.usuario.findUnique).toHaveBeenCalledTimes(1);
    const arg = prisma.usuario.findUnique.mock.calls[0][0];
    expect(arg.where).toEqual({ id: 7 });
    expect(arg.select).toEqual({
      id: true, rol: true, agenciaId: true, activo: true, tokenVersion: true, agencia: { select: { id: true, activa: true } },
    });
    expect(arg.select.passwordHash).toBeUndefined();
  });

  it('agencia inactiva se refleja en agenciaActiva (no rechaza la lectura)', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ ...USUARIO_BD, agencia: { id: 3, activa: false } });
    const res = await request(app).get('/privado').set('Authorization', bearer(tokenDe()));
    expect(res.status).toBe(200);
    expect(res.body.auth.agenciaActiva).toBe(false);
  });

  it('SUPER_ADMIN -> agenciaId y agenciaActiva null', async () => {
    prisma.usuario.findUnique.mockResolvedValue({
      id: 1, rol: 'SUPER_ADMIN', agenciaId: null, activo: true, tokenVersion: 4, agencia: null,
    });
    const token = tokenDe({ id: 1, rol: 'SUPER_ADMIN', agenciaId: null, tokenVersion: 4 });
    const res = await request(app).get('/privado').set('Authorization', bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.auth).toEqual({ usuarioId: 1, rol: 'SUPER_ADMIN', agenciaId: null, agenciaActiva: null });
  });

  it('la identidad sale del token: usuarioId del cuerpo/cabeceras no cuenta', async () => {
    const res = await request(app)
      .get('/privado')
      .set('Authorization', bearer(tokenDe()))
      .set('X-Usuario-Id', '999')
      .set('X-Agencia-Id', '999')
      .set('X-Rol', 'SUPER_ADMIN');
    expect(res.body.auth).toEqual({ usuarioId: 7, rol: 'AGENTE', agenciaId: 3, agenciaActiva: true });
  });
});

describe('authenticate: las cabeceras de contexto de la Fase 2 se ignoran', () => {
  it('X-Agencia-Id / X-Usuario-Id / X-Rol sin token -> 401', async () => {
    const res = await request(app)
      .get('/privado')
      .set('X-Agencia-Id', '1')
      .set('X-Usuario-Id', '1')
      .set('X-Rol', 'SUPER_ADMIN');
    esperar401(res);
    expect(prisma.usuario.findUnique).not.toHaveBeenCalled();
  });
});
