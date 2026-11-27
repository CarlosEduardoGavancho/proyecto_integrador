// Configuración de Jest. Los archivos de setup (globalSetup/jest.setup) los crea T7;
// se incluyen solo si existen para que las pruebas unitarias corran antes.
const fs = require('fs');
const path = require('path');

const existe = (ruta) => fs.existsSync(path.join(__dirname, ruta));

module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.js'],
  ...(existe('tests/setup/globalSetup.js') && { globalSetup: './tests/setup/globalSetup.js' }),
  ...(existe('tests/setup/jest.setup.js') && { setupFiles: ['./tests/setup/jest.setup.js'] }),
  collectCoverageFrom: ['src/**/*.js', '!src/server.js'],
  coverageDirectory: 'coverage',
  // Umbral de la Fase 3 (7.2): cobertura de los servicios de negocio. Solo se cumple con `npm run test:cov`
  // (unitarias + integración, con MySQL); con las unitarias solas no se alcanza porque clientes, pagos, panel,
  // salidas y parte de reservas se cubren desde integración.
  coverageThreshold: {
    './src/modules/**/*.service.js': { statements: 70, lines: 70, functions: 70, branches: 60 },
  },
  testTimeout: 30000,
};
