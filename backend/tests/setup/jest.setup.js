// Se ejecuta antes de cada archivo de pruebas: carga .env.test antes de que se importe src/config/env.js.
// dotenv no pisa variables ya definidas, así que estas tienen prioridad sobre .env.
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env.test') });
