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
  testTimeout: 30000,
};
