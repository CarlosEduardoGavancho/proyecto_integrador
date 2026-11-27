// Pruebas unitarias de las reglas puras de reservas y pagos (RN-12 a RN-15). Sin BD.
// @prisma/client simulado: aquí no existe el motor de Prisma (se declara en cada archivo, sin carpeta __mocks__).
jest.mock('@prisma/client', () => require('./mocks/prismaClient'));
const {
  TRANSICIONES, validarTransicion, validarAdelanto, validarSaldoCero, validarPago,
  calcularTotal, calcularSaldo, resumenFinanciero,
} = require('../../src/modules/reservas/reservas.reglas');

const ESTADOS = ['PENDIENTE', 'CONFIRMADA', 'COMPLETADA', 'CANCELADA'];
const PERMITIDAS = [
  ['PENDIENTE', 'CONFIRMADA'],
  ['PENDIENTE', 'CANCELADA'],
  ['CONFIRMADA', 'COMPLETADA'],
  ['CONFIRMADA', 'CANCELADA'],
];

const capturarError = (fn) => {
  try {
    fn();
  } catch (err) {
    return err;
  }
  return null;
};

describe('validarTransicion (RN-12)', () => {
  const pares = ESTADOS.flatMap((actual) => ESTADOS.map((nuevo) => [actual, nuevo]));

  it('cubre las 16 combinaciones posibles de estados', () => {
    expect(pares).toHaveLength(16);
  });

  it('la tabla TRANSICIONES coincide con las 4 transiciones permitidas', () => {
    const desdeTabla = ESTADOS.flatMap((a) => (TRANSICIONES[a] || []).map((b) => [a, b]));
    expect(desdeTabla).toEqual(expect.arrayContaining(PERMITIDAS));
    expect(desdeTabla).toHaveLength(PERMITIDAS.length);
  });

  it.each(pares)('%s -> %s', (actual, nuevo) => {
    const permitida = PERMITIDAS.some(([a, b]) => a === actual && b === nuevo);
    const err = capturarError(() => validarTransicion(actual, nuevo));
    if (permitida) {
      expect(err).toBeNull();
    } else {
      expect(err).not.toBeNull();
      expect(err.status).toBe(409);
      expect(err.code).toBe('TRANSICION_INVALIDA');
      expect(err.details).toEqual({ actual, nuevo });
    }
  });
});

describe('validarAdelanto (RN-13: 30 % del total)', () => {
  it('rechaza un pago de 299.99 sobre un total de 1000.00', () => {
    const err = capturarError(() => validarAdelanto('1000.00', '299.99'));
    expect(err.status).toBe(409);
    expect(err.code).toBe('ADELANTO_INSUFICIENTE');
    expect(err.details.adelantoMinimo.toFixed(2)).toBe('300.00');
  });

  it('acepta exactamente el 30 %', () => {
    expect(capturarError(() => validarAdelanto('1000.00', '300.00'))).toBeNull();
  });

  it('usa el redondeo de montoAdelanto: total 333.33 exige 100.00', () => {
    expect(capturarError(() => validarAdelanto('333.33', '99.99'))).not.toBeNull();
    expect(capturarError(() => validarAdelanto('333.33', '100.00'))).toBeNull();
  });
});

describe('validarSaldoCero (RN-15)', () => {
  it('permite completar con saldo cero', () => {
    expect(capturarError(() => validarSaldoCero('100.00', '100.00'))).toBeNull();
  });

  it('rechaza con saldo pendiente y lo informa', () => {
    const err = capturarError(() => validarSaldoCero('100.00', '99.99'));
    expect(err.status).toBe(409);
    expect(err.code).toBe('SALDO_PENDIENTE');
    expect(err.details.saldo.toFixed(2)).toBe('0.01');
  });
});

describe('validarPago (RN-14)', () => {
  it('acepta un pago que deja el saldo exactamente en cero', () => {
    expect(capturarError(() => validarPago('CONFIRMADA', '100.00', '60.00', '40.00'))).toBeNull();
  });

  it('rechaza pagos que exceden el total', () => {
    const err = capturarError(() => validarPago('CONFIRMADA', '100.00', '60.00', '40.01'));
    expect(err.status).toBe(409);
    expect(err.code).toBe('PAGO_EXCEDE_TOTAL');
    expect(err.details.saldo.toFixed(2)).toBe('40.00');
  });

  it('rechaza pagos en reservas canceladas aunque el monto sea válido', () => {
    const err = capturarError(() => validarPago('CANCELADA', '100.00', '0', '10.00'));
    expect(err.code).toBe('RESERVA_CANCELADA');
    expect(err.status).toBe(409);
  });
});

describe('calculos financieros', () => {
  it('calcularTotal multiplica el precio por persona por los pasajeros', () => {
    expect(calcularTotal('500.00', 3).toFixed(2)).toBe('1500.00');
  });

  it('calcularSaldo resta lo pagado del total', () => {
    expect(calcularSaldo('100.00', '30.00').toFixed(2)).toBe('70.00');
  });

  it('resumenFinanciero devuelve total, pagado, saldo y adelanto mínimo', () => {
    const r = resumenFinanciero('1000.00', '300.00');
    expect(r.total.toFixed(2)).toBe('1000.00');
    expect(r.pagado.toFixed(2)).toBe('300.00');
    expect(r.saldo.toFixed(2)).toBe('700.00');
    expect(r.adelantoMinimo.toFixed(2)).toBe('300.00');
  });
});
