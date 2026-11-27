// Servicio de usuarios de la agencia (RN-01, RN-02, RN-05, RN-19 2.ª parte, D3). Con el cliente Prisma simulado
// (forTenant devuelve el mismo cliente simulado; el filtro de agencia lo cubren las pruebas de integración).
jest.mock('@prisma/client', () => require('../mocks/prismaClient'));
const bcrypt = require('bcryptjs');
const { prisma } = require('../../../src/config/prisma');
const service = require('../../../src/modules/usuarios/usuarios.service');
const { USUARIO_PUBLICO } = require('../../../src/utils/usuarioPublico');
const { reiniciar, consultasSql, capturar } = require('../mocks/utilesPrisma');

const CTX = { agenciaId: 1, usuarioId: 10, rol: 'ADMIN_AGENCIA' };
const AHORA = new Date('2026-06-01T10:00:00Z');
const usuario = (extra = {}) => ({
  id: 11, agenciaId: 1, nombre: 'Luis', email: 'luis@a.test', rol: 'AGENTE', activo: true, createdAt: AHORA, updatedAt: AHORA, ...extra,
});
const PLAN_VIGENTE = { id: 1, plan: { nombre: 'Básico', maxUsuarios: 3, maxReservasMes: 50, maxPaquetes: 10 } };

beforeEach(() => {
  reiniciar(prisma);
  prisma.suscripcion.findFirst.mockResolvedValue(PLAN_VIGENTE);
  prisma.usuario.count.mockResolvedValue(1);
  prisma.usuario.findUnique.mockResolvedValue(null); // email libre
  prisma.usuario.create.mockImplementation(async ({ data }) => usuario({ ...data, id: 50 }));
  prisma.usuario.update.mockImplementation(async ({ data }) => usuario({ id: 11 }));
});

describe('crear', () => {
  const datos = { nombre: 'Luis', email: 'luis@a.test', password: 'Prueba1234!', rol: 'AGENTE' };

  it('bloquea la agencia (FOR UPDATE) antes de verificar el límite y de comprobar el email', async () => {
    await service.crear(CTX, datos);
    expect(consultasSql(prisma)).toHaveLength(1);
    expect(consultasSql(prisma)[0]).toMatch(/FOR UPDATE/);
    const orden = [
      prisma.$queryRaw.mock.invocationCallOrder[0],
      prisma.usuario.count.mock.invocationCallOrder[0],
      prisma.usuario.findUnique.mock.invocationCallOrder[0],
      prisma.usuario.create.mock.invocationCallOrder[0],
    ];
    expect([...orden].sort((a, b) => a - b)).toEqual(orden);
  });

  it('guarda el hash (no la contraseña), activo true y el select USUARIO_PUBLICO', async () => {
    const res = await service.crear(CTX, datos);
    const arg = prisma.usuario.create.mock.calls[0][0];
    expect(arg.select).toBe(USUARIO_PUBLICO);
    expect(arg.data.activo).toBe(true);
    expect(arg.data.passwordHash).not.toBe(datos.password);
    expect(await bcrypt.compare(datos.password, arg.data.passwordHash)).toBe(true);
    expect(arg.data).not.toHaveProperty('password');
    expect(arg.data).not.toHaveProperty('agenciaId'); // lo asigna forTenant
    expect(arg.data).not.toHaveProperty('tokenVersion');
    expect(res.id).toBe(50);
  });

  it('LIMITE_PLAN cuando los usuarios activos alcanzan el tope: no crea', async () => {
    prisma.usuario.count.mockResolvedValue(3);
    const err = await capturar(() => service.crear(CTX, datos));
    expect(err.status).toBe(409);
    expect(err.code).toBe('LIMITE_PLAN');
    expect(err.details).toEqual({ recurso: 'usuarios', limite: 3, usados: 3 });
    expect(prisma.usuario.create).not.toHaveBeenCalled();
  });

  it('plan con maxUsuarios null (ilimitado) no cuenta', async () => {
    prisma.suscripcion.findFirst.mockResolvedValue({ id: 1, plan: { ...PLAN_VIGENTE.plan, maxUsuarios: null } });
    prisma.usuario.count.mockResolvedValue(999);
    await expect(service.crear(CTX, datos)).resolves.toBeDefined();
  });

  it('EMAIL_DUPLICADO (RN-02): el email se busca con el cliente base, en toda la plataforma', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ id: 99 });
    const err = await capturar(() => service.crear(CTX, datos));
    expect(err.status).toBe(409);
    expect(err.code).toBe('EMAIL_DUPLICADO');
    expect(prisma.usuario.findUnique).toHaveBeenCalledWith({ where: { email: 'luis@a.test' }, select: { id: true } });
    expect(prisma.usuario.create).not.toHaveBeenCalled();
  });

  it('LIMITE_PLAN se evalúa antes que EMAIL_DUPLICADO', async () => {
    prisma.usuario.count.mockResolvedValue(3);
    prisma.usuario.findUnique.mockResolvedValue({ id: 99 });
    expect((await capturar(() => service.crear(CTX, datos))).code).toBe('LIMITE_PLAN');
  });

  it('sin suscripción vigente -> 403 SUSCRIPCION_NO_VIGENTE (defensivo)', async () => {
    prisma.suscripcion.findFirst.mockResolvedValue(null);
    const err = await capturar(() => service.crear(CTX, datos));
    expect(err.status).toBe(403);
    expect(err.code).toBe('SUSCRIPCION_NO_VIGENTE');
  });

  it.each(['SUPER_ADMIN', 'ROOT', undefined])('rol no asignable (%p) -> 403 sin tocar la BD', async (rol) => {
    const err = await capturar(() => service.crear(CTX, { ...datos, rol }));
    expect(err.status).toBe(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.usuario.create).not.toHaveBeenCalled();
  });

  it('el hash se calcula antes de abrir la transacción', async () => {
    const espia = jest.spyOn(bcrypt, 'hash');
    await service.crear(CTX, datos);
    expect(espia.mock.invocationCallOrder[0]).toBeLessThan(prisma.$transaction.mock.invocationCallOrder[0]);
    espia.mockRestore();
  });
});

describe('actualizar: autogestión (RN-19)', () => {
  it('el admin no puede desactivarse a sí mismo -> 409 AUTOGESTION_NO_PERMITIDA', async () => {
    prisma.usuario.findFirst.mockResolvedValue(usuario({ id: 10, rol: 'ADMIN_AGENCIA' }));
    const err = await capturar(() => service.actualizar(CTX, 10, { activo: false }));
    expect(err.status).toBe(409);
    expect(err.code).toBe('AUTOGESTION_NO_PERMITIDA');
    expect(prisma.usuario.update).not.toHaveBeenCalled();
  });

  it('el admin no puede cambiarse el rol a sí mismo -> 409 AUTOGESTION_NO_PERMITIDA', async () => {
    prisma.usuario.findFirst.mockResolvedValue(usuario({ id: 10, rol: 'ADMIN_AGENCIA' }));
    const err = await capturar(() => service.actualizar(CTX, 10, { rol: 'AGENTE' }));
    expect(err.code).toBe('AUTOGESTION_NO_PERMITIDA');
  });

  it('puede editarse a sí mismo sin cambiar rol ni estado (nombre, rol igual, activo true)', async () => {
    prisma.usuario.findFirst.mockResolvedValue(usuario({ id: 10, rol: 'ADMIN_AGENCIA' }));
    await expect(service.actualizar(CTX, 10, { nombre: 'Nuevo', rol: 'ADMIN_AGENCIA', activo: true })).resolves.toBeDefined();
    const { data } = prisma.usuario.update.mock.calls[0][0];
    expect(data.tokenVersion).toBeUndefined();
  });

  it('la autogestión se evalúa antes que ULTIMO_ADMIN', async () => {
    prisma.usuario.findFirst.mockResolvedValue(usuario({ id: 10, rol: 'ADMIN_AGENCIA' }));
    prisma.usuario.count.mockResolvedValue(0);
    expect((await capturar(() => service.actualizar(CTX, 10, { activo: false }))).code).toBe('AUTOGESTION_NO_PERMITIDA');
  });
});

describe('actualizar: ULTIMO_ADMIN (RN-19)', () => {
  it('desactivar al único ADMIN_AGENCIA activo restante -> 409 ULTIMO_ADMIN', async () => {
    prisma.usuario.findFirst.mockResolvedValue(usuario({ id: 12, rol: 'ADMIN_AGENCIA' }));
    prisma.usuario.count.mockResolvedValue(0); // no hay otros admins activos
    const err = await capturar(() => service.actualizar(CTX, 12, { activo: false }));
    expect(err.status).toBe(409);
    expect(err.code).toBe('ULTIMO_ADMIN');
    expect(prisma.usuario.update).not.toHaveBeenCalled();
  });

  it('cambiar de rol al único admin -> 409 ULTIMO_ADMIN', async () => {
    prisma.usuario.findFirst.mockResolvedValue(usuario({ id: 12, rol: 'ADMIN_AGENCIA' }));
    prisma.usuario.count.mockResolvedValue(0);
    expect((await capturar(() => service.actualizar(CTX, 12, { rol: 'AGENTE' }))).code).toBe('ULTIMO_ADMIN');
  });

  it('cuenta los otros admins activos, excluyendo al editado', async () => {
    prisma.usuario.findFirst.mockResolvedValue(usuario({ id: 12, rol: 'ADMIN_AGENCIA' }));
    prisma.usuario.count.mockResolvedValue(1);
    await service.actualizar(CTX, 12, { activo: false });
    expect(prisma.usuario.count).toHaveBeenCalledWith({ where: { rol: 'ADMIN_AGENCIA', activo: true, id: { not: 12 } } });
  });

  it('con otro admin activo, desactivar a un admin es posible', async () => {
    prisma.usuario.findFirst.mockResolvedValue(usuario({ id: 12, rol: 'ADMIN_AGENCIA' }));
    prisma.usuario.count.mockResolvedValue(1);
    await expect(service.actualizar(CTX, 12, { activo: false })).resolves.toBeDefined();
  });

  it('desactivar a un AGENTE no consulta por otros admins', async () => {
    prisma.usuario.findFirst.mockResolvedValue(usuario({ id: 11, rol: 'AGENTE' }));
    await service.actualizar(CTX, 11, { activo: false });
    expect(prisma.usuario.count).not.toHaveBeenCalled();
  });
});

describe('actualizar: tokenVersion (D3)', () => {
  beforeEach(() => {
    prisma.usuario.findFirst.mockResolvedValue(usuario({ id: 11, rol: 'AGENTE', activo: true }));
  });
  const dataEnviada = () => prisma.usuario.update.mock.calls[0][0].data;

  it('cambiar la contraseña incrementa tokenVersion y guarda solo el hash', async () => {
    await service.actualizar(CTX, 11, { password: 'Nueva12345' });
    expect(dataEnviada().tokenVersion).toEqual({ increment: 1 });
    expect(dataEnviada().passwordHash).not.toBe('Nueva12345');
    expect(await bcrypt.compare('Nueva12345', dataEnviada().passwordHash)).toBe(true);
    expect(dataEnviada()).not.toHaveProperty('password');
  });

  it('cambiar el rol incrementa tokenVersion', async () => {
    await service.actualizar(CTX, 11, { rol: 'ADMIN_AGENCIA' });
    expect(dataEnviada()).toMatchObject({ rol: 'ADMIN_AGENCIA', tokenVersion: { increment: 1 } });
  });

  it('desactivar incrementa tokenVersion', async () => {
    await service.actualizar(CTX, 11, { activo: false });
    expect(dataEnviada()).toMatchObject({ activo: false, tokenVersion: { increment: 1 } });
  });

  it('editar solo el nombre no incrementa tokenVersion', async () => {
    await service.actualizar(CTX, 11, { nombre: 'Otro nombre' });
    expect(dataEnviada()).toEqual({ nombre: 'Otro nombre' });
  });

  it('repetir el mismo rol o el mismo estado no incrementa tokenVersion', async () => {
    await service.actualizar(CTX, 11, { rol: 'AGENTE', activo: true });
    expect(dataEnviada().tokenVersion).toBeUndefined();
  });

  it('el select usado es USUARIO_PUBLICO y data es una lista blanca (sin agenciaId)', async () => {
    await service.actualizar(CTX, 11, { nombre: 'X', agenciaId: 99, passwordHash: 'robado', tokenVersion: 99 });
    const arg = prisma.usuario.update.mock.calls[0][0];
    expect(arg.select).toBe(USUARIO_PUBLICO);
    expect(arg.where).toEqual({ id: 11 });
    expect(arg.data).toEqual({ nombre: 'X' });
  });
});

describe('actualizar: cambio de contraseña (A1)', () => {
  const HASH_ACTUAL = bcrypt.hashSync('ActualClave1', 4);
  const dataEnviada = () => prisma.usuario.update.mock.calls[0][0].data;
  // 1.ª lectura: UsuarioPublico del editado; 2.ª (solo al cambiar la propia): { passwordHash }.
  const propio = () => {
    prisma.usuario.findFirst
      .mockResolvedValueOnce(usuario({ id: 10, rol: 'ADMIN_AGENCIA' }))
      .mockResolvedValueOnce({ passwordHash: HASH_ACTUAL });
  };
  const campoError = (err) => err.details.map((d) => d.campo);

  it('la propia contraseña sin passwordActual -> 422 passwordActual, sin leer el hash ni actualizar', async () => {
    propio();
    const err = await capturar(() => service.actualizar(CTX, 10, { password: 'Nueva12345' }));
    expect(err.status).toBe(422);
    expect(campoError(err)).toEqual(['passwordActual']);
    expect(err.details[0].mensaje).toBe('Debe indicar la contraseña actual para cambiar la propia');
    expect(prisma.usuario.findFirst).toHaveBeenCalledTimes(1);
    expect(prisma.usuario.update).not.toHaveBeenCalled();
  });

  it('la propia contraseña con passwordActual incorrecta -> 422 y no actualiza', async () => {
    propio();
    const err = await capturar(() => service.actualizar(CTX, 10, { password: 'Nueva12345', passwordActual: 'Incorrecta99' }));
    expect(err.status).toBe(422);
    expect(err.details).toEqual([{ campo: 'passwordActual', mensaje: 'La contraseña actual no es correcta' }]);
    expect(prisma.usuario.update).not.toHaveBeenCalled();
  });

  it('la propia contraseña con passwordActual correcta -> actualiza, guarda solo el hash y sube tokenVersion', async () => {
    propio();
    await service.actualizar(CTX, 10, { password: 'Nueva12345', passwordActual: 'ActualClave1' });
    expect(dataEnviada().tokenVersion).toEqual({ increment: 1 });
    expect(await bcrypt.compare('Nueva12345', dataEnviada().passwordHash)).toBe(true);
    expect(dataEnviada()).not.toHaveProperty('password');
    expect(dataEnviada()).not.toHaveProperty('passwordActual');
    expect(prisma.usuario.update.mock.calls[0][0].select).toBe(USUARIO_PUBLICO);
  });

  it('lee el hash con una lectura mínima ({ passwordHash }) y USUARIO_PUBLICO no lo incluye', async () => {
    propio();
    await service.actualizar(CTX, 10, { password: 'Nueva12345', passwordActual: 'ActualClave1' });
    expect(prisma.usuario.findFirst.mock.calls[1][0]).toEqual({ where: { id: 10 }, select: { passwordHash: true } });
    expect(USUARIO_PUBLICO).not.toHaveProperty('passwordHash');
  });

  it('el 404 va antes que la exigencia de passwordActual', async () => {
    prisma.usuario.findFirst.mockResolvedValue(null);
    const err = await capturar(() => service.actualizar(CTX, 10, { password: 'Nueva12345' }));
    expect(err.status).toBe(404);
  });

  it('sin hash guardado la verificación falla cerrada (422)', async () => {
    prisma.usuario.findFirst
      .mockResolvedValueOnce(usuario({ id: 10, rol: 'ADMIN_AGENCIA' }))
      .mockResolvedValueOnce(null);
    const err = await capturar(() => service.actualizar(CTX, 10, { password: 'Nueva12345', passwordActual: 'ActualClave1' }));
    expect(err.status).toBe(422);
  });

  it('otro usuario sin passwordActual -> actualiza, sube tokenVersion y no lee el hash', async () => {
    prisma.usuario.findFirst.mockResolvedValue(usuario({ id: 11, rol: 'AGENTE' }));
    await service.actualizar(CTX, 11, { password: 'Nueva12345' });
    expect(prisma.usuario.findFirst).toHaveBeenCalledTimes(1);
    expect(dataEnviada().tokenVersion).toEqual({ increment: 1 });
    expect(await bcrypt.compare('Nueva12345', dataEnviada().passwordHash)).toBe(true);
  });

  it('otro usuario con passwordActual -> 422 passwordActual y no actualiza', async () => {
    prisma.usuario.findFirst.mockResolvedValue(usuario({ id: 11, rol: 'AGENTE' }));
    const err = await capturar(() => service.actualizar(CTX, 11, { password: 'Nueva12345', passwordActual: 'ActualClave1' }));
    expect(err.status).toBe(422);
    expect(err.details).toEqual([{ campo: 'passwordActual', mensaje: 'Solo se usa al cambiar la propia contraseña' }]);
    expect(prisma.usuario.update).not.toHaveBeenCalled();
  });

  it('editar otros campos propios (sin password) no pide passwordActual ni lee el hash', async () => {
    prisma.usuario.findFirst.mockResolvedValue(usuario({ id: 10, rol: 'ADMIN_AGENCIA' }));
    await service.actualizar(CTX, 10, { nombre: 'Nuevo' });
    expect(prisma.usuario.findFirst).toHaveBeenCalledTimes(1);
  });
});

describe('actualizar: reactivación, email y 404', () => {
  it('usuario inexistente o de otra agencia -> 404 (tras bloquear la agencia)', async () => {
    prisma.usuario.findFirst.mockResolvedValue(null);
    const err = await capturar(() => service.actualizar(CTX, 77, { nombre: 'X' }));
    expect(err.status).toBe(404);
    expect(consultasSql(prisma)[0]).toMatch(/FOR UPDATE/);
  });

  it('reactivar un inactivo con el plan lleno -> 409 LIMITE_PLAN', async () => {
    prisma.usuario.findFirst.mockResolvedValue(usuario({ id: 11, activo: false }));
    prisma.usuario.count.mockResolvedValue(3);
    const err = await capturar(() => service.actualizar(CTX, 11, { activo: true }));
    expect(err.code).toBe('LIMITE_PLAN');
    expect(err.details).toMatchObject({ recurso: 'usuarios', limite: 3, usados: 3 });
    expect(prisma.usuario.update).not.toHaveBeenCalled();
  });

  it('reactivar con cupo disponible -> actualiza sin incrementar tokenVersion', async () => {
    prisma.usuario.findFirst.mockResolvedValue(usuario({ id: 11, activo: false }));
    prisma.usuario.count.mockResolvedValue(2);
    await service.actualizar(CTX, 11, { activo: true });
    expect(prisma.usuario.update.mock.calls[0][0].data).toEqual({ activo: true });
  });

  it('activo: true sobre un usuario ya activo no cuenta contra el plan', async () => {
    prisma.usuario.findFirst.mockResolvedValue(usuario({ id: 11, activo: true }));
    prisma.usuario.count.mockResolvedValue(3);
    await expect(service.actualizar(CTX, 11, { activo: true })).resolves.toBeDefined();
    expect(prisma.suscripcion.findFirst).not.toHaveBeenCalled();
  });

  it('email de otro usuario -> 409 EMAIL_DUPLICADO', async () => {
    prisma.usuario.findFirst.mockResolvedValue(usuario({ id: 11 }));
    prisma.usuario.findUnique.mockResolvedValue({ id: 99 });
    const err = await capturar(() => service.actualizar(CTX, 11, { email: 'otro@a.test' }));
    expect(err.code).toBe('EMAIL_DUPLICADO');
  });

  it('email sin cambios no consulta duplicados', async () => {
    prisma.usuario.findFirst.mockResolvedValue(usuario({ id: 11, email: 'luis@a.test' }));
    await service.actualizar(CTX, 11, { email: 'luis@a.test' });
    expect(prisma.usuario.findUnique).not.toHaveBeenCalled();
  });

  it('email nuevo y libre -> se actualiza', async () => {
    prisma.usuario.findFirst.mockResolvedValue(usuario({ id: 11 }));
    await service.actualizar(CTX, 11, { email: 'nuevo@a.test' });
    expect(prisma.usuario.update.mock.calls[0][0].data).toEqual({ email: 'nuevo@a.test' });
  });

  it('rol no asignable -> 403 sin transacción', async () => {
    const err = await capturar(() => service.actualizar(CTX, 11, { rol: 'SUPER_ADMIN' }));
    expect(err.status).toBe(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('listar y obtener', () => {
  it('listar usa USUARIO_PUBLICO, orden nombre/id, filtros y paginación', async () => {
    prisma.usuario.findMany.mockResolvedValue([usuario()]);
    prisma.usuario.count.mockResolvedValue(1);
    const r = await service.listar(CTX, { page: 2, limit: 5, q: 'lu', rol: 'AGENTE', activo: false });
    const arg = prisma.usuario.findMany.mock.calls[0][0];
    expect(arg.select).toBe(USUARIO_PUBLICO);
    expect(arg.orderBy).toEqual([{ nombre: 'asc' }, { id: 'asc' }]);
    expect(arg.where).toEqual({
      OR: [{ nombre: { contains: 'lu' } }, { email: { contains: 'lu' } }], rol: 'AGENTE', activo: false,
    });
    expect(arg.skip).toBe(5);
    expect(arg.take).toBe(5);
    expect(r).toEqual({ items: [usuario()], page: 2, limit: 5, total: 1 });
  });

  it('listar sin filtros no añade condiciones', async () => {
    prisma.usuario.findMany.mockResolvedValue([]);
    prisma.usuario.count.mockResolvedValue(0);
    await service.listar(CTX, {});
    expect(prisma.usuario.findMany.mock.calls[0][0].where).toEqual({});
  });

  it('obtener devuelve el usuario con USUARIO_PUBLICO y 404 si no existe', async () => {
    prisma.usuario.findFirst.mockResolvedValueOnce(usuario());
    await service.obtener(CTX, 11);
    expect(prisma.usuario.findFirst).toHaveBeenCalledWith({ where: { id: 11 }, select: USUARIO_PUBLICO });
    prisma.usuario.findFirst.mockResolvedValueOnce(null);
    expect((await capturar(() => service.obtener(CTX, 12))).status).toBe(404);
  });
});
