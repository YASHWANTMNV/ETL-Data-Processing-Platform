from typing import List, Dict, Any


class DataCleaner:
    """
    Standardizes raw generic strings, trims whitespace, and normalizes null representations.
    """

    @staticmethod
    def clean_record(record: Dict[str, Any]) -> Dict[str, Any]:
        cleaned = {}
        for k, v in record.items():
            if isinstance(v, str):
                trimmed = v.strip()
                if trimmed.lower() in ("null", "none", "nan", "n/a", ""):
                    cleaned[k] = None
                else:
                    cleaned[k] = trimmed
            else:
                cleaned[k] = v
        return cleaned

    @classmethod
    def clean_batch(cls, records: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        return [cls.clean_record(r) for r in records]
