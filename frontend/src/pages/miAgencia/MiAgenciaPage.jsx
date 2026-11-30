import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { ErrorState } from '../../components/ui/ErrorState.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { obtenerMiAgencia } from '../../services/miAgenciaService.js';
import { diasHasta, formatearFecha } from '../../utils/fechas.js';
import { formatearSoles } from '../../utils/formato.js';
import { ConsumoPlan } from './ConsumoPlan.jsx';
import './miAgencia.css';

function plural(n) {
  return `${n} ${n === 1 ? 'día' : 'días'}`;
}

function textoDias(fechaFin) {
  const d = diasHasta(fechaFin);
  if (d === null) return null;
  if (d > 0) return `${d === 1 ? 'Queda' : 'Quedan'} ${plural(d)}`;
  if (d === 0) return 'Vence hoy';
  return `Venció hace ${plural(-d)}`;
}

function Dato({ etiqueta, children }) {
  return (
    <div className="mia-dato">
      <dt>{etiqueta}</dt>
      <dd>{children || '—'}</dd>
    </div>
  );
}

export default function MiAgenciaPage() {
  useTituloPagina('Mi agencia');
  const { data, loading, error, recargar } = useFetch((signal) => obtenerMiAgencia({ signal }), []);

  let contenido;
  if (error && !data) {
    contenido = <ErrorState error={error} alReintentar={recargar} />;
  } else if (!data) {
    contenido = loading ? <Skeleton variante="tarjetas" filas={3} /> : null;
  } else {
    const { agencia, suscripcion, consumo } = data;
    const dias = suscripcion && suscripcion.estado !== 'SUSPENDIDA' ? textoDias(suscripcion.fechaFin) : null;
    contenido = (
      <div className="mia-pagina">
        <div className="mia-rejilla">
          <section className="mia-panel" aria-labelledby="mia-datos">
            <div className="mia-panel__cabecera">
              <h2 id="mia-datos">Datos</h2>
              <StatusBadge dominio="agencia" valor={agencia.activa} />
            </div>
            <dl className="mia-datos">
              <Dato etiqueta="Nombre">{agencia.nombre}</Dato>
              <Dato etiqueta="RUC"><span className="vg-cifras">{agencia.ruc}</span></Dato>
              <Dato etiqueta="Correo">{agencia.email}</Dato>
              <Dato etiqueta="Teléfono">{agencia.telefono}</Dato>
            </dl>
            <p className="mia-panel__nota">Para cambiar estos datos contacta al administrador de ViajaGest.</p>
          </section>

          <section className="mia-panel" aria-labelledby="mia-suscripcion">
            <div className="mia-panel__cabecera">
              <h2 id="mia-suscripcion">Suscripción</h2>
              {suscripcion && <StatusBadge dominio="suscripcion" valor={suscripcion} />}
            </div>
            {suscripcion ? (
              <>
                <p className="mia-plan">
                  <span className="mia-plan__nombre">{suscripcion.plan.nombre}</span>
                  <span className="mia-plan__precio">{formatearSoles(suscripcion.plan.precioMensual)} al mes</span>
                </p>
                <dl className="mia-datos">
                  <Dato etiqueta="Inicio">{formatearFecha(suscripcion.fechaInicio)}</Dato>
                  <Dato etiqueta="Fin">{formatearFecha(suscripcion.fechaFin)}</Dato>
                </dl>
                {dias && <p className="mia-panel__destacado">{dias}</p>}
              </>
            ) : (
              <EmptyState
                titulo="Tu agencia no tiene suscripción"
                descripcion="Contacta al administrador de ViajaGest para activar un plan."
              />
            )}
          </section>
        </div>

        <section className="mia-panel" aria-labelledby="mia-consumo">
          <div className="mia-panel__cabecera">
            <h2 id="mia-consumo">Consumo del plan</h2>
          </div>
          <ConsumoPlan consumo={consumo} vigente={Boolean(suscripcion && suscripcion.vigente)} />
        </section>
      </div>
    );
  }

  return (
    <>
      <PageHeader titulo="Mi agencia" descripcion="Tus datos, tu plan y lo que has usado este mes." />
      {contenido}
    </>
  );
}
