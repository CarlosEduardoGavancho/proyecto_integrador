// Pruebas unitarias de paginación (skip/take y meta de respuesta). Sin BD.
const { paginar, construirMeta } = require('../../src/utils/paginacion');

describe('paginar', () => {
  it('usa page 1 y limit 10 por defecto', () => {
    expect(paginar()).toEqual({ page: 1, limit: 10, skip: 0, take: 10 });
  });

  it('calcula skip a partir de la página', () => {
    expect(paginar({ page: 3, limit: 20 })).toEqual({ page: 3, limit: 20, skip: 40, take: 20 });
  });
});

describe('construirMeta', () => {
  it('totalPages es 0 cuando no hay resultados', () => {
    expect(construirMeta({ page: 1, limit: 10, total: 0 })).toEqual({ page: 1, limit: 10, total: 0, totalPages: 0 });
  });

  it('redondea hacia arriba las páginas parciales (21 de 10 -> 3)', () => {
    expect(construirMeta({ page: 1, limit: 10, total: 21 }).totalPages).toBe(3);
  });

  it('un total múltiplo del límite no genera página extra (20 de 10 -> 2)', () => {
    expect(construirMeta({ page: 2, limit: 10, total: 20 }).totalPages).toBe(2);
  });
});
