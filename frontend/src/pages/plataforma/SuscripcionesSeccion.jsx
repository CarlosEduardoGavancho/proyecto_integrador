import { useState } from 'react';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Spinner } from '../../components/ui/Spinner.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useFormulario } from '../../hooks/useFormulario.js';
import { useMutacion } from '../../hooks/useMutacion.js';
import { listarPlanes } from '../../services/planesService.js';
import { asignarSuscripcion, cambiarEstadoSuscripcion } from '../../services/suscripcionesService.js';
import { formatearFecha } from '../../utils/fechas.js';
import { formatearSoles } from '../../utils/formato.js';
import { entero } from '../../utils/validacion.js';
import './agencias.css';

const DIAS_DEFECTO = '30';
const INICIAL = { planId: '', dias: DIAS_DEFECTO };

const validar = (v) => ({
  planId: v.planId ? null : 'Elige un plan',
  dias: entero(v.dias, 1, 366),
});

const TEXTOS_CAMBIO = {
  SUSPENDIDA: {
    titulo: 'Suspender suscripción',
    boton: 'Suspender suscripción',
    exito: 'Suscripción suspendida',
    mensaje: 'La agencia quedará en modo consulta: sus usuarios podrán ver la información, pero no registrar cambios.',
  },
  ACTIVA: {
    titulo: 'Reactivar suscripción',
    boton: 'Reactivar suscripción',
    exito: 'Suscripción reactivada',
    mensaje: 'Si la suscripción no ha vencido, la agencia volverá a registrar cambios.',
  },
};

// agenciaId: id de la agencia. suscripciones: historial (más reciente primero). alCambiar(): recarga el detalle.
export function SuscripcionesSeccion({ agenciaId, suscripciones, alCambiar }) {
  const { notificar } = useToast();
  const planes = useFetch((signal) => listarPlanes({ activo: true, limit: 100 }, { signal }), []);
  const { valores, errores, setValor, validarTodo, aplicarErrorApi, reset } = useFormulario(INICIAL, validar);
  const asignacion = useMutacion((cuerpo) => asignarSuscripcion(agenciaId, cuerpo));
  const cambioEstado = useMutacion(cambiarEstadoSuscripcion);
  const [mensajeGeneral, setMensajeGeneral] = useState(null);
  const [cambio, setCambio] = useState(null); // { suscripcion, estado }

  const lista = planes.data ? planes.data.items : [];

  const asignar = async (e) => {
    e.preventDefault();
    setMensajeGeneral(null);
    if (!validarTodo()) return;
    try {
      await asignacion.ejecutar({ planId: Number(valores.planId), dias: Number(valores.dias) });
      notificar({ tipo: 'exito', mensaje: 'Plan asignado' });
      reset(INICIAL);
      await alCambiar();
    } catch (err) {
      setMensajeGeneral(aplicarErrorApi(err, { PLAN_INACTIVO: 'planId' }));
    }
  };

  const cerrarCambio = () => {
    setCambio(null);
    cambioEstado.limpiarError();
  };

  const confirmarCambio = async () => {
    try {
      await cambioEstado.ejecutar(cambio.suscripcion.id, cambio.estado);
      notificar({ tipo: 'exito', mensaje: TEXTOS_CAMBIO[cambio.estado].exito });
      setCambio(null);
      await alCambiar();
    } catch (err) {
      // Un estado desactualizado (otra persona ya lo cambió): se recarga para mostrar la realidad.
      if (err.code === 'TRANSICION_INVALIDA' || err.code === 'SUSCRIPCION_ACTIVA_EXISTENTE') alCambiar();
    }
  };

  const columnas = [
    {
      clave: 'plan',
      titulo: 'Plan',
      render: (s) => (
        <span className="vg-celda-doble">
          <span className="vg-celda-doble__principal">{s.plan.nombre}</span>
          <span className="vg-celda-doble__secundaria">{formatearSoles(s.plan.precioMensual)} al mes</span>
        </span>
      ),
    },
    { clave: 'fechaInicio', titulo: 'Inicio', render: (s) => formatearFecha(s.fechaInicio) },
    { clave: 'fechaFin', titulo: 'Fin', render: (s) => formatearFecha(s.fechaFin) },
    { clave: 'estado', titulo: 'Estado', render: (s) => <StatusBadge dominio="suscripcion" valor={s} /> },
    {
      clave: 'acciones',
      titulo: 'Acciones',
      render: (s) => {
        if (s.estado === 'ACTIVA') {
          return (
            <Button variante="secundario" tamano="sm" onClick={() => setCambio({ suscripcion: s, estado: 'SUSPENDIDA' })} aria-label={`Suspender suscripción ${s.plan.nombre}`}>
              Suspender
            </Button>
          );
        }
        if (s.estado === 'SUSPENDIDA') {
          return (
            <Button variante="secundario" tamano="sm" onClick={() => setCambio({ suscripcion: s, estado: 'ACTIVA' })} aria-label={`Reactivar suscripción ${s.plan.nombre}`}>
              Reactivar
            </Button>
          );
        }
        return null;
      },
    },
  ];

  const textos = cambio ? TEXTOS_CAMBIO[cambio.estado] : null;

  return (
    <section className="age-panel" aria-labelledby="age-suscripciones">
      <div className="age-panel__cabecera">
        <h2 id="age-suscripciones">Suscripciones</h2>
      </div>

      {suscripciones.length === 0 ? (
        <p className="age-vacio-linea">Esta agencia aún no tiene suscripciones. Asigna un plan para que pueda trabajar.</p>
      ) : (
        <DataTable
          titulo="Historial de suscripciones"
          columnas={columnas}
          filas={suscripciones}
          claveFila={(s) => s.id}
        />
      )}

      <form className="age-asignar" onSubmit={asignar} noValidate aria-labelledby="age-asignar-titulo">
        <h3 id="age-asignar-titulo">Asignar o renovar plan</h3>
        <p className="age-nota">
          Si la agencia tiene una suscripción vigente, se suman los días que le quedan, aunque cambies de plan.
          La suscripción anterior pasa al historial como vencida.
        </p>
        {mensajeGeneral && <Alert tono="peligro">{mensajeGeneral}</Alert>}
        {planes.error && !planes.data ? (
          <Alert tono="peligro">
            No pudimos cargar los planes. {planes.error.message}{' '}
            <Button variante="fantasma" tamano="sm" onClick={planes.recargar}>Reintentar</Button>
          </Alert>
        ) : !planes.data ? (
          <Spinner tamano="sm" etiqueta="Cargando planes" />
        ) : (
          <div className="age-asignar__campos">
            <Select
              etiqueta="Plan"
              nombre="planId"
              valor={valores.planId}
              alCambiar={setValor}
              error={errores.planId}
              opciones={lista.map((p) => ({ valor: String(p.id), texto: `${p.nombre}, ${formatearSoles(p.precioMensual)} al mes` }))}
              vacio="Elige un plan"
              requerido
            />
            <Input
              etiqueta="Días"
              nombre="dias"
              valor={valores.dias}
              alCambiar={setValor}
              error={errores.dias}
              inputMode="numeric"
              maxLength={3}
              ayuda="Entre 1 y 366"
              requerido
            />
            <Button type="submit" cargando={asignacion.enviando} className="age-asignar__boton">Asignar plan</Button>
          </div>
        )}
      </form>

      <ConfirmDialog
        abierto={cambio !== null}
        titulo={textos?.titulo ?? ''}
        mensaje={textos?.mensaje}
        textoConfirmar={textos?.boton}
        variante={cambio?.estado === 'SUSPENDIDA' ? 'peligro' : 'normal'}
        cargando={cambioEstado.enviando}
        error={cambioEstado.error}
        alConfirmar={confirmarCambio}
        alCerrar={cerrarCambio}
      />
    </section>
  );
}
