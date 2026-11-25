-- CreateTable
CREATE TABLE `planes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombre` VARCHAR(50) NOT NULL,
    `precioMensual` DECIMAL(10, 2) NOT NULL,
    `maxUsuarios` INTEGER NULL,
    `maxReservasMes` INTEGER NULL,
    `maxPaquetes` INTEGER NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `planes_nombre_key`(`nombre`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `agencias` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombre` VARCHAR(120) NOT NULL,
    `ruc` VARCHAR(11) NOT NULL,
    `email` VARCHAR(120) NOT NULL,
    `telefono` VARCHAR(20) NULL,
    `activa` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `agencias_ruc_key`(`ruc`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `suscripciones` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `agenciaId` INTEGER NOT NULL,
    `planId` INTEGER NOT NULL,
    `estado` ENUM('ACTIVA', 'VENCIDA', 'SUSPENDIDA') NOT NULL DEFAULT 'ACTIVA',
    `fechaInicio` DATE NOT NULL,
    `fechaFin` DATE NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `suscripciones_agenciaId_estado_idx`(`agenciaId`, `estado`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `usuarios` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `agenciaId` INTEGER NULL,
    `nombre` VARCHAR(120) NOT NULL,
    `email` VARCHAR(120) NOT NULL,
    `passwordHash` VARCHAR(100) NOT NULL,
    `rol` ENUM('SUPER_ADMIN', 'ADMIN_AGENCIA', 'AGENTE') NOT NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `usuarios_email_key`(`email`),
    INDEX `usuarios_agenciaId_rol_idx`(`agenciaId`, `rol`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `clientes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `agenciaId` INTEGER NOT NULL,
    `tipoDocumento` ENUM('DNI', 'CE', 'PASAPORTE') NOT NULL DEFAULT 'DNI',
    `documento` VARCHAR(20) NOT NULL,
    `nombres` VARCHAR(80) NOT NULL,
    `apellidos` VARCHAR(80) NOT NULL,
    `email` VARCHAR(120) NULL,
    `telefono` VARCHAR(20) NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `clientes_agenciaId_apellidos_idx`(`agenciaId`, `apellidos`),
    UNIQUE INDEX `clientes_agenciaId_documento_key`(`agenciaId`, `documento`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `paquetes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `agenciaId` INTEGER NOT NULL,
    `nombre` VARCHAR(120) NOT NULL,
    `destino` VARCHAR(80) NOT NULL,
    `descripcion` TEXT NULL,
    `tipo` ENUM('NACIONAL', 'INTERNACIONAL') NOT NULL,
    `duracionDias` INTEGER NOT NULL,
    `precioPersona` DECIMAL(10, 2) NOT NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `paquetes_agenciaId_destino_idx`(`agenciaId`, `destino`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `salidas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `agenciaId` INTEGER NOT NULL,
    `paqueteId` INTEGER NOT NULL,
    `fechaSalida` DATE NOT NULL,
    `fechaRegreso` DATE NOT NULL,
    `cupoTotal` INTEGER NOT NULL,
    `estado` ENUM('ABIERTA', 'CERRADA') NOT NULL DEFAULT 'ABIERTA',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `salidas_agenciaId_fechaSalida_idx`(`agenciaId`, `fechaSalida`),
    INDEX `salidas_paqueteId_idx`(`paqueteId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reservas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `agenciaId` INTEGER NOT NULL,
    `codigo` VARCHAR(20) NOT NULL,
    `clienteId` INTEGER NOT NULL,
    `salidaId` INTEGER NOT NULL,
    `creadaPorId` INTEGER NOT NULL,
    `estado` ENUM('PENDIENTE', 'CONFIRMADA', 'COMPLETADA', 'CANCELADA') NOT NULL DEFAULT 'PENDIENTE',
    `precioPersona` DECIMAL(10, 2) NOT NULL,
    `total` DECIMAL(10, 2) NOT NULL,
    `observaciones` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `reservas_agenciaId_estado_idx`(`agenciaId`, `estado`),
    INDEX `reservas_salidaId_idx`(`salidaId`),
    INDEX `reservas_clienteId_idx`(`clienteId`),
    UNIQUE INDEX `reservas_agenciaId_codigo_key`(`agenciaId`, `codigo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pasajeros` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `agenciaId` INTEGER NOT NULL,
    `reservaId` INTEGER NOT NULL,
    `tipoDocumento` ENUM('DNI', 'CE', 'PASAPORTE') NOT NULL DEFAULT 'DNI',
    `documento` VARCHAR(20) NOT NULL,
    `nombres` VARCHAR(80) NOT NULL,
    `apellidos` VARCHAR(80) NOT NULL,
    `fechaNacimiento` DATE NULL,

    INDEX `pasajeros_reservaId_idx`(`reservaId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pagos` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `agenciaId` INTEGER NOT NULL,
    `reservaId` INTEGER NOT NULL,
    `registradoPorId` INTEGER NOT NULL,
    `monto` DECIMAL(10, 2) NOT NULL,
    `metodo` ENUM('EFECTIVO', 'TRANSFERENCIA', 'TARJETA', 'BILLETERA_DIGITAL') NOT NULL,
    `referencia` VARCHAR(80) NULL,
    `fechaPago` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `pagos_reservaId_idx`(`reservaId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `suscripciones` ADD CONSTRAINT `suscripciones_agenciaId_fkey` FOREIGN KEY (`agenciaId`) REFERENCES `agencias`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `suscripciones` ADD CONSTRAINT `suscripciones_planId_fkey` FOREIGN KEY (`planId`) REFERENCES `planes`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `usuarios` ADD CONSTRAINT `usuarios_agenciaId_fkey` FOREIGN KEY (`agenciaId`) REFERENCES `agencias`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clientes` ADD CONSTRAINT `clientes_agenciaId_fkey` FOREIGN KEY (`agenciaId`) REFERENCES `agencias`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `paquetes` ADD CONSTRAINT `paquetes_agenciaId_fkey` FOREIGN KEY (`agenciaId`) REFERENCES `agencias`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `salidas` ADD CONSTRAINT `salidas_agenciaId_fkey` FOREIGN KEY (`agenciaId`) REFERENCES `agencias`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `salidas` ADD CONSTRAINT `salidas_paqueteId_fkey` FOREIGN KEY (`paqueteId`) REFERENCES `paquetes`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reservas` ADD CONSTRAINT `reservas_agenciaId_fkey` FOREIGN KEY (`agenciaId`) REFERENCES `agencias`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reservas` ADD CONSTRAINT `reservas_clienteId_fkey` FOREIGN KEY (`clienteId`) REFERENCES `clientes`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reservas` ADD CONSTRAINT `reservas_salidaId_fkey` FOREIGN KEY (`salidaId`) REFERENCES `salidas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reservas` ADD CONSTRAINT `reservas_creadaPorId_fkey` FOREIGN KEY (`creadaPorId`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pasajeros` ADD CONSTRAINT `pasajeros_agenciaId_fkey` FOREIGN KEY (`agenciaId`) REFERENCES `agencias`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pasajeros` ADD CONSTRAINT `pasajeros_reservaId_fkey` FOREIGN KEY (`reservaId`) REFERENCES `reservas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pagos` ADD CONSTRAINT `pagos_agenciaId_fkey` FOREIGN KEY (`agenciaId`) REFERENCES `agencias`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pagos` ADD CONSTRAINT `pagos_reservaId_fkey` FOREIGN KEY (`reservaId`) REFERENCES `reservas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pagos` ADD CONSTRAINT `pagos_registradoPorId_fkey` FOREIGN KEY (`registradoPorId`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
