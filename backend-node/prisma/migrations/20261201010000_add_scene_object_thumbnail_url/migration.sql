-- AlterTable: Agregar URL de miniatura estática en caché de disco para objetos 3D
ALTER TABLE `scene_object_catalog`
  ADD COLUMN `thumbnail_url` VARCHAR(500) NULL;
