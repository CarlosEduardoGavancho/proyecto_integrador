// Servicio de Auth (D3, D6, RNF-02): login sin enumeración de usuarios, perfil, cambio de contraseña y registro.
jest.mock('@prisma/client', () => require('../mocks/prismaClient'));
const bcrypt = require('bcryptjs');
const { prisma } = require('../../../src/config/prisma');
const env = require('../../../src/config/env');
const authService = require('../../../src/modules/auth/auth.service');
const agenciasService = require('../../../src/modules/plataforma/agencias.service');
const { verificarToken } = require('../../../src/modules/auth/tokens');
const { USUARIO_PUBLICO } = require('../../../src/utils/usuarioPublico');
const { reiniciar, capturar } = require('../mocks/utilesPrisma');

const PASSWORD = 'Prueba1234!';
const HASH = bcrypt.hashSync(PASSWORD, 4);
const AHORA = new Date('2026-06-01T10:00:00Z');

const filaUsuario = (extra = {}) => ({
  id: 7,
  agenciaId: 3,
  nombre: 'Ana',
  email: 'ana@agencia.test',
  rol: 'ADMIN_AGENCIA',
  activo: true,
  createdAt: AHORA,
  updatedAt: AHORA,
  passwordHash: HASH,
  tokenVersion: 4,
  agencia: { id: 3, nombre: 'Agencia A', activa: true },
  ...extra,
});

let espiaCompare;
beforeEach(() => {
  reiniciar(prisma);
  espiaCompare = jest.spyOn(bcrypt, 'compare');
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('login', () => {
  it('email inexistente y contraseña incorrecta -> mismo status, code y message', async () => {
    prisma.usuario.findUnique.mockResolvedValueOnce(null);
    const a = await capturar(() => authService.login({ email: 'nadie@x.test', password: PASSWORD }));
    prisma.usuario.findUnique.mockResolvedValueOnce(filaUsuario());
    const b = await capturar(() => authService.login({ email: 'ana@agencia.test', password: 'Incorrecta99' }));

    for (const err of [a, b]) {
      expect(err.status).toBe(401);
      expect(err.code).toBe('CREDENCIALES_INVALIDAS');
      expect(err.message).toBe('Correo o contraseña incorrectos');
    }
    expect(a.status).toBe(b.status);
    expect(a.code).toBe(b.code);
    expect(a.message).toBe(b.message);
  });

  it('en ambos casos se llama a bcrypt.compare exactamente una vez', async () => {
    prisma.usuario.findUnique.mockResolvedValueOnce(null);
    await capturar(() => authService.login({ email: 'nadie@x.test', password: PASSWORD }));
    expect(espiaCompare).toHaveBeenCalledTimes(1);

    espiaCompare.mockClear();
    prisma.usuario.findUnique.mockResolvedValueOnce(filaUsuario());
    await capturar(() => authService.login({ email: 'ana@agencia.test', password: 'Incorrecta99' }));
    expect(espiaCompare).toHaveBeenCalledTimes(1);
  });

  it('usuario inactivo con contraseña correcta -> 403 USUARIO_INACTIVO', async () => {
    prisma.usuario.findUnique.mockResolvedValue(filaUsuario({ activo: false }));
    const err = await capturar(() => authService.login({ email: 'ana@agencia.test', password: PASSWORD }));
    expect(err.status).toBe(403);
    expect(err.code).toBe('USUARIO_INACTIVO');
  });

  it('usuario inactivo con contraseña incorrecta -> 401 (no revela que existe ni que está inactivo)', async () => {
    prisma.usuario.findUnique.mockResolvedValue(filaUsuario({ activo: false }));
    const err = await capturar(() => authService.login({ email: 'ana@agencia.test', password: 'Incorrecta99' }));
    expect(err.status).toBe(401);
    expect(err.code).toBe('CREDENCIALES_INVALIDAS');
  });

  it('éxito: Sesion + usuario público sin passwordHash ni tokenVersion', async () => {
    prisma.usuario.findUnique.mockResolvedValue(filaUsuario());
    const res = await authService.login({ email: 'ana@agencia.test', password: PASSWORD });

    expect(res.tipo).toBe('Bearer');
    expect(res.expiraEn).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(Object.keys(res.usuario).sort()).toEqual([...Object.keys(USUARIO_PUBLICO), 'agencia'].sort());
    expect(res.usuario).not.toHaveProperty('passwordHash');
    expect(res.usuario).not.toHaveProperty('tokenVersion');
    expect(res.usuario.agencia).toEqual({ id: 3, nombre: 'Agencia A', activa: true });
    expect(JSON.stringify(res)).not.toContain(HASH);
    expect(res).not.toHaveProperty('passwordHash');
    expect(res).not.toHaveProperty('tokenVersion');
  });

  it('el token lleva la identidad y la tokenVersion del usuario', async () => {
    prisma.usuario.findUnique.mockResolvedValue(filaUsuario({ tokenVersion: 4 }));
    const { token } = await authService.login({ email: 'ana@agencia.test', password: PASSWORD });
    expect(verificarToken(token)).toEqual({ usuarioId: 7, rol: 'ADMIN_AGENCIA', agenciaId: 3, tv: 4 });
  });

  it('SUPER_ADMIN: agenciaId null en token y agencia null en la respuesta', async () => {
    prisma.usuario.findUnique.mockResolvedValue(filaUsuario({ id: 1, rol: 'SUPER_ADMIN', agenciaId: null, agencia: null }));
    const res = await authService.login({ email: 'super@x.test', password: PASSWORD });
    expect(res.usuario.agencia).toBeNull();
    expect(verificarToken(res.token)).toMatchObject({ rol: 'SUPER_ADMIN', agenciaId: null });
  });

  it('una agencia inactiva NO impide el login (queda en solo lectura)', async () => {
    prisma.usuario.findUnique.mockResolvedValue(filaUsuario({ agencia: { id: 3, nombre: 'Agencia A', activa: false } }));
    const res = await authService.login({ email: 'ana@agencia.test', password: PASSWORD });
    expect(res.usuario.agencia.activa).toBe(false);
    expect(res.token).toEqual(expect.any(String));
  });

  it('busca por email con select explícito (incluye passwordHash solo para comparar)', async () => {
    prisma.usuario.findUnique.mockResolvedValue(filaUsuario());
    await authService.login({ email: 'ana@agencia.test', password: PASSWORD });
    const arg = prisma.usuario.findUnique.mock.calls[0][0];
    expect(arg.where).toEqual({ email: 'ana@agencia.test' });
    expect(arg.select).toMatchObject({ ...USUARIO_PUBLICO, passwordHash: true, tokenVersion: true });
  });
});

describe('perfil', () => {
  const authAgencia = { usuarioId: 7, rol: 'ADMIN_AGENCIA', agenciaId: 3, agenciaActiva: true };
  const vigente = { id: 1, plan: { nombre: 'Básico' } };

  it('agencia activa y suscripción vigente -> soloLectura false', async () => {
    prisma.usuario.findUnique.mockResolvedValue(filaUsuario());
    prisma.suscripcion.findFirst.mockResolvedValue(vigente);
    const p = await authService.perfil(authAgencia);
    expect(p.soloLectura).toBe(false);
    expect(p.agencia).toEqual({ id: 3, nombre: 'Agencia A', activa: true });
  });

  it('agencia inactiva -> soloLectura true (sin consultar la suscripción)', async () => {
    prisma.usuario.findUnique.mockResolvedValue(filaUsuario({ agencia: { id: 3, nombre: 'A', activa: false } }));
    const p = await authService.perfil(authAgencia);
    expect(p.soloLectura).toBe(true);
    expect(prisma.suscripcion.findFirst).not.toHaveBeenCalled();
  });

  it('sin suscripción vigente -> soloLectura true', async () => {
    prisma.usuario.findUnique.mockResolvedValue(filaUsuario());
    prisma.suscripcion.findFirst.mockResolvedValue(null);
    expect((await authService.perfil(authAgencia)).soloLectura).toBe(true);
  });

  it('SUPER_ADMIN -> soloLectura false y sin consultar suscripciones', async () => {
    prisma.usuario.findUnique.mockResolvedValue(filaUsuario({ id: 1, rol: 'SUPER_ADMIN', agenciaId: null, agencia: null }));
    const p = await authService.perfil({ usuarioId: 1, rol: 'SUPER_ADMIN', agenciaId: null, agenciaActiva: null });
    expect(p.soloLectura).toBe(false);
    expect(p.agencia).toBeNull();
    expect(prisma.suscripcion.findFirst).not.toHaveBeenCalled();
  });

  it('no expone passwordHash ni tokenVersion y selecciona solo campos públicos', async () => {
    prisma.usuario.findUnique.mockResolvedValue(filaUsuario());
    prisma.suscripcion.findFirst.mockResolvedValue(vigente);
    const p = await authService.perfil(authAgencia);
    expect(p).not.toHaveProperty('passwordHash');
    expect(p).not.toHaveProperty('tokenVersion');
    const { select } = prisma.usuario.findUnique.mock.calls[0][0];
    expect(select.passwordHash).toBeUndefined();
    expect(select.tokenVersion).toBeUndefined();
  });

  it('usuario que ya no existe -> 401', async () => {
    prisma.usuario.findUnique.mockResolvedValue(null);
    const err = await capturar(() => authService.perfil(authAgencia));
    expect(err.status).toBe(401);
  });
});

describe('cambiarPassword', () => {
  const auth = { usuarioId: 7, rol: 'ADMIN_AGENCIA', agenciaId: 3, agenciaActiva: true };

  it('contraseña actual incorrecta -> 422 con details en passwordActual (no 401) y sin escribir', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ id: 7, passwordHash: HASH });
    const err = await capturar(() => authService.cambiarPassword(auth, { passwordActual: 'Incorrecta99', passwordNueva: 'Nueva12345' }));
    expect(err.status).toBe(422);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.details).toEqual([{ campo: 'passwordActual', mensaje: 'La contraseña actual no es correcta' }]);
    expect(prisma.usuario.update).not.toHaveBeenCalled();
  });

  it('incrementa tokenVersion, guarda un hash nuevo y devuelve un token con la versión nueva', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ id: 7, passwordHash: HASH });
    prisma.usuario.update.mockResolvedValue({ id: 7, rol: 'ADMIN_AGENCIA', agenciaId: 3, tokenVersion: 5 });

    const sesion = await authService.cambiarPassword(auth, { passwordActual: PASSWORD, passwordNueva: 'Nueva12345' });

    expect(prisma.usuario.update).toHaveBeenCalledTimes(1);
    const arg = prisma.usuario.update.mock.calls[0][0];
    expect(arg.where).toEqual({ id: 7 });
    expect(arg.data.tokenVersion).toEqual({ increment: 1 });
    expect(arg.data.passwordHash).not.toBe('Nueva12345');
    expect(await bcrypt.compare('Nueva12345', arg.data.passwordHash)).toBe(true);
    expect(arg.select).toEqual({ id: true, rol: true, agenciaId: true, tokenVersion: true });

    expect(sesion.tipo).toBe('Bearer');
    expect(verificarToken(sesion.token)).toEqual({ usuarioId: 7, rol: 'ADMIN_AGENCIA', agenciaId: 3, tv: 5 });
    expect(Object.keys(sesion).sort()).toEqual(['expiraEn', 'tipo', 'token']);
  });

  it('usuario inexistente -> 401', async () => {
    prisma.usuario.findUnique.mockResolvedValue(null);
    const err = await capturar(() => authService.cambiarPassword(auth, { passwordActual: PASSWORD, passwordNueva: 'Nueva12345' }));
    expect(err.status).toBe(401);
  });
});

describe('registrarAgencia', () => {
  const body = {
    agencia: { nombre: 'Nueva', ruc: '20999999999', email: 'n@n.test' },
    admin: { nombre: 'Admin', email: 'admin@n.test', password: PASSWORD },
  };
  const usuarioCreado = {
    id: 21, agenciaId: 9, nombre: 'Admin', email: 'admin@n.test', rol: 'ADMIN_AGENCIA', activo: true, createdAt: AHORA, updatedAt: AHORA,
  };

  it('delega en crearConAdmin con el plan y los días del entorno y devuelve sesión con tv 0', async () => {
    const espia = jest.spyOn(agenciasService, 'crearConAdmin').mockResolvedValue({
      agencia: { id: 9, nombre: 'Nueva' },
      admin: { ...usuarioCreado, passwordHash: 'no-debe-salir', tokenVersion: 0 },
      suscripcion: { id: 1 },
    });

    const res = await authService.registrarAgencia(body);

    expect(espia).toHaveBeenCalledWith({
      agencia: body.agencia, admin: body.admin, planNombre: env.PLAN_REGISTRO, dias: env.DIAS_SUSCRIPCION_INICIAL,
    });
    expect(res.tipo).toBe('Bearer');
    expect(verificarToken(res.token)).toEqual({ usuarioId: 21, rol: 'ADMIN_AGENCIA', agenciaId: 9, tv: 0 });
    expect(res.usuario).toEqual(usuarioCreado);
    expect(res.usuario).not.toHaveProperty('passwordHash');
    expect(res.agencia).toEqual({ id: 9, nombre: 'Nueva' });
    expect(res.suscripcion).toEqual({ id: 1 });
  });

  it.each([
    ['RUC_DUPLICADO'], ['EMAIL_DUPLICADO'], ['PLAN_NO_DISPONIBLE'],
  ])('propaga el 409 %s de crearConAdmin', async (code) => {
    const { ConflictError } = require('../../../src/utils/errores');
    jest.spyOn(agenciasService, 'crearConAdmin').mockRejectedValue(new ConflictError(code, 'x'));
    const err = await capturar(() => authService.registrarAgencia(body));
    expect(err.status).toBe(409);
    expect(err.code).toBe(code);
  });
});
