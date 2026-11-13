-- AlterTable: soporte para muros y volúmenes geométricos (line, rect, cyl, poly)
ALTER TABLE `project_walls`
  ADD COLUMN `shape_type` VARCHAR(20) NOT NULL DEFAULT 'line',
  ADD COLUMN `geometry` JSON NULL;
