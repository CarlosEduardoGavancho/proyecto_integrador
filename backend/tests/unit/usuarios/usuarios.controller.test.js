// Controller de usuarios (A1): meta.aviso y log de auditoría al cambiar la contraseña de OTRO usuario, y esquema
// de passwordActual. El servicio va simulado; no hace falta Prisma.
jest.mock('../../../src/modules/usuarios/usuarios.service', () => ({ actualizar: jest.fn() }));
const service = require('../../../src/modules/usuarios/usuarios.service');
const controller = require('../../../src/modules/usuarios/usuarios.controller');
const { actualizarBody } = require('../../../src/modules/usuarios/usuarios.schemas');

const AVISO = 'Se cambió la contraseña de otro usuario; sus sesiones activas se cerraron.';
const USUARIO = { id: 11, nombre: 'Luis', rol: 'AGENTE' };
const CONTEXTO = { agenciaId: 1, usuarioId: 10, rol: 'ADMIN_AGENCIA' };

const ejecutar = async (id, body) => {
  const req = { valid: { params: { id }, body }, context: CONTEXTO };
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
  const next = jest.fn();
  await controller.actualizar(req, res, next);
  expect(next).not.toHaveBeenCalled();
  return res;
};

let info;
let entorno;
beforeEach(() => {
  service.actualizar.mockReset().mockResolvedValue(USUARIO);
  info = jest.spyOn(console, 'info').mockImplementation(() => {});
  entorno = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development'; // el log de auditoría se silencia solo bajo NODE_ENV=test
});
afterEach(() => {
  info.mockRestore();
  process.env.NODE_ENV = entorno;
});

describe('controller actualizar: aviso al cambiar la contraseña de otro (A1)', () => {
  it('otro usuario con password -> 200 { data, meta: { aviso } } y log de auditoría sin secretos', async () => {
    const res = await ejecutar(11, { password: 'Nueva12345' });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ data: USUARIO, meta: { aviso: AVISO } });
    expect(info).toHaveBeenCalledTimes(1);
    const registro = JSON.stringify(info.mock.calls[0]);
    expect(registro).toContain('"usuarioId":10');
    expect(registro).toContain('"afectadoId":11');
    expect(registro).toContain('"agenciaId":1');
    expect(registro).not.toMatch(/Nueva12345|passwordHash|\$2[aby]\$/);
  });

  it('la propia contraseña no lleva aviso ni log', async () => {
    const res = await ejecutar(10, { password: 'Nueva12345', passwordActual: 'Actual12345' });
    expect(res.json).toHaveBeenCalledWith({ data: USUARIO });
    expect(info).not.toHaveBeenCalled();
  });

  it('otro usuario sin password (solo nombre) no lleva aviso ni log', async () => {
    const res = await ejecutar(11, { nombre: 'Otro' });
    expect(res.json).toHaveBeenCalledWith({ data: USUARIO });
    expect(info).not.toHaveBeenCalled();
  });

  it('pasa el body tal cual al servicio (sin cambiar su firma)', async () => {
    await ejecutar(11, { password: 'Nueva12345' });
    expect(service.actualizar).toHaveBeenCalledWith(CONTEXTO, 11, { password: 'Nueva12345' });
  });

  it('si el servicio falla no hay aviso ni log: el error va a next', async () => {
    service.actualizar.mockRejectedValue(new Error('x'));
    const req = { valid: { params: { id: 11 }, body: { password: 'Nueva12345' } }, context: CONTEXTO };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const next = jest.fn();
    await controller.actualizar(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.json).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
  });
});

describe('actualizarBody: passwordActual', () => {
  it('acepta passwordActual junto con password', () => {
    expect(actualizarBody.safeParse({ password: 'Nueva12345', passwordActual: 'Actual12345' }).success).toBe(true);
  });

  it('rechaza passwordActual sin password, aunque sea el único campo', () => {
    for (const body of [{ passwordActual: 'Actual12345' }, { nombre: 'X', passwordActual: 'Actual12345' }]) {
      const r = actualizarBody.safeParse(body);
      expect(r.success).toBe(false);
      expect(r.error.issues.some((i) => i.path.join('.') === 'passwordActual')).toBe(true);
    }
  });

  it('rechaza passwordActual vacía o de más de 72 caracteres', () => {
    expect(actualizarBody.safeParse({ password: 'Nueva12345', passwordActual: '' }).success).toBe(false);
    expect(actualizarBody.safeParse({ password: 'Nueva12345', passwordActual: 'x'.repeat(73) }).success).toBe(false);
  });

  it('sigue siendo strict y exige al menos un campo', () => {
    expect(actualizarBody.safeParse({ passwordHash: 'x' }).success).toBe(false);
    expect(actualizarBody.safeParse({}).success).toBe(false);
  });
});
