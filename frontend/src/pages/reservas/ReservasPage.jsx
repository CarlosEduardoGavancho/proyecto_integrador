import { Link, useNavigate } from 'react-router-dom';
import {
  Button, ButtonLink, DataTable, FiltrosBar, Icono, Input, ListaEstado, PageHeader, Pagination,
  SearchInput, Select, Spinner, StatusBadge,
} from '../../components/ui';
import { useAuth } from '../../context/AuthContext.jsx';
import { usePaginatedList } from '../../hooks/usePaginatedList.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { puede } from '../../routes/permisos.js';
import { listarReservas } from '../../services/reservasService.js';
import { ESTADOS_RESERVA } from '../../utils/estados.js';
import { formatearFecha, formatearFechaHora } from '../../utils/fechas.js';
import { formatearSoles, nombreCompleto } from '../../utils/formato.js';
import './reservas.css';

const FILTROS = { q: '', estado: '', desde: '', hasta: '', clienteId: '', salidaId: '' };
const SIN_RESULTADOS = (limit) => ({ items: [], meta: { page: 1, limit, total: 0, totalPages: 0 } });

// Un rango de fechas invertido daría 422: no se pide y se avisa junto al filtro.
const rangoInvertido = (p) => Boolean(p.desde && p.hasta && p.desde > p.hasta);
// clienteId/salidaId llegan de la URL: un valor no numérico daría 422, así que se descarta.
const ID_VALIDO = /^[1-9]\d{0,9}$/;
function servicioReservas(params, opciones) {
  if (rangoInvertido(params)) return Promise.resolve(SIN_RESULTADOS(Number(params.limit)));
  const limpios = { ...params };
  for (const k of ['clienteId', 'salidaId']) if (limpios[k] !== undefined && !ID_VALIDO.test(limpios[k])) delete limpios[k];
  return listarReservas(limpios, opciones);
}

const soloFecha = (iso) => formatearFechaHora(iso).split(',')[0];

export default function ReservasPage() {
  const { rol } = useAuth();
  const navigate = useNavigate();
  const verTodas = puede(rol, 'reservas.verTodas');
  const titulo = verTodas ? 'Reservas' : 'Mis reservas';
  useTituloPagina(titulo);

  const lista = usePaginatedList(servicioReservas, { filtrosPorDefecto: FILTROS });
  const { items, meta, primeraCarga, loading, error, filtros, setFiltro, limpiarFiltros, hayFiltros, setPagina, setLimite, recargar } = lista;
  const invertido = rangoInvertido(filtros);

  const columnas = [
    {
      clave: 'codigo',
      titulo: 'Código',
      render: (r) => <Link to={`/reservas/${r.id}`} className="res-codigo">{r.codigo}</Link>,
    },
    {
      clave: 'cliente',
      titulo: 'Cliente',
      render: (r) => (
        <span className="vg-celda-doble">
          <span className="vg-celda-doble__principal">{nombreCompleto(r.cliente)}</span>
          <span className="vg-celda-doble__secundaria">{r.cliente.documento}</span>
        </span>
      ),
    },
    {
      clave: 'paquete',
      titulo: 'Paquete y salida',
      render: (r) => (
        <span className="vg-celda-doble">
          <span className="vg-celda-doble__principal">{r.salida.paquete.nombre}</span>
          <span className="vg-celda-doble__secundaria">Sale el {formatearFecha(r.salida.fechaSalida)}</span>
        </span>
      ),
    },
    { clave: 'cantidadPasajeros', titulo: 'Pasajeros', alinear: 'der' },
    { clave: 'total', titulo: 'Total', alinear: 'der', render: (r) => formatearSoles(r.total) },
    { clave: 'saldo', titulo: 'Saldo', alinear: 'der', render: (r) => formatearSoles(r.saldo) },
    { clave: 'estado', titulo: 'Estado', render: (r) => <StatusBadge dominio="reserva" valor={r.estado} /> },
    ...(verTodas ? [{ clave: 'creadaPor', titulo: 'Creada por', render: (r) => r.creadaPor?.nombre ?? '—' }] : []),
    { clave: 'createdAt', titulo: 'Creada', render: (r) => <span className="res-sin-corte">{soloFecha(r.createdAt)}</span> },
  ];

  const parametrosNueva = new URLSearchParams();
  if (filtros.clienteId) parametrosNueva.set('clienteId', filtros.clienteId);
  if (filtros.salidaId) parametrosNueva.set('salidaId', filtros.salidaId);
  const consultaNueva = parametrosNueva.toString();
  const hrefNueva = `/reservas/nueva${consultaNueva ? `?${consultaNueva}` : ''}`;

  const botonNueva = <ButtonLink to={hrefNueva} icono="mas" escritura>Nueva reserva</ButtonLink>;

  return (
    <>
      <PageHeader
        titulo={titulo}
        descripcion={verTodas ? 'Reservas de todos los agentes de tu agencia.' : 'Las reservas que registraste tú.'}
        acciones={botonNueva}
      />

      <FiltrosBar hayFiltros={hayFiltros} alLimpiar={limpiarFiltros}>
        <SearchInput
          etiqueta="Código"
          placeholder="RES-2026-0001"
          valor={filtros.q}
          alCambiar={(v) => setFiltro('q', v.trim().slice(0, 20))}
        />
        <Select
          etiqueta="Estado"
          nombre="estado"
          valor={filtros.estado}
          alCambiar={setFiltro}
          opciones={ESTADOS_RESERVA}
          vacio="Todos"
        />
        <Input
          etiqueta="Creada desde"
          nombre="desde"
          type="date"
          valor={filtros.desde}
          alCambiar={setFiltro}
          error={invertido ? 'La fecha inicial no puede ser posterior a la final' : undefined}
          ayuda="Fecha en que se registró la reserva"
        />
        <Input etiqueta="Creada hasta" nombre="hasta" type="date" valor={filtros.hasta} alCambiar={setFiltro} />
        {loading && !primeraCarga && <Spinner tamano="sm" etiqueta="Actualizando reservas" />}
      </FiltrosBar>

      {(filtros.clienteId || filtros.salidaId) && (
        <ul className="res-chips" aria-label="Filtros activos desde otra pantalla">
          {filtros.clienteId && (
            <li className="res-chip">
              <span>Cliente #{filtros.clienteId}</span>
              <button type="button" aria-label="Quitar filtro de cliente" onClick={() => setFiltro('clienteId', '')}>
                <Icono nombre="cerrar" tamano={12} />
              </button>
            </li>
          )}
          {filtros.salidaId && (
            <li className="res-chip">
              <span>Salida #{filtros.salidaId}</span>
              <button type="button" aria-label="Quitar filtro de salida" onClick={() => setFiltro('salidaId', '')}>
                <Icono nombre="cerrar" tamano={12} />
              </button>
            </li>
          )}
        </ul>
      )}

      <ListaEstado
        cargando={primeraCarga}
        error={error}
        vacio={items.length === 0}
        alReintentar={recargar}
        columnas={columnas.length}
        vacioProps={hayFiltros ? {
          titulo: 'Ningún resultado con estos filtros',
          descripcion: 'Prueba con otro código, estado o rango de fechas.',
          accion: <Button variante="secundario" onClick={limpiarFiltros}>Limpiar filtros</Button>,
        } : {
          titulo: 'Aún no hay reservas',
          descripcion: verTodas
            ? 'Cuando tu equipo registre la primera reserva aparecerá aquí.'
            : 'Registra tu primera reserva para empezar.',
          accion: botonNueva,
        }}
      >
        <DataTable
          titulo={titulo}
          columnas={columnas}
          filas={items}
          claveFila={(r) => r.id}
          alClicFila={(r) => navigate(`/reservas/${r.id}`)}
          cargando={loading && !primeraCarga}
        />
        <Pagination meta={meta} alCambiarPagina={setPagina} alCambiarLimite={setLimite} />
      </ListaEstado>
    </>
  );
}
