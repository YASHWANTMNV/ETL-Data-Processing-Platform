import re
import csv
import io
import uuid
from pathlib import Path
from typing import Tuple, List, Optional
import pandas as pd
from fastapi import HTTPException, status
from app.config import settings


def sanitize_filename(filename: str) -> str:
    """
    Sanitizes filename to prevent directory traversal and filesystem attacks.
    Preserves valid basename with allowed extensions.
    """
    # Extract only basename (handles Windows and POSIX path separators)
    clean = Path(filename).name
    # Strip dangerous characters
    clean = re.sub(r'[^a-zA-Z0-9_.-]', '_', clean)
    # Collapse duplicate underscores
    clean = re.sub(r'_+', '_', clean).strip('_')
    if not clean:
        clean = "dataset.csv"
    return clean


def is_allowed_file(filename: str) -> bool:
    """Checks if file has an allowed extension (.csv, .xlsx)."""
    suffix = Path(filename).suffix.lower()
    return suffix in settings.ALLOWED_EXTENSIONS


def get_file_format(filename: str) -> str:
    """Returns 'csv' or 'xlsx'."""
    suffix = Path(filename).suffix.lower()
    if suffix in (".xlsx", ".xls"):
        return "xlsx"
    return "csv"


def read_dataset_into_df(file_path: Path) -> pd.DataFrame:
    """
    Reads CSV or Excel file safely into a pandas DataFrame.
    Detects delimiter and character encoding for CSVs.
    """
    suffix = file_path.suffix.lower()
    if suffix in (".xlsx", ".xls"):
        return pd.read_excel(file_path, engine="openpyxl")

    # CSV reading with delimiter & encoding auto-detection
    encodings_to_try = ["utf-8", "utf-8-sig", "latin1", "cp1252"]
    sample_bytes = file_path.read_bytes()[:8192]

    delimiter = ","
    for enc in encodings_to_try:
        try:
            text_sample = sample_bytes.decode(enc)
            sniffer = csv.Sniffer()
            dialect = sniffer.sniff(text_sample)
            delimiter = dialect.delimiter
            break
        except Exception:
            continue

    for enc in encodings_to_try:
        try:
            df = pd.read_csv(file_path, delimiter=delimiter, encoding=enc, low_memory=False)
            return df
        except Exception:
            continue

    # Fallback default read
    return pd.read_csv(file_path, low_memory=False)


def save_dataset_from_df(df: pd.DataFrame, file_path: Path) -> None:
    """Writes DataFrame to CSV format."""
    file_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(file_path, index=False, encoding="utf-8")
