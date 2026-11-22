from app.db.models.dataset import Dataset
from app.db.models.dataset_schema import DatasetSchemaVersion
from app.db.models.pipeline_run import PipelineRun
from app.db.models.pipeline_job import PipelineJob
from app.db.models.task_log import PipelineTaskLog
from app.db.models.quality_report import DataQualityReport


def test_safe_table_name_generation():
    """Ensures deterministic, SQL injection safe warehouse table names."""
    uuid_str = "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
    table_name = Dataset.generate_safe_table_name(uuid_str)
    assert table_name.startswith("wh_ds_")
    assert "-" not in table_name
    assert table_name.isidentifier()


def test_database_model_relationships(db_session):
    """Creates a Dataset and associated child records to verify foreign keys & cascades."""
    dataset = Dataset(
        name="Telemetry Data",
        original_filename="telemetry.csv",
        file_size_bytes=1048576,
        raw_storage_path="telemetry-id/original/telemetry.csv",
        status="uploaded"
    )
    db_session.add(dataset)
    db_session.commit()
    db_session.refresh(dataset)

    assert dataset.id is not None

    # Schema
    schema = DatasetSchemaVersion(
        dataset_id=dataset.id,
        version_number=1,
        schema_definition={"columns": [{"name": "device_id", "data_type": "string"}]},
        detected_delimiter=",",
        detected_encoding="utf-8"
    )
    db_session.add(schema)

    # Pipeline Run
    run = PipelineRun(
        dataset_id=dataset.id,
        status="queued",
        trigger_type="manual"
    )
    db_session.add(run)
    db_session.commit()
    db_session.refresh(run)

    # Pipeline Job
    job = PipelineJob(
        run_id=run.id,
        dataset_id=dataset.id,
        status="queued",
        priority=10
    )
    db_session.add(job)
    db_session.commit()
    db_session.refresh(job)

    # Task Log
    task = PipelineTaskLog(
        run_id=run.id,
        task_name="ingest_raw_data",
        status="running"
    )
    db_session.add(task)

    # Quality Report
    report = DataQualityReport(
        dataset_id=dataset.id,
        run_id=run.id,
        total_records=1000,
        valid_records=980,
        rejected_records=20,
        duplicate_rows=5,
        missing_values_count=15,
        column_statistics={"device_id": {"null_count": 0}},
        validation_rules_applied={"non_null": ["device_id"]}
    )
    db_session.add(report)
    db_session.commit()

    # Query back
    fetched = db_session.get(Dataset, dataset.id)
    assert len(fetched.schema_versions) == 1
    assert len(fetched.pipeline_runs) == 1
    assert len(fetched.quality_reports) == 1
    assert fetched.pipeline_runs[0].job.status == "queued"
    assert fetched.pipeline_runs[0].task_logs[0].task_name == "ingest_raw_data"
