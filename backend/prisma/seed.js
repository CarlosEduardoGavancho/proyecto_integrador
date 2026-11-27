// Seed de desarrollo (Fase 3): deja la BD con 3 agencias (Andes Travel, Costa Tours y Selva Expediciones), sus
// usuarios y datos coherentes. Idempotente: borra todo y reinicia los AUTO_INCREMENT, así que los ids son siempre
// los mismos. Usa solo el cliente base (sin forTenant) y aborta en production.
// Las contraseñas se hashean con bcryptjs a partir de SEED_PASSWORD (validada con passwordSchema); nunca se
// imprimen la contraseña, los hashes ni JWT_SECRET.
// Termina con una autocomprobación de reglas: RN-10 (cupos), RN-11 (total = precio x pasajeros), RN-13 (adelanto),
// RN-15 (saldo 0), códigos RES consecutivos, una suscripción ACTIVA por agencia y RN-04 (Selva vencida por fecha).
const env = require('../src/config/env');

if (env.NODE_ENV === 'production') {
  console.error('El seed está deshabilitado en production (borra todos los datos). Abortando.');
  process.exit(1);
}
if (!env.SEED_PASSWORD) {
  console.error('Falta SEED_PASSWORD en el entorno (.env). Abortando.');
  process.exit(1);
}

const bcrypt = require('bcryptjs');
const { prisma } = require('../src/config/prisma');
const { passwordSchema } = require('../src/modules/auth/passwords');
const { dec, sumar, montoAdelanto } = require('../src/utils/dinero');
const { hoyISO, aFechaDB, anioActual } = require('../src/utils/fechas');
const { ESTADOS_QUE_OCUPAN } = require('../src/modules/catalogo/cupos');

// Mensaje genérico: nunca incluye el valor de SEED_PASSWORD.
if (!passwordSchema.safeParse(env.SEED_PASSWORD).success) {
  console.error('SEED_PASSWORD no cumple la política (de 8 a 72 caracteres, con letras y dígitos, máximo 72 bytes). Abortando.');
  process.exit(1);
}

// ---------------------------------------------------------------- Utilidades de fecha (relativas a hoy)
const HOY = hoyISO();

// Suma días a una fecha 'YYYY-MM-DD' (aritmética en UTC, sin desfases de zona).
const sumarDias = (iso, dias) => {
  const f = aFechaDB(iso);
  f.setUTCDate(f.getUTCDate() + dias);
  return f.toISOString().slice(0, 10);
};
const diaRel = (dias) => sumarDias(HOY, dias); // ISO relativo a hoy
const fechaDB = (dias) => aFechaDB(diaRel(dias)); // para columnas @db.Date
// Instante (timestamp) hace `dias` días, a mediodía UTC, para createdAt/fechaPago.
const instante = (dias) => new Date(`${diaRel(dias)}T12:00:00.000Z`);

// ---------------------------------------------------------------- Datos de personas
const PASAJEROS_POOL = [
  ['Rosa', 'Mendoza Paredes'], ['Luis', 'Quispe Huamán'], ['Carmen', 'Torres Rivera'],
  ['Jorge', 'Salazar Ortiz'], ['Elena', 'Campos Vega'], ['Pedro', 'Rojas Linares'],
  ['Lucía', 'Fernández Cruz'], ['Miguel', 'Castillo Díaz'], ['Ana', 'Vargas Soto'],
  ['Diego', 'Herrera Núñez'], ['Sofía', 'Ramos Palacios'], ['Raúl', 'Medina Gálvez'],
];
let contadorDoc = 70000000; // documentos de pasajeros adicionales, únicos por ejecución

// Arma n pasajeros: el primero es el propio cliente titular, el resto sale del pool.
const armarPasajeros = (cliente, n) =>
  Array.from({ length: n }, (_, i) => {
    if (i === 0) {
      return {
        tipoDocumento: cliente.tipoDocumento, documento: cliente.documento,
        nombres: cliente.nombres, apellidos: cliente.apellidos,
      };
    }
    const [nombres, apellidos] = PASAJEROS_POOL[(contadorDoc + i) % PASAJEROS_POOL.length];
    contadorDoc += 1;
    return {
      tipoDocumento: 'DNI', documento: String(contadorDoc), nombres, apellidos,
      fechaNacimiento: aFechaDB(`19${70 + (contadorDoc % 30)}-0${1 + (contadorDoc % 9)}-1${contadorDoc % 9}`),
    };
  });

// ---------------------------------------------------------------- Operaciones
// MySQL no permite TRUNCATE con claves foráneas: se borra en orden hijo -> padre y se reinician los
// AUTO_INCREMENT para que los ids del seed sean siempre los mismos.
const TABLAS = ['pagos', 'pasajeros', 'reservas', 'salidas', 'paquetes', 'clientes',
  'usuarios', 'suscripciones', 'agencias', 'planes'];

async function limpiar() {
  for (const t of TABLAS) await prisma.$executeRawUnsafe(`DELETE FROM \`${t}\``);
  for (const t of TABLAS) await prisma.$executeRawUnsafe(`ALTER TABLE \`${t}\` AUTO_INCREMENT = 1`);
}

// Crea una reserva con sus pasajeros y pagos. El código lo asigna el llamador (consecutivo por agencia).
async function crearReserva({ agenciaId, codigo, cliente, salida, paquete, creadaPorId, estado, cantidad, pagos, diasCreada, observaciones }) {
  const total = dec(paquete.precioPersona).mul(cantidad); // RN-11
  const reserva = await prisma.reserva.create({
    data: {
      agenciaId, codigo, clienteId: cliente.id, salidaId: salida.id, creadaPorId, estado,
      precioPersona: paquete.precioPersona, total, observaciones: observaciones || null,
      createdAt: instante(diasCreada), updatedAt: instante(diasCreada),
    },
  });
  await prisma.pasajero.createMany({
    data: armarPasajeros(cliente, cantidad).map((p) => ({ ...p, agenciaId, reservaId: reserva.id })),
  });
  if (pagos && pagos.length) {
    await prisma.pago.createMany({
      data: pagos.map((p) => ({
        agenciaId, reservaId: reserva.id, registradoPorId: p.registradoPorId || creadaPorId,
        monto: p.monto, metodo: p.metodo, referencia: p.referencia || null,
        fechaPago: instante(p.dias), createdAt: instante(p.dias),
      })),
    });
  }
  return reserva;
}

async function poblar() {
  // Un único hash para todos los usuarios del seed (costo = BCRYPT_ROUNDS, igual que en producción).
  const hash = await bcrypt.hash(env.SEED_PASSWORD, env.BCRYPT_ROUNDS);
  const anio = anioActual();
  const codigo = (n) => `RES-${anio}-${String(n).padStart(4, '0')}`;

  // ---- Planes (ids 1-3; el 1 es el Básico, que usa el registro público por defecto)
  const basico = await prisma.plan.create({ data: { nombre: 'Básico', precioMensual: '49.00', maxUsuarios: 3, maxReservasMes: 50, maxPaquetes: 10 } });
  const profesional = await prisma.plan.create({ data: { nombre: 'Profesional', precioMensual: '99.00', maxUsuarios: 10, maxReservasMes: 300, maxPaquetes: 50 } });
  await prisma.plan.create({ data: { nombre: 'Premium', precioMensual: '199.00', maxUsuarios: null, maxReservasMes: null, maxPaquetes: null } });

  // ---- Usuarios y agencias (los ids salen en este orden: 1 super, 2-4 Andes, 5 Costa, 6 Selva)
  await prisma.usuario.create({ data: { agenciaId: null, nombre: 'Super Administrador', email: 'superadmin@viajagest.pe', passwordHash: hash, rol: 'SUPER_ADMIN' } });

  const andes = await prisma.agencia.create({ data: { nombre: 'Andes Travel', ruc: '20123456789', email: 'contacto@andestravel.pe', telefono: '014567890' } });
  await prisma.suscripcion.create({ data: { agenciaId: andes.id, planId: profesional.id, estado: 'ACTIVA', fechaInicio: fechaDB(0), fechaFin: fechaDB(30) } });
  const admin = await prisma.usuario.create({ data: { agenciaId: andes.id, nombre: 'Carla Ríos (Admin)', email: 'admin@andestravel.pe', passwordHash: hash, rol: 'ADMIN_AGENCIA' } });
  const agente = await prisma.usuario.create({ data: { agenciaId: andes.id, nombre: 'Marco Delgado', email: 'agente@andestravel.pe', passwordHash: hash, rol: 'AGENTE' } });
  const agente2 = await prisma.usuario.create({ data: { agenciaId: andes.id, nombre: 'Valeria Soto', email: 'agente2@andestravel.pe', passwordHash: hash, rol: 'AGENTE' } });

  const costa = await prisma.agencia.create({ data: { nombre: 'Costa Tours', ruc: '20987654321', email: 'contacto@costatours.pe', telefono: '017654321' } });
  await prisma.suscripcion.create({ data: { agenciaId: costa.id, planId: profesional.id, estado: 'ACTIVA', fechaInicio: fechaDB(0), fechaFin: fechaDB(30) } });
  const adminCosta = await prisma.usuario.create({ data: { agenciaId: costa.id, nombre: 'Héctor Paz (Admin)', email: 'admin@costatours.pe', passwordHash: hash, rol: 'ADMIN_AGENCIA' } });

  // ---- Andes: clientes (el 8 está inactivo)
  const datosClientes = [
    ['45871236', 'Juan Carlos', 'Pérez Lozano', 'juan.perez@example.com', '987654321', true],
    ['40125879', 'María Elena', 'Gómez Rivas', 'maria.gomez@example.com', '986123456', true],
    ['41236587', 'Ricardo', 'Alvarado Cueva', 'ricardo.alvarado@example.com', '985321654', true],
    ['42365871', 'Patricia', 'Navarro Silva', 'patricia.navarro@example.com', null, true],
    ['43698521', 'Andrés', 'Mori Tello', null, '984567123', true],
    ['44785236', 'Gabriela', 'Chávez Ponce', 'gabriela.chavez@example.com', '983214567', true],
    ['46325874', 'Fernando', 'Luna Bravo', 'fernando.luna@example.com', '982145678', true],
    ['47852136', 'Teresa', 'Ibáñez Cano', 'teresa.ibanez@example.com', null, false],
  ];
  const c = [];
  for (const [documento, nombres, apellidos, email, telefono, activo] of datosClientes) {
    c.push(await prisma.cliente.create({ data: { agenciaId: andes.id, tipoDocumento: 'DNI', documento, nombres, apellidos, email, telefono, activo } }));
  }

  // ---- Andes: paquetes (el 4 está inactivo; el 3 es internacional)
  const p1 = await prisma.paquete.create({ data: { agenciaId: andes.id, nombre: 'Machu Picchu Clásico', destino: 'Cusco', descripcion: 'Ciudad del Cusco, Valle Sagrado y Machu Picchu en tren.', tipo: 'NACIONAL', duracionDias: 5, precioPersona: '1200.00' } });
  const p2 = await prisma.paquete.create({ data: { agenciaId: andes.id, nombre: 'Máncora Playa y Sol', destino: 'Piura', descripcion: 'Fin de semana largo en las playas del norte.', tipo: 'NACIONAL', duracionDias: 4, precioPersona: '650.50' } });
  const p3 = await prisma.paquete.create({ data: { agenciaId: andes.id, nombre: 'Cancún Todo Incluido', destino: 'Cancún', descripcion: 'Vuelo y hotel todo incluido frente al mar Caribe.', tipo: 'INTERNACIONAL', duracionDias: 7, precioPersona: '3450.00' } });
  const p4 = await prisma.paquete.create({ data: { agenciaId: andes.id, nombre: 'Arequipa y Cañón del Colca', destino: 'Arequipa', descripcion: 'Paquete descontinuado temporalmente.', tipo: 'NACIONAL', duracionDias: 4, precioPersona: '890.00', activo: false } });

  // ---- Andes: salidas
  const salida = (paquete, ini, fin, cupoTotal, estado) =>
    prisma.salida.create({ data: { agenciaId: andes.id, paqueteId: paquete.id, fechaSalida: fechaDB(ini), fechaRegreso: fechaDB(fin), cupoTotal, estado } });
  const s1 = await salida(p1, -40, -36, 10, 'CERRADA'); // pasada
  const s2 = await salida(p1, 45, 49, 12, 'ABIERTA');
  const s3 = await salida(p2, 20, 23, 4, 'ABIERTA'); // casi llena: 3 de 4
  const s4 = await salida(p3, 90, 96, 8, 'ABIERTA');
  await salida(p3, 30, 36, 6, 'CERRADA'); // cerrada futura
  await salida(p4, 60, 63, 10, 'ABIERTA'); // paquete inactivo

  // ---- Andes: 8 reservas, códigos consecutivos en orden de creación
  const base = { agenciaId: andes.id };
  await crearReserva({ ...base, codigo: codigo(1), cliente: c[0], salida: s1, paquete: p1, creadaPorId: agente.id, estado: 'COMPLETADA', cantidad: 2, diasCreada: -75,
    pagos: [{ monto: '1200.00', metodo: 'TRANSFERENCIA', referencia: 'OP-100234', dias: -70 }, { monto: '1200.00', metodo: 'EFECTIVO', dias: -45 }] });
  await crearReserva({ ...base, codigo: codigo(2), cliente: c[1], salida: s1, paquete: p1, creadaPorId: agente2.id, estado: 'COMPLETADA', cantidad: 1, diasCreada: -60,
    pagos: [{ monto: '1200.00', metodo: 'TARJETA', referencia: 'VISA-5521', dias: -50 }] });
  await crearReserva({ ...base, codigo: codigo(3), cliente: c[2], salida: s2, paquete: p1, creadaPorId: agente.id, estado: 'CONFIRMADA', cantidad: 3, diasCreada: -12,
    pagos: [{ monto: '1200.00', metodo: 'TRANSFERENCIA', referencia: 'OP-100871', dias: -10 }] }); // 33,33 % de 3600
  await crearReserva({ ...base, codigo: codigo(4), cliente: c[3], salida: s2, paquete: p1, creadaPorId: agente2.id, estado: 'PENDIENTE', cantidad: 2, diasCreada: -6,
    observaciones: 'Cliente solicita habitación con vista al valle.' });
  await crearReserva({ ...base, codigo: codigo(5), cliente: c[4], salida: s3, paquete: p2, creadaPorId: agente.id, estado: 'CONFIRMADA', cantidad: 2, diasCreada: -8,
    pagos: [{ monto: '650.50', metodo: 'EFECTIVO', dias: -7 }] }); // 50 % de 1301.00
  await crearReserva({ ...base, codigo: codigo(6), cliente: c[5], salida: s3, paquete: p2, creadaPorId: agente2.id, estado: 'PENDIENTE', cantidad: 1, diasCreada: -4 });
  await crearReserva({ ...base, codigo: codigo(7), cliente: c[6], salida: s4, paquete: p3, creadaPorId: agente.id, estado: 'CANCELADA', cantidad: 2, diasCreada: -20,
    observaciones: 'Cancelada por el cliente; el adelanto se conserva (RN-16).',
    pagos: [{ monto: '2070.00', metodo: 'BILLETERA_DIGITAL', referencia: 'YAPE-88231', dias: -19 }] });
  await crearReserva({ ...base, codigo: codigo(8), cliente: c[0], salida: s4, paquete: p3, creadaPorId: admin.id, estado: 'CONFIRMADA', cantidad: 2, diasCreada: -3,
    pagos: [{ monto: '2070.00', metodo: 'TRANSFERENCIA', referencia: 'OP-101456', dias: -3, registradoPorId: admin.id },
      { monto: '1380.00', metodo: 'TARJETA', referencia: 'MC-7734', dias: -1, registradoPorId: admin.id }] });

  // ---- Costa Tours (mismo documento 45871236 que un cliente de Andes: RN-03 es por agencia)
  const cc1 = await prisma.cliente.create({ data: { agenciaId: costa.id, tipoDocumento: 'DNI', documento: '45871236', nombres: 'Juan Carlos', apellidos: 'Pérez Lozano', email: 'juan.perez@example.com', telefono: '987654321' } });
  await prisma.cliente.create({ data: { agenciaId: costa.id, tipoDocumento: 'DNI', documento: '48123659', nombres: 'Lorena', apellidos: 'Barrios Quiroz', email: 'lorena.barrios@example.com' } });
  const pc = await prisma.paquete.create({ data: { agenciaId: costa.id, nombre: 'Lima Colonial y Gastronomía', destino: 'Lima', descripcion: 'Tour histórico y gastronómico por Lima.', tipo: 'NACIONAL', duracionDias: 3, precioPersona: '380.00' } });
  const sc = await prisma.salida.create({ data: { agenciaId: costa.id, paqueteId: pc.id, fechaSalida: fechaDB(25), fechaRegreso: fechaDB(27), cupoTotal: 15, estado: 'ABIERTA' } });
  // La numeración RES es independiente por agencia: Costa también empieza en 0001.
  await crearReserva({ agenciaId: costa.id, codigo: codigo(1), cliente: cc1, salida: sc, paquete: pc, creadaPorId: adminCosta.id, estado: 'PENDIENTE', cantidad: 2, diasCreada: -2 });

  // ---- Selva Expediciones (id 3, usuario 6): suscripción ACTIVA del Básico ya vencida por fecha (RN-04).
  // El admin puede iniciar sesión y leer, pero sus escrituras dan 403 SUSCRIPCION_NO_VIGENTE.
  const selva = await prisma.agencia.create({ data: { nombre: 'Selva Expediciones', ruc: '20555555555', email: 'contacto@selvaexpediciones.pe', telefono: '065123456' } });
  await prisma.suscripcion.create({ data: { agenciaId: selva.id, planId: basico.id, estado: 'ACTIVA', fechaInicio: fechaDB(-31), fechaFin: fechaDB(-1) } });
  await prisma.usuario.create({ data: { agenciaId: selva.id, nombre: 'Elisa Montoya (Admin)', email: 'admin@selvaexpediciones.pe', passwordHash: hash, rol: 'ADMIN_AGENCIA' } });
  await prisma.cliente.create({ data: { agenciaId: selva.id, tipoDocumento: 'DNI', documento: '46987512', nombres: 'Renzo', apellidos: 'Huamán Pinedo', email: 'renzo.huaman@example.com' } });
}

// ---------------------------------------------------------------- Autocomprobación
const fallos = [];
const verificar = (condicion, mensaje) => { if (!condicion) fallos.push(mensaje); };

async function autocomprobar() {
  const anio = anioActual();
  const hoy = aFechaDB(HOY);
  const agencias = await prisma.agencia.findMany({ orderBy: { id: 'asc' } });
  const idDe = (nombre) => (agencias.find((a) => a.nombre === nombre) || { id: -1 }).id;
  const ANDES = idDe('Andes Travel');
  const COSTA = idDe('Costa Tours');
  const SELVA = idDe('Selva Expediciones');
  verificar(agencias.map((a) => a.id).join() === '1,2,3', 'Se esperaban 3 agencias con ids 1, 2 y 3 (Andes Travel, Costa Tours, Selva Expediciones)');

  const reservas = await prisma.reserva.findMany({
    orderBy: { id: 'asc' },
    include: { pasajeros: true, pagos: true, cliente: true, salida: { include: { paquete: true } } },
  });
  verificar(reservas.length === 9, `Se esperaban 9 reservas y hay ${reservas.length}`);

  for (const r of reservas) {
    const pagado = sumar(...r.pagos.map((p) => p.monto));
    const etiqueta = `${r.codigo} (agencia ${r.agenciaId})`;
    verificar(r.cliente.agenciaId === r.agenciaId, `${etiqueta}: cliente de otra agencia`);
    verificar(r.salida.agenciaId === r.agenciaId && r.salida.paquete.agenciaId === r.agenciaId, `${etiqueta}: salida/paquete de otra agencia`);
    verificar(r.pasajeros.every((p) => p.agenciaId === r.agenciaId) && r.pagos.every((p) => p.agenciaId === r.agenciaId), `${etiqueta}: pasajeros o pagos de otra agencia`);
    verificar(dec(r.precioPersona).eq(r.salida.paquete.precioPersona), `${etiqueta}: precioPersona distinto al del paquete`);
    verificar(r.pasajeros.length >= 1, `${etiqueta}: sin pasajeros`);
    verificar(dec(r.total).eq(dec(r.precioPersona).mul(r.pasajeros.length)), `${etiqueta}: total != precio x pasajeros`);
    verificar(new Set(r.pasajeros.map((p) => p.documento)).size === r.pasajeros.length, `${etiqueta}: documentos de pasajeros repetidos`);
    verificar(pagado.lte(r.total), `${etiqueta}: pagado excede el total`);
    if (r.estado === 'CONFIRMADA') verificar(pagado.gte(montoAdelanto(r.total)), `${etiqueta}: CONFIRMADA con menos del adelanto mínimo`);
    if (r.estado === 'COMPLETADA') verificar(dec(r.total).minus(pagado).isZero(), `${etiqueta}: COMPLETADA con saldo distinto de 0`);
    if (r.estado === 'PENDIENTE') verificar(r.pagos.length === 0, `${etiqueta}: PENDIENTE con pagos`);
    if (r.estado === 'CANCELADA') verificar(r.pagos.length > 0, `${etiqueta}: CANCELADA sin el pago conservado`);
  }

  // Códigos RES-<año>-NNNN consecutivos por agencia
  const porAgencia = new Map();
  for (const r of reservas) {
    if (!porAgencia.has(r.agenciaId)) porAgencia.set(r.agenciaId, []);
    porAgencia.get(r.agenciaId).push(r.codigo);
  }
  for (const [agenciaId, codigos] of porAgencia) {
    codigos.forEach((cod, i) => verificar(cod === `RES-${anio}-${String(i + 1).padStart(4, '0')}`, `Agencia ${agenciaId}: código ${cod} no es consecutivo (posición ${i + 1})`));
  }

  // Cupos (RN-10): ocupados = pasajeros de reservas PENDIENTE/CONFIRMADA <= cupoTotal
  const salidas = await prisma.salida.findMany({ include: { reservas: { include: { _count: { select: { pasajeros: true } } } } } });
  for (const s of salidas) {
    const ocupados = s.reservas.filter((r) => ESTADOS_QUE_OCUPAN.includes(r.estado)).reduce((acc, r) => acc + r._count.pasajeros, 0);
    verificar(ocupados <= s.cupoTotal, `Salida ${s.id}: ocupados ${ocupados} > cupo ${s.cupoTotal}`);
    verificar(s.fechaRegreso >= s.fechaSalida, `Salida ${s.id}: regreso anterior a la salida`);
  }
  const s3 = salidas.find((s) => s.cupoTotal === 4);
  verificar(!!s3 && s3.reservas.filter((r) => ESTADOS_QUE_OCUPAN.includes(r.estado)).reduce((a, r) => a + r._count.pasajeros, 0) === 3, 'La salida de cupo 4 debería tener 3 ocupados');

  // Regla de fechas: salidas abiertas son futuras
  const abiertasPasadas = await prisma.salida.count({ where: { estado: 'ABIERTA', fechaSalida: { lte: hoy } } });
  verificar(abiertasPasadas === 0, 'Hay salidas ABIERTAS con fecha pasada');

  // Usuarios: 6 en total y ids fijos por correo
  const usuarios = await prisma.usuario.findMany({ orderBy: { id: 'asc' } });
  verificar(usuarios.length === 6, `Se esperaban 6 usuarios y hay ${usuarios.length}`);
  verificar(usuarios.filter((u) => u.agenciaId === null).every((u) => u.rol === 'SUPER_ADMIN'), 'Usuario sin agencia que no es SUPER_ADMIN');
  const esperados = {
    'superadmin@viajagest.pe': 1, 'admin@andestravel.pe': 2, 'agente@andestravel.pe': 3,
    'agente2@andestravel.pe': 4, 'admin@costatours.pe': 5, 'admin@selvaexpediciones.pe': 6,
  };
  for (const [email, id] of Object.entries(esperados)) {
    verificar(usuarios.some((u) => u.id === id && u.email === email), `El usuario ${email} no tiene id ${id}`);
  }

  // Suscripciones: exactamente una ACTIVA por agencia, y la de Selva vencida por fecha (RN-04)
  const activas = await prisma.suscripcion.groupBy({ by: ['agenciaId'], where: { estado: 'ACTIVA' }, _count: { _all: true } });
  verificar(activas.length === 3 && activas.every((a) => a._count._all === 1), 'Cada agencia debe tener exactamente 1 suscripción ACTIVA');
  const activaSelva = await prisma.suscripcion.findFirst({ where: { agenciaId: SELVA, estado: 'ACTIVA' } });
  verificar(!!activaSelva && activaSelva.fechaFin < hoy, 'La suscripción ACTIVA de Selva debe estar vencida por fecha (RN-04)');
  verificar((await prisma.plan.count()) === 3, 'Se esperaban 3 planes');

  // Conteos de clientes y paquetes por agencia
  const cuenta = (modelo, agenciaId) => modelo.count({ where: { agenciaId } });
  const [cAndes, cCosta, cSelva, pAndes, pCosta, pSelva] = await Promise.all([
    cuenta(prisma.cliente, ANDES), cuenta(prisma.cliente, COSTA), cuenta(prisma.cliente, SELVA),
    cuenta(prisma.paquete, ANDES), cuenta(prisma.paquete, COSTA), cuenta(prisma.paquete, SELVA),
  ]);
  verificar(
    cAndes === 8 && cCosta === 2 && cSelva === 1 && pAndes === 4 && pCosta === 1 && pSelva === 0,
    `Conteos inesperados (clientes Andes ${cAndes}, Costa ${cCosta}, Selva ${cSelva}; paquetes Andes ${pAndes}, Costa ${pCosta}, Selva ${pSelva})`,
  );

  if (fallos.length) {
    throw new Error(`Autocomprobación del seed fallida:\n - ${fallos.join('\n - ')}`);
  }
  console.log('Autocomprobación OK: totales, cupos, adelantos, saldos, códigos y suscripciones consistentes.');
}

// ---------------------------------------------------------------- Salida por consola (sin secretos)
async function imprimirResumen() {
  const usuarios = await prisma.usuario.findMany({ orderBy: { id: 'asc' } });
  console.log('\nUsuarios del seed (todos usan la contraseña de SEED_PASSWORD, que no se muestra):');
  console.table(usuarios.map((u) => ({ id: u.id, email: u.email, rol: u.rol, agenciaId: u.agenciaId ?? '-' })));
  console.log('Ejemplo de login (sustituye <SEED_PASSWORD> por tu valor):');
  console.log('  POST /api/v1/auth/login  {"email":"admin@andestravel.pe","password":"<SEED_PASSWORD>"}');
}

async function main() {
  await limpiar();
  await poblar();
  await autocomprobar();
  await imprimirResumen();
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
