import sys
from pathlib import Path

# Add project root and backend directory to sys.path
backend_dir = Path(__file__).resolve().parent
project_root = backend_dir.parent
for p in [str(backend_dir), str(project_root)]:
    if p not in sys.path:
        sys.path.insert(0, p)

from app.core.logging import setup_logging, logger
from app.core.config import validate_required_settings
from app.worker.etl_worker import ETLWorker

if __name__ == "__main__":
    setup_logging()
    logger.info("Initializing Universal Data Pipeline - Dedicated Python ETL Worker Daemon")
    validate_required_settings()
    worker = ETLWorker()
    try:
        worker.start()
    except KeyboardInterrupt:
        logger.info("ETL Worker stopped by user interrupt.")
    except Exception as e:
        logger.error(f"ETL Worker fatal exception: {e}", exc_info=True)
        sys.exit(1)

