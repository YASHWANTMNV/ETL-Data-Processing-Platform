from typing import List, Dict, Any, Tuple


class RecordValidator:
    """
    Dataset-agnostic Record Validator.
    Applies generic schema conformance checks, null-constraint validation,
    and isolates rejected records with diagnostic failure reasons.
    """

    def __init__(self, expected_columns: List[str]):
        self.expected_columns = expected_columns
        self.expected_count = len(expected_columns)

    def validate_row(self, row: List[Any]) -> Tuple[bool, str]:
        """
        Validates a single record row against structural constraints.
        Returns: (is_valid: bool, rejection_reason: str)
        """
        # Column count mismatch check
        if len(row) != self.expected_count:
            return False, f"Column count mismatch: expected {self.expected_count}, found {len(row)}"

        # Empty row check
        if all(val is None or str(val).strip() == "" for val in row):
            return False, "Empty or all-null row"

        return True, ""

    def partition_records(
        self, records: List[List[Any]]
    ) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
        """
        Partitions records into valid dictionaries and rejected records with audit details.
        """
        valid_records = []
        rejected_records = []

        for row_idx, row in enumerate(records):
            is_valid, reason = self.validate_row(row)
            if is_valid:
                row_dict = {
                    col: row[i] if i < len(row) else None
                    for i, col in enumerate(self.expected_columns)
                }
                valid_records.append(row_dict)
            else:
                rejected_records.append({
                    "row_index": row_idx + 1,
                    "raw_data": str(row),
                    "rejection_reason": reason,
                })

        return valid_records, rejected_records
