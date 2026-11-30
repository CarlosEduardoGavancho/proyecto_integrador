import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { ErrorState } from '../../components/ui/ErrorState.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { Spinner } from '../../components/ui/Spinner.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useMutacion } from '../../hooks/useMutacion.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { actualizarAgencia, obtenerAgencia } from '../../services/agenciasService.js';
import { formatearFechaHora } from '../../utils/fechas.js';
import { ConsumoPlan } from '../miAgencia/ConsumoPlan.jsx';
import { AgenciaFormModal } from './AgenciaFormModal.jsx';
import { SuscripcionesSeccion } from './SuscripcionesSeccion.jsx';
import './agencias.css';

function Dato({ etiqueta, children }) {
  return (
    <div className="age-dato">
      <dt>{etiqueta}</dt>
      <dd>{children || '—'}</dd>
    </div>
  );
}

export default function AgenciaDetallePage() {
  const { id } = useParams();
  const { notificar } = useToast();
  const { data: agencia, loading, error, recargar } = useFetch((signal) => obtenerAgencia(id, { signal }), [id]);
  const [editando, setEditando] = useState(false);
  const [cambioActiva, setCambioActiva] = useState(null); // true = activar, false = desactivar
  const mutacion = useMutacion((activa) => actualizarAgencia(id, { activa }));
  useTituloPagina(agencia ? agencia.nombre : 'Agencia');

  const cerrarCambio = () => {
    setCambioActiva(null);
    mutacion.limpiarError();
  };

  const confirmarCambio = async () => {
    try {
      await mutacion.ejecutar(cambioActiva);
      notificar({ tipo: 'exito', mensaje: cambioActiva ? 'Agencia activada' : 'Agencia desactivada' });
      setCambioActiva(null);
      await recargar();
    } catch {
      // El error queda en mutacion.error y se muestra dentro del diálogo.
    }
  };

  if (error && !agencia) {
    return (
      <>
        <PageHeader titulo="Agencia" migas={[{ texto: 'Agencias', a: '/plataforma/agencias' }, { texto: 'Detalle' }]} />
        <ErrorState error={error} alReintentar={recargar} />
      </>
    );
  }

  if (!agencia) {
    return (
      <>
        <PageHeader titulo="Agencia" migas={[{ texto: 'Agencias', a: '/plataforma/agencias' }, { texto: 'Detalle' }]} />
        {loading && <Skeleton variante="tarjetas" filas={3} />}
      </>
    );
  }

  const vigente = Boolean(agencia.suscripcionActual && agencia.suscripcionActual.vigente);

  return (
    <>
      <PageHeader
        titulo={agencia.nombre}
        migas={[{ texto: 'Agencias', a: '/plataforma/agencias' }, { texto: agencia.nombre }]}
        acciones={(
          <>
            {loading && <Spinner tamano="sm" etiqueta="Actualizando agencia" />}
            <Button variante="secundario" onClick={() => setEditando(true)}>Editar datos</Button>
            {agencia.activa ? (
              <Button variante="peligro" onClick={() => setCambioActiva(false)}>Desactivar agencia</Button>
            ) : (
              <Button onClick={() => setCambioActiva(true)}>Activar agencia</Button>
            )}
          </>
        )}
      />

      <div className="age-pagina">
        {error && (
          <Alert tono="peligro">
            No pudimos actualizar la información. {error.message}{' '}
            <Button variante="fantasma" tamano="sm" onClick={recargar}>Reintentar</Button>
          </Alert>
        )}

        <section className="age-panel" aria-labelledby="age-datos">
          <div className="age-panel__cabecera">
            <h2 id="age-datos">Datos</h2>
            <StatusBadge dominio="agencia" valor={agencia.activa} />
          </div>
          <dl className="age-datos">
            <Dato etiqueta="RUC"><span className="vg-cifras">{agencia.ruc}</span></Dato>
            <Dato etiqueta="Correo">{agencia.email}</Dato>
            <Dato etiqueta="Teléfono">{agencia.telefono}</Dato>
            <Dato etiqueta="Registrada">{formatearFechaHora(agencia.createdAt)}</Dato>
          </dl>
        </section>

        <section className="age-panel" aria-labelledby="age-consumo">
          <div className="age-panel__cabecera">
            <h2 id="age-consumo">Consumo del plan</h2>
          </div>
          <ConsumoPlan consumo={agencia.consumo} vigente={vigente} />
        </section>

        <SuscripcionesSeccion agenciaId={agencia.id} suscripciones={agencia.suscripciones} alCambiar={recargar} />
      </div>

      <AgenciaFormModal
        abierto={editando}
        agencia={agencia}
        alCerrar={() => setEditando(false)}
        alGuardar={() => {
          setEditando(false);
          recargar();
        }}
      />

      <ConfirmDialog
        abierto={cambioActiva !== null}
        titulo={cambioActiva ? 'Activar agencia' : 'Desactivar agencia'}
        mensaje={
          cambioActiva
            ? `${agencia.nombre} volverá a registrar cambios si su suscripción está vigente.`
            : `Sus usuarios quedarán en modo consulta: podrán ver la información de ${agencia.nombre}, pero no registrar cambios.`
        }
        textoConfirmar={cambioActiva ? 'Activar agencia' : 'Desactivar agencia'}
        variante={cambioActiva ? 'normal' : 'peligro'}
        cargando={mutacion.enviando}
        error={mutacion.error}
        alConfirmar={confirmarCambio}
        alCerrar={cerrarCambio}
      />
    </>
  );
}
