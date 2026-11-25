-- Crea el usuario y las bases de ViajaGest en MySQL 8 (o MariaDB 10.5+). Solo para desarrollo local.
-- Ejecutar con un usuario administrador:   mysql -u root -p < scripts/mysql-local.sql
-- (en XAMPP/WAMP: abrir phpMyAdmin > SQL, o `mysql -u root < scripts/mysql-local.sql`)
--
-- Es idempotente. El usuario necesita permisos globales porque `prisma migrate dev` crea y borra una
-- base "shadow" temporal, y `prisma migrate reset` borra y recrea la base de pruebas.

CREATE DATABASE IF NOT EXISTS viajagest_dev  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS viajagest_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'viajagest'@'localhost' IDENTIFIED BY 'viajagest';
GRANT ALL PRIVILEGES ON *.* TO 'viajagest'@'localhost';
FLUSH PRIVILEGES;
