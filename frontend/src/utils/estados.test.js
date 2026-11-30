import { describe, it, expect } from 'vitest';
import {
  ESTADOS_RESERVA,
  ESTADOS_SALIDA,
  TIPOS_PAQUETE,
  METODOS_PAGO,
  TIPOS_DOCUMENTO,
  ROLES,
  etiqueta,
  tono,
  estadoSuscripcion,
} from './estados.js';

describe('opciones para selects', () => {
  it('son arrays de { valor, texto }', () => {
    expect(ESTADOS_RESERVA[0]).toEqual({ valor: 'PENDIENTE', texto: 'Pendiente' });
    expect(ESTADOS_SALIDA.map((e) => e.valor)).toEqual(['ABIERTA', 'CERRADA']);
    expect(TIPOS_PAQUETE.map((e) => e.texto)).toEqual(['Nacional', 'Internacional']);
    expect(METODOS_PAGO.find((e) => e.valor === 'BILLETERA_DIGITAL').texto).toBe('Billetera digital');
    expect(TIPOS_DOCUMENTO.find((e) => e.valor === 'CE').texto).toBe('Carné de extranjería');
    expect(ROLES.find((e) => e.valor === 'SUPER_ADMIN').texto).toBe('Superadministrador');
  });
});

describe('etiqueta', () => {
  it('devuelve el texto de la tabla 1.4', () => {
    expect(etiqueta('reserva', 'CONFIRMADA')).toBe('Confirmada');
    expect(etiqueta('salida', 'CERRADA')).toBe('Cerrada');
    expect(etiqueta('activo', true)).toBe('Activo');
    expect(etiqueta('activo', false)).toBe('Inactivo');
    expect(etiqueta('agencia', false)).toBe('Desactivada');
    expect(etiqueta('rol', 'ADMIN_AGENCIA')).toBe('Administrador');
    expect(etiqueta('tipoDocumento', 'DNI')).toBe('DNI');
  });

  it('devuelve guion para vacíos y el propio valor si es desconocido', () => {
    expect(etiqueta('reserva', null)).toBe('—');
    expect(etiqueta('reserva', 'DESCONOCIDO')).toBe('DESCONOCIDO');
  });
});

describe('tono', () => {
  it('devuelve el tono de la tabla 1.4', () => {
    expect(tono('reserva', 'PENDIENTE')).toBe('aviso');
    expect(tono('reserva', 'CONFIRMADA')).toBe('info');
    expect(tono('reserva', 'COMPLETADA')).toBe('exito');
    expect(tono('reserva', 'CANCELADA')).toBe('neutro');
    expect(tono('salida', 'ABIERTA')).toBe('exito');
    expect(tono('activo', true)).toBe('exito');
    expect(tono('agencia', false)).toBe('neutro');
  });

  it('usa neutro cuando el dominio no tiene tono', () => {
    expect(tono('rol', 'AGENTE')).toBe('neutro');
  });
});

describe('estadoSuscripcion', () => {
  it('distingue vigente, vencida por fecha, vencida, suspendida', () => {
    expect(estadoSuscripcion({ estado: 'ACTIVA', vigente: true })).toEqual({ texto: 'Vigente', tono: 'exito' });
    expect(estadoSuscripcion({ estado: 'ACTIVA', vigente: false })).toEqual({ texto: 'Vencida por fecha', tono: 'aviso' });
    expect(estadoSuscripcion({ estado: 'VENCIDA', vigente: false })).toEqual({ texto: 'Vencida', tono: 'peligro' });
    expect(estadoSuscripcion({ estado: 'SUSPENDIDA', vigente: false })).toEqual({ texto: 'Suspendida', tono: 'neutro' });
  });
});
