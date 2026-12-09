-- AlterTable: Agregar identidad inmutable core_user_id (UUID sub de ans-core) en usuarios espejo
ALTER TABLE `usuarios`
  ADD COLUMN `core_user_id` VARCHAR(64) NULL,
  ADD UNIQUE INDEX `usuarios_core_user_id_key`(`core_user_id`);
