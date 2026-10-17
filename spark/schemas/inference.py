import re
from typing import List, Dict, Any, Tuple


class SchemaInferenceEngine:
    """
    Dataset-agnostic Schema Inference Engine.
    Sanitizes arbitrary column identifiers into injection-safe SQL / warehouse column names
    and determines column data types.
    """

    @staticmethod
    def sanitize_column_name(raw_name: str, index: int = 0) -> str:
        """
        Sanitizes raw CSV column names into valid, clean SQL identifiers:
          - Replaces spaces, dashes, dots, and special characters with underscores
          - Lowercases identifier
          - Ensures identifier starts with a letter or underscore
          - Prevents empty names by falling back to col_<index>
        """
        if not raw_name or not raw_name.strip():
            return f"col_{index + 1}"

        clean = raw_name.strip().lower()
        # Replace non-alphanumeric chars with underscores
        clean = re.sub(r"[^a-z0-9_]", "_", clean)
        # Collapse multiple underscores
        clean = re.sub(r"_+", "_", clean)
        # Strip leading/trailing underscores
        clean = clean.strip("_")

        # If starts with a number, prepend underscore
        if clean and clean[0].isdigit():
            clean = f"c_{clean}"

        return clean or f"col_{index + 1}"

    @classmethod
    def sanitize_header_list(cls, headers: List[str]) -> List[str]:
        """
        Deduplicates and sanitizes a list of CSV header columns.
        E.g. ['Name', 'Name', 'Age 1'] -> ['name', 'name_2', 'age_1']
        """
        seen: Dict[str, int] = {}
        sanitized = []

        for idx, h in enumerate(headers):
            clean_name = cls.sanitize_column_name(h, idx)
            if clean_name in seen:
                seen[clean_name] += 1
                deduped = f"{clean_name}_{seen[clean_name]}"
                sanitized.append(deduped)
            else:
                seen[clean_name] = 1
                sanitized.append(clean_name)

        return sanitized

    @staticmethod
    def infer_primitive_type(sample_values: List[str]) -> str:
        """
        Heuristic type detection for string sample values.
        Supports: integer, float, boolean, date, timestamp, string.
        """
        non_null = [v.strip() for v in sample_values if v and v.strip() and v.strip().lower() not in ("null", "none", "nan", "")]
        if not non_null:
            return "string"

        # Check integer
        if all(re.match(r"^-?\d+$", v) for v in non_null):
            return "integer"

        # Check float
        if all(re.match(r"^-?\d+\.\d+$", v) for v in non_null):
            return "float"

        # Check boolean
        if all(v.lower() in ("true", "false", "0", "1", "t", "f", "yes", "no") for v in non_null):
            return "boolean"

        # Check date (YYYY-MM-DD)
        if all(re.match(r"^\d{4}-\d{2}-\d{2}$", v) for v in non_null):
            return "date"

        # Check timestamp
        if all(re.match(r"^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}", v) for v in non_null):
            return "timestamp"

        return "string"
