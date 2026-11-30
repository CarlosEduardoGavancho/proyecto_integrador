// Lógica de las filas de pasajeros (sin React): fila vacía, validación de formato y cuerpo para el backend.
// Las filas llevan una `clave` solo del cliente (para React); nunca se envía ni se envía `id` de pasajero.
import { dni, fecha, largoMax, requerido } from '../../utils/validacion.js';

export const MAX_PASAJEROS = 20;

let contador = 0;
function nuevaClave() {
  contador += 1;
  return `p${contador}`;
}

export function filaVacia(parcial = {}) {
  return {
    clave: nuevaClave(),
    tipoDocumento: 'DNI',
    documento: '',
    nombres: '',
    apellidos: '',
    fechaNacimiento: '',
    ...parcial,
  };
}

// Pasajeros de una reserva existente a filas editables (se descarta el `id`).
export function filasDesdeReserva(pasajeros = []) {
  return pasajeros.map((p) => filaVacia({
    tipoDocumento: p.tipoDocumento,
    documento: p.documento,
    nombres: p.nombres,
    apellidos: p.apellidos,
    fechaNacimiento: p.fechaNacimiento ?? '',
  }));
}

// Clave de unicidad como la del backend: «TIPO:DOCUMENTO» con el documento en mayúsculas.
const claveDocumento = (p) => `${p.tipoDocumento}:${String(p.documento).trim().toUpperCase()}`;

// Índices de filas cuyo documento ya apareció antes en la lista.
export function indicesRepetidos(lista) {
  const vistos = new Set();
  const repetidos = new Set();
  lista.forEach((p, i) => {
    if (String(p.documento).trim() === '') return;
    const k = claveDocumento(p);
    if (vistos.has(k)) repetidos.add(i);
    vistos.add(k);
  });
  return repetidos;
}

// Errores por campo: { 'pasajeros.0.documento': 'mensaje', _lista: 'mensaje' }. Ayuda de UX; el backend decide.
export function validarPasajeros(lista, { maximo = MAX_PASAJEROS } = {}) {
  const errores = {};
  if (lista.length < 1) errores._lista = 'Agrega al menos un pasajero';
  else if (lista.length > maximo) errores._lista = `Esta salida admite como máximo ${maximo} pasajeros; quita ${lista.length - maximo}`;
  const repetidos = indicesRepetidos(lista);
  lista.forEach((p, i) => {
    const poner = (campo, mensaje) => {
      if (mensaje && !errores[`pasajeros.${i}.${campo}`]) errores[`pasajeros.${i}.${campo}`] = mensaje;
    };
    poner('documento', requerido(p.documento) || largoMax(p.documento, 20) || dni(p.tipoDocumento, p.documento));
    if (repetidos.has(i)) poner('documento', 'Documento repetido en la reserva');
    poner('nombres', requerido(p.nombres) || largoMax(p.nombres, 80));
    poner('apellidos', requerido(p.apellidos) || largoMax(p.apellidos, 80));
    if (String(p.fechaNacimiento).trim() !== '') poner('fechaNacimiento', fecha(p.fechaNacimiento));
  });
  return errores;
}

// Cuerpo para el backend: solo los campos del esquema; fechaNacimiento vacía se omite; sin `id` ni `clave`.
export function aCuerpoPasajeros(lista) {
  return lista.map((p) => {
    const cuerpo = {
      tipoDocumento: p.tipoDocumento,
      documento: p.documento.trim(),
      nombres: p.nombres.trim(),
      apellidos: p.apellidos.trim(),
    };
    if (String(p.fechaNacimiento).trim() !== '') cuerpo.fechaNacimiento = String(p.fechaNacimiento).trim();
    return cuerpo;
  });
}
