import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ButtonLink, DataTable, ErrorState, PageHeader, ProgressBar, Skeleton, StatusBadge,
} from '../../components/ui';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { puede } from '../../routes/permisos.js';
import { obtenerReserva } from '../../services/reservasService.js';
import { aCentimos, compararMontos, restar } from '../../utils/dinero.js';
import { etiqueta } from '../../utils/estados.js';
import { formatearFecha, formatearFechaHora } from '../../utils/fechas.js';
import { formatearSoles, nombreCompleto } from '../../utils/formato.js';
import { CambioEstadoAcciones } from './CambioEstadoAcciones.jsx';
import { PagoFormModal } from './PagoFormModal.jsx';
import { PagosPanel } from './PagosPanel.jsx';
import './reservas.css';

const COLUMNAS_PASAJEROS = [
  { clave: 'nombre', titulo: 'Pasajero', render: (p) => nombreCompleto(p) },
  { clave: 'tipoDocumento', titulo: 'Tipo de documento', render: (p) => etiqueta('tipoDocumento', p.tipoDocumento) },
  { clave: 'documento', titulo: 'Documento' },
  { clave: 'fechaNacimiento', titulo: 'Nacimiento', render: (p) => formatearFecha(p.fechaNacimiento) },
];

function DetalleCargado({ reserva, alActualizar, alRecargar }) {
  const { rol } = useAuth();
  const navigate = useNavigate();
  const [pagoAbierto, setPagoAbierto] = useState(false);
  const [version, setVersion] = useState(0);
  const verTodas = puede(rol, 'reservas.verTodas');

  const faltaAdelanto = reserva.estado === 'PENDIENTE' && compararMontos(reserva.pagado, reserva.adelantoMinimo) < 0;

  const trasPago = () => {
    setPagoAbierto(false);
    setVersion((v) => v + 1);
    alRecargar();
  };

  return (
    <>
      <PageHeader
        titulo={reserva.codigo}
        migas={[{ texto: verTodas ? 'Reservas' : 'Mis reservas', a: '/reservas' }, { texto: reserva.codigo }]}
        acciones={<StatusBadge dominio="reserva" valor={reserva.estado} />}
      />

      <section className="res-bloque res-ficha" aria-label="Datos de la reserva">
        <dl className="res-datos">
          <div>
            <dt>Cliente</dt>
            <dd>
              <Link to={`/clientes/${reserva.cliente.id}`}>{nombreCompleto(reserva.cliente)}</Link>
              <span className="res-datos__aparte">{reserva.cliente.documento}</span>
            </dd>
          </div>
          <div>
            <dt>Paquete</dt>
            <dd>
              <Link to={`/paquetes/${reserva.salida.paquete.id}`}>{reserva.salida.paquete.nombre}</Link>
              <span className="res-datos__aparte">{reserva.salida.paquete.destino}</span>
            </dd>
          </div>
          <div>
            <dt>Fecha de salida</dt>
            <dd>{formatearFecha(reserva.salida.fechaSalida)}</dd>
          </div>
          <div>
            <dt>Precio por persona</dt>
            <dd>{formatearSoles(reserva.precioPersona)}</dd>
          </div>
          {verTodas && (
            <div>
              <dt>Creada por</dt>
              <dd>{reserva.creadaPor?.nombre ?? '—'}</dd>
            </div>
          )}
          <div>
            <dt>Registrada</dt>
            <dd>{formatearFechaHora(reserva.createdAt)}</dd>
          </div>
        </dl>
      </section>

      <section className="res-bloque" aria-labelledby="res-acciones-titulo">
        <h2 id="res-acciones-titulo" className="vg-sr-only">Acciones de la reserva</h2>
        <CambioEstadoAcciones
          reserva={reserva}
          alActualizar={alActualizar}
          alRecargar={alRecargar}
          alRegistrarPago={() => setPagoAbierto(true)}
          alEliminada={() => navigate('/reservas', { replace: true })}
        />
      </section>

      <div className="res-rejilla-detalle">
        <section className="res-bloque" aria-labelledby="res-pasajeros-titulo">
          <div className="res-bloque__cabecera">
            <h2 id="res-pasajeros-titulo">Pasajeros ({reserva.cantidadPasajeros})</h2>
          </div>
          <DataTable
            titulo="Pasajeros de la reserva"
            columnas={COLUMNAS_PASAJEROS}
            filas={reserva.pasajeros}
            claveFila={(p) => p.id}
          />
        </section>

        <section className="res-bloque res-resumen" aria-labelledby="res-resumen-titulo">
          <div className="res-bloque__cabecera">
            <h2 id="res-resumen-titulo">Resumen de pago</h2>
          </div>
          <dl className="res-cifras">
            <div><dt>Total</dt><dd>{formatearSoles(reserva.total)}</dd></div>
            <div><dt>Pagado</dt><dd>{formatearSoles(reserva.pagado)}</dd></div>
            <div><dt>Saldo</dt><dd>{formatearSoles(reserva.saldo)}</dd></div>
            <div><dt>Adelanto mínimo</dt><dd>{formatearSoles(reserva.adelantoMinimo)}</dd></div>
          </dl>
          <ProgressBar
            valor={aCentimos(reserva.pagado)}
            maximo={aCentimos(reserva.total)}
            marca={aCentimos(reserva.adelantoMinimo)}
            umbrales={{ aviso: 2, peligro: 2 }}
            etiqueta="Pagado sobre el total"
            textoValor={`${formatearSoles(reserva.pagado)} de ${formatearSoles(reserva.total)}`}
          />
          <p className="res-nota">
            {faltaAdelanto
              ? `La marca indica el adelanto mínimo para confirmar. Falta ${formatearSoles(restar(reserva.adelantoMinimo, reserva.pagado))}.`
              : 'La marca indica el adelanto mínimo para confirmar.'}
          </p>
        </section>
      </div>

      <PagosPanel
        reservaId={reserva.id}
        reserva={reserva}
        version={version}
        puedeRegistrar={puede(rol, 'pagos.registrar')}
        alRegistrarPago={() => setPagoAbierto(true)}
      />

      <section className="res-bloque" aria-labelledby="res-obs-titulo">
        <div className="res-bloque__cabecera">
          <h2 id="res-obs-titulo">Observaciones</h2>
        </div>
        {reserva.observaciones
          ? <p className="res-observaciones">{reserva.observaciones}</p>
          : <p className="res-nota">Sin observaciones.</p>}
      </section>

      <PagoFormModal
        abierto={pagoAbierto}
        reserva={reserva}
        alCerrar={() => setPagoAbierto(false)}
        alRegistrado={trasPago}
      />
    </>
  );
}

export default function ReservaDetallePage() {
  const { id } = useParams();
  const { data, loading, error, recargar, setData } = useFetch((signal) => obtenerReserva(id, { signal }), [id]);
  useTituloPagina(data ? `Reserva ${data.codigo}` : 'Reserva');

  if (!data && loading) return <Skeleton filas={5} columnas={3} variante="tarjetas" />;
  if (!data && error) {
    const noExiste = error.status === 404;
    return (
      <>
        <ErrorState
          error={error}
          alReintentar={noExiste ? undefined : recargar}
          titulo={noExiste ? 'Reserva no encontrada' : 'No pudimos cargar la reserva'}
        />
        <p className="res-volver"><ButtonLink to="/reservas" variante="secundario">Volver a reservas</ButtonLink></p>
      </>
    );
  }
  if (!data) return null;
  return <DetalleCargado reserva={data} alActualizar={setData} alRecargar={recargar} />;
}
