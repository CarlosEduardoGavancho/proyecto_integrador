// Prepara la BD de pruebas antes de la suite: reinicia el esquema y aplica las migraciones (destructivo).
// Solo actúa sobre una BD cuyo nombre termina en _test. Si la ejecución se limita a tests/unit, no toca la BD.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const RAIZ = path.join(__dirname, '..', '..');
require('dotenv').config({ path: path.join(RAIZ, '.env.test') });

module.exports = async (globalConfig) => {
  const patron = globalConfig.testPathPattern || '';
  if (/unit/.test(patron) && !/integration/.test(patron)) return; // solo unitarias: sin BD

  const url = process.env.DATABASE_URL || '';
  if (!/\/[^/?]*_test(\?|$)/.test(url)) {
    throw new Error('DATABASE_URL de pruebas debe apuntar a una BD cuyo nombre termine en _test (revisa .env.test)');
  }

  const migraciones = path.join(RAIZ, 'prisma', 'migrations');
  if (!fs.existsSync(migraciones) || fs.readdirSync(migraciones).filter((d) => d !== 'migration_lock.toml').length === 0) {
    throw new Error('No existe prisma/migrations: ejecuta primero `npx prisma migrate dev --name init` (ver README)');
  }

  execSync('npx prisma migrate reset --force --skip-seed', {
    cwd: RAIZ,
    env: process.env,
    stdio: 'inherit',
  });
};
