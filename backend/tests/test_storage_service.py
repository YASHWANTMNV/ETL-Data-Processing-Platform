import pytest
from unittest.mock import MagicMock
from app.services.storage_service import StorageService, StorageConfigurationError, StorageOperationError


def test_storage_path_generation():
    """Validates deterministic storage key hierarchy."""
    dataset_id = "test-uuid-1234"
    filename = "raw sales data.csv"

    # Original
    path_orig = StorageService.generate_storage_path(dataset_id, filename, category="original")
    assert path_orig == "test-uuid-1234/original/raw_sales_data.csv"

    # Processed
    path_proc = StorageService.generate_storage_path(
        dataset_id, filename, run_id="run-5678", category="processed"
    )
    assert path_proc == "test-uuid-1234/runs/run-5678/processed_raw_sales_data.csv"

    # Rejected
    path_rej = StorageService.generate_storage_path(
        dataset_id, filename, run_id="run-5678", category="rejected"
    )
    assert path_rej == "test-uuid-1234/runs/run-5678/rejected_raw_sales_data.csv"


def test_storage_path_requires_run_id_for_processed():
    with pytest.raises(ValueError):
        StorageService.generate_storage_path("ds-1", "file.csv", category="processed")


def test_storage_service_unconfigured_raises_error():
    """Unconfigured storage service must raise StorageConfigurationError on upload."""
    service = StorageService(client=None)
    service.is_configured = False

    with pytest.raises(StorageConfigurationError):
        service.upload_raw_file("ds-1", "file.csv", b"sample data")


def test_storage_service_with_mocked_supabase_client():
    """Tests upload and download methods using a mocked Supabase client."""
    mock_client = MagicMock()
    mock_bucket = MagicMock()
    mock_client.storage.from_.return_value = mock_bucket
    mock_bucket.upload.return_value = {"Key": "test"}
    mock_bucket.download.return_value = b"downloaded file content"

    service = StorageService(client=mock_client)
    service.is_configured = True

    # Test raw upload
    path = service.upload_raw_file("ds-1", "file.csv", b"csv data")
    assert path == "ds-1/original/file.csv"
    mock_bucket.upload.assert_called_once()

    # Test download
    content = service.download_raw_file(path)
    assert content == b"downloaded file content"
    mock_bucket.download.assert_called_once_with(path)
