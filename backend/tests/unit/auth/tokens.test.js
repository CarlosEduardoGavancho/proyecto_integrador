// Pruebas unitarias de tokens JWT (D1, D2; RNF-02): ida y vuelta, claims y rechazo de tokens manipulados.
jest.mock('@prisma/client', () => require('../mocks/prismaClient'));
const jwt = require('jsonwebtoken');
const env = require('../../../src/config/env');
const { firmarToken, verificarToken, ALGORITMO, EMISOR, AUDIENCIA } = require('../../../src/modules/auth/tokens');
const { capturar } = require('../mocks/utilesPrisma');

const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
const BASE = { rol: 'AGENTE', agenciaId: 3, tv: 0 };

// Firma con jsonwebtoken directamente para construir tokens "casi válidos" con un defecto concreto.
// Una opción con valor undefined se omite (jsonwebtoken la rechazaría): sirve para quitar sub o exp.
const firmar = (payload = {}, opciones = {}, clave = env.JWT_SECRET) => {
  const op = { algorithm: 'HS256', expiresIn: '1h', issuer: EMISOR, audience: AUDIENCIA, subject: '7', ...opciones };
  for (const k of Object.keys(op)) if (op[k] === undefined) delete op[k];
  return jwt.sign({ ...BASE, ...payload }, clave, op);
};

const esperar401 = async (token, mensaje) => {
  const err = await capturar(() => verificarToken(token));
  expect(err).not.toBeNull();
  expect(err.status).toBe(401);
  expect(err.code).toBe('UNAUTHENTICATED');
  if (mensaje) expect(err.message).toMatch(mensaje);
};

describe('firmarToken / verificarToken (ida y vuelta)', () => {
  it('firma y verifica un token de ADMIN_AGENCIA', () => {
    const { token } = firmarToken({ id: 7, rol: 'ADMIN_AGENCIA', agenciaId: 3, tokenVersion: 2 });
    expect(verificarToken(token)).toEqual({ usuarioId: 7, rol: 'ADMIN_AGENCIA', agenciaId: 3, tv: 2 });
  });

  it('los claims son sub (string), rol, agenciaId, tv, iat, exp, iss y aud', () => {
    const { token } = firmarToken({ id: 7, rol: 'AGENTE', agenciaId: 3, tokenVersion: 5 });
    const { header, payload } = jwt.decode(token, { complete: true });
    expect(header.alg).toBe('HS256');
    expect(ALGORITMO).toBe('HS256');
    expect(payload).toMatchObject({
      sub: '7', rol: 'AGENTE', agenciaId: 3, tv: 5, iss: 'viajagest-api', aud: 'viajagest',
    });
    expect(Number.isInteger(payload.iat)).toBe(true);
    expect(Number.isInteger(payload.exp)).toBe(true);
    expect(payload.exp).toBeGreaterThan(payload.iat);
  });

  it('SUPER_ADMIN lleva agenciaId null', () => {
    const { token } = firmarToken({ id: 1, rol: 'SUPER_ADMIN', agenciaId: null, tokenVersion: 0 });
    expect(jwt.decode(token).agenciaId).toBeNull();
    expect(verificarToken(token)).toEqual({ usuarioId: 1, rol: 'SUPER_ADMIN', agenciaId: null, tv: 0 });
  });

  it('agenciaId ausente se firma como null', () => {
    const { token } = firmarToken({ id: 1, rol: 'SUPER_ADMIN', tokenVersion: 0 });
    expect(jwt.decode(token).agenciaId).toBeNull();
  });

  it('expiraEn es el ISO del exp del token (8h por defecto en pruebas)', () => {
    const { token, expiraEn } = firmarToken({ id: 7, rol: 'AGENTE', agenciaId: 3, tokenVersion: 0 });
    const { exp } = jwt.decode(token);
    expect(expiraEn).toBe(new Date(exp * 1000).toISOString());
    expect(expiraEn).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });
});

describe('firmarToken: errores de programación', () => {
  it('sin tokenVersion -> lanza', () => {
    expect(() => firmarToken({ id: 7, rol: 'AGENTE', agenciaId: 3 })).toThrow(/tokenVersion/);
  });

  it.each([-1, 1.5, '0', null])('tokenVersion inválido (%p) -> lanza', (tokenVersion) => {
    expect(() => firmarToken({ id: 7, rol: 'AGENTE', agenciaId: 3, tokenVersion })).toThrow(/tokenVersion/);
  });

  it('id inválido o rol desconocido -> lanza', () => {
    expect(() => firmarToken({ id: 0, rol: 'AGENTE', agenciaId: 3, tokenVersion: 0 })).toThrow(/id/);
    expect(() => firmarToken({ id: 7, rol: 'ROOT', agenciaId: 3, tokenVersion: 0 })).toThrow(/rol/);
  });
});

describe('verificarToken: rechazos (siempre 401 UNAUTHENTICATED)', () => {
  it('token vencido -> 401 "expirado"', async () => {
    await esperar401(firmar({}, { expiresIn: '-10s' }), /expirado/);
  });

  it('firmado con otra clave -> 401 "Token inválido"', async () => {
    await esperar401(firmar({}, {}, 'otra-clave-distinta-de-al-menos-32-caracteres!'), /Token inválido/);
  });

  it('texto que no es un JWT -> 401', async () => {
    await esperar401('esto.no.es-un-jwt', /Token inválido/);
    await esperar401('abc', /Token inválido/);
  });

  it('alg: none (token construido a mano) -> 401', async () => {
    const ahora = Math.floor(Date.now() / 1000);
    const payload = {
      sub: '7', ...BASE, iss: EMISOR, aud: AUDIENCIA, iat: ahora, exp: ahora + 3600,
    };
    const sinFirma = `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url(payload)}.`;
    await esperar401(sinFirma, /Token inválido/);
    // Variante con firma basura y la misma cabecera
    await esperar401(`${b64url({ alg: 'none', typ: 'JWT' })}.${b64url(payload)}.AAAA`, /Token inválido/);
  });

  it('HS512 con la misma clave -> 401 (el algoritmo está fijado en HS256)', async () => {
    await esperar401(firmar({}, { algorithm: 'HS512' }), /Token inválido/);
  });

  it('issuer distinto -> 401', async () => {
    await esperar401(firmar({}, { issuer: 'otro-emisor' }));
  });

  it('audience distinta -> 401', async () => {
    await esperar401(firmar({}, { audience: 'otra-audiencia' }));
  });

  it('sin exp (no caduca nunca) -> 401', async () => {
    await esperar401(firmar({}, { expiresIn: undefined }));
  });

  it.each(['abc', '0', '-5', '1.5', '12345678901', ' 7', '99999999999'])('sub no numérico o fuera de rango (%p) -> 401', async (sub) => {
    await esperar401(firmar({}, { subject: sub }));
  });

  it('sin sub -> 401', async () => {
    await esperar401(firmar({}, { subject: undefined }));
  });

  it('sub mayor que INT4_MAX -> 401', async () => {
    await esperar401(firmar({}, { subject: '2147483648' }));
  });

  it('rol desconocido o ausente -> 401', async () => {
    await esperar401(firmar({ rol: 'ROOT' }));
    await esperar401(firmar({ rol: undefined }));
    await esperar401(firmar({ rol: 5 }));
  });

  it('agenciaId null con rol AGENTE o ADMIN_AGENCIA -> 401', async () => {
    await esperar401(firmar({ agenciaId: null, rol: 'AGENTE' }));
    await esperar401(firmar({ agenciaId: null, rol: 'ADMIN_AGENCIA' }));
  });

  it('SUPER_ADMIN con agenciaId -> 401', async () => {
    await esperar401(firmar({ rol: 'SUPER_ADMIN', agenciaId: 3 }));
  });

  it.each([0, -1, 1.5, '3', 2147483648])('agenciaId inválido (%p) -> 401', async (agenciaId) => {
    await esperar401(firmar({ agenciaId }));
  });

  it('agenciaId ausente -> 401', async () => {
    await esperar401(firmar({ agenciaId: undefined }));
  });

  it.each([-1, 1.5, '0', null])('tv inválido (%p) -> 401', async (tv) => {
    await esperar401(firmar({ tv }));
  });

  it('tv ausente -> 401', async () => {
    await esperar401(firmar({ tv: undefined }));
  });

  it('un token con el payload alterado (firma original) -> 401', async () => {
    const { token } = firmarToken({ id: 7, rol: 'AGENTE', agenciaId: 3, tokenVersion: 0 });
    const [h, , s] = token.split('.');
    const alterado = `${h}.${b64url({ sub: '1', rol: 'SUPER_ADMIN', agenciaId: null, tv: 0, iss: EMISOR, aud: AUDIENCIA, iat: 1, exp: 99999999999 })}.${s}`;
    await esperar401(alterado, /Token inválido/);
  });
});
