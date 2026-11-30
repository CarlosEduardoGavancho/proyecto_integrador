import { useEffect, useState } from 'react';
import { Alert, Button, Input, Modal, Select } from '../../components/ui/index.js';
import { actualizarSalida, crearSalida } from '../../services/salidasService.js';
import { listarPaquetes } from '../../services/paquetesService.js';
import { useFetch } from '../../hooks/useFetch.js';
import { useFormulario } from '../../hooks/useFormulario.js';
import { useMutacion } from '../../hooks/useMutacion.js';
import { useToast } from '../../context/ToastContext.jsx';
import { ESTADOS_SALIDA } from '../../utils/estados.js';
import { mananaLima } from '../../utils/fechas.js';
import { entero, fecha, requerido } from '../../utils/validacion.js';
import './salidas.css';

// <SalidaFormModal abierto salida={Salida|null} paqueteFijo={Paquete|null} alCerrar alGuardar={(salidaGuardada) => {}} />
// Crear (salida null): paquete fijo o elegido de los paquetes activos. Editar: PUT solo con lo que cambió.

const ID_FORM = 'sal-form-salida';
const CUPO_MAX = 100000;
const VACIO = { paqueteId: '', fechaSalida: '', fechaRegreso: '', cupoTotal: '', estado: 'ABIERTA' };
const CONFLICTOS = { CUPO_MENOR_OCUPADOS: 'cupoTotal' };

function inicialDe(salida) {
  if (!salida) return VACIO;
  return {
    paqueteId: String(salida.paqueteId),
    fechaSalida: salida.fechaSalida,
    fechaRegreso: salida.fechaRegreso,
    cupoTotal: String(salida.cupoTotal),
    estado: salida.estado,
  };
}

function validar(v, { salida, necesitaPaquete }) {
  const errores = {};
  if (necesitaPaquete) errores.paqueteId = requerido(v.paqueteId, 'Elige un paquete');

  errores.fechaSalida = fecha(v.fechaSalida);
  // Si la fecha de salida no cambia al editar, no se exige futura.
  if (!errores.fechaSalida && (!salida || v.fechaSalida !== salida.fechaSalida) && v.fechaSalida < mananaLima()) {
    errores.fechaSalida = 'La fecha de salida debe ser futura';
  }

  errores.fechaRegreso = fecha(v.fechaRegreso);
  if (!errores.fechaRegreso && !fecha(v.fechaSalida) && v.fechaRegreso < v.fechaSalida) {
    errores.fechaRegreso = 'El regreso no puede ser anterior a la salida';
  }

  errores.cupoTotal = requerido(v.cupoTotal) || entero(v.cupoTotal, 1, CUPO_MAX);
  const ocupados = salida?.cupoOcupado ?? 0;
  if (!errores.cupoTotal && Number(v.cupoTotal) < ocupados) {
    errores.cupoTotal = `No puede ser menor que los ${ocupados} pasajeros ya reservados`;
  }
  return errores;
}

function construirCuerpo(v, salida) {
  const actual = {
    fechaSalida: v.fechaSalida,
    fechaRegreso: v.fechaRegreso,
    cupoTotal: Number(v.cupoTotal.trim()),
    estado: v.estado,
  };
  if (!salida) return actual;
  const cuerpo = {};
  if (actual.fechaSalida !== salida.fechaSalida) cuerpo.fechaSalida = actual.fechaSalida;
  if (actual.fechaRegreso !== salida.fechaRegreso) cuerpo.fechaRegreso = actual.fechaRegreso;
  if (actual.cupoTotal !== salida.cupoTotal) cuerpo.cupoTotal = actual.cupoTotal;
  if (actual.estado !== salida.estado) cuerpo.estado = actual.estado;
  return cuerpo;
}

export function SalidaFormModal({ abierto, salida = null, paqueteFijo = null, alCerrar, alGuardar }) {
  const esEdicion = Boolean(salida);
  const necesitaPaquete = !esEdicion && !paqueteFijo;
  const cargarPaquetes = abierto && necesitaPaquete;
  const paquetes = useFetch(
    (signal) => (cargarPaquetes ? listarPaquetes({ activo: true, limit: 100 }, { signal }) : Promise.resolve(null)),
    [cargarPaquetes],
  );

  const { valores, errores, setValor, validarTodo, aplicarErrorApi, reset } = useFormulario(
    inicialDe(salida),
    (v) => validar(v, { salida, necesitaPaquete }),
  );
  const [errorGeneral, setErrorGeneral] = useState(null);
  const toast = useToast();
  const { ejecutar, enviando } = useMutacion((cuerpo, paqueteId) => (
    esEdicion ? actualizarSalida(salida.id, cuerpo) : crearSalida(paqueteId, cuerpo)
  ));

  useEffect(() => {
    if (!abierto) return;
    reset(inicialDe(salida));
    setErrorGeneral(null);
  }, [abierto, salida, reset]);

  async function enviar(e) {
    e.preventDefault();
    setErrorGeneral(null);
    if (!validarTodo()) return;
    const cuerpo = construirCuerpo(valores, salida);
    if (esEdicion && Object.keys(cuerpo).length === 0) {
      alCerrar();
      return;
    }
    const paqueteId = paqueteFijo ? paqueteFijo.id : Number(valores.paqueteId);
    try {
      const guardada = await ejecutar(cuerpo, paqueteId);
      toast.exito(esEdicion ? 'Cambios guardados' : 'Salida creada');
      alGuardar(guardada);
    } catch (err) {
      setErrorGeneral(aplicarErrorApi(err, CONFLICTOS));
    }
  }

  const opcionesPaquete = (paquetes.data?.items ?? []).map((p) => ({ valor: String(p.id), texto: `${p.nombre} (${p.destino})` }));
  const sinPaquetes = cargarPaquetes && !paquetes.loading && !paquetes.error && opcionesPaquete.length === 0;
  const paqueteContexto = paqueteFijo ?? salida?.paquete ?? null;
  const manana = mananaLima();
  const minSalida = salida && salida.fechaSalida < manana ? salida.fechaSalida : manana;

  return (
    <Modal
      abierto={abierto}
      titulo={esEdicion ? 'Editar salida' : 'Nueva salida'}
      alCerrar={alCerrar}
      bloquearCierre={enviando}
      pie={(
        <>
          <Button variante="secundario" onClick={alCerrar} disabled={enviando}>Cancelar</Button>
          <Button type="submit" form={ID_FORM} cargando={enviando} disabled={sinPaquetes} escritura>
            {esEdicion ? 'Guardar cambios' : 'Crear salida'}
          </Button>
        </>
      )}
    >
      <form id={ID_FORM} className="sal-form" noValidate onSubmit={enviar}>
        {errorGeneral && <Alert tono="peligro">{errorGeneral}</Alert>}

        {paqueteContexto && (
          <div className="sal-form__contexto">
            <span className="sal-form__contexto-etiqueta">Paquete</span>
            <span className="sal-form__contexto-valor">{paqueteContexto.nombre} ({paqueteContexto.destino})</span>
          </div>
        )}

        {necesitaPaquete && (
          <>
            {paquetes.error && (
              <Alert tono="peligro">
                {paquetes.error.message}
                <div className="sal-form__reintento">
                  <Button variante="secundario" tamano="sm" onClick={paquetes.recargar}>Reintentar</Button>
                </div>
              </Alert>
            )}
            <Select
              etiqueta="Paquete"
              nombre="paqueteId"
              valor={valores.paqueteId}
              alCambiar={setValor}
              error={errores.paqueteId}
              opciones={opcionesPaquete}
              vacio={paquetes.loading ? 'Cargando paquetes…' : 'Selecciona un paquete'}
              ayuda={sinPaquetes ? 'No hay paquetes activos. Crea o activa un paquete antes de programar salidas.' : undefined}
              disabled={paquetes.loading}
              requerido
            />
          </>
        )}

        <div className="sal-form__grid">
          <Input
            etiqueta="Fecha de salida"
            nombre="fechaSalida"
            type="date"
            valor={valores.fechaSalida}
            alCambiar={setValor}
            error={errores.fechaSalida}
            ayuda={esEdicion ? undefined : 'Debe ser una fecha futura'}
            min={minSalida}
            requerido
          />
          <Input
            etiqueta="Fecha de regreso"
            nombre="fechaRegreso"
            type="date"
            valor={valores.fechaRegreso}
            alCambiar={setValor}
            error={errores.fechaRegreso}
            min={valores.fechaSalida || undefined}
            requerido
          />
        </div>
        <div className="sal-form__grid">
          <Input
            etiqueta="Cupo total"
            nombre="cupoTotal"
            valor={valores.cupoTotal}
            alCambiar={setValor}
            error={errores.cupoTotal}
            ayuda={esEdicion ? `Ocupados: ${salida.cupoOcupado}; no puede bajar de ahí` : 'Pasajeros que admite la salida (1 a 100,000)'}
            inputMode="numeric"
            maxLength={6}
            autoComplete="off"
            requerido
          />
          <Select
            etiqueta="Estado"
            nombre="estado"
            valor={valores.estado}
            alCambiar={setValor}
            opciones={ESTADOS_SALIDA}
            vacio={null}
            ayuda="Una salida cerrada no admite nuevas reservas"
          />
        </div>
      </form>
    </Modal>
  );
}
