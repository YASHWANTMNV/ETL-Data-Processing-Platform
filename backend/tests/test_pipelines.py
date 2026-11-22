import pandas as pd
import numpy as np
import pytest
from app.pipelines.missing_values import MissingValueHandler
from app.pipelines.duplicates import DuplicateDetector
from app.pipelines.data_types import DataTypeValidator
from app.pipelines.outliers import OutlierDetector
from app.pipelines.standardization import DataStandardization
from app.pipelines.validation import DataValidation


def test_missing_value_handler_imputation():
    """Tests median numeric and mode categorical imputation."""
    df = pd.DataFrame({
        "age": [20, np.nan, 30, 40],
        "category": ["A", "A", None, "B"],
        "status": ["active", "   ", "null", "inactive"]
    })
    pipeline = MissingValueHandler()
    res = pipeline.run(df, config={"numeric_imputation": "median", "categorical_imputation": "mode"})

    assert res.execution_status == "success"
    assert res.detected_count > 0
    assert res.modified_count > 0
    assert not res.df["age"].isna().any()
    # Age median of [20, 30, 40] is 30
    assert res.df.loc[1, "age"] == 30.0
    # Category mode of ['A', 'A', 'B'] is 'A'
    assert res.df.loc[2, "category"] == "A"
    # Status empty/'null' should be replaced
    assert not res.df["status"].isna().any()
    assert len(res.transformation_logs) > 0


def test_duplicate_detector():
    """Tests exact and key-based duplicate detection and quarantine."""
    df = pd.DataFrame({
        "id": [1, 2, 2, 3],
        "name": ["Alice", "Bob", "Bob", "Charlie"],
        "score": [10, 20, 20, 30]
    })
    pipeline = DuplicateDetector()
    res = pipeline.run(df, config={"action": "quarantine"})

    assert res.execution_status == "success"
    assert res.detected_count == 1
    assert res.removed_count == 1
    assert len(res.df) == 3
    assert len(res.quarantined_records) == 1
    assert "Duplicate record detected" in res.quarantined_records[0].quarantine_reason


def test_data_type_validator():
    """Tests conversion of numeric strings and dates with error logging."""
    df = pd.DataFrame({
        "salary": ["45000", "55000.5", "invalid_num"],
        "join_date": ["2023-01-15", "15/02/2023", "not_a_date"]
    })
    pipeline = DataTypeValidator()
    res = pipeline.run(df, config={"column_types": {"salary": "numeric", "join_date": "date"}})

    assert res.execution_status == "success"
    assert res.modified_count >= 2
    assert res.detected_count >= 2  # 2 failed conversions
    assert res.df.loc[0, "salary"] == 45000
    assert len(res.transformation_logs) > 0


def test_outlier_detector():
    """Tests IQR-based outlier detection without silent data deletion."""
    # 10 normal points around 10-20, and two extreme outliers
    values = [10, 11, 12, 12, 13, 14, 15, 15, 16, 17, 100, -50]
    df = pd.DataFrame({"metric": values})
    pipeline = OutlierDetector()
    res = pipeline.run(df, config={"iqr_multiplier": 1.5})

    assert res.execution_status == "success"
    assert res.flagged_count == 2
    # DataFrame rows must NOT be deleted (non-destructive)
    assert len(res.df) == len(values)
    assert "metric" in res.execution_details["outlier_columns"]


def test_data_standardization():
    """Tests whitespace trimming, casing, and category mappings."""
    df = pd.DataFrame({
        "gender": ["  m  ", "f", "Female", "M"],
        "city": ["  new york  ", "london", "PARIS", "tokyo"]
    })
    pipeline = DataStandardization()
    res = pipeline.run(df, config={
        "trim_strings": True,
        "category_mappings": {"gender": {"m": "Male", "f": "Female"}},
        "case_transformation": "title",
        "case_columns": ["city"]
    })

    assert res.execution_status == "success"
    assert res.modified_count > 0
    assert res.df.loc[0, "gender"] == "Male"
    assert res.df.loc[0, "city"] == "New York"
    assert len(res.transformation_logs) > 0


def test_data_validation_constraints():
    """Tests email regex and range validation with quarantine."""
    df = pd.DataFrame({
        "email": ["valid@test.com", "not_an_email", "another_bad@invalid", "good.user@domain.co"],
        "age": [25, 150, 30, 35]  # 150 violates max 120
    })
    pipeline = DataValidation()
    res = pipeline.run(df, config={
        "email_columns": ["email"],
        "range_constraints": {"age": {"min": 0, "max": 120}},
        "quarantine_invalid": True
    })

    assert res.execution_status == "success"
    assert res.detected_count >= 2
    assert len(res.quarantined_records) >= 2
    assert len(res.df) == 2  # Rows 0 and 3 are valid
