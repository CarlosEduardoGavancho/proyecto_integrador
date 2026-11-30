import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { PasajerosEditor } from './PasajerosEditor.jsx';
import { aCuerpoPasajeros, filaVacia, filasDesdeReserva, validarPasajeros } from './pasajeros.js';

// El editor es controlado: este contenedor guarda la lista como lo hacen las páginas.
function Contenedor({ inicial, ...props }) {
  const [lista, setLista] = useState(inicial ?? [filaVacia()]);
  return <PasajerosEditor valor={lista} alCambiar={setLista} {...props} />;
}

const normalizar = (t) => t.replace(/\s/g, ' ');
const filas = () => screen.getAllByRole('listitem');

describe('PasajerosEditor', () => {
  it('calcula el total en vivo al agregar y quitar pasajeros', async () => {
    render(<Contenedor precioPersona="1250.5" />);
    const total = () => normalizar(document.querySelector('.res-total__valor').textContent);
    expect(total()).toBe('1 × S/ 1,250.50 = S/ 1,250.50');
    await userEvent.click(screen.getByRole('button', { name: 'Agregar pasajero' }));
    await userEvent.click(screen.getByRole('button', { name: 'Agregar pasajero' }));
    expect(total()).toBe('3 × S/ 1,250.50 = S/ 3,751.50');
    expect(document.querySelector('.res-total')).toHaveAttribute('aria-live', 'polite');
    await userEvent.click(screen.getByRole('button', { name: 'Quitar pasajero 3' }));
    expect(total()).toBe('2 × S/ 1,250.50 = S/ 2,501.00');
  });

  it('respeta el tope de filas y explica el motivo', async () => {
    render(<Contenedor precioPersona="100" maximo={2} motivoMaximo="La salida solo tiene 2 cupos libres." />);
    const agregar = screen.getByRole('button', { name: 'Agregar pasajero' });
    expect(agregar).toBeEnabled();
    await userEvent.click(agregar);
    expect(filas()).toHaveLength(2);
    expect(agregar).toBeDisabled();
    expect(screen.getByText('La salida solo tiene 2 cupos libres.')).toBeInTheDocument();
  });

  it('no permite quitar el único pasajero', () => {
    render(<Contenedor precioPersona="100" />);
    expect(screen.getByRole('button', { name: 'Quitar pasajero 1' })).toBeDisabled();
  });

  it('marca el documento repetido (tipo y documento sin distinguir mayúsculas)', async () => {
    const inicial = [
      filaVacia({ tipoDocumento: 'PASAPORTE', documento: 'ab123456', nombres: 'Ana', apellidos: 'Quispe' }),
      filaVacia({ tipoDocumento: 'PASAPORTE', documento: 'AB123456', nombres: 'Luis', apellidos: 'Mamani' }),
    ];
    render(<Contenedor inicial={inicial} precioPersona="100" />);
    const segunda = within(filas()[1]);
    expect(segunda.getByText('Documento repetido en la reserva')).toBeInTheDocument();
    expect(within(filas()[0]).queryByText('Documento repetido en la reserva')).not.toBeInTheDocument();
    expect(segunda.getByLabelText(/^Documento/)).toHaveAttribute('aria-invalid', 'true');
  });

  it('valida el DNI de 8 dígitos solo cuando el tipo es DNI', async () => {
    render(<Contenedor precioPersona="100" />);
    const primera = within(filas()[0]);
    const documento = primera.getByLabelText(/^Documento/);
    await userEvent.type(documento, '123');
    await userEvent.tab();
    expect(primera.getByText('El DNI debe tener 8 dígitos')).toBeInTheDocument();

    await userEvent.selectOptions(primera.getByLabelText(/^Tipo de documento/), 'PASAPORTE');
    expect(primera.queryByText('El DNI debe tener 8 dígitos')).not.toBeInTheDocument();

    await userEvent.selectOptions(primera.getByLabelText(/^Tipo de documento/), 'DNI');
    await userEvent.clear(documento);
    await userEvent.type(documento, '12345678');
    await userEvent.tab();
    expect(primera.queryByText('El DNI debe tener 8 dígitos')).not.toBeInTheDocument();
  });

  it('muestra los errores del backend en la fila indicada', () => {
    const inicial = [filaVacia(), filaVacia()];
    render(<Contenedor inicial={inicial} precioPersona="100" errores={{ 'pasajeros.1.documento': 'Documento repetido en la reserva' }} />);
    expect(within(filas()[1]).getByText('Documento repetido en la reserva')).toBeInTheDocument();
    expect(within(filas()[0]).queryByText('Documento repetido en la reserva')).not.toBeInTheDocument();
  });

  it('«Usar datos del cliente» rellena la primera fila', async () => {
    const cliente = { tipoDocumento: 'DNI', documento: '45678912', nombres: 'Rosa', apellidos: 'Huamán' };
    render(<Contenedor precioPersona="100" cliente={cliente} />);
    await userEvent.click(screen.getByRole('button', { name: 'Usar datos del cliente' }));
    const primera = within(filas()[0]);
    expect(primera.getByLabelText(/^Documento/)).toHaveValue('45678912');
    expect(primera.getByLabelText(/^Nombres/)).toHaveValue('Rosa');
    expect(primera.getByLabelText(/^Apellidos/)).toHaveValue('Huamán');
  });
});

describe('pasajeros.js', () => {
  it('el cuerpo para el backend nunca lleva id ni clave y omite la fecha vacía', () => {
    const desdeReserva = filasDesdeReserva([
      { id: 77, tipoDocumento: 'DNI', documento: '12345678', nombres: 'Ana', apellidos: 'Quispe', fechaNacimiento: null },
      { id: 78, tipoDocumento: 'CE', documento: 'X1', nombres: 'Li', apellidos: 'Wei', fechaNacimiento: '1990-05-01' },
    ]);
    const cuerpo = aCuerpoPasajeros(desdeReserva);
    expect(cuerpo[0]).toEqual({ tipoDocumento: 'DNI', documento: '12345678', nombres: 'Ana', apellidos: 'Quispe' });
    expect(cuerpo[1].fechaNacimiento).toBe('1990-05-01');
    for (const c of cuerpo) {
      expect(c).not.toHaveProperty('id');
      expect(c).not.toHaveProperty('clave');
    }
  });

  it('validarPasajeros marca el máximo, los requeridos y los repetidos', () => {
    const lista = [filaVacia({ documento: '12345678', nombres: 'A', apellidos: 'B' }), filaVacia({ documento: '12345678' })];
    const errores = validarPasajeros(lista, { maximo: 1 });
    expect(errores._lista).toMatch(/máximo 1/);
    expect(errores['pasajeros.1.documento']).toBe('Documento repetido en la reserva');
    expect(errores['pasajeros.1.nombres']).toBeTruthy();
    expect(errores['pasajeros.0.documento']).toBeUndefined();
  });
});
