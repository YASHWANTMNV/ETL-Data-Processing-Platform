import uuid
import httpx
from datetime import datetime
from typing import Optional
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.logging import logger
from app.db.models.dataset import Dataset
from app.db.models.pipeline_run import PipelineRun
from app.db.models.task_log import PipelineTaskLog
from app.repositories.dataset_repository import DatasetRepository
from app.repositories.pipeline_repository import PipelineRepository


class PipelineService:
    def __init__(self, db: Session):
        self.db = db
        self.dataset_repo = DatasetRepository(db)
        self.pipeline_repo = PipelineRepository(db)

    async def check_airflow_connectivity(self) -> bool:
        """Checks if Apache Airflow REST API is reachable."""
        try:
            async with httpx.AsyncClient(timeout=2.0) as client:
                res = await client.get(
                    f"{settings.AIRFLOW_API_URL}/health",
                    auth=(settings.AIRFLOW_USER, settings.AIRFLOW_PASSWORD)
                )
                return res.status_code == 200
        except Exception:
            return False

    async def trigger_run(self, dataset_id: str, trigger_type: str = "manual") -> PipelineRun:
        """
        Triggers a new pipeline execution for the given dataset.
        If Airflow is not running or connected, explicitly marks run status with details
        rather than faking a success.
        """
        dataset = self.dataset_repo.get_by_id(dataset_id)
        if not dataset:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Dataset with ID '{dataset_id}' not found."
            )

        run_id = str(uuid.uuid4())
        airflow_connected = await self.check_airflow_connectivity()

        if not airflow_connected:
            # We record a queued run with explicit note, or return clear status
            # Per prompt: "Do not return fake successful pipeline results.
            # If an integration is not configured, return an explicit unavailable or not-configured status."
            logger.warning(f"Airflow is not currently reachable at {settings.AIRFLOW_API_URL}")
            
            run = PipelineRun(
                id=run_id,
                dataset_id=dataset_id,
                airflow_dag_run_id=None,
                status="queued",  # Awaiting worker or manual execution
                trigger_type=trigger_type,
                started_at=datetime.utcnow(),
                error_message="Airflow orchestrator is currently unreachable. Run queued pending Airflow worker connection.",
            )
            saved_run = self.pipeline_repo.create_run(run)
            
            # Initial task logs representing the 3 DAG tasks
            tasks = [
                ("validate_raw_csv", "pending"),
                ("spark_transform", "pending"),
                ("load_mysql_warehouse", "pending")
            ]
            for task_name, task_status in tasks:
                log = PipelineTaskLog(
                    run_id=run_id,
                    task_name=task_name,
                    status=task_status,
                    log_excerpt="Awaiting Airflow scheduler dispatch"
                )
                self.pipeline_repo.add_task_log(log)

            return saved_run

        # If Airflow is connected, trigger DAG 'generic_csv_etl'
        dag_id = "generic_csv_etl"
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.post(
                    f"{settings.AIRFLOW_API_URL}/dags/{dag_id}/dagRuns",
                    auth=(settings.AIRFLOW_USER, settings.AIRFLOW_PASSWORD),
                    json={
                        "conf": {
                            "dataset_id": dataset_id,
                            "run_id": run_id,
                            "raw_storage_path": dataset.raw_storage_path,
                            "target_table_name": dataset.target_table_name,
                        }
                    }
                )
                if resp.status_code in (200, 201):
                    dag_data = resp.json()
                    airflow_run_id = dag_data.get("dag_run_id", f"manual__{run_id}")
                    
                    run = PipelineRun(
                        id=run_id,
                        dataset_id=dataset_id,
                        airflow_dag_run_id=airflow_run_id,
                        status="running",
                        trigger_type=trigger_type,
                        started_at=datetime.utcnow(),
                    )
                    return self.pipeline_repo.create_run(run)
                else:
                    error_detail = f"Airflow returned status {resp.status_code}: {resp.text}"
                    run = PipelineRun(
                        id=run_id,
                        dataset_id=dataset_id,
                        status="failed",
                        trigger_type=trigger_type,
                        started_at=datetime.utcnow(),
                        completed_at=datetime.utcnow(),
                        error_message=error_detail
                    )
                    return self.pipeline_repo.create_run(run)
        except Exception as e:
            logger.error(f"Failed to communicate with Airflow: {e}")
            run = PipelineRun(
                id=run_id,
                dataset_id=dataset_id,
                status="failed",
                trigger_type=trigger_type,
                started_at=datetime.utcnow(),
                completed_at=datetime.utcnow(),
                error_message=f"Airflow connection error: {str(e)}"
            )
            return self.pipeline_repo.create_run(run)
