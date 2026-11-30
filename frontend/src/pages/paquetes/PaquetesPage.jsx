import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Button, ConfirmDialog, DataTable, FiltrosBar, Input, ListaEstado, PageHeader, Pagination, SearchInput, Select, StatusBadge,
} from '../../components/ui/index.js';
import { PaqueteFormModal } from './PaqueteFormModal.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useDebounce } from '../../hooks/useDebounce.js';
import { useMutacion } from '../../hooks/useMutacion.js';
import { usePaginatedList } from '../../hooks/usePaginatedList.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { puede } from '../../routes/permisos.js';
import { actualizarPaquete, eliminarPaquete, listarPaquetes } from '../../services/paquetesService.js';
import { aCentimos, compararMontos } from '../../utils/dinero.js';
import { TIPOS_PAQUETE, etiqueta } from '../../utils/estados.js';
import { formatearSoles } from '../../utils/formato.js';
import './paquetes.css';

const FILTROS = { q: '', destino: '', tipo: '', activo: '', precioMin: '', precioMax: '' };
const OPCIONES_ACTIVO = [
  { valor: 'true', texto: 'Activos' },
  { valor: 'false', texto: 'Inactivos' },
];
const FORMATO_PRECIO = /^\d+(\.\d{1,2})?$/;
const TOPE_CENTIMOS = 9999999999;

// Valida los filtros de precio antes de pedir: formato, tope y mínimo ≤ máximo.
function validarPrecios(min, max) {
  const errores = {};
  const revisar = (valor, campo) => {
    if (valor === '') return;
    if (!FORMATO_PRECIO.test(valor)) errores[campo] = 'Usa solo números, con hasta 2 decimales';
    else if (aCentimos(valor) > TOPE_CENTIMOS) errores[campo] = 'Máximo 99,999,999.99';
  };
  revisar(min, 'precioMin');
  revisar(max, 'precioMax');
  if (!errores.precioMin && !errores.precioMax && min !== '' && max !== '' && compararMontos(min, max) > 0) {
    errores.precioMax = 'El máximo no puede ser menor que el mínimo';
  }
  return errores;
}

const textoDuracion = (dias) => `${dias} ${dias === 1 ? 'día' : 'días'}`;

export default function PaquetesPage() {
  useTituloPagina('Paquetes');
  const navigate = useNavigate();
  const { rol } = useAuth();
  const toast = useToast();
  const esAdmin = puede(rol, 'paquetes.escribir');

  const lista = usePaginatedList(listarPaquetes, { filtrosPorDefecto: FILTROS });
  const { items, meta, loading, primeraCarga, error, filtros, setFiltro, setFiltros, limpiarFiltros, hayFiltros, setPagina, setLimite, recargar } = lista;

  // Precio: el texto escrito vive aquí; solo se lleva a la URL (y se pide) cuando es válido.
  const [precios, setPrecios] = useState({ min: filtros.precioMin, max: filtros.precioMax });
  const comprometidos = useRef({ min: filtros.precioMin, max: filtros.precioMax });
  const erroresPrecio = useMemo(() => validarPrecios(precios.min.trim(), precios.max.trim()), [precios]);
  const preciosRetrasados = useDebounce(precios, 400);

  useEffect(() => {
    const min = preciosRetrasados.min.trim();
    const max = preciosRetrasados.max.trim();
    const errores = validarPrecios(min, max);
    if (errores.precioMin || errores.precioMax) return;
    if (min === filtros.precioMin && max === filtros.precioMax) return;
    comprometidos.current = { min, max };
    setFiltros({ precioMin: min, precioMax: max });
    // Solo reacciona al texto de precio ya retrasado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preciosRetrasados]);

  useEffect(() => {
    // Cambio externo de la URL (p. ej. «Limpiar filtros» o «atrás»): el campo lo refleja.
    if (comprometidos.current.min === filtros.precioMin && comprometidos.current.max === filtros.precioMax) return;
    comprometidos.current = { min: filtros.precioMin, max: filtros.precioMax };
    setPrecios({ min: filtros.precioMin, max: filtros.precioMax });
  }, [filtros.precioMin, filtros.precioMax]);

  const [formAbierto, setFormAbierto] = useState(false);
  const [enEdicion, setEnEdicion] = useState(null);
  const [cambiandoId, setCambiandoId] = useState(null);
  const [porEliminar, setPorEliminar] = useState(null);
  const eliminacion = useMutacion(eliminarPaquete);
  const desactivacion = useMutacion((id) => actualizarPaquete(id, { activo: false }));

  const abrirNuevo = () => {
    setEnEdicion(null);
    setFormAbierto(true);
  };
  const abrirEdicion = (paquete) => {
    setEnEdicion(paquete);
    setFormAbierto(true);
  };

  async function alternarActivo(paquete) {
    setCambiandoId(paquete.id);
    try {
      await actualizarPaquete(paquete.id, { activo: !paquete.activo });
      toast.exito(paquete.activo ? 'Paquete desactivado' : 'Paquete activado');
      recargar();
    } catch (err) {
      // Reactivar puede topar con LIMITE_PLAN: el mensaje ya trae el límite y los usados.
      toast.error(err.message ?? 'No se pudo cambiar el estado del paquete');
    } finally {
      setCambiandoId(null);
    }
  }

  const abrirEliminar = (paquete) => {
    eliminacion.limpiarError();
    desactivacion.limpiarError();
    setPorEliminar(paquete);
  };
  const cerrarEliminar = () => {
    if (eliminacion.enviando || desactivacion.enviando) return;
    setPorEliminar(null);
  };

  async function confirmarEliminar() {
    try {
      await eliminacion.ejecutar(porEliminar.id);
      toast.exito('Paquete eliminado');
      setPorEliminar(null);
      recargar();
    } catch {
      // El error queda en eliminacion.error y se muestra dentro del diálogo.
    }
  }

  async function desactivarEnLugar() {
    try {
      await desactivacion.ejecutar(porEliminar.id);
      toast.exito('Paquete desactivado');
      setPorEliminar(null);
      recargar();
    } catch {
      // El error queda en desactivacion.error.
    }
  }

  const errorDialogo = eliminacion.error ?? desactivacion.error;
  const ofrecerDesactivar = eliminacion.error?.code === 'TIENE_RESERVAS' && porEliminar?.activo;

  const columnas = [
    {
      clave: 'nombre',
      titulo: 'Nombre',
      render: (p) => <Link to={`/paquetes/${p.id}`}>{p.nombre}</Link>,
    },
    { clave: 'destino', titulo: 'Destino' },
    { clave: 'tipo', titulo: 'Tipo', render: (p) => etiqueta('tipoPaquete', p.tipo) },
    { clave: 'duracionDias', titulo: 'Duración', render: (p) => textoDuracion(p.duracionDias) },
    { clave: 'precioPersona', titulo: 'Precio por persona', alinear: 'der', render: (p) => formatearSoles(p.precioPersona) },
    { clave: 'activo', titulo: 'Estado', render: (p) => <StatusBadge dominio="activo" valor={p.activo} /> },
  ];
  if (esAdmin) {
    columnas.push({
      clave: 'acciones',
      titulo: 'Acciones',
      render: (p) => (
        <div className="paq-acciones">
          <Button variante="fantasma" tamano="sm" escritura onClick={() => abrirEdicion(p)} aria-label={`Editar ${p.nombre}`}>
            Editar
          </Button>
          <Button
            variante="fantasma"
            tamano="sm"
            escritura
            cargando={cambiandoId === p.id}
            onClick={() => alternarActivo(p)}
            aria-label={`${p.activo ? 'Desactivar' : 'Activar'} ${p.nombre}`}
          >
            {p.activo ? 'Desactivar' : 'Activar'}
          </Button>
          <Button
            variante="fantasma"
            tamano="sm"
            escritura
            className="paq-accion--peligro"
            onClick={() => abrirEliminar(p)}
            aria-label={`Eliminar ${p.nombre}`}
          >
            Eliminar
          </Button>
        </div>
      ),
    });
  }

  const vacioProps = hayFiltros
    ? {
      titulo: 'Ningún resultado con estos filtros',
      descripcion: 'Prueba con otro destino o rango de precio, o quita los filtros.',
      accion: <Button variante="secundario" onClick={limpiarFiltros}>Limpiar filtros</Button>,
    }
    : {
      titulo: 'Aún no hay paquetes',
      descripcion: esAdmin
        ? 'Crea el primero para poder programar salidas y recibir reservas.'
        : 'El administrador de tu agencia aún no ha creado paquetes.',
      accion: esAdmin ? <Button escritura icono="mas" onClick={abrirNuevo}>Nuevo paquete</Button> : undefined,
    };

  return (
    <>
      <PageHeader
        titulo="Paquetes"
        descripcion="Catálogo de viajes que ofrece tu agencia."
        acciones={esAdmin ? <Button escritura icono="mas" onClick={abrirNuevo}>Nuevo paquete</Button> : undefined}
      />

      <FiltrosBar hayFiltros={hayFiltros} alLimpiar={limpiarFiltros}>
        <SearchInput
          className="paq-filtro-busqueda"
          etiqueta="Buscar paquete"
          placeholder="Nombre o descripción"
          valor={filtros.q}
          alCambiar={(v) => setFiltro('q', v)}
        />
        <SearchInput
          className="paq-filtro-busqueda"
          etiqueta="Destino"
          placeholder="Cusco, Máncora…"
          valor={filtros.destino}
          alCambiar={(v) => setFiltro('destino', v)}
        />
        <Select
          className="paq-filtro-corto"
          etiqueta="Tipo"
          nombre="tipo"
          valor={filtros.tipo}
          alCambiar={setFiltro}
          opciones={TIPOS_PAQUETE}
          vacio="Todos"
        />
        <Select
          className="paq-filtro-corto"
          etiqueta="Estado"
          nombre="activo"
          valor={filtros.activo}
          alCambiar={setFiltro}
          opciones={OPCIONES_ACTIVO}
          vacio="Todos"
        />
        <div className="paq-filtros-precio">
          <Input
            className="paq-filtro-precio"
            etiqueta="Precio mínimo (S/)"
            nombre="precioMin"
            valor={precios.min}
            alCambiar={(_n, v) => setPrecios((p) => ({ ...p, min: v }))}
            error={erroresPrecio.precioMin}
            inputMode="decimal"
            autoComplete="off"
          />
          <Input
            className="paq-filtro-precio"
            etiqueta="Precio máximo (S/)"
            nombre="precioMax"
            valor={precios.max}
            alCambiar={(_n, v) => setPrecios((p) => ({ ...p, max: v }))}
            error={erroresPrecio.precioMax}
            inputMode="decimal"
            autoComplete="off"
          />
        </div>
      </FiltrosBar>

      <ListaEstado
        cargando={primeraCarga}
        error={error}
        vacio={!loading && items.length === 0}
        alReintentar={recargar}
        columnas={esAdmin ? 7 : 6}
        vacioProps={vacioProps}
      >
        <DataTable
          titulo="Paquetes"
          columnas={columnas}
          filas={items}
          claveFila={(p) => p.id}
          alClicFila={(p) => navigate(`/paquetes/${p.id}`)}
          cargando={loading && !primeraCarga}
        />
        <Pagination meta={meta} alCambiarPagina={setPagina} alCambiarLimite={setLimite} />
      </ListaEstado>

      <PaqueteFormModal
        abierto={formAbierto}
        paquete={enEdicion}
        alCerrar={() => setFormAbierto(false)}
        alGuardar={() => {
          setFormAbierto(false);
          recargar();
        }}
      />

      <ConfirmDialog
        abierto={Boolean(porEliminar)}
        titulo="Eliminar paquete"
        mensaje={porEliminar ? (
          <>
            <p>Se eliminará el paquete «{porEliminar.nombre}».</p>
            <p>También se eliminarán sus salidas que no tengan reservas. Esta acción no se puede deshacer.</p>
          </>
        ) : ''}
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
