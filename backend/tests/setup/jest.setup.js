// Se ejecuta antes de cada archivo de pruebas: carga .env.test antes de que se importe src/config/env.js.
// dotenv no pisa variables ya definidas, así que estas tienen prioridad sobre .env.
// Después fija SOLO SI FALTAN los valores mínimos para que las pruebas unitarias carguen env.js sin .env.test.
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env.test') });

const porDefecto = (nombre, valor) => {
  if (process.env[nombre] === undefined || process.env[nombre] === '') process.env[nombre] = valor;
};

porDefecto('NODE_ENV', 'test');
porDefecto('DATABASE_URL', 'mysql://u:p@localhost:3306/viajagest_test');
porDefecto('JWT_SECRET', 'test-secret-'.padEnd(64, '0'));
porDefecto('BCRYPT_ROUNDS', '4');
porDefecto('AUTH_RATE_LIMIT_MAX', '1000');
