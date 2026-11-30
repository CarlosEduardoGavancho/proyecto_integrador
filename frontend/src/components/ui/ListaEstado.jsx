import { Skeleton } from './Skeleton.jsx';
import { ErrorState } from './ErrorState.jsx';
import { EmptyState } from './EmptyState.jsx';

// Orquesta los cuatro estados de una lista: cargando (skeleton de `skeleton` filas), error, vacío y contenido.
// `cargando` debe ser la PRIMERA carga (las recargas conservan los datos; use `primeraCarga` de usePaginatedList).
export function ListaEstado({ cargando, error, vacio, alReintentar, skeleton = 5, variante = 'tabla', columnas = 4, vacioProps, children }) {
  if (cargando) return <Skeleton filas={skeleton} columnas={columnas} variante={variante} />;
  if (error) return <ErrorState error={error} alReintentar={alReintentar} />;
  if (vacio) return <EmptyState {...vacioProps} />;
  return children;
}
