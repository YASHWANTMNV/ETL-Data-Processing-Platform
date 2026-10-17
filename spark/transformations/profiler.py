from typing import List, Dict, Any
from spark.schemas.inference import SchemaInferenceEngine
from spark.quality.metrics import QualityMetricsAggregator


class DatasetProfiler:
    """
    Profiles incoming generic datasets to infer schemas, cardinalities, and data distributions.
    """

    @staticmethod
    def profile_dataset(
        headers: List[str],
        sample_rows: List[List[str]]
    ) -> Dict[str, Any]:
        sanitized_headers = SchemaInferenceEngine.sanitize_header_list(headers)
        
        column_types = {}
        for idx, col in enumerate(sanitized_headers):
            samples = [row[idx] for row in sample_rows if idx < len(row)]
            inferred = SchemaInferenceEngine.infer_primitive_type(samples)
            column_types[col] = inferred

        return {
            "columns": [
                {"name": col, "data_type": column_types[col], "nullable": True}
                for col in sanitized_headers
            ],
            "total_columns": len(sanitized_headers),
        }
