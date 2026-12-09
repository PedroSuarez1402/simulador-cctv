-- AlterTable: Agregar control de versiones optimista y semilla Multi-Tenant organization_id en projects
ALTER TABLE `projects`
  ADD COLUMN `organization_id` VARCHAR(64) NULL,
  ADD COLUMN `version` INT NOT NULL DEFAULT 1,
  ADD INDEX `projects_organization_id_idx`(`organization_id`);
