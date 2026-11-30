import { ButtonLink, DataTable, EmptyState, ListaEstado, PageHeader, ProgressBar, StatCard } from '../../components/ui/index.js';
import { useFetch } from '../../hooks/useFetch.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { obtenerPanelPlataforma } from '../../services/plataformaService.js';
import { formatearNumero, formatearSoles } from '../../utils/formato.js';
import './plataforma.css';

// Las barras de agencias vigentes son proporcionales al plan con más agencias: no pasan a aviso ni a peligro.
const SIN_UMBRALES = { aviso: Infinity, peligro: Infinity };

function Cifras({ datos }) {
  const { agencias, suscripciones, usuariosActivos, ingresoMensualEstimado } = datos;
  return (
    <section className="pan-stats" aria-label="Cifras de la plataforma">
      <StatCard
        etiqueta="Agencias"
        valor={formatearNumero(agencias.total)}
        detalle={[`${formatearNumero(agencias.activas)} activas`, `${formatearNumero(agencias.inactivas)} desactivadas`]}
        a="/plataforma/agencias"
      />
      <StatCard
        etiqueta="Suscripciones vigentes"
        valor={formatearNumero(suscripciones.vigentes)}
        tono="exito"
      />
      <StatCard
        etiqueta="Vencidas por fecha"
        valor={formatearNumero(suscripciones.activasVencidasPorFecha)}
        detalle="Activas con la fecha fuera de vigencia"
        tono="aviso"
      />
      <StatCard
        etiqueta="Suspendidas"
        valor={formatearNumero(suscripciones.suspendidas)}
        tono="aviso"
      />
      <StatCard
        etiqueta="Vencidas"
        valor={formatearNumero(suscripciones.vencidas)}
      />
      <StatCard
        etiqueta="Usuarios activos"
        valor={formatearNumero(usuariosActivos)}
        detalle="Sin contar al administrador de la plataforma"
        tono="info"
      />
      <StatCard
        etiqueta="Ingreso mensual estimado"
        valor={formatearSoles(ingresoMensualEstimado)}
        detalle="Suma de los precios de las suscripciones vigentes"
      />
    </section>
  );
}

function TablaPlanes({ planes }) {
  const maxAgencias = Math.max(0, ...planes.map((p) => p.agenciasVigentes));
  const columnas = [
    { clave: 'nombre', titulo: 'Plan' },
    { clave: 'precioMensual', titulo: 'Precio mensual', alinear: 'der', render: (p) => formatearSoles(p.precioMensual) },
    {
      clave: 'agenciasVigentes',
      titulo: 'Agencias vigentes',
      render: (p) => (
        <div className="pan-barra">
          <ProgressBar
            valor={p.agenciasVigentes}
            maximo={maxAgencias}
            etiqueta={`Agencias vigentes con el plan ${p.nombre}`}
            mostrarTexto
            textoValor={formatearNumero(p.agenciasVigentes)}
            umbrales={SIN_UMBRALES}
          />
        </div>
      ),
    },
  ];
  return (
    <DataTable
      titulo="Agencias con suscripción vigente por plan"
      columnas={columnas}
      filas={planes}
      claveFila={(p) => p.id}
    />
  );
}

function Contenido({ datos }) {
  return (
    <>
      <Cifras datos={datos} />
      <section className="pan-seccion" aria-labelledby="pan-planes-titulo">
        <div className="pan-seccion__cabecera">
          <h2 id="pan-planes-titulo" className="pan-seccion__titulo">Planes</h2>
          <ButtonLink to="/plataforma/planes" variante="fantasma" tamano="sm">Gestionar planes</ButtonLink>
        </div>
        {datos.planes.length === 0 ? (
          <EmptyState
            titulo="Aún no hay planes"
            descripcion="Crea un plan para poder asignarlo a las agencias."
            accion={<ButtonLink to="/plataforma/planes" variante="secundario">Ir a planes</ButtonLink>}
          />
        ) : (
          <TablaPlanes planes={datos.planes} />
        )}
      </section>
    </>
  );
}

export default function PlataformaPanelPage() {
  useTituloPagina('Panel de plataforma');
  const { data, loading, error, recargar } = useFetch((signal) => obtenerPanelPlataforma({ signal }), []);

  return (
    <>
      <PageHeader
        titulo="Panel de plataforma"
        descripcion="Cifras de todas las agencias de ViajaGest."
        acciones={(
          <>
            <ButtonLink to="/plataforma/agencias" variante="secundario">Agencias</ButtonLink>
            <ButtonLink to="/plataforma/planes" variante="secundario">Planes</ButtonLink>
          </>
        )}
      />
      <ListaEstado
        cargando={loading && !data}
        error={error}
        alReintentar={recargar}
        variante="tarjetas"
        skeleton={6}
      >
        {data && <Contenido datos={data} />}
      </ListaEstado>
    </>
  );
}
