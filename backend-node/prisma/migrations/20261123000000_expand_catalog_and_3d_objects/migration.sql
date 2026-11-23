-- AlterTable: Ampliar camera_catalog con especificaciones ópticas reales (IEC 62676-4) y auditoría
ALTER TABLE `camera_catalog`
  ADD COLUMN `part_number` VARCHAR(80) NULL,
  ADD COLUMN `resolution_width_px` INTEGER NOT NULL DEFAULT 2560,
  ADD COLUMN `resolution_height_px` INTEGER NOT NULL DEFAULT 1440,
  ADD COLUMN `lens_type` VARCHAR(30) NOT NULL DEFAULT 'fixed',
  ADD COLUMN `min_focal_mm` DECIMAL(6, 2) NOT NULL DEFAULT 2.80,
  ADD COLUMN `max_focal_mm` DECIMAL(6, 2) NOT NULL DEFAULT 2.80,
  MODIFY COLUMN `default_focal_mm` DECIMAL(6, 2) NOT NULL,
  ADD COLUMN `official_hfov_deg` DECIMAL(6, 2) NULL,
  ADD COLUMN `official_vfov_deg` DECIMAL(6, 2) NULL,
  ADD COLUMN `ir_range_m` DECIMAL(6, 2) NOT NULL DEFAULT 30.00,
  ADD COLUMN `wdr_db` INTEGER NULL,
  ADD COLUMN `ip_rating` VARCHAR(20) NULL,
  ADD COLUMN `ik_rating` VARCHAR(20) NULL,
  ADD COLUMN `power_spec` VARCHAR(120) NULL,
  ADD COLUMN `created_by_user_id` BIGINT NULL,
  ADD COLUMN `created_by_name` VARCHAR(150) NULL;

-- AddForeignKey camera_catalog -> usuarios
ALTER TABLE `camera_catalog`
  ADD CONSTRAINT `camera_catalog_created_by_user_id_fkey`
  FOREIGN KEY (`created_by_user_id`) REFERENCES `usuarios`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable: Ampliar project_cameras con resolución nativa, FOV oficial y alcance IR
ALTER TABLE `project_cameras`
  ADD COLUMN `resolution_width_px` INTEGER NULL,
  ADD COLUMN `resolution_height_px` INTEGER NULL,
  ADD COLUMN `official_hfov_deg` DECIMAL(6, 2) NULL,
  ADD COLUMN `official_vfov_deg` DECIMAL(6, 2) NULL,
  ADD COLUMN `ir_range_m` DECIMAL(6, 2) NULL;

-- AlterTable: Ampliar glb_url en project_scene_objects a LONGTEXT para modelos 3D persistidos
ALTER TABLE `project_scene_objects`
  MODIFY COLUMN `glb_url` LONGTEXT NOT NULL;

-- CreateTable: Catálogo Global de Objetos 3D (.glb)
CREATE TABLE `scene_object_catalog` (
  `id` VARCHAR(64) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `category` VARCHAR(40) NOT NULL DEFAULT 'mobiliario',
  `type_key` VARCHAR(50) NOT NULL DEFAULT 'custom_glb',
  `glb_url` LONGTEXT NOT NULL,
  `width_m` DECIMAL(6, 2) NOT NULL DEFAULT 1.00,
  `depth_m` DECIMAL(6, 2) NOT NULL DEFAULT 1.00,
  `height_m` DECIMAL(6, 2) NOT NULL DEFAULT 1.80,
  `blocks_vision` BOOLEAN NOT NULL DEFAULT true,
  `accent_hex` VARCHAR(16) NOT NULL DEFAULT '#10b981',
  `is_built_in` BOOLEAN NOT NULL DEFAULT false,
  `created_by_user_id` BIGINT NULL,
  `created_by_name` VARCHAR(150) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey scene_object_catalog -> usuarios
ALTER TABLE `scene_object_catalog`
  ADD CONSTRAINT `scene_object_catalog_created_by_user_id_fkey`
  FOREIGN KEY (`created_by_user_id`) REFERENCES `usuarios`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;
