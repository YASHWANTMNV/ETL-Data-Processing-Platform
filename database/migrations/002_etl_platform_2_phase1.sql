-- =============================================================================
-- ETL Platform 2.0 - Phase 1 Additive Database Migration
-- Compatible with MySQL 8.0+ (Preserves all existing tables and data)
-- =============================================================================

USE `etl_platform`;

-- Table 1: dataset_profiles
CREATE TABLE IF NOT EXISTS `dataset_profiles` (
    `profile_id` VARCHAR(36) NOT NULL,
    `dataset_id` VARCHAR(36) NOT NULL,
    `run_id` VARCHAR(36) DEFAULT NULL,
    `profile_type` VARCHAR(20) NOT NULL DEFAULT 'raw' COMMENT 'raw or processed',
    `source_file_size` BIGINT NOT NULL DEFAULT 0,
    `total_rows` BIGINT NOT NULL DEFAULT 0,
    `total_columns` INT NOT NULL DEFAULT 0,
    `total_nulls` BIGINT NOT NULL DEFAULT 0,
    `missing_percentage` FLOAT NOT NULL DEFAULT 0.0,
    `duplicate_rows` BIGINT NOT NULL DEFAULT 0,
    `empty_columns_count` INT NOT NULL DEFAULT 0,
    `constant_columns_count` INT NOT NULL DEFAULT 0,
    `sampled` TINYINT(1) NOT NULL DEFAULT 0,
    `sampling_methodology` VARCHAR(255) DEFAULT NULL,
    `profile_summary` JSON DEFAULT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`profile_id`),
    CONSTRAINT `fk_profiles_dataset` FOREIGN KEY (`dataset_id`) REFERENCES `datasets` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_profiles_run` FOREIGN KEY (`run_id`) REFERENCES `pipeline_runs` (`id`) ON DELETE SET NULL,
    INDEX `idx_profiles_dataset` (`dataset_id`),
    INDEX `idx_profiles_type` (`profile_type`),
    INDEX `idx_profiles_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 2: column_profiles
CREATE TABLE IF NOT EXISTS `column_profiles` (
    `id` VARCHAR(36) NOT NULL,
    `profile_id` VARCHAR(36) NOT NULL,
    `column_name` VARCHAR(255) NOT NULL,
    `inferred_type` VARCHAR(50) NOT NULL,
    `null_count` BIGINT NOT NULL DEFAULT 0,
    `null_percentage` FLOAT NOT NULL DEFAULT 0.0,
    `unique_count` BIGINT NOT NULL DEFAULT 0,
    `unique_percentage` FLOAT NOT NULL DEFAULT 0.0,
    `empty_string_count` BIGINT NOT NULL DEFAULT 0,
    `min_value` VARCHAR(255) DEFAULT NULL,
    `max_value` VARCHAR(255) DEFAULT NULL,
    `mean_value` DOUBLE DEFAULT NULL,
    `median_value` DOUBLE DEFAULT NULL,
    `std_deviation` DOUBLE DEFAULT NULL,
    `q1_value` DOUBLE DEFAULT NULL,
    `q3_value` DOUBLE DEFAULT NULL,
    `is_constant` TINYINT(1) NOT NULL DEFAULT 0,
    `additional_stats` JSON DEFAULT NULL,
    PRIMARY KEY (`id`),
    CONSTRAINT `fk_col_profiles_profile` FOREIGN KEY (`profile_id`) REFERENCES `dataset_profiles` (`profile_id`) ON DELETE CASCADE,
    UNIQUE KEY `uq_profile_column` (`profile_id`, `column_name`),
    INDEX `idx_col_profiles_profile` (`profile_id`),
    INDEX `idx_col_profiles_type` (`inferred_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 3: quality_rules
CREATE TABLE IF NOT EXISTS `quality_rules` (
    `rule_id` VARCHAR(36) NOT NULL,
    `dataset_id` VARCHAR(36) DEFAULT NULL COMMENT 'NULL indicates a reusable global rule',
    `rule_name` VARCHAR(150) NOT NULL,
    `column_name` VARCHAR(255) NOT NULL,
    `rule_type` VARCHAR(50) NOT NULL COMMENT 'NOT_NULL, UNIQUE, RANGE, REGEX, DATA_TYPE, MIN_LENGTH, MAX_LENGTH, ALLOWED_VALUES',
    `rule_config` JSON DEFAULT NULL,
    `severity` VARCHAR(20) NOT NULL DEFAULT 'WARNING' COMMENT 'CRITICAL, WARNING, INFO',
    `enabled` TINYINT(1) NOT NULL DEFAULT 1,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`rule_id`),
    CONSTRAINT `fk_qrules_dataset` FOREIGN KEY (`dataset_id`) REFERENCES `datasets` (`id`) ON DELETE CASCADE,
    INDEX `idx_qrules_dataset_enabled` (`dataset_id`, `enabled`),
    INDEX `idx_qrules_severity` (`severity`),
    INDEX `idx_qrules_type` (`rule_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 4: quality_assessments
CREATE TABLE IF NOT EXISTS `quality_assessments` (
    `assessment_id` VARCHAR(36) NOT NULL,
    `dataset_id` VARCHAR(36) NOT NULL,
    `profile_id` VARCHAR(36) DEFAULT NULL,
    `target_type` VARCHAR(20) NOT NULL DEFAULT 'raw',
    `total_rules` INT NOT NULL DEFAULT 0,
    `successful_rules` INT NOT NULL DEFAULT 0,
    `failed_execution_rules` INT NOT NULL DEFAULT 0,
    `total_records_evaluated` BIGINT NOT NULL DEFAULT 0,
    `overall_score` FLOAT DEFAULT NULL,
    `assessment_status` VARCHAR(40) NOT NULL DEFAULT 'NOT_ASSESSED' COMMENT 'ASSESSED, NOT_ASSESSED, ASSESSMENT_ERROR',
    `assessment_summary` JSON DEFAULT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`assessment_id`),
    CONSTRAINT `fk_qassess_dataset` FOREIGN KEY (`dataset_id`) REFERENCES `datasets` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_qassess_profile` FOREIGN KEY (`profile_id`) REFERENCES `dataset_profiles` (`profile_id`) ON DELETE SET NULL,
    INDEX `idx_qassess_dataset` (`dataset_id`),
    INDEX `idx_qassess_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 5: quality_rule_results
CREATE TABLE IF NOT EXISTS `quality_rule_results` (
    `result_id` VARCHAR(36) NOT NULL,
    `rule_id` VARCHAR(36) NOT NULL,
    `dataset_id` VARCHAR(36) NOT NULL,
    `profile_id` VARCHAR(36) DEFAULT NULL,
    `run_id` VARCHAR(36) DEFAULT NULL,
    `assessment_id` VARCHAR(36) DEFAULT NULL,
    `target_type` VARCHAR(20) NOT NULL DEFAULT 'raw',
    `total_evaluated` BIGINT NOT NULL DEFAULT 0,
    `passed_count` BIGINT NOT NULL DEFAULT 0,
    `failed_count` BIGINT NOT NULL DEFAULT 0,
    `pass_percentage` FLOAT NOT NULL DEFAULT 0.0,
    `failure_percentage` FLOAT NOT NULL DEFAULT 0.0,
    `execution_status` VARCHAR(30) NOT NULL DEFAULT 'success' COMMENT 'success, error, skipped',
    `execution_message` TEXT DEFAULT NULL,
    `failed_samples` JSON DEFAULT NULL,
    `execution_duration` FLOAT NOT NULL DEFAULT 0.0,
    `executed_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`result_id`),
    CONSTRAINT `fk_qresults_rule` FOREIGN KEY (`rule_id`) REFERENCES `quality_rules` (`rule_id`) ON DELETE CASCADE,
    CONSTRAINT `fk_qresults_dataset` FOREIGN KEY (`dataset_id`) REFERENCES `datasets` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_qresults_profile` FOREIGN KEY (`profile_id`) REFERENCES `dataset_profiles` (`profile_id`) ON DELETE SET NULL,
    CONSTRAINT `fk_qresults_run` FOREIGN KEY (`run_id`) REFERENCES `pipeline_runs` (`id`) ON DELETE SET NULL,
    CONSTRAINT `fk_qresults_assessment` FOREIGN KEY (`assessment_id`) REFERENCES `quality_assessments` (`assessment_id`) ON DELETE SET NULL,
    INDEX `idx_qresults_dataset` (`dataset_id`),
    INDEX `idx_qresults_rule` (`rule_id`),
    INDEX `idx_qresults_assessment` (`assessment_id`),
    INDEX `idx_qresults_executed` (`executed_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
