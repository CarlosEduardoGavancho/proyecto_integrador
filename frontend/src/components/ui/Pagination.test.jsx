import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Pagination } from './Pagination.jsx';

const meta = (page, totalPages, total = 95, limit = 10) => ({ page, limit, total, totalPages });

describe('Pagination', () => {
  it('llama con la página correcta', async () => {
    const alCambiarPagina = vi.fn();
    render(<Pagination meta={meta(3, 10)} alCambiarPagina={alCambiarPagina} />);
    expect(screen.getByText('Página 3 de 10')).toBeInTheDocument();
    expect(screen.getByText('95 resultados')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(alCambiarPagina).toHaveBeenLastCalledWith(4);
    await userEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    expect(alCambiarPagina).toHaveBeenLastCalledWith(2);
  });

  it('deshabilita Anterior en la primera y Siguiente en la última', () => {
    const { rerender } = render(<Pagination meta={meta(1, 3)} alCambiarPagina={() => {}} />);
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeEnabled();
    rerender(<Pagination meta={meta(3, 3)} alCambiarPagina={() => {}} />);
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeEnabled();
  });

  it('cambia el límite', async () => {
    const alCambiarLimite = vi.fn();
    render(<Pagination meta={meta(1, 3)} alCambiarPagina={() => {}} alCambiarLimite={alCambiarLimite} />);
    await userEvent.selectOptions(screen.getByLabelText('Por página'), '20');
    expect(alCambiarLimite).toHaveBeenCalledWith(20);
  });

  it('con una sola página oculta los controles pero mantiene el total', () => {
    render(<Pagination meta={meta(1, 1, 1)} alCambiarPagina={() => {}} />);
    expect(screen.queryByRole('navigation', { name: 'Paginación' })).not.toBeInTheDocument();
    expect(screen.getByText('1 resultado')).toBeInTheDocument();
  });

  it('sin resultados no pinta nada', () => {
    const { container } = render(<Pagination meta={meta(1, 0, 0)} alCambiarPagina={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
});
