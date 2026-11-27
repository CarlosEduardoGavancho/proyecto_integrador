// Fixtures de pruebas: dos agencias (A y B) con el mismo documento de cliente en ambas,
// para comprobar el aislamiento entre tenants (RN-01). Usa el cliente base: solo tests.
const bcrypt = require('bcryptjs');
const { prisma } = require('../../src/config/prisma');
const { hoyISO, aFechaDB } = require('../../src/utils/fechas');

const DOCUMENTO_COMUN = '12345678';

// Suma días a una fecha 'YYYY-MM-DD' en UTC (sin zona horaria de negocio).
const sumarDias = (iso, dias) => {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};

// Contraseña común de todos los usuarios de prueba (cumple la política de passwordSchema).
const PASSWORD_PRUEBA = 'Prueba1234!';
const hashPrueba = bcrypt.hashSync(PASSWORD_PRUEBA, 4);

const asegurarPlan = () =>
  prisma.plan.upsert({
    where: { nombre: 'Profesional' },
    update: {},
    create: { nombre: 'Profesional', precioMensual: '99.00', maxUsuarios: 10, maxReservasMes: 300, maxPaquetes: 50 },
  });

// Plan Básico (el de PLAN_REGISTRO) para el registro público; límites bajos para probar RN-05.
const asegurarPlanBasico = () =>
  prisma.plan.upsert({
    where: { nombre: 'Básico' },
    update: {},
    create: { nombre: 'Básico', precioMensual: '49.00', maxUsuarios: 3, maxReservasMes: 50, maxPaquetes: 10 },
  });

async function crearAgencia({ sufijo, nombre, ruc, plan }) {
  const hoy = hoyISO();
  const agencia = await prisma.agencia.create({
    data: { nombre, ruc, email: `contacto.${sufijo}@test.local` },
  });
  await prisma.suscripcion.create({
    data: {
      agenciaId: agencia.id,
      planId: plan.id,
      estado: 'ACTIVA',
      fechaInicio: aFechaDB(hoy),
      fechaFin: aFechaDB(sumarDias(hoy, 30)),
    },
  });

  const crearUsuario = (rol, nombreUsuario) =>
    prisma.usuario.create({
      data: {
        agenciaId: agencia.id,
        nombre: nombreUsuario,
        email: `${nombreUsuario.toLowerCase()}.${sufijo}@test.local`,
        passwordHash: hashPrueba,
        rol,
      },
    });

  const admin = await crearUsuario('ADMIN_AGENCIA', 'Admin');
  const cliente = await prisma.cliente.create({
    data: {
      agenciaId: agencia.id,
      documento: DOCUMENTO_COMUN,
      nombres: 'Ana',
      apellidos: 'Quispe',
    },
  });
  const paquete = await prisma.paquete.create({
    data: {
      agenciaId: agencia.id,
      nombre: 'Cusco Clásico',
      destino: 'Cusco',
      tipo: 'NACIONAL',
      duracionDias: 4,
      precioPersona: '500.00',
    },
  });
  const salida = await prisma.salida.create({
    data: {
      agenciaId: agencia.id,
      paqueteId: paquete.id,
      fechaSalida: aFechaDB(sumarDias(hoy, 60)),
      fechaRegreso: aFechaDB(sumarDias(hoy, 67)),
      cupoTotal: 5,
    },
  });
  return { agencia, admin, cliente, paquete, salida, crearUsuario };
}

// Crea el escenario completo. Llamar después de limpiarBD(). Devuelve { superAdmin, agA, agB }.
// El SUPER_ADMIN y el plan Básico se crean al final para no alterar los ids de lo que ya usaban las pruebas.
async function crearEscenario() {
  const plan = await asegurarPlan();

  const a = await crearAgencia({ sufijo: 'a', nombre: 'Agencia A', ruc: '20111111111', plan });
  const agente = await a.crearUsuario('AGENTE', 'Agente');
  const agente2 = await a.crearUsuario('AGENTE', 'Agente2');

  const b = await crearAgencia({ sufijo: 'b', nombre: 'Agencia B', ruc: '20222222222', plan });

  const { agencia: agenciaA, admin: adminA, cliente: clienteA, paquete: paqueteA, salida: salidaA } = a;
  const { agencia: agenciaB, admin: adminB, cliente: clienteB, paquete: paqueteB, salida: salidaB } = b;
  await asegurarPlanBasico();
  const superAdmin = await prisma.usuario.create({
    data: {
      agenciaId: null,
      nombre: 'Super',
      email: 'super.admin@test.local',
      passwordHash: hashPrueba,
      rol: 'SUPER_ADMIN',
    },
  });
  return {
    superAdmin,
    agA: { agencia: agenciaA, admin: adminA, agente, agente2, cliente: clienteA, paquete: paqueteA, salida: salidaA },
    agB: { agencia: agenciaB, admin: adminB, cliente: clienteB, paquete: paqueteB, salida: salidaB },
  };
}

module.exports = { crearEscenario, DOCUMENTO_COMUN, PASSWORD_PRUEBA };
