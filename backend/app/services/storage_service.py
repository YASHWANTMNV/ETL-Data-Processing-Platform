from typing import Optional, Dict, Any
from app.core.config import settings
from app.core.logging import logger

try:
    from supabase import create_client, Client, ClientOptions
    HAS_SUPABASE_LIB = True
except ImportError:
    HAS_SUPABASE_LIB = False
    Client = Any
    ClientOptions = Any


class StorageConfigurationError(Exception):
    """Raised when Supabase storage credentials or configuration are invalid/missing."""
    pass


class StorageOperationError(Exception):
    """Raised when an upload/download operation to Supabase fails."""
    pass


class StorageService:
    """
    Storage Service abstraction interfacing with Supabase Cloud Storage.
    Enforces private bucket boundaries:
      - raw-datasets: original uploaded files
      - processed-datasets: cleaned and validated parquet/csv
      - rejected-datasets: validation-failed records for audit
    """

    def __init__(self, client: Optional[Client] = None):
        self.raw_bucket = settings.SUPABASE_BUCKET_RAW
        self.processed_bucket = settings.SUPABASE_BUCKET_PROCESSED
        self.rejected_bucket = settings.SUPABASE_BUCKET_REJECTED
        
        self.is_configured = settings.is_supabase_configured
        self._client: Optional[Client] = client

    def _ensure_configured(self) -> Client:
        if not self.is_configured:
            raise StorageConfigurationError(
                "Supabase Cloud Storage is not configured. "
                "Provide valid SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env"
            )
        if self._client is None and HAS_SUPABASE_LIB:
            try:
                # pyrefly: ignore[bad-instantiation]
                options = ClientOptions(auto_refresh_token=False, persist_session=False) if ClientOptions else None
                self._client = create_client(
                    settings.SUPABASE_URL,
                    settings.SUPABASE_SERVICE_ROLE_KEY,
                    options=options
                ) if options else create_client(
                    settings.SUPABASE_URL,
                    settings.SUPABASE_SERVICE_ROLE_KEY
                )
                logger.info("Supabase storage client initialized successfully.")
            except Exception as e:
                logger.error(f"Failed to initialize Supabase client: {e}")
                self.is_configured = False
                raise StorageConfigurationError(f"Failed to initialize Supabase client: {e}")

        if self._client is None:
            raise StorageConfigurationError("Supabase client is unavailable.")
        return self._client

    def ensure_buckets_exist(self) -> None:
        """Verifies or creates required private buckets in Supabase Storage."""
        if not self.is_configured:
            return
        try:
            client = self._ensure_configured()
            for bucket_name in [self.raw_bucket, self.processed_bucket, self.rejected_bucket]:
                try:
                    client.storage.get_bucket(bucket_name)
                except Exception:
                    try:
                        client.storage.create_bucket(bucket_name, options={"public": False})
                        logger.info(f"Created private Supabase Storage bucket: {bucket_name}")
                    except Exception as ce:
                        logger.debug(f"Bucket {bucket_name} check/creation status: {ce}")
        except Exception as e:
            logger.debug(f"Supabase bucket verification note: {e}")

    @staticmethod
    def generate_storage_path(
        dataset_id: str,
        filename: str,
        run_id: Optional[str] = None,
        category: str = "original"
    ) -> str:
        """
        Generates deterministic, unique storage object keys.
        Categories:
          - 'original': <dataset_id>/original/<filename>
          - 'processed': <dataset_id>/runs/<run_id>/processed_<filename>
          - 'rejected': <dataset_id>/runs/<run_id>/rejected_<filename>
        """
        # Sanitize filename
        safe_filename = filename.replace(" ", "_").replace("/", "_").replace("\\", "_")
        if category == "original":
            return f"{dataset_id}/original/{safe_filename}"
        elif category in ("processed", "rejected"):
            if not run_id:
                raise ValueError("run_id is required for run-specific storage paths")
            return f"{dataset_id}/runs/{run_id}/{category}_{safe_filename}"
        else:
            return f"{dataset_id}/{category}/{safe_filename}"

    def upload_raw_file(
        self,
        dataset_id: str,
        filename: str,
        file_bytes: bytes,
        content_type: str = "text/csv"
    ) -> str:
        """
        Uploads an immutable raw dataset to the private raw bucket.
        Returns the object storage path.
        """
        client = self._ensure_configured()
        storage_path = self.generate_storage_path(dataset_id, filename, category="original")

        try:
            # Upsert is false by default to ensure raw datasets are never accidentally overwritten
            res = client.storage.from_(self.raw_bucket).upload(
                path=storage_path,
                file=file_bytes,
                file_options={"content-type": content_type, "upsert": "false"}
            )
            logger.info(f"Uploaded raw dataset to {self.raw_bucket}/{storage_path}")
            return storage_path
        except Exception as e:
            logger.error(f"Failed to upload raw file {filename}: {e}")
            raise StorageOperationError(f"Raw storage upload failed: {str(e)}")

    def download_raw_file(self, storage_path: str) -> bytes:
        """Downloads a raw file from the raw storage bucket."""
        client = self._ensure_configured()
        try:
            data = client.storage.from_(self.raw_bucket).download(storage_path)
            return data
        except Exception as e:
            logger.error(f"Failed to download raw file at {storage_path}: {e}")
            raise StorageOperationError(f"Raw storage download failed: {str(e)}")

    def upload_processed_file(
        self,
        dataset_id: str,
        run_id: str,
        filename: str,
        file_bytes: bytes,
        content_type: str = "text/csv"
    ) -> str:
        """Uploads processed output to the processed-datasets bucket."""
        client = self._ensure_configured()
        storage_path = self.generate_storage_path(dataset_id, filename, run_id=run_id, category="processed")
        try:
            client.storage.from_(self.processed_bucket).upload(
                path=storage_path,
                file=file_bytes,
                file_options={"content-type": content_type, "upsert": "true"}
            )
            return storage_path
        except Exception as e:
            logger.error(f"Failed to upload processed file for run {run_id}: {e}")
            raise StorageOperationError(f"Processed storage upload failed: {str(e)}")

    def upload_rejected_file(
        self,
        dataset_id: str,
        run_id: str,
        filename: str,
        file_bytes: bytes,
        content_type: str = "text/csv"
    ) -> str:
        """Uploads rejected records to the rejected-datasets bucket."""
        client = self._ensure_configured()
        storage_path = self.generate_storage_path(dataset_id, filename, run_id=run_id, category="rejected")
        try:
            client.storage.from_(self.rejected_bucket).upload(
                path=storage_path,
                file=file_bytes,
                file_options={"content-type": content_type, "upsert": "true"}
            )
            return storage_path
        except Exception as e:
            logger.error(f"Failed to upload rejected file for run {run_id}: {e}")
            raise StorageOperationError(f"Rejected storage upload failed: {str(e)}")

    def get_object_metadata(self, bucket: str, storage_path: str) -> Dict[str, Any]:
        """Retrieves metadata for an object in a private bucket."""
        client = self._ensure_configured()
        try:
            # Supabase Python client list method in parent directory
            parent_dir = "/".join(storage_path.split("/")[:-1])
            filename = storage_path.split("/")[-1]
            files = client.storage.from_(bucket).list(parent_dir)
            for f in files:
                if f.get("name") == filename:
                    return f
            return {"name": filename, "path": storage_path, "status": "exists"}
        except Exception as e:
            raise StorageOperationError(f"Failed to retrieve metadata: {str(e)}")


storage_service = StorageService()
