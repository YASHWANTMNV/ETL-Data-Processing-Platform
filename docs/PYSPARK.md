# PySpark Transformation & Profiling Foundation

## 1. Overview
**PySpark** handles large-scale data cleansing, schema inference, rule-based record validation, and output partitioning for generic CSV files.

---

## 2. Module Directory Structure

```
spark/
├── jobs/
│   └── generic_etl_job.py          # CLI entrypoint for batch execution
├── schemas/
│   └── inference.py                # Column sanitization & heuristic typing
├── quality/
│   ├── validator.py                # Row-level validation & partitioning
│   └── metrics.py                  # Profiling, duplicate detection & null stats
├── transformations/
│   ├── cleaner.py                  # Standard string normalization & null coercion
│   └── profiler.py                 # Multi-column statistical profiler
└── tests/
    ├── test_schema_inference.py    # Schema inference unit tests
    └── test_validator.py           # Record validation unit tests
```

---

## 3. Core Engine Components

### A. SchemaInferenceEngine (`spark/schemas/inference.py`)
- Sanitizes incoming column headers to prevent SQL injection:
  - Trims whitespace
  - Replaces non-alphanumeric characters with underscores
  - Enforces valid leading identifiers (prepends `c_` if column starts with a digit)
  - Deduplicates identical headers (e.g. `col`, `col_2`, `col_3`)
- Infers primitive data types (`integer`, `float`, `boolean`, `date`, `timestamp`, `string`).

### B. RecordValidator (`spark/quality/validator.py`)
- Partitions records into:
  - **Valid Records:** Rows conforming to expected column counts and structural integrity.
  - **Rejected Records:** Quarantined rows with diagnostic reasons (e.g. column count mismatch, empty row).

### C. QualityMetricsAggregator (`spark/quality/metrics.py`)
- Measures:
  - Total scanned vs. valid vs. rejected count
  - Deduplication: Exact row duplicate counts
  - Column null counts and null percentages
  - Approximate distinct cardinality

---

## 4. Extension Points for Claude Code

In Phase 2, Claude Code will extend this foundation with:
1. Native Spark DataFrame reader with configurable CSV options (`inferSchema=true`, `mode="PERMISSIVE"`, `columnNameOfCorruptRecord`).
2. JDBC driver connection for high-throughput parallel writing into Supabase PostgreSQL.
3. Advanced Great Expectations or custom rule definitions configured per dataset.
