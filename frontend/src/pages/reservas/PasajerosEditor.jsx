import { useState } from 'react';
import { Alert, Button, Input, Select } from '../../components/ui';
import { TIPOS_DOCUMENTO } from '../../utils/estados.js';
import { multiplicar } from '../../utils/dinero.js';
import { formatearSoles } from '../../utils/formato.js';
import { hoyLima } from '../../utils/fechas.js';
import { dni } from '../../utils/validacion.js';
import { MAX_PASAJEROS, filaVacia, indicesRepetidos } from './pasajeros.js';
import './reservas.css';

// Editor de filas de pasajeros (nueva reserva y editar). Controlado: `valor` es la lista de filas y
// `alCambiar(nuevaLista)` la devuelve completa. `errores` trae los del backend o la validación del padre, con
// claves como `pasajeros.0.documento`. `mostrarErrores` muestra todos los errores de formato (p. ej. al intentar avanzar).
// El total se calcula en vivo con aritmética en céntimos: «{n} × S/ X = S/ Y».
export function PasajerosEditor({
  valor,
  alCambiar,
  precioPersona,
  maximo = MAX_PASAJEROS,
  motivoMaximo,
  cliente,
  errores = {},
  mostrarErrores = false,
}) {
  const [tocados, setTocados] = useState({});
  const n = valor.length;
  const alTope = n >= maximo;
  const repetidos = indicesRepetidos(valor);

  const cambiarCampo = (i, campo, v) => {
    alCambiar(valor.map((fila, j) => (j === i ? { ...fila, [campo]: v } : fila)));
  };
  const tocar = (i, campo) => setTocados((t) => ({ ...t, [`${valor[i]?.clave}.${campo}`]: true }));

  const errorDe = (i, campo) => {
    const externo = errores[`pasajeros.${i}.${campo}`];
    if (externo) return externo;
    const fila = valor[i];
    if (campo === 'documento') {
      if (repetidos.has(i)) return 'Documento repetido en la reserva';
      const mostrar = mostrarErrores || tocados[`${fila.clave}.documento`];
      if (!mostrar) return undefined;
      if (fila.documento.trim() === '') return 'Este campo es obligatorio';
      return dni(fila.tipoDocumento, fila.documento) ?? undefined;
    }
    if ((campo === 'nombres' || campo === 'apellidos') && (mostrarErrores || tocados[`${fila.clave}.${campo}`])) {
      return fila[campo].trim() === '' ? 'Este campo es obligatorio' : undefined;
    }
    return undefined;
  };

  const agregar = () => {
    if (!alTope) alCambiar([...valor, filaVacia()]);
  };
  const quitar = (i) => {
    if (n > 1) alCambiar(valor.filter((_, j) => j !== i));
  };
  const usarCliente = () => {
    if (!cliente || n === 0) return;
    alCambiar(valor.map((fila, j) => (j === 0
      ? {
        ...fila,
        tipoDocumento: cliente.tipoDocumento,
        documento: cliente.documento,
        nombres: cliente.nombres,
        apellidos: cliente.apellidos,
      }
      : fila)));
  };

  const textoMotivo = motivoMaximo || `Una reserva admite hasta ${maximo} pasajeros.`;
  const totalTexto = precioPersona !== undefined && precioPersona !== null
    ? `${n} × ${formatearSoles(precioPersona)} = ${formatearSoles(multiplicar(precioPersona, n))}`
    : null;

  return (
    <div className="res-pasajeros">
      <div className="res-pasajeros__barra">
        <p className="res-pasajeros__conteo">
          {n} {n === 1 ? 'pasajero' : 'pasajeros'} de {maximo} posibles
        </p>
        {cliente && (
          <Button variante="secundario" tamano="sm" onClick={usarCliente}>Usar datos del cliente</Button>
        )}
      </div>

      {errores._lista && <Alert tono="peligro">{errores._lista}</Alert>}

      <ol className="res-pasajeros__lista">
        {valor.map((fila, i) => (
          <li key={fila.clave} className="res-pasajero">
            <div className="res-pasajero__cabecera">
              <h3 className="res-pasajero__titulo">Pasajero {i + 1}</h3>
              <Button
                variante="fantasma"
                tamano="sm"
                onClick={() => quitar(i)}
                disabled={n <= 1}
                title={n <= 1 ? 'La reserva necesita al menos un pasajero' : undefined}
                aria-label={`Quitar pasajero ${i + 1}`}
              >
                Quitar
              </Button>
            </div>
            <div className="res-pasajero__campos">
              <Select
                etiqueta="Tipo de documento"
                nombre="tipoDocumento"
                valor={fila.tipoDocumento}
                alCambiar={(c, v) => cambiarCampo(i, c, v)}
                opciones={TIPOS_DOCUMENTO}
                vacio={null}
                requerido
              />
              <Input
                etiqueta="Documento"
                nombre="documento"
                valor={fila.documento}
                alCambiar={(c, v) => cambiarCampo(i, c, v)}
                onBlur={() => tocar(i, 'documento')}
                error={errorDe(i, 'documento')}
                maxLength={20}
                autoComplete="off"
                requerido
              />
              <Input
                etiqueta="Nombres"
                nombre="nombres"
                valor={fila.nombres}
                alCambiar={(c, v) => cambiarCampo(i, c, v)}
                onBlur={() => tocar(i, 'nombres')}
                error={errorDe(i, 'nombres')}
                maxLength={80}
                autoComplete="off"
                requerido
              />
              <Input
                etiqueta="Apellidos"
                nombre="apellidos"
                valor={fila.apellidos}
                alCambiar={(c, v) => cambiarCampo(i, c, v)}
                onBlur={() => tocar(i, 'apellidos')}
                error={errorDe(i, 'apellidos')}
                maxLength={80}
                autoComplete="off"
                requerido
              />
              <Input
                etiqueta="Fecha de nacimiento"
                nombre="fechaNacimiento"
                type="date"
                valor={fila.fechaNacimiento}
                alCambiar={(c, v) => cambiarCampo(i, c, v)}
                error={errorDe(i, 'fechaNacimiento')}
                max={hoyLima()}
                ayuda="Opcional"
              />
            </div>
          </li>
        ))}
      </ol>

      <div className="res-pasajeros__pie">
        <div className="res-pasajeros__agregar">
          <Button variante="secundario" icono="mas" onClick={agregar} disabled={alTope}>
            Agregar pasajero
          </Button>
          {alTope && <p className="res-pasajeros__motivo">{textoMotivo}</p>}
        </div>
        {totalTexto && (
          <p className="res-total" aria-live="polite">
            <span className="res-total__etiqueta">Total estimado</span>
            <span className="res-total__valor">{totalTexto}</span>
          </p>
        )}
      </div>
    </div>
  );
}
