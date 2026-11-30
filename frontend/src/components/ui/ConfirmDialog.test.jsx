import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog.jsx';

const base = { abierto: true, titulo: 'Eliminar cliente', mensaje: 'Se eliminará Ana Pérez.', textoConfirmar: 'Eliminar cliente' };

describe('ConfirmDialog', () => {
  it('no renderiza nada cerrado', () => {
    render(<ConfirmDialog {...base} abierto={false} alConfirmar={() => {}} alCerrar={() => {}} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('muestra título y mensaje, y confirma', async () => {
    const alConfirmar = vi.fn();
    render(<ConfirmDialog {...base} alConfirmar={alConfirmar} alCerrar={() => {}} />);
    const dialogo = screen.getByRole('dialog', { name: 'Eliminar cliente' });
    expect(dialogo).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Se eliminará Ana Pérez.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar cliente' }));
    expect(alConfirmar).toHaveBeenCalledTimes(1);
  });

  it('cancela con el botón y con Esc; el foco inicial está en Cancelar', async () => {
    const alCerrar = vi.fn();
    render(<ConfirmDialog {...base} alConfirmar={() => {}} alCerrar={alCerrar} />);
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(alCerrar).toHaveBeenCalledTimes(1);
    await userEvent.keyboard('{Escape}');
    expect(alCerrar).toHaveBeenCalledTimes(2);
  });

  it('muestra el error (texto u objeto) y la acción secundaria', async () => {
    const alHacer = vi.fn();
    render(
      <ConfirmDialog
        {...base}
        error={{ message: 'Tiene reservas asociadas y no se puede eliminar.' }}
        accionSecundaria={{ texto: 'Desactivar cliente', alHacer }}
        alConfirmar={() => {}}
        alCerrar={() => {}}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Tiene reservas asociadas');
    await userEvent.click(screen.getByRole('button', { name: 'Desactivar cliente' }));
    expect(alHacer).toHaveBeenCalledTimes(1);
  });

  it('mientras carga bloquea el cierre y deshabilita los botones', async () => {
    const alCerrar = vi.fn();
    render(<ConfirmDialog {...base} cargando alConfirmar={() => {}} alCerrar={alCerrar} />);
    expect(screen.getByRole('button', { name: 'Eliminar cliente' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    expect(alCerrar).not.toHaveBeenCalled();
  });
});
