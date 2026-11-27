// Validación estricta de variables de entorno (RNF-02): sin secretos por defecto y sin filtrar su valor.
// dotenv se simula para que un .env real del PC no complete las variables que la prueba borra a propósito.
jest.mock('dotenv', () => ({ config: jest.fn() }));

const SECRETO_VALIDO = 'f3a9c1d27b8e45a0966d1c2e7b4f08a3d5c9e1b7';
const BASE = {
  NODE_ENV: 'test',
  DATABASE_URL: 'mysql://u:p@localhost:3306/viajagest_test',
  JWT_SECRET: SECRETO_VALIDO,
};
const VARIABLES = [
  'NODE_ENV', 'DATABASE_URL', 'JWT_SECRET', 'JWT_EXPIRES_IN', 'BCRYPT_ROUNDS', 'AUTH_RATE_LIMIT_MAX',
  'AUTH_RATE_LIMIT_WINDOW_MIN', 'PLAN_REGISTRO', 'DIAS_SUSCRIPCION_INICIAL', 'ADELANTO_MINIMO_PCT', 'PORT',
];

// Carga env.js en un registro aislado con exactamente las variables dadas (las demás se borran).
const cargarEnv = (vars) => {
  const previo = {};
  for (const v of VARIABLES) {
    previo[v] = process.env[v];
    delete process.env[v];
  }
  Object.assign(process.env, BASE, vars);
  for (const [k, val] of Object.entries(vars)) if (val === undefined) delete process.env[k];
  try {
    let env;
    jest.isolateModules(() => {
      env = require('../../src/config/env');
    });
    return env;
  } finally {
    for (const v of VARIABLES) {
      if (previo[v] === undefined) delete process.env[v];
      else process.env[v] = previo[v];
    }
  }
};

describe('config/env: JWT_SECRET', () => {
  it('falta JWT_SECRET -> lanza', () => {
    expect(() => cargarEnv({ JWT_SECRET: undefined })).toThrow(/JWT_SECRET/);
  });

  it('JWT_SECRET vacío cuenta como ausente', () => {
    expect(() => cargarEnv({ JWT_SECRET: '   ' })).toThrow(/Falta.*JWT_SECRET/);
  });

  it('31 caracteres -> lanza; 32 caracteres -> válido', () => {
    expect(() => cargarEnv({ JWT_SECRET: 'x7Kq'.repeat(7) + 'abc' })).toThrow(/al menos 32/);
    expect(cargarEnv({ JWT_SECRET: 'x7Kq'.repeat(8) }).JWT_SECRET).toHaveLength(32);
  });

  it('rechaza textos de ejemplo y secretos de un solo carácter repetido', () => {
    expect(() => cargarEnv({ JWT_SECRET: 'cambiar-esto-por-un-secreto-largo-123' })).toThrow(/ejemplo/);
    expect(() => cargarEnv({ JWT_SECRET: 'a'.repeat(40) })).toThrow(/ejemplo/);
  });

  it('el mensaje de error no contiene el valor del secreto', () => {
    const corto = 'secretoCortoQueNoDebeFiltrarse1'; // 31 caracteres
    let mensaje = '';
    try {
      cargarEnv({ JWT_SECRET: corto });
    } catch (err) {
      mensaje = err.message;
    }
    expect(mensaje).not.toBe('');
    expect(mensaje).not.toContain(corto);
    expect(mensaje).not.toContain('secretoCorto');
  });
});

describe('config/env: JWT_EXPIRES_IN y BCRYPT_ROUNDS', () => {
  it("JWT_EXPIRES_IN='3600' (sin unidad) -> lanza", () => {
    expect(() => cargarEnv({ JWT_EXPIRES_IN: '3600' })).toThrow(/JWT_EXPIRES_IN/);
  });

  it.each(['abc', '0h', '8x', '-5m', '1.5h'])('JWT_EXPIRES_IN=%s -> lanza', (valor) => {
    expect(() => cargarEnv({ JWT_EXPIRES_IN: valor })).toThrow(/JWT_EXPIRES_IN/);
  });

  it.each(['30m', '8h', '7d', '900s'])('JWT_EXPIRES_IN=%s -> válido', (valor) => {
    expect(cargarEnv({ JWT_EXPIRES_IN: valor }).JWT_EXPIRES_IN).toBe(valor);
  });

  it.each(['3', '16', 'abc', '10.5', '-1'])('BCRYPT_ROUNDS=%s -> lanza', (valor) => {
    expect(() => cargarEnv({ BCRYPT_ROUNDS: valor })).toThrow(/BCRYPT_ROUNDS/);
  });

  it('BCRYPT_ROUNDS=4 y 15 son válidos fuera de producción', () => {
    expect(cargarEnv({ BCRYPT_ROUNDS: '4' }).BCRYPT_ROUNDS).toBe(4);
    expect(cargarEnv({ BCRYPT_ROUNDS: '15' }).BCRYPT_ROUNDS).toBe(15);
  });

  it('en producción exige BCRYPT_ROUNDS >= 10', () => {
    expect(() => cargarEnv({ NODE_ENV: 'production', BCRYPT_ROUNDS: '8' })).toThrow(/producción/);
    expect(cargarEnv({ NODE_ENV: 'production', BCRYPT_ROUNDS: '10' }).BCRYPT_ROUNDS).toBe(10);
  });
});

describe('config/env: valores por defecto y otras variables', () => {
  it('aplica los valores por defecto', () => {
    const env = cargarEnv({});
    expect(env.JWT_EXPIRES_IN).toBe('8h');
    expect(env.BCRYPT_ROUNDS).toBe(10);
    expect(env.AUTH_RATE_LIMIT_MAX).toBe(10);
    expect(env.AUTH_RATE_LIMIT_WINDOW_MIN).toBe(15);
    expect(env.PLAN_REGISTRO).toBe('Básico');
    expect(env.DIAS_SUSCRIPCION_INICIAL).toBe(30);
    expect(env.ADELANTO_MINIMO_PCT).toBe('30');
  });

  it('respeta los valores definidos', () => {
    const env = cargarEnv({
      AUTH_RATE_LIMIT_MAX: '5', AUTH_RATE_LIMIT_WINDOW_MIN: '1', PLAN_REGISTRO: ' Prueba ', DIAS_SUSCRIPCION_INICIAL: '14',
    });
    expect(env.AUTH_RATE_LIMIT_MAX).toBe(5);
    expect(env.AUTH_RATE_LIMIT_WINDOW_MIN).toBe(1);
    expect(env.PLAN_REGISTRO).toBe('Prueba');
    expect(env.DIAS_SUSCRIPCION_INICIAL).toBe(14);
  });

  it.each([
    ['AUTH_RATE_LIMIT_MAX', '0'],
    ['AUTH_RATE_LIMIT_MAX', 'diez'],
    ['DIAS_SUSCRIPCION_INICIAL', '0'],
    ['DIAS_SUSCRIPCION_INICIAL', '367'],
  ])('%s=%s -> lanza', (nombre, valor) => {
    expect(() => cargarEnv({ [nombre]: valor })).toThrow(new RegExp(nombre));
  });

  it('falta DATABASE_URL -> lanza', () => {
    expect(() => cargarEnv({ DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
  });

  it('ADELANTO_MINIMO_PCT no numérico -> lanza', () => {
    expect(() => cargarEnv({ ADELANTO_MINIMO_PCT: 'treinta' })).toThrow(/ADELANTO_MINIMO_PCT/);
  });
});
