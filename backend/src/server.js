// Punto de entrada: levanta el servidor HTTP y cierra Prisma al terminar.
const env = require('./config/env');
const app = require('./app');
const { prisma } = require('./config/prisma');

const servidor = app.listen(env.PORT, () => {
  console.log(`ViajaGest API escuchando en http://localhost:${env.PORT}`);
});

const cerrar = () => servidor.close(async () => { await prisma.$disconnect(); process.exit(0); });
process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
