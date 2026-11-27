// errorHandler (D15, 4.8): formato estándar { error: { code, message, details? } }, mapeo de errores de Prisma
// y de Zod, y que nunca registre req.body (contiene contraseñas).
jest.mock('@prisma/client', () => require('../mocks/prismaClient'));
const { Prisma } = require('@prisma/client');
const { z } = require('zod');
const errorHandler = require('../../../src/middlewares/errorHandler');
const {
  AppError, UnauthorizedError, ForbiddenError, NotFoundError, ConflictError, ValidationError,
  TooManyRequestsError, BadRequestError,
} = require('../../../src/utils/errores');

const responder = (err, req = {}) => {
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
  errorHandler(err, req, res, jest.fn());
  return { status: res.status.mock.calls[0][0], body: res.json.mock.calls[0][0] };
};

const prismaError = (code, meta) => new Prisma.PrismaClientKnownRequestError('x', { code, meta, clientVersion: 'test' });

describe('errores de aplicación (AppError)', () => {
  it('UnauthorizedError -> 401 UNAUTHENTICATED por defecto, con code opcional', () => {
    expect(responder(new UnauthorizedError('No autenticado'))).toEqual({
      status: 401, body: { error: { code: 'UNAUTHENTICATED', message: 'No autenticado' } },
    });
    expect(responder(new UnauthorizedError('Correo o contraseña incorrectos', 'CREDENCIALES_INVALIDAS')).body.error.code)
      .toBe('CREDENCIALES_INVALIDAS');
    expect(new UnauthorizedError().message).toBe('No autenticado');
  });

  it('ForbiddenError -> 403 FORBIDDEN por defecto, con code opcional', () => {
    expect(responder(new ForbiddenError()).body.error).toEqual({
      code: 'FORBIDDEN', message: 'No tiene permisos para esta acción',
    });
    expect(responder(new ForbiddenError('x', 'AGENCIA_INACTIVA'))).toMatchObject({ status: 403, body: { error: { code: 'AGENCIA_INACTIVA' } } });
  });

  it('TooManyRequestsError -> 429 DEMASIADAS_SOLICITUDES', () => {
    expect(responder(new TooManyRequestsError('Demasiados intentos'))).toEqual({
      status: 429, body: { error: { code: 'DEMASIADAS_SOLICITUDES', message: 'Demasiados intentos' } },
    });
  });

  it('ConflictError incluye details; sin details la clave no aparece', () => {
    const con = responder(new ConflictError('LIMITE_PLAN', 'm', { recurso: 'usuarios', limite: 3, usados: 3 }));
    expect(con.status).toBe(409);
    expect(con.body.error.details).toEqual({ recurso: 'usuarios', limite: 3, usados: 3 });
    expect('details' in responder(new ConflictError('X', 'm')).body.error).toBe(false);
  });

  it('NotFoundError, BadRequestError y ValidationError', () => {
    expect(responder(new NotFoundError('no')).status).toBe(404);
    expect(responder(new BadRequestError('mal', 'INVALID_ID'))).toMatchObject({ status: 400, body: { error: { code: 'INVALID_ID' } } });
    const v = responder(new ValidationError([{ campo: 'a', mensaje: 'b' }]));
    expect(v.status).toBe(422);
    expect(v.body.error).toEqual({ code: 'VALIDATION_ERROR', message: 'Datos inválidos', details: [{ campo: 'a', mensaje: 'b' }] });
  });

  it('todas las clases son AppError', () => {
    for (const E of [UnauthorizedError, ForbiddenError, NotFoundError, TooManyRequestsError]) {
      expect(new E()).toBeInstanceOf(AppError);
    }
  });
});

describe('errores de entrada', () => {
  it('JSON roto -> 400 INVALID_JSON', () => {
    expect(responder(Object.assign(new Error('x'), { type: 'entity.parse.failed' }))).toMatchObject({
      status: 400, body: { error: { code: 'INVALID_JSON' } },
    });
  });

  it('cuerpo demasiado grande -> 413 PAYLOAD_TOO_LARGE', () => {
    expect(responder(Object.assign(new Error('x'), { type: 'entity.too.large' }))).toMatchObject({
      status: 413, body: { error: { code: 'PAYLOAD_TOO_LARGE' } },
    });
  });

  it('ZodError -> 422 VALIDATION_ERROR con details [{ campo, mensaje }]', () => {
    const r = z.object({ a: z.object({ b: z.string() }) }).safeParse({ a: { b: 1 } });
    const { status, body } = responder(r.error);
    expect(status).toBe(422);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.details).toEqual([{ campo: 'a.b', mensaje: expect.any(String) }]);
  });
});

describe('errores de Prisma', () => {
  it.each([
    [['usuarios_email_key'], 'EMAIL_DUPLICADO'],
    ['usuarios_email_key', 'EMAIL_DUPLICADO'],
    [['email'], 'EMAIL_DUPLICADO'],
    ['agencias_ruc_key', 'RUC_DUPLICADO'],
    [['ruc'], 'RUC_DUPLICADO'],
    ['planes_nombre_key', 'PLAN_DUPLICADO'],
    ['clientes_agenciaId_documento_key', 'DUPLICADO'],
    [['agenciaId', 'documento'], 'DUPLICADO'],
    ['salidas_agenciaId_paqueteId_fechaSalida_key', 'DUPLICADO'],
    [undefined, 'DUPLICADO'],
  ])('P2002 con target %p -> 409 %s', (target, code) => {
    const { status, body } = responder(prismaError('P2002', target === undefined ? undefined : { target }));
    expect(status).toBe(409);
    expect(body.error.code).toBe(code);
  });

  it('P2002 sin meta -> 409 DUPLICADO', () => {
    expect(responder(prismaError('P2002')).body.error.code).toBe('DUPLICADO');
  });

  it.each(['1213', '1205', 1213])('P2010 de consulta cruda con meta.code %p (interbloqueo / espera agotada) -> 409 CONFLICTO_CONCURRENCIA', (code) => {
    const { status, body } = responder(prismaError('P2010', { code, message: 'Deadlock found' }));
    expect(status).toBe(409);
    expect(body.error.code).toBe('CONFLICTO_CONCURRENCIA');
  });

  it('P2010 con otro código -> 500 sin filtrar el mensaje', () => {
    const { status, body } = responder(prismaError('P2010', { code: '1064', message: 'syntax error' }));
    expect(status).toBe(500);
    expect(JSON.stringify(body)).not.toMatch(/syntax/);
  });

  it('P2034 (interbloqueo/conflicto de escritura) -> 409 CONFLICTO_CONCURRENCIA', () => {
    const { status, body } = responder(prismaError('P2034'));
    expect(status).toBe(409);
    expect(body.error.code).toBe('CONFLICTO_CONCURRENCIA');
    expect(body.error.message).toMatch(/reintente/i);
  });

  it('P2025 -> 404 NOT_FOUND y P2003 -> 409 TIENE_RELACIONES', () => {
    expect(responder(prismaError('P2025'))).toMatchObject({ status: 404, body: { error: { code: 'NOT_FOUND' } } });
    expect(responder(prismaError('P2003'))).toMatchObject({ status: 409, body: { error: { code: 'TIENE_RELACIONES' } } });
  });

  it('un código de Prisma desconocido -> 500 genérico', () => {
    expect(responder(prismaError('P9999'))).toMatchObject({ status: 500, body: { error: { code: 'INTERNAL_ERROR' } } });
  });
});

describe('error desconocido (500)', () => {
  const NODE_ENV = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = NODE_ENV;
    jest.restoreAllMocks();
  });

  it('responde 500 INTERNAL_ERROR sin filtrar el mensaje interno', () => {
    const { status, body } = responder(new Error('SELECT * FROM usuarios; password=xyz'));
    expect(status).toBe(500);
    expect(body).toEqual({ error: { code: 'INTERNAL_ERROR', message: 'Error interno del servidor' } });
    expect(JSON.stringify(body)).not.toMatch(/SELECT|xyz/);
  });

  it('no registra nada en test y, fuera de test, registra solo el error y nunca req.body', () => {
    const consola = jest.spyOn(console, 'error').mockImplementation(() => {});
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    const req = { body: { email: 'a@b.com', password: 'SuperSecreta123' }, headers: { authorization: 'Bearer t.o.k' } };

    process.env.NODE_ENV = 'test';
    responder(new Error('boom'), req);
    expect(consola).not.toHaveBeenCalled();

    process.env.NODE_ENV = 'production';
    const err = new Error('boom');
    responder(err, req);
    expect(consola).toHaveBeenCalledTimes(1);
    expect(consola).toHaveBeenCalledWith(err);
    const volcado = JSON.stringify([...consola.mock.calls, ...log.mock.calls].map((c) => c.map(String)));
    expect(volcado).not.toContain('SuperSecreta123');
    expect(volcado).not.toContain('Bearer');
  });
});
