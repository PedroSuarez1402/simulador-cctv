-- AlterTable: Agregar especificaciones LPR de datasheet en catalogo global y escenario de velocidad/datasheet en camaras de proyecto
ALTER TABLE `camera_catalog`
  ADD COLUMN `max_fps` INT NULL,
  ADD COLUMN `min_shutter_denominator` INT NULL,
  ADD COLUMN `supports_hlc` BOOLEAN NULL,
  ADD COLUMN `supports_smart_ir` BOOLEAN NULL,
  ADD COLUMN `lpr_processing_mode` VARCHAR(24) NULL;

ALTER TABLE `project_cameras`
  ADD COLUMN `lpr_speed_scenario` VARCHAR(30) NULL,
  ADD COLUMN `lpr_design_speed_kmh` DECIMAL(5, 1) NULL,
  ADD COLUMN `lpr_lighting_condition` VARCHAR(20) NULL,
  ADD COLUMN `max_fps` INT NULL,
  ADD COLUMN `min_shutter_denominator` INT NULL,
  ADD COLUMN `supports_hlc` BOOLEAN NULL,
  ADD COLUMN `supports_smart_ir` BOOLEAN NULL,
  ADD COLUMN `lpr_processing_mode` VARCHAR(24) NULL;
