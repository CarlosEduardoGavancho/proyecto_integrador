import { useNavigate, Link } from 'react-router-dom';
import { Button, ButtonLink } from '../../components/ui/Button.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { FiltrosBar } from '../../components/ui/FiltrosBar.jsx';
import { ListaEstado } from '../../components/ui/ListaEstado.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { SearchInput } from '../../components/ui/SearchInput.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Spinner } from '../../components/ui/Spinner.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { usePaginatedList } from '../../hooks/usePaginatedList.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { listarAgencias } from '../../services/agenciasService.js';
import { formatearFecha } from '../../utils/fechas.js';
import { formatearNumero } from '../../utils/formato.js';
import './agencias.css';

const FILTROS = { q: '', activa: '' };
const OPCIONES_ESTADO = [
  { valor: 'true', texto: 'Activas' },
  { valor: 'false', texto: 'Desactivadas' },
];

export default function AgenciasPage() {
  useTituloPagina('Agencias');
  const navigate = useNavigate();
  const lista = usePaginatedList(listarAgencias, { filtrosPorDefecto: FILTROS });

  const columnas = [
    {
      clave: 'nombre',
      titulo: 'Agencia',
      render: (a) => (
        <span className="vg-celda-doble">
          <Link to={`/plataforma/agencias/${a.id}`} className="vg-celda-doble__principal">{a.nombre}</Link>
          <span className="vg-celda-doble__secundaria">{a.email}</span>
        </span>
      ),
    },
    { clave: 'ruc', titulo: 'RUC', render: (a) => <span className="vg-cifras">{a.ruc}</span> },
    { clave: 'plan', titulo: 'Plan actual', render: (a) => a.suscripcionActual?.plan.nombre ?? '—' },
    {
      clave: 'suscripcion',
      titulo: 'Suscripción',
      render: (a) => (a.suscripcionActual ? (
        <span className="vg-celda-doble">
          <StatusBadge dominio="suscripcion" valor={a.suscripcionActual} />
          <span className="vg-celda-doble__secundaria age-fecha-fin">Hasta {formatearFecha(a.suscripcionActual.fechaFin)}</span>
        </span>
      ) : <span className="age-sin-dato">Sin suscripción</span>),
    },
    { clave: 'usuariosActivos', titulo: 'Usuarios activos', alinear: 'der', render: (a) => formatearNumero(a.usuariosActivos) },
    { clave: 'activa', titulo: 'Estado', render: (a) => <StatusBadge dominio="agencia" valor={a.activa} /> },
  ];

  const nueva = <ButtonLink to="/plataforma/agencias/nueva" icono="mas">Nueva agencia</ButtonLink>;

  return (
    <>
      <PageHeader
        titulo="Agencias"
        descripcion="Las agencias clientes de ViajaGest. Las agencias no se eliminan: se desactivan."
        acciones={(
          <>
            {lista.loading && !lista.primeraCarga && <Spinner tamano="sm" etiqueta="Actualizando agencias" />}
            {nueva}
          </>
        )}
      />
      <FiltrosBar hayFiltros={lista.hayFiltros} alLimpiar={lista.limpiarFiltros}>
        <SearchInput
          valor={lista.filtros.q}
          alCambiar={(v) => lista.setFiltro('q', v)}
          etiqueta="Buscar"
          placeholder="Nombre, RUC o correo"
        />
        <Select etiqueta="Estado" nombre="activa" valor={lista.filtros.activa} alCambiar={lista.setFiltro} opciones={OPCIONES_ESTADO} vacio="Todas" />
      </FiltrosBar>

      <ListaEstado
        cargando={lista.primeraCarga}
        error={lista.error && lista.items.length === 0 ? lista.error : null}
        vacio={!lista.loading && lista.items.length === 0}
        alReintentar={lista.recargar}
        skeleton={5}
        columnas={6}
        vacioProps={
          lista.hayFiltros
            ? {
              titulo: 'Ningún resultado con estos filtros',
              descripcion: 'Prueba con otra búsqueda o quita algún filtro.',
              accion: <Button variante="secundario" onClick={lista.limpiarFiltros}>Limpiar filtros</Button>,
            }
            : {
              titulo: 'Aún no hay agencias',
              descripcion: 'Crea la primera agencia con su administrador y su plan.',
              accion: nueva,
            }
        }
      >
        <DataTable
          titulo="Agencias de la plataforma"
          columnas={columnas}
          filas={lista.items}
          claveFila={(a) => a.id}
          alClicFila={(a) => navigate(`/plataforma/agencias/${a.id}`)}
          cargando={lista.loading && !lista.primeraCarga}
        />
        <Pagination meta={lista.meta} alCambiarPagina={lista.setPagina} alCambiarLimite={lista.setLimite} />
      </ListaEstado>
    </>
  );
}
