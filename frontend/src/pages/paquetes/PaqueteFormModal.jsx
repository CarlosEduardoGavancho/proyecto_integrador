import { useEffect, useState } from 'react';
import { Alert, Button, Checkbox, Input, Modal, Select, Textarea } from '../../components/ui/index.js';
import { actualizarPaquete, crearPaquete } from '../../services/paquetesService.js';
import { useFormulario } from '../../hooks/useFormulario.js';
import { useMutacion } from '../../hooks/useMutacion.js';
import { useToast } from '../../context/ToastContext.jsx';
import { aCentimos } from '../../utils/dinero.js';
import { TIPOS_PAQUETE } from '../../utils/estados.js';
import { entero, largoMax, monto, requerido } from '../../utils/validacion.js';
import './paquetes.css';

// <PaqueteFormModal abierto paquete={Paquete|null} alCerrar alGuardar={(paqueteGuardado) => {}} />
// `paquete` null = crear; con un Paquete = editar (PUT solo con lo que cambió). Solo lo usa el ADMIN.

const ID_FORM = 'paq-form-paquete';
const VACIO = {
  nombre: '', destino: '', descripcion: '', tipo: '', duracionDias: '', precioPersona: '', activo: true,
};

function inicialDe(paquete) {
  if (!paquete) return VACIO;
  return {
    nombre: paquete.nombre,
    destino: paquete.destino,
    descripcion: paquete.descripcion ?? '',
    tipo: paquete.tipo,
    duracionDias: String(paquete.duracionDias),
    precioPersona: String(paquete.precioPersona),
    activo: Boolean(paquete.activo),
  };
}

function validar(v) {
  return {
    nombre: requerido(v.nombre) || largoMax(v.nombre, 120),
    destino: requerido(v.destino) || largoMax(v.destino, 80),
    descripcion: largoMax(v.descripcion, 5000),
    tipo: requerido(v.tipo, 'Elige el tipo de paquete'),
    duracionDias: requerido(v.duracionDias) || entero(v.duracionDias, 1),
    precioPersona: requerido(v.precioPersona) || monto(v.precioPersona),
  };
}

// Enteros como number, monto como string, descripción vacía: omitida al crear y null al editar.
function construirCuerpo(v, paquete) {
  const actual = {
    nombre: v.nombre.trim(),
    destino: v.destino.trim(),
    descripcion: v.descripcion.trim(),
    tipo: v.tipo,
    duracionDias: Number(v.duracionDias.trim()),
    precioPersona: v.precioPersona.trim(),
    activo: v.activo,
  };
  if (!paquete) {
    const cuerpo = {
      nombre: actual.nombre,
      destino: actual.destino,
      tipo: actual.tipo,
      duracionDias: actual.duracionDias,
      precioPersona: actual.precioPersona,
      activo: actual.activo,
    };
    if (actual.descripcion !== '') cuerpo.descripcion = actual.descripcion;
    return cuerpo;
  }
  const cuerpo = {};
  if (actual.nombre !== paquete.nombre) cuerpo.nombre = actual.nombre;
  if (actual.destino !== paquete.destino) cuerpo.destino = actual.destino;
  if (actual.descripcion !== (paquete.descripcion ?? '')) cuerpo.descripcion = actual.descripcion === '' ? null : actual.descripcion;
  if (actual.tipo !== paquete.tipo) cuerpo.tipo = actual.tipo;
  if (actual.duracionDias !== paquete.duracionDias) cuerpo.duracionDias = actual.duracionDias;
  if (aCentimos(actual.precioPersona) !== aCentimos(String(paquete.precioPersona))) cuerpo.precioPersona = actual.precioPersona;
  if (actual.activo !== paquete.activo) cuerpo.activo = actual.activo;
  return cuerpo;
}

export function PaqueteFormModal({ abierto, paquete = null, alCerrar, alGuardar }) {
  const esEdicion = Boolean(paquete);
  const { valores, errores, setValor, validarTodo, aplicarErrorApi, reset } = useFormulario(inicialDe(paquete), validar);
  const [errorGeneral, setErrorGeneral] = useState(null);
  const toast = useToast();
  const { ejecutar, enviando } = useMutacion((cuerpo) => (
    esEdicion ? actualizarPaquete(paquete.id, cuerpo) : crearPaquete(cuerpo)
  ));

  useEffect(() => {
    if (!abierto) return;
    reset(inicialDe(paquete));
    setErrorGeneral(null);
  }, [abierto, paquete, reset]);

  async function enviar(e) {
    e.preventDefault();
    setErrorGeneral(null);
    if (!validarTodo()) return;
    const cuerpo = construirCuerpo(valores, paquete);
    if (esEdicion && Object.keys(cuerpo).length === 0) {
      alCerrar();
      return;
    }
    try {
      const guardado = await ejecutar(cuerpo);
      toast.exito(esEdicion ? 'Cambios guardados' : 'Paquete creado');
      alGuardar(guardado);
    } catch (err) {
      // LIMITE_PLAN (crear o reactivar) y el resto de 409 salen en el Alert; los 422 caen en sus campos.
      setErrorGeneral(aplicarErrorApi(err));
    }
  }

  return (
    <Modal
      abierto={abierto}
      titulo={esEdicion ? 'Editar paquete' : 'Nuevo paquete'}
      alCerrar={alCerrar}
      bloquearCierre={enviando}
      ancho="lg"
      pie={(
        <>
          <Button variante="secundario" onClick={alCerrar} disabled={enviando}>Cancelar</Button>
          <Button type="submit" form={ID_FORM} cargando={enviando} escritura>
            {esEdicion ? 'Guardar cambios' : 'Crear paquete'}
          </Button>
        </>
      )}
    >
      <form id={ID_FORM} className="paq-form" noValidate onSubmit={enviar}>
        {errorGeneral && <Alert tono="peligro">{errorGeneral}</Alert>}
        <Input
          etiqueta="Nombre del paquete"
          nombre="nombre"
          valor={valores.nombre}
          alCambiar={setValor}
          error={errores.nombre}
          maxLength={120}
          autoComplete="off"
          requerido
        />
        <div className="paq-form__grid">
          <Input
            etiqueta="Destino"
            nombre="destino"
            valor={valores.destino}
            alCambiar={setValor}
            error={errores.destino}
            maxLength={80}
            autoComplete="off"
            requerido
          />
          <Select
            etiqueta="Tipo"
            nombre="tipo"
            valor={valores.tipo}
            alCambiar={setValor}
            error={errores.tipo}
            opciones={TIPOS_PAQUETE}
            requerido
          />
        </div>
        <div className="paq-form__grid">
          <Input
            etiqueta="Duración en días"
            nombre="duracionDias"
            valor={valores.duracionDias}
            alCambiar={setValor}
            error={errores.duracionDias}
            inputMode="numeric"
            maxLength={4}
            autoComplete="off"
            requerido
          />
          <Input
            etiqueta="Precio por persona (S/)"
            nombre="precioPersona"
            valor={valores.precioPersona}
            alCambiar={setValor}
            error={errores.precioPersona}
            ayuda="Hasta 2 decimales, por ejemplo 1250.50"
            inputMode="decimal"
            maxLength={11}
            autoComplete="off"
            requerido
          />
        </div>
        <Textarea
          etiqueta="Descripción"
          nombre="descripcion"
          valor={valores.descripcion}
          alCambiar={setValor}
          error={errores.descripcion}
          maxLength={5000}
          contador
        />
        <Checkbox
          etiqueta="Paquete activo"
          nombre="activo"
          marcado={valores.activo}
          alCambiar={setValor}
          ayuda="Solo los paquetes activos se ofrecen en nuevas reservas y cuentan para el límite de tu plan."
        />
      </form>
    </Modal>
  );
}
