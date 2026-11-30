import { Button, DataTable, EmptyState, ErrorState, Skeleton } from '../../components/ui';
import { useFetch } from '../../hooks/useFetch.js';
import { listarPagos } from '../../services/pagosService.js';
import { compararMontos } from '../../utils/dinero.js';
import { etiqueta } from '../../utils/estados.js';
import { formatearFechaHora } from '../../utils/fechas.js';
import { formatearSoles } from '../../utils/formato.js';
import './reservas.css';

const COLUMNAS = [
  { clave: 'fechaPago', titulo: 'Fecha', render: (p) => formatearFechaHora(p.fechaPago) },
  { clave: 'metodo', titulo: 'Método', render: (p) => etiqueta('metodoPago', p.metodo) },
  { clave: 'referencia', titulo: 'Referencia', render: (p) => p.referencia ?? '—' },
  { clave: 'monto', titulo: 'Monto', alinear: 'der', render: (p) => formatearSoles(p.monto) },
];

// Lista de pagos de la reserva (solo lectura). `version` cambia cuando la página registró un pago o recargó el detalle,
// y fuerza una nueva carga. `alRegistrarPago` abre el formulario que vive en la página (la misma acción de la barra).
export function PagosPanel({ reservaId, reserva, version = 0, alRegistrarPago, puedeRegistrar = false }) {
  const { data, loading, error, recargar } = useFetch((signal) => listarPagos(reservaId, { signal }), [reservaId, version]);
  const admitePago = puedeRegistrar && ['PENDIENTE', 'CONFIRMADA'].includes(reserva.estado)
    && compararMontos(reserva.saldo, '0') > 0;

  let contenido;
  if (!data && loading) contenido = <Skeleton filas={3} columnas={4} />;
  else if (error && !data) contenido = <ErrorState error={error} alReintentar={recargar} titulo="No pudimos cargar los pagos" />;
  else if (data.pagos.length === 0) {
    contenido = (
      <EmptyState
        titulo="Aún no hay pagos registrados"
        descripcion={admitePago ? 'Registra el adelanto para poder confirmar la reserva.' : undefined}
        accion={admitePago ? <Button onClick={alRegistrarPago} escritura>Registrar pago</Button> : undefined}
      />
    );
  } else {
    contenido = (
      <>
        <DataTable
          titulo="Pagos de la reserva"
          columnas={COLUMNAS}
          filas={data.pagos}
          claveFila={(p) => p.id}
          cargando={loading}
        />
        <dl className="res-pagos-pie">
          <div><dt>Total pagado</dt><dd>{formatearSoles(data.pagado)}</dd></div>
          <div><dt>Saldo</dt><dd>{formatearSoles(data.saldo)}</dd></div>
        </dl>
      </>
    );
  }

  return (
    <section className="res-bloque" aria-labelledby="res-pagos-titulo">
      <div className="res-bloque__cabecera">
        <h2 id="res-pagos-titulo">Pagos</h2>
      </div>
      {contenido}
      <p className="res-nota">Los pagos no se pueden editar ni eliminar.</p>
    </section>
  );
}
