// select de Prisma para exponer usuarios: nunca incluye passwordHash ni tokenVersion (RNF-02).
// Todo servicio que devuelva un usuario debe usar este select (o mapear exactamente estos campos).
const USUARIO_PUBLICO = Object.freeze({
  id: true,
  agenciaId: true,
  nombre: true,
  email: true,
  rol: true,
  activo: true,
  createdAt: true,
  updatedAt: true,
});

module.exports = { USUARIO_PUBLICO };
