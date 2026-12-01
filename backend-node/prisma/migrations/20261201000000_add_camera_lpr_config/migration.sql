-- AlterTable: Agregar configuración de validación LPR/ANPR por cámara
ALTER TABLE `project_cameras`
  ADD COLUMN `lpr_enabled` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `lpr_plate_standard` VARCHAR(30) NULL,
  ADD COLUMN `lpr_custom_plate_width_mm` DECIMAL(6, 1) NULL,
  ADD COLUMN `lpr_custom_plate_height_mm` DECIMAL(6, 1) NULL,
  ADD COLUMN `lpr_plate_height_m` DECIMAL(4, 2) NULL;
