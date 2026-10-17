from typing import List, Dict, Any


class QualityMetricsAggregator:
    """
    Computes quality profiles, null distributions, and duplicate counts.
    """

    @staticmethod
    def compute_profile(
        valid_records: List[Dict[str, Any]],
        rejected_records: List[Dict[str, Any]],
        columns: List[str]
    ) -> Dict[str, Any]:
        total_scanned = len(valid_records) + len(rejected_records)
        valid_count = len(valid_records)
        rejected_count = len(rejected_records)

        # Detect duplicate records
        seen_hashes = set()
        duplicate_count = 0
        for rec in valid_records:
            # Hash sorted tuple
            rec_tuple = tuple(sorted((k, str(v)) for k, v in rec.items()))
            if rec_tuple in seen_hashes:
                duplicate_count += 1
            else:
                seen_hashes.add(rec_tuple)

        # Column statistics
        col_stats: Dict[str, Any] = {}
        total_missing = 0

        for col in columns:
            null_count = 0
            distinct_values = set()
            for rec in valid_records:
                val = rec.get(col)
                if val is None or str(val).strip() == "" or str(val).lower() in ("null", "none", "nan"):
                    null_count += 1
                    total_missing += 1
                else:
                    distinct_values.add(str(val))

            null_pct = round((null_count / max(valid_count, 1)) * 100, 2)
            col_stats[col] = {
                "null_count": null_count,
                "null_percentage": null_pct,
                "approx_distinct_count": len(distinct_values),
            }

        return {
            "total_records": total_scanned,
            "valid_records": valid_count,
            "rejected_records": rejected_count,
            "duplicate_rows": duplicate_count,
            "missing_values_count": total_missing,
            "column_statistics": col_stats,
            "validation_rules_applied": {
                "structural_column_count": True,
                "empty_row_detection": True,
                "null_profiling": True,
            },
        }
