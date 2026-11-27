// Pruebas unitarias de aritmética monetaria (Decimal, nunca number). Sin BD.
// @prisma/client simulado: aquí no existe el motor de Prisma (se declara en cada archivo, sin carpeta __mocks__).
jest.mock('@prisma/client', () => require('./mocks/prismaClient'));
const { Prisma } = require('@prisma/client');
const { dec, sumar, redondear, montoAdelanto, ADELANTO_MINIMO_PCT } = require('../../src/utils/dinero');
// Importar la config aplica Prisma.Decimal.prototype.toJSON (montos como "1500.00").
require('../../src/config/prisma');

describe('dinero', () => {
  it('el porcentaje de adelanto de prueba es 30', () => {
    expect(ADELANTO_MINIMO_PCT).toBe('30');
  });

  it('dec convierte null y undefined en 0', () => {
    expect(dec(null).isZero()).toBe(true);
    expect(dec(undefined).isZero()).toBe(true);
  });

  it('sumar es exacto con decimales (0.10 + 0.20 = 0.30)', () => {
    expect(sumar('0.10', '0.20').eq('0.30')).toBe(true);
    expect(sumar('0.10', '0.20').toFixed(2)).toBe('0.30');
  });

  it('sumar acepta valores nulos y omitidos como 0', () => {
    expect(sumar('10.00', null, undefined).toFixed(2)).toBe('10.00');
    expect(sumar().isZero()).toBe(true);
  });

  it('redondear usa HALF_UP a 2 decimales', () => {
    expect(redondear('2.345').toFixed(2)).toBe('2.35');
    expect(redondear('2.344').toFixed(2)).toBe('2.34');
  });

  it('montoAdelanto calcula el 30 % redondeado (333.33 -> 100.00)', () => {
    expect(montoAdelanto('333.33').toFixed(2)).toBe('100.00');
    expect(montoAdelanto('1000').toFixed(2)).toBe('300.00');
    expect(montoAdelanto('0').toFixed(2)).toBe('0.00');
  });

  it('los Decimal se serializan a JSON con 2 decimales como string', () => {
    expect(JSON.stringify({ monto: new Prisma.Decimal('1500') })).toBe('{"monto":"1500.00"}');
  });
});
