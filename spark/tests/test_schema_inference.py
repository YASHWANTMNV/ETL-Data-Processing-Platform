import pytest
from spark.schemas.inference import SchemaInferenceEngine


def test_sanitize_column_name():
    """Tests that column names are transformed into safe SQL identifiers."""
    assert SchemaInferenceEngine.sanitize_column_name("Total Revenue ($)") == "total_revenue"
    assert SchemaInferenceEngine.sanitize_column_name("  User ID  ") == "user_id"
    assert SchemaInferenceEngine.sanitize_column_name("1st_quarter") == "c_1st_quarter"
    assert SchemaInferenceEngine.sanitize_column_name("") == "col_1"


def test_sanitize_header_list_deduplication():
    """Ensures duplicate column headers in CSV are made distinct."""
    headers = ["Email", "Email", "First Name", "Email"]
    sanitized = SchemaInferenceEngine.sanitize_header_list(headers)
    assert sanitized == ["email", "email_2", "first_name", "email_3"]


def test_infer_primitive_type():
    """Tests heuristic primitive type inference."""
    # Integer
    assert SchemaInferenceEngine.infer_primitive_type(["10", "25", "999", ""]) == "integer"
    # Float
    assert SchemaInferenceEngine.infer_primitive_type(["10.5", "25.0", "-4.2"]) == "float"
    # Boolean
    assert SchemaInferenceEngine.infer_primitive_type(["true", "false", "TRUE"]) == "boolean"
    # Date
    assert SchemaInferenceEngine.infer_primitive_type(["2026-01-01", "2026-12-31"]) == "date"
    # String
    assert SchemaInferenceEngine.infer_primitive_type(["Acme Corp", "Beta LLC"]) == "string"
