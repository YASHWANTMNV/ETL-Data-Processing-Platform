import time
import signal
import socket
import uuid
import sys
from pathlib import Path
from datetime import datetime
from typing import Optional

# Ensure project root is available
project_root = str(Path(__file__).resolve().parent.parent.parent.parent)
if project_root not in sys.path:
    sys.path.insert(0, project_root)

from app.core.config import settings
from app.core.logging import logger
from app.db.session import SessionLocal
from app.repositories.pipeline_repository import PipelineRepository
from app.services.pipeline_service import PipelineService


HEARTBEAT_FILE = Path(__file__).resolve().parent.parent.parent / ".worker_heartbeat"


def update_worker_heartbeat(worker_id: str, status: str = "active") -> None:
    """Writes worker heartbeat to disk for health-check verification."""
    try:
        content = f"{worker_id}|{datetime.utcnow().isoformat()}|{status}"
        HEARTBEAT_FILE.write_text(content, encoding="utf-8")
    except Exception as e:
        logger.debug(f"Could not write worker heartbeat file: {e}")


def get_worker_status() -> dict:
    """Reads worker heartbeat and checks if the worker process is alive."""
    if not HEARTBEAT_FILE.exists():
        return {"status": "offline", "details": "No active worker heartbeat detected."}

    try:
        content = HEARTBEAT_FILE.read_text(encoding="utf-8").strip()
        parts = content.split("|")
        if len(parts) >= 2:
            worker_id = parts[0]
            last_beat = datetime.fromisoformat(parts[1])
            age_seconds = (datetime.utcnow() - last_beat).total_seconds()
            if age_seconds < 30:
                return {
                    "status": "connected",
                    "worker_id": worker_id,
                    "last_heartbeat": parts[1],
                    "details": f"Worker '{worker_id}' is active (heartbeat {age_seconds:.1f}s ago)."
                }
            else:
                return {
                    "status": "degraded",
                    "worker_id": worker_id,
                    "last_heartbeat": parts[1],
                    "details": f"Worker heartbeat is stale ({age_seconds:.0f}s old)."
                }
    except Exception as e:
        logger.debug(f"Error reading worker heartbeat: {e}")

    return {"status": "offline", "details": "Worker heartbeat file could not be parsed."}


class ETLWorker:
    """
    Dedicated Python ETL Background Worker.
    Polls the PostgreSQL job queue (pipeline_jobs) using SELECT FOR UPDATE SKIP LOCKED,
    processes datasets through the 6-stage transformation pipeline, and writes telemetry.
    """

    def __init__(self, poll_interval: Optional[float] = None, worker_id: Optional[str] = None):
        self.poll_interval = poll_interval or settings.ETL_WORKER_POLL_INTERVAL
        self.worker_id = worker_id or f"worker-{socket.gethostname()}-{uuid.uuid4().hex[:8]}"
        self.running = False
        self._setup_signals()

    def _setup_signals(self):
        try:
            signal.signal(signal.SIGINT, self._handle_exit)
            signal.signal(signal.SIGTERM, self._handle_exit)
        except Exception:
            pass  # Windows may restrict certain signals

    def _handle_exit(self, signum, frame):
        logger.info(f"[{self.worker_id}] Received shutdown signal ({signum}). Finishing current task...")
        self.running = False

    def start(self):
        """Starts the worker polling loop."""
        self.running = True
        logger.info(f"[{self.worker_id}] Starting ETL Worker. Poll interval: {self.poll_interval}s")
        update_worker_heartbeat(self.worker_id, "active")

        while self.running:
            update_worker_heartbeat(self.worker_id, "active")
            job_processed = False

            db = SessionLocal()
            try:
                repo = PipelineRepository(db)
                # Concurrency-safe job claim
                job = repo.claim_next_job(worker_id=self.worker_id)
                if job:
                    job_processed = True
                    logger.info(f"[{self.worker_id}] Claimed job '{job.id}' for pipeline run '{job.run_id}'")
                    service = PipelineService(db)
                    service.execute_pipeline(run_id=job.run_id, worker_id=self.worker_id)
            except Exception as e:
                logger.error(f"[{self.worker_id}] Unexpected error in worker loop: {e}", exc_info=True)
            finally:
                db.close()

            # If no job was processed, sleep for poll_interval
            if not job_processed and self.running:
                time.sleep(self.poll_interval)

        logger.info(f"[{self.worker_id}] ETL Worker stopped gracefully.")
        update_worker_heartbeat(self.worker_id, "stopped")

    def stop(self):
        self.running = False


if __name__ == "__main__":
    worker = ETLWorker()
    worker.start()

