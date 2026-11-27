// Roles del sistema (RN-01, RF-03). Valores idénticos al enum Rol de Prisma.
const ROLES = Object.freeze({
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN_AGENCIA: 'ADMIN_AGENCIA',
  AGENTE: 'AGENTE',
});

const LISTA_ROLES = Object.freeze(Object.values(ROLES));

module.exports = { ROLES, LISTA_ROLES };
