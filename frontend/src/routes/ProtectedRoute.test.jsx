import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthContext } from '../context/AuthContext.jsx';
import { ProtectedRoute } from './ProtectedRoute.jsx';

function UbicacionActual() {
  const { pathname, state } = useLocation();
  return <p>en {pathname} desde {state?.from?.pathname ?? 'ninguna'}</p>;
}

function montar({ estado, rol, roles }) {
  const valor = { estado, rol, usuario: rol ? { rol } : null, soloLectura: false };
  return render(
    <AuthContext.Provider value={valor}>
      <MemoryRouter initialEntries={['/clientes']}>
        <Routes>
          <Route path="/clientes" element={<ProtectedRoute roles={roles}><p>contenido privado</p></ProtectedRoute>} />
          <Route path="/login" element={<UbicacionActual />} />
          <Route path="/sin-permiso" element={<UbicacionActual />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('ProtectedRoute', () => {
  it('cargando: muestra el spinner de sesión', () => {
    montar({ estado: 'cargando', rol: null, roles: ['AGENTE'] });
    expect(screen.getByRole('status')).toHaveTextContent('Cargando tu sesión');
    expect(screen.queryByText('contenido privado')).not.toBeInTheDocument();
  });

  it('anónimo: redirige a /login recordando de dónde venía', () => {
    montar({ estado: 'anonimo', rol: null, roles: ['AGENTE'] });
    expect(screen.getByText('en /login desde /clientes')).toBeInTheDocument();
  });

  it('rol incorrecto: redirige a /sin-permiso', () => {
    montar({ estado: 'autenticado', rol: 'SUPER_ADMIN', roles: ['AGENTE', 'ADMIN_AGENCIA'] });
    expect(screen.getByText(/en \/sin-permiso/)).toBeInTheDocument();
  });

  it('rol correcto: muestra el contenido', () => {
    montar({ estado: 'autenticado', rol: 'AGENTE', roles: ['AGENTE', 'ADMIN_AGENCIA'] });
    expect(screen.getByText('contenido privado')).toBeInTheDocument();
  });

  it('sin lista de roles basta con estar autenticado', () => {
    montar({ estado: 'autenticado', rol: 'SUPER_ADMIN' });
    expect(screen.getByText('contenido privado')).toBeInTheDocument();
  });
});
