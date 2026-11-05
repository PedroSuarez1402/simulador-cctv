-- CreateTable
CREATE TABLE `usuarios` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(191) NOT NULL,
    `nombre` VARCHAR(150) NOT NULL,
    `foto_url` VARCHAR(500) NULL,
    `cargo` VARCHAR(120) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `google_sub` VARCHAR(100) NULL,
    `password_hash` VARCHAR(255) NULL,
    `ultimo_acceso` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `usuarios_email_key`(`email`),
    UNIQUE INDEX `usuarios_google_sub_key`(`google_sub`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `camera_catalog` (
    `id` VARCHAR(64) NOT NULL,
    `brand` VARCHAR(80) NOT NULL,
    `model` VARCHAR(120) NOT NULL,
    `category` VARCHAR(30) NOT NULL,
    `megapixels` DECIMAL(5, 2) NOT NULL,
    `lens_spec` VARCHAR(60) NOT NULL,
    `default_focal_mm` DECIMAL(5, 2) NOT NULL,
    `sensor_format_label` VARCHAR(30) NOT NULL,
    `sensor_width_mm` DECIMAL(5, 2) NOT NULL,
    `sensor_height_mm` DECIMAL(5, 2) NOT NULL,
    `default_reach_m` DECIMAL(6, 2) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `projects` (
    `id` VARCHAR(64) NOT NULL,
    `user_id` BIGINT NULL,
    `name` VARCHAR(150) NOT NULL,
    `author` VARCHAR(120) NULL,
    `organization` VARCHAR(150) NULL,
    `notes` TEXT NULL,
    `floor_plan_name` VARCHAR(255) NULL,
    `floor_plan_data_url` LONGTEXT NULL,
    `floor_plan_width_px` INTEGER NOT NULL DEFAULT 0,
    `floor_plan_height_px` INTEGER NOT NULL DEFAULT 0,
    `floor_plan_scale_px_per_meter` DECIMAL(10, 4) NOT NULL DEFAULT 50.0000,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `project_cameras` (
    `id` VARCHAR(64) NOT NULL,
    `project_id` VARCHAR(64) NOT NULL,
    `catalog_id` VARCHAR(64) NULL,
    `name` VARCHAR(100) NOT NULL,
    `brand` VARCHAR(80) NOT NULL,
    `model` VARCHAR(120) NOT NULL,
    `x_meters` DECIMAL(10, 4) NOT NULL,
    `y_meters` DECIMAL(10, 4) NOT NULL,
    `mount_height_m` DECIMAL(6, 2) NOT NULL,
    `pan_deg` DECIMAL(6, 2) NOT NULL,
    `tilt_deg` DECIMAL(6, 2) NOT NULL,
    `focal_length_mm` DECIMAL(6, 2) NOT NULL,
    `lens_spec` VARCHAR(60) NOT NULL,
    `sensor_width_mm` DECIMAL(6, 2) NOT NULL,
    `sensor_height_mm` DECIMAL(6, 2) NOT NULL,
    `megapixels` DECIMAL(5, 2) NOT NULL,
    `max_reach_m` DECIMAL(6, 2) NOT NULL,
    `color_hex` VARCHAR(10) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `project_walls` (
    `id` VARCHAR(64) NOT NULL,
    `project_id` VARCHAR(64) NOT NULL,
    `x1_meters` DECIMAL(10, 4) NOT NULL,
    `y1_meters` DECIMAL(10, 4) NOT NULL,
    `x2_meters` DECIMAL(10, 4) NOT NULL,
    `y2_meters` DECIMAL(10, 4) NOT NULL,
    `height_m` DECIMAL(6, 2) NOT NULL,
    `thickness_m` DECIMAL(6, 2) NOT NULL,
    `wall_type` VARCHAR(20) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `project_scene_objects` (
    `id` VARCHAR(64) NOT NULL,
    `project_id` VARCHAR(64) NOT NULL,
    `type` VARCHAR(50) NOT NULL,
    `label` VARCHAR(100) NOT NULL,
    `glb_url` VARCHAR(255) NOT NULL,
    `x_meters` DECIMAL(10, 4) NOT NULL,
    `y_meters` DECIMAL(10, 4) NOT NULL,
    `width_m` DECIMAL(6, 2) NOT NULL,
    `depth_m` DECIMAL(6, 2) NOT NULL,
    `height_m` DECIMAL(6, 2) NOT NULL,
    `rotation_deg` DECIMAL(6, 2) NOT NULL,
    `blocks_vision` BOOLEAN NOT NULL DEFAULT true,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `projects` ADD CONSTRAINT `projects_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_cameras` ADD CONSTRAINT `project_cameras_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_walls` ADD CONSTRAINT `project_walls_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_scene_objects` ADD CONSTRAINT `project_scene_objects_project_id_fkey` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
