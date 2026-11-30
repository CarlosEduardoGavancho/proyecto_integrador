import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Field } from './Field.jsx';
import { Input } from './Input.jsx';
import { Select } from './Select.jsx';

describe('Field', () => {
  it('enlaza la etiqueta con el control y marca lo obligatorio', () => {
    render(<Field etiqueta="Nombre" nombre="nombre" requerido>{(p) => <input {...p} />}</Field>);
    const control = screen.getByLabelText(/Nombre/);
    expect(control).toHaveAttribute('name', 'nombre');
    expect(control).toHaveAttribute('aria-required', 'true');
    expect(screen.getByText('(obligatorio)')).toHaveClass('vg-sr-only');
  });

  it('enlaza aria-describedby con la ayuda y con el error, y marca aria-invalid', () => {
    render(
      <Field etiqueta="RUC" nombre="ruc" ayuda="11 dígitos" error="El RUC debe tener 11 dígitos">
        {(p) => <input {...p} />}
      </Field>,
    );
    const control = screen.getByLabelText('RUC');
    const error = screen.getByText('El RUC debe tener 11 dígitos');
    const ayuda = screen.getByText('11 dígitos');
    expect(control).toHaveAttribute('aria-invalid', 'true');
    const ids = control.getAttribute('aria-describedby').split(' ');
    expect(ids).toContain(error.id);
    expect(ids).toContain(ayuda.id);
  });

  it('sin error no marca aria-invalid', () => {
    render(<Field etiqueta="Correo" nombre="email">{(p) => <input {...p} />}</Field>);
    expect(screen.getByLabelText('Correo')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByLabelText('Correo')).not.toHaveAttribute('aria-describedby');
  });
});

describe('Input y Select', () => {
  it('Input propaga alCambiar(nombre, valor) y el error', async () => {
    const llamadas = [];
    render(<Input etiqueta="Documento" nombre="documento" valor="" alCambiar={(n, v) => llamadas.push([n, v])} error="Obligatorio" />);
    const control = screen.getByLabelText('Documento');
    expect(control).toHaveAttribute('aria-invalid', 'true');
    const { default: userEvent } = await import('@testing-library/user-event');
    await userEvent.type(control, '7');
    expect(llamadas).toEqual([['documento', '7']]);
  });

  it('Select muestra la opción vacía y las opciones', () => {
    render(<Select etiqueta="Tipo" nombre="tipo" valor="" alCambiar={() => {}} opciones={[{ valor: 'A', texto: 'Alfa' }]} />);
    expect(screen.getByRole('option', { name: 'Selecciona…' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Alfa' })).toBeInTheDocument();
  });
});
