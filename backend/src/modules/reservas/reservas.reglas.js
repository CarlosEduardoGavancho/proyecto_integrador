// Reglas puras de reservas y pagos (sin BD): transiciones RN-12, adelanto RN-13, pagos RN-14, saldo RN-15.
const { ConflictError } = require('../../utils/errores');
const { dec, sumar, redondear, montoAdelanto } = require('../../utils/dinero');

const TRANSICIONES = {
  PENDIENTE: ['CONFIRMADA', 'CANCELADA'],
  CONFIRMADA: ['COMPLETADA', 'CANCELADA'],
  COMPLETADA: [],
  CANCELADA: [],
};

const calcularTotal = (precioPersona, cantidadPasajeros) => redondear(dec(precioPersona).mul(cantidadPasajeros));
const calcularSaldo = (total, pagado) => dec(total).minus(dec(pagado));

function validarTransicion(actual, nuevo) {
  if (!(TRANSICIONES[actual] || []).includes(nuevo)) {
    throw new ConflictError('TRANSICION_INVALIDA', `No se puede pasar de ${actual} a ${nuevo}`, { actual, nuevo });
  }
}

function validarAdelanto(total, pagado) {
  const minimo = montoAdelanto(total);
  if (!dec(pagado).gte(minimo)) {
    throw new ConflictError('ADELANTO_INSUFICIENTE', 'No se alcanzó el adelanto mínimo para confirmar', {
      adelantoMinimo: minimo, pagado: dec(pagado),
    });
  }
}

function validarSaldoCero(total, pagado) {
  const saldo = calcularSaldo(total, pagado);
  if (saldo.gt(0)) {
    throw new ConflictError('SALDO_PENDIENTE', 'La reserva tiene saldo pendiente', { saldo });
  }
}

function validarPago(estado, total, pagado, monto) {
  if (estado === 'CANCELADA') {
    throw new ConflictError('RESERVA_CANCELADA', 'No se pueden registrar pagos en una reserva cancelada');
  }
  const saldo = calcularSaldo(total, pagado);
  if (sumar(pagado, monto).gt(dec(total))) {
    throw new ConflictError('PAGO_EXCEDE_TOTAL', 'El pago excede el saldo de la reserva', { saldo });
  }
}

function resumenFinanciero(total, pagado) {
  return {
    total: dec(total),
    pagado: dec(pagado),
    saldo: calcularSaldo(total, pagado),
    adelantoMinimo: montoAdelanto(total),
  };
}

module.exports = {
  TRANSICIONES, validarTransicion, validarAdelanto, validarSaldoCero, validarPago,
  calcularTotal, calcularSaldo, resumenFinanciero,
};
