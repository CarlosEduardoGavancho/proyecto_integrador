import { useEffect } from 'react';

// Fija document.title como «Titulo · ViajaGest».
export function useTituloPagina(titulo) {
  useEffect(() => {
    document.title = titulo ? `${titulo} · ViajaGest` : 'ViajaGest';
  }, [titulo]);
}
