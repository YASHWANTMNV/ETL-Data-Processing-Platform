import pytest
from spark.quality.validator import RecordValidator
from spark.quality.metrics import QualityMetricsAggregator
from spark.transformations.cleaner import DataCleaner


def test_record_validator_partitioning():
    """Validates structural separation of valid vs rejected records."""
    cols = ["id", "amount", "currency"]
    validator = RecordValidator(expected_columns=cols)

    records = [
        ["1", "100.0", "USD"],  # valid
        ["2", "50.0"],           # rejected (missing column)
        [None, "", "   "],       # rejected (empty row)
        ["3", "200.0", "EUR"],  # valid
    ]

    valid, rejected = validator.partition_records(records)
    assert len(valid) == 2
    assert len(rejected) == 2
    assert rejected[0]["rejection_reason"].startswith("Column count mismatch")
    assert rejected[1]["rejection_reason"].startswith("Empty or all-null")


def test_data_cleaner_trimming_and_nulls():
    """Ensures string whitespace is trimmed and string nulls are coerced."""
    raw = {"name": "  Acme Corp  ", "status": "NULL", "count": 10}
    cleaned = DataCleaner.clean_record(raw)
    assert cleaned["name"] == "Acme Corp"
    assert cleaned["status"] is None
    assert cleaned["count"] == 10


def test_quality_metrics_aggregator():
    """Ensures accurate null count and duplicate detection."""
    cols = ["id", "category"]
    valid = [
        {"id": "1", "category": "A"},
        {"id": "1", "category": "A"},  # duplicate
        {"id": "2", "category": None}, # null
    ]
    rejected = [{"row_index": 4, "rejection_reason": "bad row"}]

    profile = QualityMetricsAggregator.compute_profile(valid, rejected, cols)
    assert profile["total_records"] == 4
    assert profile["valid_records"] == 3
    assert profile["rejected_records"] == 1
    assert profile["duplicate_rows"] == 1
    assert profile["missing_values_count"] == 1
    assert profile["column_statistics"]["category"]["null_count"] == 1
