// Matriz de autorización (plan 3 y 7.3) contra el router REAL, sin BD (Prisma simulado):
//  1) Estática: cada ruta registrada en src/routes.js tiene authorize/tenant/subscription coherentes con
//     tests/helpers/matriz.js (y toda fila de la matriz existe como ruta). Se recorre la pila del router de Express.
//  2) Dinámica: para cada fila y cada rol (A, G, S): rol no permitido -> 403 FORBIDDEN; permitido -> ni 401 ni 403
//     (lo que haga después el servicio simulado no importa). Además RN-04 (AGENCIA_INACTIVA / SUSCRIPCION_NO_VIGENTE).
jest.mock('@prisma/client', () => require('./mocks/prismaClient'));

// Se envuelven authorize y validate (solo en esta prueba) para poder reconocerlos al recorrer el router.
jest.mock('../../src/middlewares/authorize', () => {
  const real = jest.requireActual('../../src/middlewares/authorize');
  return (...roles) => {
    const mw = real(...roles);
    mw.rolesAutorizados = roles;
    return mw;
  };
});
jest.mock('../../src/middlewares/validate', () => {
  const real = jest.requireActual('../../src/middlewares/validate');
  const envolver = (...args) => {
    const mw = real(...args);
    mw.esValidate = true;
    return mw;
  };
  envolver.detalles = real.detalles;
  return envolver;
});

const request = require('supertest');
const app = require('../../src/app');
const router = require('../../src/routes');
const { prisma } = require('../../src/config/prisma');
const { firmarToken } = require('../../src/modules/auth/tokens');
const { matriz } = require('../helpers/matriz');
const { reiniciar } = require('./mocks/utilesPrisma');

const S = 'SUPER_ADMIN';
const A = 'ADMIN_AGENCIA';
const G = 'AGENTE';
const ROLES = [A, G, S];
const PUBLICAS = new Set(['post /auth/login', 'post /auth/register-agencia']);

// ---------------------------------------------------------------------------------------------------------
// 1) Recorrido estático del router
// ---------------------------------------------------------------------------------------------------------
const normalizar = (ruta) => {
  const limpia = ruta.replace(/\/+/g, '/').replace(/(.)\/$/, '$1');
  return limpia === '' ? '/' : limpia;
};
const concreta = (ruta) => ruta.replace(/:\w+/g, '1');

// Prefijo de un router montado: se decodifica de la expresión regular de la capa (Express 4).
const prefijoDe = (capa) => {
  const fuente = capa.regexp.source;
  if (fuente === '^\\/?(?=\\/|$)') return '';
  const m = /^\^((?:\\\/[^\\/?()|]+)+)\\\/\?\(\?=\\\/\|\$\)$/.exec(fuente);
  if (!m) throw new Error(`No se puede decodificar el prefijo de montaje: ${fuente}`);
  return m[1].replace(/\\\//g, '/');
};

// Aplana el router: una entrada por (método, ruta). `previas` son las capas de middleware del nivel superior
// que se ejecutan antes de la ruta (authenticate, tenant, subscription) con su expresión de montaje;
// `huerfanosPorRouter` lista los middlewares sueltos (router.use) de cada router montado, para la regla dura.
function inventario() {
  const resultado = [];
  const huerfanosPorRouter = [];
  const visitar = (pila, prefijo, heredadas, nivelSuperior) => {
    const locales = [...heredadas];
    const previasTop = [];
    for (const capa of pila) {
      if (capa.route) {
        const manejadores = capa.route.stack.map((c) => c.handle);
        for (const metodo of Object.keys(capa.route.methods)) {
          resultado.push({
            metodo,
            ruta: normalizar(prefijo + capa.route.path),
            manejadores,
            autorizaciones: [...locales, ...manejadores.filter((h) => h.rolesAutorizados).map((h) => h.rolesAutorizados)],
            previas: [...previasTop],
          });
        }
      } else if (capa.name === 'router') {
        const sub = prefijoDe(capa);
        const desde = resultado.length;
        const montaje = normalizar(prefijo + sub);
        const sueltos = [];
        visitar(capa.handle.stack, prefijo + sub, locales, false);
        // Middlewares sueltos (no authorize) dentro del router montado
        for (const c of capa.handle.stack) {
          if (!c.route && c.name !== 'router' && !c.handle.rolesAutorizados) sueltos.push(c.handle.name || 'anónimo');
        }
        huerfanosPorRouter.push({ montaje, authorizeDeRouter: capa.handle.stack.some((c) => !c.route && c.handle.rolesAutorizados), sueltos });
        for (let i = desde; i < resultado.length; i += 1) resultado[i].previas = [...previasTop, ...resultado[i].previas];
      } else if (capa.handle.rolesAutorizados) {
        locales.push(capa.handle.rolesAutorizados);
      } else if (nivelSuperior) {
        previasTop.push({ nombre: capa.handle.name, regexp: capa.regexp });
      }
    }
  };
  visitar(router.stack, '', [], true);
  return { rutas: resultado, huerfanosPorRouter };
}

const { rutas: RUTAS, huerfanosPorRouter } = inventario();
const clave = (r) => `${r.metodo} ${r.ruta}`;
const porClave = new Map(RUTAS.map((r) => [clave(r), r]));

describe('matriz de autorización: recorrido estático del router', () => {
  it('el recorrido encuentra rutas (sanidad del propio test)', () => {
    expect(RUTAS.length).toBeGreaterThan(40);
    expect(matriz.length).toBeGreaterThan(40);
  });

  it('toda ruta registrada (salvo login y registro públicos) está en la matriz', () => {
    const enMatriz = new Set(matriz.map((f) => `${f.metodo} ${f.ruta}`));
    const sobrantes = RUTAS.map(clave).filter((k) => !PUBLICAS.has(k) && !enMatriz.has(k));
    expect(sobrantes).toEqual([]);
  });

  it('toda fila de la matriz existe como ruta registrada', () => {
    const faltantes = matriz.map((f) => `${f.metodo} ${f.ruta}`).filter((k) => !porClave.has(k));
    expect(faltantes).toEqual([]);
  });

  it('no hay rutas duplicadas', () => {
    expect(new Set(RUTAS.map(clave)).size).toBe(RUTAS.length);
  });

  it('login y registro son públicos: sin authenticate ni authorize, y con límite de intentos', () => {
    for (const k of PUBLICAS) {
      const r = porClave.get(k);
      expect(r).toBeDefined();
      expect(r.autorizaciones).toEqual([]);
      expect(r.manejadores.map((h) => h.name)).not.toContain('authenticate');
      expect(r.previas.map((p) => p.nombre)).not.toContain('authenticate');
      expect(r.manejadores.length).toBeGreaterThanOrEqual(3); // limitador, validate, controlador
    }
  });

  describe.each(matriz.map((f) => [`${f.metodo.toUpperCase()} ${f.ruta}`, f]))('%s', (_nombre, fila) => {
    const registrada = () => porClave.get(`${fila.metodo} ${fila.ruta}`);

    it('exige authenticate (global o dentro del router de auth)', () => {
      const r = registrada();
      const concretaRuta = concreta(r.ruta);
      const global = r.previas.some((p) => p.nombre === 'authenticate' && p.regexp.test(concretaRuta));
      const propio = r.manejadores.some((h) => h.name === 'authenticate');
      expect(global || propio).toBe(true);
    });

    it('los roles efectivos de authorize coinciden con la matriz', () => {
      const r = registrada();
      const efectivos = r.autorizaciones.length === 0
        ? ROLES
        : ROLES.filter((rol) => r.autorizaciones.every((lista) => lista.includes(rol)));
      expect([...efectivos].sort()).toEqual([...fila.roles].sort());
      // Si la matriz no abarca a todos los roles debe existir un authorize explícito.
      if (fila.roles.length < ROLES.length) expect(r.autorizaciones.length).toBeGreaterThan(0);
    });

    it('authorize va antes que validate en la cadena de la ruta', () => {
      const r = registrada();
      const iAuth = r.manejadores.findIndex((h) => h.rolesAutorizados);
      const iValidate = r.manejadores.findIndex((h) => h.esValidate);
      if (iAuth !== -1 && iValidate !== -1) expect(iAuth).toBeLessThan(iValidate);
    });

    it(`${fila.agencia ? 'pasa' : 'NO pasa'} por tenant y subscription (en ese orden)`, () => {
      const r = registrada();
      const concretaRuta = concreta(r.ruta);
      const aplican = r.previas.filter((p) => p.regexp.test(concretaRuta)).map((p) => p.nombre);
      const iTenant = aplican.indexOf('tenant');
      const iSub = aplican.indexOf('subscription');
      if (fila.agencia) {
        expect(iTenant).toBeGreaterThan(-1);
        expect(iSub).toBeGreaterThan(iTenant);
        expect(aplican.indexOf('authenticate')).toBeLessThan(iTenant);
      } else {
        expect(iTenant).toBe(-1);
        expect(iSub).toBe(-1);
      }
    });
  });

  it('regla dura: los routers montados en "/" no usan router.use con middlewares', () => {
    const enRaiz = huerfanosPorRouter.filter((h) => h.montaje === '/');
    expect(enRaiz.length).toBeGreaterThanOrEqual(5); // suscripciones, paquetes, salidas, reservas, pagos
    for (const h of enRaiz) {
      expect(h.sueltos).toEqual([]);
      expect(h.authorizeDeRouter).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------------------------------------
// 2) Comportamiento dinámico con el router real
// ---------------------------------------------------------------------------------------------------------
const USUARIOS = {
  [S]: { id: 1, rol: S, agenciaId: null },
  [A]: { id: 2, rol: A, agenciaId: 3 },
  [G]: { id: 3, rol: G, agenciaId: 3 },
};
const estado = { agenciaActiva: true };
const tokenDe = (rol) => {
  const u = USUARIOS[rol];
  return firmarToken({ id: u.id, rol: u.rol, agenciaId: u.agenciaId, tokenVersion: 0 }).token;
};
const llamar = (fila, rol, cuerpo) => {
  const ruta = `/api/v1${concreta(fila.ruta)}`;
  let req = request(app)[fila.metodo](ruta).set('Authorization', `Bearer ${tokenDe(rol)}`);
  if (cuerpo !== undefined) req = req.send(cuerpo);
  return req;
};

const SUSCRIPCION_VIGENTE = { id: 1, agenciaId: 3, estado: 'ACTIVA', plan: { nombre: 'Básico', maxUsuarios: 3, maxReservasMes: 50, maxPaquetes: 10 } };

beforeEach(() => {
  reiniciar(prisma);
  estado.agenciaActiva = true;
  prisma.usuario.findUnique.mockImplementation(async ({ where }) => {
    const u = Object.values(USUARIOS).find((x) => x.id === where.id);
    if (!u) return null;
    return {
      ...u,
      activo: true,
      tokenVersion: 0,
      agencia: u.agenciaId === null ? null : { id: u.agenciaId, activa: estado.agenciaActiva },
    };
  });
  prisma.suscripcion.findFirst.mockResolvedValue(SUSCRIPCION_VIGENTE);
});

const FILAS = matriz.map((f) => [`${f.metodo.toUpperCase()} ${f.ruta}`, f]);

describe('matriz de autorización: comportamiento por rol', () => {
  describe.each(FILAS)('%s', (_nombre, fila) => {
    it.each(ROLES)('rol %s', async (rol) => {
      const res = await llamar(fila, rol, ['post', 'put', 'patch'].includes(fila.metodo) ? {} : undefined);
      if (fila.roles.includes(rol)) {
        expect([401, 403]).not.toContain(res.status);
      } else {
        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe('FORBIDDEN');
      }
    });
  });

  it('el SUPER_ADMIN en rutas de agencia recibe el 403 de tenant (RN-01)', async () => {
    const res = await llamar(matriz.find((f) => f.ruta === '/clientes' && f.metodo === 'get'), S);
    expect(res.status).toBe(403);
    expect(res.body.error.message).toMatch(/SUPER_ADMIN no opera/);
  });
});

describe('matriz de autorización: RN-04 solo en rutas de agencia', () => {
  const escrituras = matriz.filter((f) => ['post', 'put', 'patch', 'delete'].includes(f.metodo));
  const lecturasAgencia = matriz.filter((f) => f.metodo === 'get' && f.agencia);
  const rolPermitido = (f) => f.roles.find((r) => r !== S) || S;

  describe('agencia inactiva', () => {
    it.each(escrituras.filter((f) => f.agencia).map((f) => [`${f.metodo.toUpperCase()} ${f.ruta}`, f]))(
      '%s -> 403 AGENCIA_INACTIVA',
      async (_n, fila) => {
        estado.agenciaActiva = false;
        const res = await llamar(fila, rolPermitido(fila), {});
        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe('AGENCIA_INACTIVA');
      },
    );

    it.each(lecturasAgencia.map((f) => [`GET ${f.ruta}`, f]))('%s sigue permitido (solo lectura)', async (_n, fila) => {
      estado.agenciaActiva = false;
      const res = await llamar(fila, rolPermitido(fila));
      expect([401, 403]).not.toContain(res.status);
    });

    it('PATCH /auth/password queda fuera de la regla (D8)', async () => {
      estado.agenciaActiva = false;
      const res = await llamar({ metodo: 'patch', ruta: '/auth/password' }, A, {});
      expect(res.status).toBe(422); // pasa al validate; no es 403
    });
  });

  describe('suscripción no vigente', () => {
    it.each(escrituras.filter((f) => f.agencia).map((f) => [`${f.metodo.toUpperCase()} ${f.ruta}`, f]))(
      '%s -> 403 SUSCRIPCION_NO_VIGENTE',
      async (_n, fila) => {
        prisma.suscripcion.findFirst.mockResolvedValue(null);
        const res = await llamar(fila, rolPermitido(fila), {});
        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe('SUSCRIPCION_NO_VIGENTE');
      },
    );

    it.each(escrituras.filter((f) => !f.agencia).map((f) => [`${f.metodo.toUpperCase()} ${f.ruta}`, f]))(
      '%s (plataforma/auth) no se bloquea por la suscripción',
      async (_n, fila) => {
        prisma.suscripcion.findFirst.mockResolvedValue(null);
        const res = await llamar(fila, rolPermitido(fila), {});
        expect([401, 403]).not.toContain(res.status);
      },
    );
  });
});
