// Prepara los parámetros de una query: el backend es estricto y rechaza valores vacíos o nulos.

// Quita undefined, null y cadenas vacías (tras recortar); booleanos y números pasan a string.
export function limpiarParams(obj = {}) {
  const salida = {};
  for (const [clave, valor] of Object.entries(obj)) {
    if (valor === undefined || valor === null) continue;
    if (typeof valor === 'string') {
      const recortado = valor.trim();
      if (recortado !== '') salida[clave] = recortado;
      continue;
    }
    salida[clave] = String(valor);
  }
  return salida;
}
