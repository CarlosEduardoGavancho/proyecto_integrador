// Pruebas de la colección Postman y del entorno (sección 8 del plan de la Fase 3, tarea T7).
// Comprueban: JSON válido, estructura v2.1, carpetas por módulo, un test de status en cada petición
// (y de json.error.code en las de error), URLs con {{baseUrl}}, cobertura de tests/helpers/matriz.js
// y ausencia de secretos literales (tokens, hashes y contraseñas).
const fs = require('fs');
const path = require('path');
const matriz = require('../helpers/matriz');

const DIR_POSTMAN = path.join(__dirname, '..', '..', 'postman');
const RUTA_COLECCION = path.join(DIR_POSTMAN, 'ViajaGest.postman_collection.json');
const RUTA_ENTORNO = path.join(DIR_POSTMAN, 'ViajaGest.local.postman_environment.json');
const SCHEMA_V21 = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json';

const CARPETAS_ESPERADAS = [
  '00 Auth', '01 Plataforma', '02 Usuarios', '03 Clientes', '04 Catálogo', '05 Reservas',
  '06 Pagos', '07 Panel', '08 Seguridad', '09 Registro público', '10 Sistema',
];

const leerTexto = (ruta) => fs.readFileSync(ruta, 'utf8');
const coleccionTexto = leerTexto(RUTA_COLECCION);
const entornoTexto = leerTexto(RUTA_ENTORNO);
const coleccion = JSON.parse(coleccionTexto);
const entorno = JSON.parse(entornoTexto);

// Aplana las carpetas en la lista de peticiones, conservando la carpeta contenedora.
function peticiones(items = coleccion.item, carpeta = null) {
  const salida = [];
  for (const it of items) {
    if (Array.isArray(it.item)) {
      salida.push(...peticiones(it.item, it.name));
    } else {
      salida.push({ ...it, carpeta });
    }
  }
  return salida;
}

const todas = peticiones();

// Normaliza una URL de la colección a la forma de la matriz: sin {{baseUrl}} y con :id en cada variable.
function rutaNormalizada(raw) {
  return raw.replace('{{baseUrl}}', '').replace(/\?.*$/, '').replace(/\{\{[^}]+\}\}/g, ':id');
}

function scriptTest(peticion) {
  const evento = (peticion.event || []).find((e) => e.listen === 'test');
  return evento ? evento.script.exec.join('\n') : '';
}

describe('Colección Postman v2.1', () => {
  test('ambos archivos son JSON válido', () => {
    expect(() => JSON.parse(coleccionTexto)).not.toThrow();
    expect(() => JSON.parse(entornoTexto)).not.toThrow();
  });

  test('estructura de la colección v2.1', () => {
    expect(coleccion.info.schema).toBe(SCHEMA_V21);
    expect(typeof coleccion.info.name).toBe('string');
    expect(typeof coleccion.info._postman_id).toBe('string');
    expect(Array.isArray(coleccion.item)).toBe(true);
    expect(coleccion.item.length).toBeGreaterThan(0);
    for (const carpeta of coleccion.item) {
      expect(typeof carpeta.name).toBe('string');
      expect(Array.isArray(carpeta.item)).toBe(true);
    }
  });

  test('cada carpeta por módulo existe, en orden', () => {
    expect(coleccion.item.map((c) => c.name)).toEqual(CARPETAS_ESPERADAS);
  });

  test('cada petición tiene método, nombre y URL que usa {{baseUrl}}', () => {
    const metodos = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
    for (const p of todas) {
      expect(typeof p.name).toBe('string');
      expect(metodos.has(p.request.method)).toBe(true);
      expect(p.request.url.raw.startsWith('{{baseUrl}}')).toBe(true);
    }
  });

  test('cada petición tiene pm.test de status y, en los errores, de json.error.code', () => {
    for (const p of todas) {
      const script = scriptTest(p);
      const m = script.match(/pm\.response\.to\.have\.status\((\d{3})\)/);
      expect({ peticion: p.name, tieneStatus: Boolean(m) }).toEqual({ peticion: p.name, tieneStatus: true });
      expect(script).toMatch(/pm\.test\('status \d{3}'/);
      if (Number(m[1]) >= 400) {
        expect({ peticion: p.name, codigo: script.includes('error.code') }).toEqual({ peticion: p.name, codigo: true });
      }
    }
  });

  test('las carpetas de login guardan el token en variable de colección', () => {
    const login = todas.find((p) => p.name === 'Login SUPER_ADMIN');
    expect(scriptTest(login)).toContain("pm.collectionVariables.set('tokenSuper', json.data.token)");
  });
});

describe('Cobertura de la matriz de autorización', () => {
  const publicas = [
    { metodo: 'post', ruta: '/auth/login' },
    { metodo: 'post', ruta: '/auth/register-agencia' },
    { metodo: 'get', ruta: '/health' },
  ];
  const requeridas = [...matriz, ...publicas];

  test.each(requeridas.map((f) => [f.metodo.toUpperCase() + ' ' + f.ruta, f]))('aparece al menos una vez: %s', (_, fila) => {
    const encontrada = todas.some(
      (p) => p.request.method === fila.metodo.toUpperCase() && rutaNormalizada(p.request.url.raw) === fila.ruta.replace(/:[A-Za-z]+/g, ':id'),
    );
    expect(encontrada).toBe(true);
  });
});

describe('Ausencia de secretos literales', () => {
  test('el entorno no contiene valor en la contraseña (secret vacío)', () => {
    const pw = entorno.values.find((v) => v.key === 'password');
    expect(pw).toBeDefined();
    expect(pw.type).toBe('secret');
    expect(pw.value).toBe('');
  });

  test('el entorno define baseUrl y los emails del seed', () => {
    const claves = entorno.values.map((v) => v.key);
    expect(claves).toEqual(expect.arrayContaining(['baseUrl', 'password', 'emailSuper', 'emailAdmin', 'emailAgente', 'emailAdminCosta', 'emailAdminSelva']));
    expect(entorno.values.find((v) => v.key === 'baseUrl').value).toBe('http://localhost:3000/api/v1');
  });

  test('no hay JWT literales ni hashes bcrypt en ningún archivo', () => {
    const jwt = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/;
    const bcrypt = /\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}/;
    for (const texto of [coleccionTexto, entornoTexto]) {
      expect(jwt.test(texto)).toBe(false);
      expect(bcrypt.test(texto)).toBe(false);
    }
  });

  test('todo valor de password, passwordActual o passwordNueva es una variable o está vacío', () => {
    // Los cuerpos son cadenas JSON dentro del archivo: se revisa su texto ya desescapado.
    const cuerpos = todas.map((p) => (p.request.body && p.request.body.raw) || '').join('\n');
    const re = /"(password|passwordActual|passwordNueva)"\s*:\s*"([^"]*)"/g;
    let m;
    let revisados = 0;
    while ((m = re.exec(cuerpos)) !== null) {
      revisados += 1;
      expect({ campo: m[1], valor: m[2] }).toEqual({ campo: m[1], valor: expect.stringMatching(/^(\{\{\w+\}\})?$/) });
    }
    expect(revisados).toBeGreaterThan(0);
  });

  test('los Bearer usan variables y las variables de token empiezan vacías', () => {
    for (const p of todas) {
      const bearer = (p.request.auth && p.request.auth.bearer) || [];
      for (const b of bearer) {
        expect(b.value).toMatch(/^\{\{\w+\}\}$/);
      }
    }
    for (const v of coleccion.variable) {
      if (/^token/i.test(v.key) || /password/i.test(v.key)) {
        expect({ clave: v.key, valor: v.value }).toEqual({ clave: v.key, valor: '' });
      }
    }
  });
});
