import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../context/AuthContext.jsx';
import { CambioEstadoAcciones } from './CambioEstadoAcciones.jsx';
import * as reservasService from '../../services/reservasService.js';

vi.mock('../../services/reservasService.js', () => ({
  cambiarEstadoReserva: vi.fn(),
  eliminarReserva: vi.fn(),
}));

const PAGO = { id: 1, monto: '300', metodo: 'EFECTIVO', referencia: null, fechaPago: '2026-12-01T15:00:00.000Z' };

const reservaBase = (cambios = {}) => ({
  id: 9,
  codigo: 'RES-2026-0009',
  estado: 'PENDIENTE',
  total: '1000',
  pagado: '0',
  saldo: '1000',
  adelantoMinimo: '300',
  cliente: { id: 1, nombres: 'Rosa', apellidos: 'Huamán', documento: '45678912' },
  pagos: [],
  ...cambios,
});

function montar(reserva, { rol = 'ADMIN_AGENCIA', soloLectura = false, ...props } = {}) {
  const valor = { estado: 'autenticado', rol, usuario: { id: 1, rol }, soloLectura, logout: vi.fn() };
  return render(
    <MemoryRouter>
      <AuthContext.Provider value={valor}>
        <CambioEstadoAcciones reserva={reserva} alActualizar={vi.fn()} alRecargar={vi.fn()} alRegistrarPago={vi.fn()} alEliminada={vi.fn()} {...props} />
      </AuthContext.Provider>
    </MemoryRouter>,
  );
}

const boton = (nombre) => screen.queryByRole('button', { name: nombre });
const enlace = (nombre) => screen.queryByRole('link', { name: nombre });

describe('CambioEstadoAcciones', () => {
  beforeEach(() => vi.clearAllMocks());

  describe('PENDIENTE', () => {
    it('sin adelanto: confirmar deshabilitado con lo que falta; puede pagar, editar, cancelar y eliminar', () => {
      montar(reservaBase());
      expect(boton('Registrar pago')).toBeEnabled();
      expect(boton('Confirmar reserva')).toBeDisabled();
      expect(boton('Confirmar reserva')).toHaveAttribute('title', expect.stringMatching(/Falta S\/\s300\.00 de adelanto/));
      expect(screen.getByText(/Falta S\/\s300\.00 de adelanto/)).toBeInTheDocument();
      expect(enlace('Editar')).toHaveAttribute('href', '/reservas/9/editar');
      expect(boton('Cancelar reserva')).toBeEnabled();
      expect(boton('Eliminar')).toBeInTheDocument();
      expect(boton('Completar reserva')).not.toBeInTheDocument();
    });

    it('con el adelanto cubierto se puede confirmar, y con pagos no se ofrece eliminar', () => {
      montar(reservaBase({ pagado: '300', saldo: '700', pagos: [PAGO] }));
      expect(boton('Confirmar reserva')).toBeEnabled();
      expect(boton('Eliminar')).not.toBeInTheDocument();
      expect(screen.getByText(/Tiene pagos: cancélala en su lugar/)).toBeInTheDocument();
    });

    it('el agente tiene las mismas acciones y nunca ve «Completar»', () => {
      montar(reservaBase(), { rol: 'AGENTE' });
      expect(boton('Registrar pago')).toBeInTheDocument();
      expect(boton('Confirmar reserva')).toBeInTheDocument();
      expect(enlace('Editar')).toBeInTheDocument();
      expect(boton('Completar reserva')).not.toBeInTheDocument();
    });
  });

  describe('CONFIRMADA', () => {
    const confirmada = (cambios) => reservaBase({ estado: 'CONFIRMADA', pagado: '600', saldo: '400', pagos: [PAGO], ...cambios });

    it('administrador con saldo: puede pagar y cancelar; completar deshabilitado con el saldo', () => {
      montar(confirmada());
      expect(boton('Registrar pago')).toBeEnabled();
      expect(boton('Completar reserva')).toBeDisabled();
      expect(boton('Completar reserva')).toHaveAttribute('title', expect.stringMatching(/Queda saldo de S\/\s400\.00/));
      expect(boton('Cancelar reserva')).toBeEnabled();
      expect(boton('Confirmar reserva')).not.toBeInTheDocument();
      expect(enlace('Editar')).not.toBeInTheDocument();
      expect(boton('Eliminar')).not.toBeInTheDocument();
    });

    it('administrador sin saldo: completar habilitado y sin «Registrar pago»', () => {
      montar(confirmada({ pagado: '1000', saldo: '0' }));
      expect(boton('Completar reserva')).toBeEnabled();
      expect(boton('Registrar pago')).not.toBeInTheDocument();
    });

    it('el agente no ve «Completar» pero sí cancelar y pagar', () => {
      montar(confirmada(), { rol: 'AGENTE' });
      expect(boton('Completar reserva')).not.toBeInTheDocument();
      expect(boton('Cancelar reserva')).toBeInTheDocument();
      expect(boton('Registrar pago')).toBeInTheDocument();
    });
  });

  it.each(['COMPLETADA', 'CANCELADA'])('%s: solo el texto «Reserva cerrada»', (estado) => {
    montar(reservaBase({ estado, pagado: '1000', saldo: '0', pagos: [PAGO] }));
    expect(screen.getByText('Reserva cerrada')).toBeInTheDocument();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  it('en modo solo lectura las acciones de escritura quedan deshabilitadas', () => {
    montar(reservaBase({ pagado: '300', saldo: '700', pagos: [PAGO] }), { soloLectura: true });
    expect(boton('Confirmar reserva')).toBeDisabled();
    expect(boton('Registrar pago')).toBeDisabled();
    expect(boton('Cancelar reserva')).toBeDisabled();
  });

  it('confirmar pide confirmación, llama al servicio y entrega la reserva devuelta', async () => {
    const devuelta = reservaBase({ estado: 'CONFIRMADA', pagado: '300', saldo: '700', pagos: [PAGO] });
    reservasService.cambiarEstadoReserva.mockResolvedValue(devuelta);
    const alActualizar = vi.fn();
    montar(reservaBase({ pagado: '300', saldo: '700', pagos: [PAGO] }), { alActualizar });
    await userEvent.click(boton('Confirmar reserva'));
    const dialogo = screen.getByRole('dialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar reserva' }));
    expect(reservasService.cambiarEstadoReserva).toHaveBeenCalledWith(9, 'CONFIRMADA');
    expect(alActualizar).toHaveBeenCalledWith(devuelta);
  });

  it('un 409 recarga el detalle', async () => {
    reservasService.cambiarEstadoReserva.mockRejectedValue({ status: 409, code: 'ADELANTO_INSUFICIENTE', message: 'Para confirmar se necesita más adelanto.' });
    const alRecargar = vi.fn();
    montar(reservaBase({ pagado: '300', saldo: '700', pagos: [PAGO] }), { alRecargar });
    await userEvent.click(boton('Confirmar reserva'));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar reserva' }));
    expect(alRecargar).toHaveBeenCalled();
  });
});
