import { Link, useNavigate } from 'react-router-dom';
import { ButtonLink, DataTable, EmptyState, ErrorState, PageHeader, ProgressBar, Skeleton, StatCard } from '../../components/ui';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { obtenerResumen } from '../../services/panelService.js';
import { ESTADOS_RESERVA, tono } from '../../utils/estados.js';
import { formatearFecha, hoyLima } from '../../utils/fechas.js';
import { formatearNumero, formatearSoles } from '../../utils/formato.js';
import './panel.css';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

function mesActual() {
  const [anio, mes] = hoyLima().split('-');
  return `${MESES[Number(mes) - 1]} ${anio}`;
}

const PLURAL = { PENDIENTE: 'pendientes', CONFIRMADA: 'confirmadas', COMPLETADA: 'completadas', CANCELADA: 'canceladas' };

// Barra apilada de 12 px con la proporción por estado: segmentos separados por un hueco de 2 px del color de la superficie.
function BarraEstados({ conteos, total }) {
  const resumen = ESTADOS_RESERVA.map((e) => `${conteos[e.valor]} ${PLURAL[e.valor]}`).join(', ');
  return (
    <div className="pan-barra-bloque">
      <div className="pan-barra" role="img" aria-label={`Reservas por estado: ${resumen}`}>
        {ESTADOS_RESERVA.filter((e) => conteos[e.valor] > 0).map((e) => (
          <span
            key={e.valor}
            className={`pan-barra__segmento pan-barra__segmento--${tono('reserva', e.valor)}`}
            style={{ flexGrow: conteos[e.valor] }}
            title={`${e.texto}: ${conteos[e.valor]}`}
          />
        ))}
      </div>
      <ul className="pan-leyenda">
        {ESTADOS_RESERVA.map((e) => (
          <li key={e.valor} className="pan-leyenda__item">
            <span className={`pan-leyenda__punto pan-barra__segmento--${tono('reserva', e.valor)}`} aria-hidden="true" />
            <span className="pan-leyenda__texto">{e.texto}</span>
            <span className="pan-leyenda__cifra">
              {formatearNumero(conteos[e.valor])}
              <span className="pan-leyenda__porcentaje"> ({Math.round((conteos[e.valor] * 100) / total)} %)</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function PanelPage() {
  useTituloPagina('Panel');
  const { rol } = useAuth();
  const navigate = useNavigate();
  const { data, loading, error, recargar } = useFetch((signal) => obtenerResumen({ signal }), []);
  const esAgente = rol === 'AGENTE';

  const columnasSalidas = [
    {
      clave: 'paquete',
      titulo: 'Paquete',
      render: (s) => <Link to={`/paquetes/${s.paquete.id}`}>{s.paquete.nombre}</Link>,
    },
    { clave: 'destino', titulo: 'Destino', render: (s) => s.paquete.destino },
    { clave: 'fechaSalida', titulo: 'Salida', render: (s) => formatearFecha(s.fechaSalida) },
    { clave: 'fechaRegreso', titulo: 'Regreso', render: (s) => formatearFecha(s.fechaRegreso) },
    {
      clave: 'cupo',
      titulo: 'Cupo ocupado',
      render: (s) => (
        <ProgressBar
          valor={s.cupoOcupado}
          maximo={s.cupoTotal}
          etiqueta={`Cupo ocupado de ${s.paquete.nombre}`}
          textoValor={`${s.cupoOcupado} de ${s.cupoTotal}`}
          mostrarTexto
        />
      ),
    },
    {
      clave: 'cupoDisponible',
      titulo: 'Disponibles',
      alinear: 'der',
      render: (s) => (s.cupoDisponible === 0 ? 'Agotada' : `Quedan ${s.cupoDisponible}`),
    },
  ];

  let contenido;
  if (!data && loading) {
    contenido = <Skeleton filas={5} variante="tarjetas" />;
  } else if (error && !data) {
    contenido = <ErrorState error={error} alReintentar={recargar} titulo="No pudimos cargar el panel" />;
  } else {
    const conteos = data.reservasPorEstado;
    const total = ESTADOS_RESERVA.reduce((suma, e) => suma + conteos[e.valor], 0);
    contenido = (
      <>
        <div className="pan-tarjetas">
          <div className="pan-ingresos">
            <StatCard
              etiqueta={esAgente ? 'Tus ingresos del mes' : 'Ingresos del mes'}
              valor={formatearSoles(data.ingresosMes)}
              detalle={esAgente ? 'Pagos de tus reservas registrados este mes' : 'Pagos registrados este mes'}
            />
          </div>
          {ESTADOS_RESERVA.map((e) => (
            <StatCard
              key={e.valor}
              etiqueta={`${esAgente ? 'Tus reservas' : 'Reservas'} ${PLURAL[e.valor]}`}
              valor={formatearNumero(conteos[e.valor])}
              tono={tono('reserva', e.valor)}
              a={`/reservas?estado=${e.valor}`}
            />
          ))}
        </div>

        <section className="pan-bloque" aria-labelledby="pan-estados-titulo">
          <h2 id="pan-estados-titulo">{esAgente ? 'Tus reservas por estado' : 'Reservas por estado'}</h2>
          {total > 0 ? (
            <BarraEstados conteos={conteos} total={total} />
          ) : (
            <EmptyState
              titulo="Aún no hay reservas"
              descripcion="Cuando registres la primera, aquí verás cómo se reparten por estado."
              accion={<ButtonLink to="/reservas/nueva" icono="mas" escritura>Crear reserva</ButtonLink>}
            />
          )}
        </section>

        <section className="pan-bloque" aria-labelledby="pan-salidas-titulo">
          <h2 id="pan-salidas-titulo">Salidas próximas con pocos cupos</h2>
          <p className="pan-bloque__ayuda">Salidas abiertas en los próximos 30 días con 5 cupos o menos.</p>
          {data.salidasProximas.length === 0 ? (
            <p className="pan-vacio">No hay salidas con pocos cupos en los próximos 30 días.</p>
          ) : (
            <DataTable
              titulo="Salidas próximas con pocos cupos"
              columnas={columnasSalidas}
              filas={data.salidasProximas}
              claveFila={(s) => s.id}
              alClicFila={(s) => navigate(`/paquetes/${s.paquete.id}`)}
              cargando={loading}
            />
          )}
        </section>
      </>
    );
  }

  return (
    <>
      <PageHeader titulo="Panel" descripcion={mesActual()} />
      {contenido}
    </>
  );
}
