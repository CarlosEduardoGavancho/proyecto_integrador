// Utilidades para las pruebas unitarias que usan el PrismaClient simulado (mocks/prismaClient.js).
// No es un mock global: cada prueba declara su propio jest.mock('@prisma/client', ...).

// Reinicia todos los jest.fn() del cliente (llamadas y colas de valores) y restaura las implementaciones base
// de $transaction y $extends (mockReset las borraría). Llamar en beforeEach.
function reiniciar(cliente) {
  for (const valor of Object.values(cliente)) {
    if (typeof valor === 'function' && valor.mockReset) valor.mockReset();
    else if (valor && typeof valor === 'object') {
      for (const op of Object.values(valor)) if (op && op.mockReset) op.mockReset();
    }
  }
  cliente.$transaction.mockImplementation((fn) => (typeof fn === 'function' ? fn(cliente) : Promise.all(fn)));
  cliente.$extends.mockImplementation(() => cliente);
  return cliente;
}

// Texto SQL de una llamada a $queryRaw (Prisma.sql simulado: { strings, values }).
const textoSql = (consulta) => (consulta && consulta.strings ? consulta.strings.join('?') : String(consulta));

// Textos SQL de todas las llamadas a $queryRaw, en orden.
const consultasSql = (cliente) => cliente.$queryRaw.mock.calls.map(([q]) => textoSql(q));

// Captura el error que lanza (o rechaza) una función, sea síncrona o asíncrona. Devuelve null si no falla.
async function capturar(fn) {
  try {
    await fn();
  } catch (err) {
    return err;
  }
  return null;
}

module.exports = { reiniciar, textoSql, consultasSql, capturar };
