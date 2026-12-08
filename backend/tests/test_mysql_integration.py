import tempfile
import uuid
from pathlib import Path

from sqlalchemy import text

from app.database import SessionLocal, check_db_connection, get_engine
from app.models.dataset import Dataset
from app.models.profiling import DatasetProfile
from app.models.quality_rule import QualityRule
from app.models.quality_rule_result import QualityAssessment
from app.schemas.quality_rules import QualityRuleCreate
from app.services.profiling_engine import ProfilingEngine
from app.services.quality_insights_service import QualityInsightsService
from app.services.quality_rules_engine import QualityRulesEngine
from app.services.quality_scoring_service import QualityScoringService


def test_mysql_live_schema_and_non_destructive_v2_roundtrip():
    """Verify real MySQL 8.0 tables, roundtrip persistence, and cleanup without altering existing records."""
    assert check_db_connection() is True, "Live MySQL connection failed"

    engine = get_engine()
    with engine.connect() as conn:
        tables = {r[0] for r in conn.execute(text("SHOW TABLES")).fetchall()}
        required_tables = {
            "datasets",
            "pipeline_registry",
            "pipeline_runs",
            "pipeline_run_details",
            "data_quality_reports",
            "transformation_logs",
            "quarantined_records",
            "dataset_profiles",
            "column_profiles",
            "quality_rules",
            "quality_assessments",
            "quality_rule_results",
        }
        assert required_tables.issubset(tables), f"Missing tables: {required_tables - tables}"

        baseline_datasets_count = conn.execute(text("SELECT COUNT(*) FROM datasets")).scalar()
        baseline_pipelines_count = conn.execute(text("SELECT COUNT(*) FROM pipeline_registry")).scalar()

    db = SessionLocal()
    test_ds_id = str(uuid.uuid4())
    created_rule_id = None
    tmp_csv = Path(tempfile.gettempdir()) / f"mysql_it_{test_ds_id}.csv"
    try:
        tmp_csv.write_text("emp_id,score\n101,95\n102,40\n", encoding="utf-8")
        test_ds = Dataset(
            id=test_ds_id,
            dataset_name=f"__mysql_it_{test_ds_id[:8]}",
            original_filename=tmp_csv.name,
            raw_file_path=str(tmp_csv),
            processed_file_path=None,
            file_format="csv",
            row_count=2,
            column_count=2,
            processing_status="uploaded",
        )
        db.add(test_ds)
        db.commit()

        # 1. Profile on real MySQL
        prof_engine = ProfilingEngine(db)
        profile = prof_engine.generate_profile(test_ds_id, profile_type="raw")
        assert profile.total_rows == 2
        assert profile.total_columns == 2
        assert db.query(DatasetProfile).filter(DatasetProfile.profile_id == profile.profile_id).count() == 1

        # 2. Rule creation + check on real MySQL
        rules_engine = QualityRulesEngine(db)
        rule = rules_engine.create_rule(
            QualityRuleCreate(
                dataset_id=test_ds_id,
                rule_name="IT Score >= 50",
                column_name="score",
                rule_type="RANGE",
                rule_config={"min": 50, "max": 100},
                severity="CRITICAL",
            )
        )
        created_rule_id = rule.rule_id
        check = rules_engine.execute_quality_check(
            dataset_id=test_ds_id,
            target_type="raw",
            profile_id=profile.profile_id,
            rule_ids=[created_rule_id],
        )
        assert check.overall_score == 50.0
        assert check.assessment_status == "ASSESSED"

        # 3. Scoring + Insights on real MySQL
        score = QualityScoringService(db).get_dataset_quality_score(test_ds_id)
        assert score.overall_score == 50.0
        insights = QualityInsightsService(db).generate_insights(test_ds_id)
        assert len(insights.insights) >= 1
    finally:
        # Clean up ONLY temporary integration test records (cascades cleanly)
        if created_rule_id:
            db.query(QualityRule).filter(QualityRule.rule_id == created_rule_id).delete()
        db.query(QualityAssessment).filter(QualityAssessment.dataset_id == test_ds_id).delete()
        db.query(Dataset).filter(Dataset.id == test_ds_id).delete()
        db.commit()
        db.close()
        if tmp_csv.exists():
            tmp_csv.unlink()

    # Confirm baseline counts untouched
    with engine.connect() as conn:
        after_datasets_count = conn.execute(text("SELECT COUNT(*) FROM datasets")).scalar()
        after_pipelines_count = conn.execute(text("SELECT COUNT(*) FROM pipeline_registry")).scalar()
        assert after_datasets_count == baseline_datasets_count
        assert after_pipelines_count == baseline_pipelines_count
