import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../context/AuthContext.jsx';
import { UsuarioFormModal } from './UsuarioFormModal.jsx';

vi.mock('../../services/usuariosService.js', () => ({
  obtenerUsuario: vi.fn(),
  actualizarUsuario: vi.fn(),
  crearUsuario: vi.fn(),
}));

const servicio = await import('../../services/usuariosService.js');

const YO = { id: 1, nombre: 'Ana Quispe', email: 'ana@agencia.pe', rol: 'ADMIN_AGENCIA', activo: true };
const OTRO = { id: 2, nombre: 'Luis Mamani', email: 'luis@agencia.pe', rol: 'AGENTE', activo: true };

const logout = vi.fn();
const refrescarPerfil = vi.fn().mockResolvedValue({});

function mostrar(id) {
  const alGuardar = vi.fn();
  const alCerrar = vi.fn();
  render(
    <MemoryRouter>
      <AuthContext.Provider value={{ estado: 'autenticado', rol: 'ADMIN_AGENCIA', usuario: YO, soloLectura: false, logout, refrescarPerfil }}>
        <UsuarioFormModal abierto id={id} alCerrar={alCerrar} alGuardar={alGuardar} />
      </AuthContext.Provider>
    </MemoryRouter>,
  );
  return { alGuardar, alCerrar };
}

beforeEach(() => {
  vi.clearAllMocks();
  servicio.obtenerUsuario.mockImplementation(async (id) => (id === YO.id ? YO : OTRO));
  servicio.actualizarUsuario.mockResolvedValue({ usuario: OTRO, aviso: null });
  servicio.crearUsuario.mockResolvedValue(OTRO);
});

describe('UsuarioFormModal', () => {
  it('fila propia: el rol está deshabilitado y exige la contraseña actual si hay contraseña nueva', async () => {
    const user = userEvent.setup();
    const { alGuardar } = mostrar(YO.id);

    const rol = await screen.findByLabelText(/^Rol/);
    expect(rol).toBeDisabled();
    expect(screen.getByText('No puedes cambiar tu propio rol')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
    expect(screen.getByText(/se cerrará tu sesión/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Contraseña nueva/), 'Nueva1234');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText('Escribe tu contraseña actual')).toBeInTheDocument();
    expect(servicio.actualizarUsuario).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/^Contraseña actual/), 'Vieja1234');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(servicio.actualizarUsuario).toHaveBeenCalledTimes(1));
    expect(servicio.actualizarUsuario).toHaveBeenCalledWith(YO.id, { password: 'Nueva1234', passwordActual: 'Vieja1234' });
    // Sin token nuevo: la sesión se cierra con aviso y el modal no notifica guardado.
    expect(logout).toHaveBeenCalledWith('Tu contraseña cambió. Inicia sesión de nuevo.');
    expect(alGuardar).not.toHaveBeenCalled();
  });

  it('otro usuario: el rol se puede cambiar y no aparece la contraseña actual', async () => {
    const user = userEvent.setup();
    const { alGuardar } = mostrar(OTRO.id);

    const rol = await screen.findByLabelText(/^Rol/);
    expect(rol).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
    expect(screen.queryByLabelText(/^Contraseña actual/)).not.toBeInTheDocument();
    expect(screen.queryByText(/se cerrará tu sesión/i)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Contraseña nueva/), 'Nueva1234');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(servicio.actualizarUsuario).toHaveBeenCalledTimes(1));
    expect(servicio.actualizarUsuario).toHaveBeenCalledWith(OTRO.id, { password: 'Nueva1234' });
    expect(logout).not.toHaveBeenCalled();
    await waitFor(() => expect(alGuardar).toHaveBeenCalled());
  });

  it('crear: envía exactamente nombre, email, password y rol, y solo ofrece Administrador y Agente', async () => {
    const user = userEvent.setup();
    mostrar(null);

    const rol = await screen.findByLabelText(/^Rol/);
    const textos = Array.from(rol.querySelectorAll('option')).map((o) => o.textContent);
    expect(textos).toEqual(['Selecciona…', 'Administrador', 'Agente']);

    await user.type(screen.getByLabelText(/^Nombre/), 'Rosa Huamán');
    await user.type(screen.getByLabelText(/^Correo/), 'rosa@agencia.pe');
    await user.type(screen.getByLabelText(/^Contraseña/), 'Clave1234');
    await user.selectOptions(rol, 'AGENTE');
    await user.click(screen.getByRole('button', { name: 'Crear usuario' }));

    await waitFor(() => expect(servicio.crearUsuario).toHaveBeenCalledTimes(1));
    expect(servicio.crearUsuario).toHaveBeenCalledWith({
      nombre: 'Rosa Huamán',
      email: 'rosa@agencia.pe',
      password: 'Clave1234',
      rol: 'AGENTE',
    });
  });
});
