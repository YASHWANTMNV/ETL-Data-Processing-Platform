-- =============================================================================
-- ETL Data Processing Platform - MySQL Relational Schema
-- Compatible with MySQL 8.0+
-- =============================================================================

CREATE DATABASE IF NOT EXISTS `etl_platform` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `etl_platform`;

-- 1. datasets Table
CREATE TABLE IF NOT EXISTS `datasets` (
    `id` VARCHAR(36) NOT NULL,
    `dataset_name` VARCHAR(255) NOT NULL,
    `original_filename` VARCHAR(255) NOT NULL,
    `raw_file_path` VARCHAR(500) NOT NULL,
    `processed_file_path` VARCHAR(500) DEFAULT NULL,
    `file_format` VARCHAR(20) NOT NULL COMMENT 'csv, xlsx, etc.',
    `row_count` BIGINT DEFAULT NULL,
    `column_count` INT DEFAULT NULL,
    `upload_timestamp` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `processing_status` VARCHAR(50) NOT NULL DEFAULT 'uploaded' COMMENT 'uploaded, processing, completed, failed',
    PRIMARY KEY (`id`),
    INDEX `idx_datasets_status` (`processing_status`),
    INDEX `idx_datasets_upload_time` (`upload_timestamp`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. pipeline_registry Table
CREATE TABLE IF NOT EXISTS `pipeline_registry` (
    `id` VARCHAR(36) NOT NULL,
    `pipeline_name` VARCHAR(100) NOT NULL,
    `description` TEXT DEFAULT NULL,
    `module_name` VARCHAR(100) NOT NULL UNIQUE,
    `enabled` TINYINT(1) NOT NULL DEFAULT 1,
    `execution_order` INT NOT NULL,
    `configuration` JSON DEFAULT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    INDEX `idx_pipeline_order` (`execution_order`),
    INDEX `idx_pipeline_enabled` (`enabled`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. pipeline_runs Table
CREATE TABLE IF NOT EXISTS `pipeline_runs` (
    `id` VARCHAR(36) NOT NULL,
    `dataset_id` VARCHAR(36) NOT NULL,
    `status` VARCHAR(50) NOT NULL DEFAULT 'queued' COMMENT 'queued, running, completed, failed',
    `started_at` DATETIME DEFAULT NULL,
    `completed_at` DATETIME DEFAULT NULL,
    `execution_duration` FLOAT DEFAULT NULL,
    `error_message` TEXT DEFAULT NULL,
    PRIMARY KEY (`id`),
    CONSTRAINT `fk_runs_dataset` FOREIGN KEY (`dataset_id`) REFERENCES `datasets` (`id`) ON DELETE CASCADE,
    INDEX `idx_runs_dataset` (`dataset_id`),
    INDEX `idx_runs_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. pipeline_run_details Table
CREATE TABLE IF NOT EXISTS `pipeline_run_details` (
    `id` VARCHAR(36) NOT NULL,
    `run_id` VARCHAR(36) NOT NULL,
    `pipeline_id` VARCHAR(36) NOT NULL,
    `detected_count` INT NOT NULL DEFAULT 0,
    `modified_count` INT NOT NULL DEFAULT 0,
    `removed_count` INT NOT NULL DEFAULT 0,
    `flagged_count` INT NOT NULL DEFAULT 0,
    `execution_status` VARCHAR(50) NOT NULL DEFAULT 'success' COMMENT 'success, failed, skipped',
    `execution_details` JSON DEFAULT NULL,
    PRIMARY KEY (`id`),
    CONSTRAINT `fk_details_run` FOREIGN KEY (`run_id`) REFERENCES `pipeline_runs` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_details_pipeline` FOREIGN KEY (`pipeline_id`) REFERENCES `pipeline_registry` (`id`) ON DELETE CASCADE,
    INDEX `idx_details_run` (`run_id`),
    INDEX `idx_details_pipeline` (`pipeline_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. data_quality_reports Table
CREATE TABLE IF NOT EXISTS `data_quality_reports` (
    `id` VARCHAR(36) NOT NULL,
    `dataset_id` VARCHAR(36) NOT NULL,
    `run_id` VARCHAR(36) NOT NULL,
    `original_rows` BIGINT NOT NULL DEFAULT 0,
    `final_rows` BIGINT NOT NULL DEFAULT 0,
    `original_columns` INT NOT NULL DEFAULT 0,
    `final_columns` INT NOT NULL DEFAULT 0,
    `missing_values_detected` INT NOT NULL DEFAULT 0,
    `duplicates_detected` INT NOT NULL DEFAULT 0,
    `invalid_values_detected` INT NOT NULL DEFAULT 0,
    `outliers_detected` INT NOT NULL DEFAULT 0,
    `quality_summary` JSON DEFAULT NULL,
    `report_path` VARCHAR(500) DEFAULT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    CONSTRAINT `fk_reports_dataset` FOREIGN KEY (`dataset_id`) REFERENCES `datasets` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_reports_run` FOREIGN KEY (`run_id`) REFERENCES `pipeline_runs` (`id`) ON DELETE CASCADE,
    INDEX `idx_reports_dataset` (`dataset_id`),
    INDEX `idx_reports_run` (`run_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. transformation_logs Table
CREATE TABLE IF NOT EXISTS `transformation_logs` (
    `id` VARCHAR(36) NOT NULL,
    `dataset_id` VARCHAR(36) NOT NULL,
    `run_id` VARCHAR(36) NOT NULL,
    `pipeline_id` VARCHAR(36) NOT NULL,
    `column_name` VARCHAR(100) NOT NULL,
    `row_identifier` VARCHAR(100) NOT NULL,
    `original_value` TEXT DEFAULT NULL,
    `corrected_value` TEXT DEFAULT NULL,
    `transformation_reason` VARCHAR(255) NOT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    CONSTRAINT `fk_logs_dataset` FOREIGN KEY (`dataset_id`) REFERENCES `datasets` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_logs_run` FOREIGN KEY (`run_id`) REFERENCES `pipeline_runs` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_logs_pipeline` FOREIGN KEY (`pipeline_id`) REFERENCES `pipeline_registry` (`id`) ON DELETE CASCADE,
    INDEX `idx_logs_dataset` (`dataset_id`),
    INDEX `idx_logs_run` (`run_id`),
    INDEX `idx_logs_pipeline` (`pipeline_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. quarantined_records Table
CREATE TABLE IF NOT EXISTS `quarantined_records` (
    `id` VARCHAR(36) NOT NULL,
    `dataset_id` VARCHAR(36) NOT NULL,
    `run_id` VARCHAR(36) NOT NULL,
    `original_record` JSON NOT NULL,
    `quarantine_reason` TEXT NOT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    CONSTRAINT `fk_quarantine_dataset` FOREIGN KEY (`dataset_id`) REFERENCES `datasets` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_quarantine_run` FOREIGN KEY (`run_id`) REFERENCES `pipeline_runs` (`id`) ON DELETE CASCADE,
    INDEX `idx_quarantine_dataset` (`dataset_id`),
    INDEX `idx_quarantine_run` (`run_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- Initial Pipeline Registry Seed Data
-- =============================================================================
INSERT INTO `pipeline_registry` (`id`, `pipeline_name`, `description`, `module_name`, `enabled`, `execution_order`, `configuration`, `created_at`)
VALUES
    ('pipe-missing-val', 'Missing Value Handler', 'Detects missing values column-wise and applies mean, median, mode imputation or constant replacement.', 'missing_values', 1, 1, '{"numeric_imputation": "median", "categorical_imputation": "mode", "drop_threshold_pct": null}', NOW()),
    ('pipe-duplicates', 'Duplicate Detector', 'Identifies exact and key-based duplicate records, reporting counts and quarantining duplicates.', 'duplicates', 1, 2, '{"key_columns": [], "action": "quarantine"}', NOW()),
    ('pipe-data-types', 'Data Type Validator', 'Infers and converts columns to correct primitive types (integers, floats, dates) tracking failed coercions.', 'data_types', 1, 3, '{"date_formats": ["%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y"], "strict_numeric": false}', NOW()),
    ('pipe-outliers', 'Outlier Detector', 'Flags numeric anomalies using IQR method without silent data deletion.', 'outliers', 1, 4, '{"iqr_multiplier": 1.5, "flag_only": true}', NOW()),
    ('pipe-standardize', 'Data Standardization', 'Trims whitespace, unifies string casing, and standardizes categorical representations.', 'standardization', 1, 5, '{"trim_strings": true, "case_transformation": null, "category_mappings": {}}', NOW()),
    ('pipe-validation', 'Data Validation', 'Enforces null constraints, range limits, and regex format validations (e.g. email).', 'validation', 1, 6, '{"required_columns": [], "range_constraints": {}, "email_columns": []}', NOW())
ON DUPLICATE KEY UPDATE
    `pipeline_name` = VALUES(`pipeline_name`),
    `description` = VALUES(`description`),
    `execution_order` = VALUES(`execution_order`);
