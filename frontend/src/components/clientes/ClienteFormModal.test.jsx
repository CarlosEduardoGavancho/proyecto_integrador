import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClienteFormModal } from './ClienteFormModal.jsx';
import { actualizarCliente, crearCliente } from '../../services/clientesService.js';

vi.mock('../../services/clientesService.js', () => ({
  crearCliente: vi.fn(),
  actualizarCliente: vi.fn(),
}));

// Errores con la forma que entrega la capa HTTP (api/errores.js).
const errorApi = (parcial) => ({
  normalizado: true, status: 500, code: 'INTERNAL_ERROR', message: 'Error', details: undefined, campos: {}, esRed: false, cancelado: false, ...parcial,
});

const clienteExistente = {
  id: 7,
  agenciaId: 1,
  tipoDocumento: 'DNI',
  documento: '12345678',
  nombres: 'Ana',
  apellidos: 'Quispe',
  email: 'ana@correo.pe',
  telefono: '987654321',
  activo: true,
};

function abrir(props = {}) {
  const alCerrar = vi.fn();
  const alGuardar = vi.fn();
  render(<ClienteFormModal abierto cliente={null} alCerrar={alCerrar} alGuardar={alGuardar} {...props} />);
  return { alCerrar, alGuardar };
}

async function llenarObligatorios(usuario, documento = '12345678') {
  await usuario.type(screen.getByLabelText(/Número de documento/), documento);
  await usuario.type(screen.getByLabelText(/Nombres/), 'Ana');
  await usuario.type(screen.getByLabelText(/Apellidos/), 'Quispe');
}

describe('ClienteFormModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('no renderiza nada cerrado', () => {
    render(<ClienteFormModal abierto={false} cliente={null} alCerrar={() => {}} alGuardar={() => {}} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('valida que el DNI tenga 8 dígitos y no llama al servicio', async () => {
    const usuario = userEvent.setup();
    abrir();
    await llenarObligatorios(usuario, '123');
    await usuario.click(screen.getByRole('button', { name: 'Registrar cliente' }));

    expect(await screen.findByText('El DNI debe tener 8 dígitos')).toBeInTheDocument();
    expect(screen.getByLabelText(/Número de documento/)).toHaveAttribute('aria-invalid', 'true');
    expect(crearCliente).not.toHaveBeenCalled();
  });

  it('exige nombres y apellidos', async () => {
    const usuario = userEvent.setup();
    abrir();
    await usuario.type(screen.getByLabelText(/Número de documento/), '12345678');
    await usuario.click(screen.getByRole('button', { name: 'Registrar cliente' }));

    expect(await screen.findAllByText('Este campo es obligatorio')).toHaveLength(2);
    expect(crearCliente).not.toHaveBeenCalled();
  });

  it('al crear omite el correo y el teléfono vacíos', async () => {
    const guardado = { ...clienteExistente, email: null, telefono: null };
    crearCliente.mockResolvedValue(guardado);
    const usuario = userEvent.setup();
    const { alGuardar } = abrir();
    await llenarObligatorios(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Registrar cliente' }));

    await waitFor(() => expect(crearCliente).toHaveBeenCalledTimes(1));
    expect(crearCliente).toHaveBeenCalledWith({
      tipoDocumento: 'DNI', documento: '12345678', nombres: 'Ana', apellidos: 'Quispe',
    });
    await waitFor(() => expect(alGuardar).toHaveBeenCalledWith(guardado));
  });

  it('pinta los errores 422 en sus campos', async () => {
    crearCliente.mockRejectedValue(errorApi({
      status: 422,
      code: 'VALIDATION_ERROR',
      message: 'Revisa los campos marcados.',
      campos: { nombres: 'Nombres no puede contener números' },
    }));
    const usuario = userEvent.setup();
    const { alGuardar } = abrir();
    await llenarObligatorios(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Registrar cliente' }));

    expect(await screen.findByText('Nombres no puede contener números')).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombres/)).toHaveAttribute('aria-invalid', 'true');
    expect(alGuardar).not.toHaveBeenCalled();
  });

  it('pinta el conflicto DUPLICADO en el campo documento', async () => {
    crearCliente.mockRejectedValue(errorApi({
      status: 409,
      code: 'DUPLICADO',
      message: 'Ya existe un registro con esos datos (por ejemplo, el mismo documento).',
    }));
    const usuario = userEvent.setup();
    const { alGuardar } = abrir();
    await llenarObligatorios(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Registrar cliente' }));

    expect(await screen.findByText('Ya existe un cliente con ese documento')).toBeInTheDocument();
    expect(screen.getByLabelText(/Número de documento/)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Ya existe un registro con esos datos');
    expect(alGuardar).not.toHaveBeenCalled();
  });

  it('al editar envía solo lo que cambió y vacía el correo con null', async () => {
    actualizarCliente.mockResolvedValue({ ...clienteExistente, email: null, nombres: 'Ana María' });
    const usuario = userEvent.setup();
    const { alGuardar } = abrir({ cliente: clienteExistente });

    expect(screen.getByRole('heading', { name: 'Editar cliente' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombres/)).toHaveValue('Ana');
    await usuario.type(screen.getByLabelText(/Nombres/), ' María');
    await usuario.clear(screen.getByLabelText(/Correo electrónico/));
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(actualizarCliente).toHaveBeenCalledTimes(1));
    expect(actualizarCliente).toHaveBeenCalledWith(7, { nombres: 'Ana María', email: null });
    await waitFor(() => expect(alGuardar).toHaveBeenCalled());
  });

  it('al editar sin cambios cierra sin hacer la petición', async () => {
    const usuario = userEvent.setup();
    const { alCerrar } = abrir({ cliente: clienteExistente });
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(actualizarCliente).not.toHaveBeenCalled();
    expect(alCerrar).toHaveBeenCalledTimes(1);
  });
});
