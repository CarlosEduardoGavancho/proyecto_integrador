// Aritmética monetaria con Decimal (nunca number). Cubre RN-13 (adelanto mínimo).
const { Prisma } = require('@prisma/client');
const env = require('../config/env');

const Decimal = Prisma.Decimal;
const ADELANTO_MINIMO_PCT = env.ADELANTO_MINIMO_PCT;

const dec = (valor) => (valor === null || valor === undefined ? new Decimal(0) : new Decimal(valor));
const sumar = (...valores) => valores.reduce((acc, v) => acc.plus(dec(v)), new Decimal(0));
const redondear = (valor) => dec(valor).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
const montoAdelanto = (total) => redondear(dec(total).mul(dec(ADELANTO_MINIMO_PCT)).div(100));

module.exports = { ADELANTO_MINIMO_PCT, dec, sumar, redondear, montoAdelanto };
