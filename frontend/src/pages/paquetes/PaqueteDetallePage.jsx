import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Button, ButtonLink, ConfirmDialog, EmptyState, ErrorState, ListaEstado, PageHeader, Pagination, Select, Skeleton, StatusBadge,
} from '../../components/ui/index.js';
import { PaqueteFormModal } from './PaqueteFormModal.jsx';
import { SalidaFormModal } from '../salidas/SalidaFormModal.jsx';
import { SalidasTabla } from '../salidas/SalidasTabla.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useMutacion } from '../../hooks/useMutacion.js';
import { usePaginatedList } from '../../hooks/usePaginatedList.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { puede } from '../../routes/permisos.js';
import { actualizarPaquete, eliminarPaquete, obtenerPaquete } from '../../services/paquetesService.js';
import { listarSalidasDePaquete } from '../../services/salidasService.js';
import { ESTADOS_SALIDA, etiqueta } from '../../utils/estados.js';
import { formatearFechaHora } from '../../utils/fechas.js';
import { formatearSoles } from '../../utils/formato.js';
import './paquetes.css';

const FILTROS_SALIDAS = { estado: '' };
const ID_NOTA_SALIDA = 'paq-nota-salida';
const textoDuracion = (dias) => `${dias} ${dias === 1 ? 'día' : 'días'}`;

function Dato({ titulo, children }) {
  return (
    <div className="paq-ficha__dato">
      <dt>{titulo}</dt>
      <dd>{children}</dd>
    </div>
  );
}

// Sección «Salidas» del paquete. Va con `key` = id del paquete para reiniciar la lista al navegar de uno a otro.
function SalidasDelPaquete({ paquete }) {
  const { rol } = useAuth();
  const esAdmin = puede(rol, 'salidas.escribir');
  const [formAbierto, setFormAbierto] = useState(false);

  const lista = usePaginatedList(
    (params, opciones) => listarSalidasDePaquete(paquete.id, params, opciones),
    { filtrosPorDefecto: FILTROS_SALIDAS },
  );
  const { items, meta, loading, primeraCarga, error, filtros, setFiltro, limpiarFiltros, hayFiltros, setPagina, setLimite, recargar } = lista;

  const vacioProps = hayFiltros
    ? {
      titulo: 'Ninguna salida con este filtro',
      descripcion: 'Prueba con otro estado o quita el filtro.',
      accion: <Button variante="secundario" onClick={limpiarFiltros}>Limpiar filtros</Button>,
    }
    : {
      titulo: 'Este paquete aún no tiene salidas',
      descripcion: esAdmin
        ? (paquete.activo ? 'Programa la primera para abrir cupos y recibir reservas.' : 'Activa el paquete para poder programarle salidas.')
        : 'El administrador de tu agencia aún no ha programado salidas para este paquete.',
      accion: esAdmin && paquete.activo
        ? <Button escritura icono="mas" onClick={() => setFormAbierto(true)}>Nueva salida</Button>
        : undefined,
    };

  return (
    <section className="paq-panel" aria-labelledby="paq-salidas-titulo">
      <div className="paq-panel__cabecera">
        <h2 id="paq-salidas-titulo">Salidas</h2>
        <div className="paq-panel__acciones">
          <Select
            className="paq-filtro-estado-salidas"
            etiqueta="Estado"
            nombre="estado"
            valor={filtros.estado}
            alCambiar={setFiltro}
            opciones={ESTADOS_SALIDA}
            vacio="Todas"
          />
          {esAdmin && (
            paquete.activo
              ? <Button escritura icono="mas" onClick={() => setFormAbierto(true)}>Nueva salida</Button>
              : <Button disabled aria-describedby={ID_NOTA_SALIDA} title="El paquete está inactivo">Nueva salida</Button>
          )}
        </div>
      </div>

      <ListaEstado
        cargando={primeraCarga}
        error={error}
        vacio={!loading && items.length === 0}
        alReintentar={recargar}
        columnas={5}
        vacioProps={vacioProps}
      >
        <SalidasTabla
          salidas={items}
          mostrarPaquete={false}
          titulo={`Salidas de ${paquete.nombre}`}
          cargando={loading && !primeraCarga}
          alCambio={recargar}
        />
        <Pagination meta={meta} alCambiarPagina={setPagina} alCambiarLimite={setLimite} />
      </ListaEstado>

      <SalidaFormModal
        abierto={formAbierto}
        paqueteFijo={paquete}
        alCerrar={() => setFormAbierto(false)}
        alGuardar={() => {
          setFormAbierto(false);
          recargar();
        }}
      />
    </section>
  );
}

export default function PaqueteDetallePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { rol } = useAuth();
  const toast = useToast();
  const esAdmin = puede(rol, 'paquetes.escribir');
  const { data, loading, error, recargar, setData } = useFetch((signal) => obtenerPaquete(id, { signal }), [id]);
  const paquete = data && String(data.id) === String(id) ? data : null;
  useTituloPagina(paquete ? paquete.nombre : 'Paquete');

  const [editando, setEditando] = useState(false);
  const [cambiando, setCambiando] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const eliminacion = useMutacion(eliminarPaquete);
  const desactivacion = useMutacion((paqueteId) => actualizarPaquete(paqueteId, { activo: false }));

  async function alternarActivo() {
    setCambiando(true);
    try {
      const actualizado = await actualizarPaquete(paquete.id, { activo: !paquete.activo });
      setData(actualizado);
      toast.exito(paquete.activo ? 'Paquete desactivado' : 'Paquete activado');
    } catch (err) {
      // Reactivar puede topar con LIMITE_PLAN: el mensaje ya trae el límite y los usados.
      toast.error(err.message ?? 'No se pudo cambiar el estado del paquete');
    } finally {
      setCambiando(false);
    }
  }

  const abrirEliminar = () => {
    eliminacion.limpiarError();
    desactivacion.limpiarError();
    setEliminando(true);
  };
  const cerrarEliminar = () => {
    if (eliminacion.enviando || desactivacion.enviando) return;
    setEliminando(false);
  };

  async function confirmarEliminar() {
    try {
      await eliminacion.ejecutar(paquete.id);
      toast.exito('Paquete eliminado');
      navigate('/paquetes', { replace: true });
    } catch {
      // El error queda en eliminacion.error y se muestra dentro del diálogo.
    }
  }

  async function desactivarEnLugar() {
    try {
      const actualizado = await desactivacion.ejecutar(paquete.id);
      setData(actualizado);
      toast.exito('Paquete desactivado');
      setEliminando(false);
    } catch {
      // El error queda en desactivacion.error.
    }
  }

  const migasBase = [{ texto: 'Paquetes', a: '/paquetes' }];

  if (!paquete && error) {
    if (error.status === 404) {
      return (
        <>
          <PageHeader titulo="Paquete no encontrado" migas={[...migasBase, { texto: 'Paquete' }]} />
          <EmptyState
            titulo="No encontramos este paquete"
            descripcion="Puede que se haya eliminado o que el enlace no sea correcto."
            accion={<ButtonLink to="/paquetes" variante="secundario">Volver a Paquetes</ButtonLink>}
          />
        </>
      );
    }
    return (
      <>
        <PageHeader titulo="Paquete" migas={[...migasBase, { texto: 'Paquete' }]} />
        <ErrorState error={error} alReintentar={recargar} />
      </>
    );
  }

  if (!paquete) {
    return (
      <>
        <PageHeader titulo="Paquete" migas={[...migasBase, { texto: 'Cargando' }]} />
        <Skeleton filas={3} columnas={3} variante="tarjetas" />
        {loading && <span className="vg-sr-only" role="status">Cargando paquete</span>}
      </>
    );
  }

  const errorDialogo = eliminacion.error ?? desactivacion.error;
  const ofrecerDesactivar = eliminacion.error?.code === 'TIENE_RESERVAS' && paquete.activo;

  return (
    <>
      <PageHeader
        titulo={paquete.nombre}
        migas={[...migasBase, { texto: paquete.nombre }]}
        acciones={esAdmin ? (
          <>
            <Button variante="secundario" escritura onClick={() => setEditando(true)}>Editar</Button>
            <Button variante="secundario" escritura cargando={cambiando} onClick={alternarActivo}>
              {paquete.activo ? 'Desactivar' : 'Activar'}
            </Button>
            <Button variante="secundario" escritura className="paq-accion--peligro" onClick={abrirEliminar}>Eliminar</Button>
          </>
        ) : undefined}
      />

      <div className="paq-detalle">
        <section className="paq-panel" aria-labelledby="paq-datos-titulo">
          <div className="paq-panel__cabecera">
            <h2 id="paq-datos-titulo">Datos del paquete</h2>
            <StatusBadge dominio="activo" valor={paquete.activo} />
          </div>
          <dl className="paq-ficha">
            <Dato titulo="Destino">{paquete.destino}</Dato>
            <Dato titulo="Tipo">{etiqueta('tipoPaquete', paquete.tipo)}</Dato>
            <Dato titulo="Duración">{textoDuracion(paquete.duracionDias)}</Dato>
            <Dato titulo="Precio por persona"><span className="paq-ficha__precio">{formatearSoles(paquete.precioPersona)}</span></Dato>
            <Dato titulo="Creado">{formatearFechaHora(paquete.createdAt)}</Dato>
          </dl>
          {paquete.descripcion && <p className="paq-descripcion">{paquete.descripcion}</p>}
          {!paquete.activo && (
            <p id={ID_NOTA_SALIDA} className="paq-nota">
              El paquete está inactivo: no se ofrece en nuevas reservas y no admite salidas nuevas. Actívalo para programarlas.
            </p>
          )}
        </section>

        <SalidasDelPaquete key={paquete.id} paquete={paquete} />
      </div>

      <PaqueteFormModal
        abierto={editando}
        paquete={paquete}
        alCerrar={() => setEditando(false)}
        alGuardar={(guardado) => {
          setData(guardado);
          setEditando(false);
        }}
      />

      <ConfirmDialog
        abierto={eliminando}
        titulo="Eliminar paquete"
        mensaje={(
          <>
            <p>Se eliminará el paquete «{paquete.nombre}».</p>
            <p>También se eliminarán sus salidas que no tengan reservas. Esta acción no se puede deshacer.</p>
          </>
        )}
        textoConfirmar="Eliminar paquete"
        variante="peligro"
        cargando={eliminacion.enviando || desactivacion.enviando}
        error={errorDialogo}
        alConfirmar={confirmarEliminar}
        alCerrar={cerrarEliminar}
        accionSecundaria={ofrecerDesactivar ? { texto: 'Desactivar paquete', alHacer: desactivarEnLugar } : undefined}
      />
    </>
  );
}
