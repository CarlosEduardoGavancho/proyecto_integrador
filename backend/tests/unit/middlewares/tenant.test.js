// tenant (RN-01): fija req.context = { agenciaId, usuarioId, rol } a partir de req.auth; el SUPER_ADMIN no opera en agencias.
const tenant = require('../../../src/middlewares/tenant');
const { ForbiddenError } = require('../../../src/utils/errores');

describe('tenant', () => {
  it('SUPER_ADMIN (agenciaId null) -> 403 FORBIDDEN y sin req.context', () => {
    const req = { auth: { usuarioId: 1, rol: 'SUPER_ADMIN', agenciaId: null, agenciaActiva: null } };
    const next = jest.fn();
    tenant(req, {}, next);
    const err = next.mock.calls[0][0];
    expect(err).toBeInstanceOf(ForbiddenError);
    expect(err.status).toBe(403);
    expect(err.code).toBe('FORBIDDEN');
    expect(err.message).toMatch(/SUPER_ADMIN/);
    expect(req.context).toBeUndefined();
  });

  it('usuario de agencia -> req.context con exactamente { agenciaId, usuarioId, rol }', () => {
    const req = { auth: { usuarioId: 7, rol: 'AGENTE', agenciaId: 3, agenciaActiva: true } };
    const next = jest.fn();
    tenant(req, {}, next);
    expect(next).toHaveBeenCalledWith();
    expect(req.context).toEqual({ agenciaId: 3, usuarioId: 7, rol: 'AGENTE' });
    expect(Object.keys(req.context).sort()).toEqual(['agenciaId', 'rol', 'usuarioId']);
  });

  it('la agencia sale de req.auth, no del body, los params, la query ni las cabeceras', () => {
    const req = {
      auth: { usuarioId: 7, rol: 'ADMIN_AGENCIA', agenciaId: 3, agenciaActiva: true },
      body: { agenciaId: 99 },
      params: { agenciaId: '98' },
      query: { agenciaId: '97' },
      headers: { 'x-agencia-id': '96' },
      get: () => '96',
    };
    tenant(req, {}, jest.fn());
    expect(req.context.agenciaId).toBe(3);
  });

  it('no rechaza una agencia inactiva (RN-04: las lecturas se permiten)', () => {
    const req = { auth: { usuarioId: 7, rol: 'AGENTE', agenciaId: 3, agenciaActiva: false } };
    const next = jest.fn();
    tenant(req, {}, next);
    expect(next).toHaveBeenCalledWith();
    expect(req.context).toBeDefined();
  });

  it('sin req.auth -> error de programación (no deja pasar con contexto vacío)', () => {
    const req = {};
    const next = jest.fn();
    tenant(req, {}, next);
    expect(next.mock.calls[0][0]).toBeInstanceOf(Error);
    expect(next.mock.calls[0][0].message).toMatch(/tenant sin authenticate/);
    expect(req.context).toBeUndefined();
  });
});
