import io
import pandas as pd
import pytest


def test_upload_csv_dataset(client):
    """Tests uploading a valid CSV dataset."""
    csv_content = b"id,name,age\n1,Alice,25\n2,Bob,30\n3,Charlie,35"
    files = {"file": ("test_sales.csv", io.BytesIO(csv_content), "text/csv")}
    data = {"dataset_name": "Test Sales Dataset"}

    resp = client.post("/api/datasets/upload", files=files, data=data)
    assert resp.status_code == 201
    json_data = resp.json()
    assert json_data["dataset_name"] == "Test Sales Dataset"
    assert json_data["original_filename"] == "test_sales.csv"
    assert json_data["file_format"] == "csv"
    assert json_data["row_count"] == 3
    assert json_data["column_count"] == 3
    assert json_data["processing_status"] == "uploaded"


def test_upload_xlsx_dataset(client):
    """Tests uploading a valid Excel (.xlsx) dataset."""
    df = pd.DataFrame({"product": ["A", "B"], "price": [10.5, 20.0]})
    buf = io.BytesIO()
    df.to_excel(buf, index=False, engine="openpyxl")
    buf.seek(0)

    files = {"file": ("products.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    data = {"dataset_name": "Product Catalog"}

    resp = client.post("/api/datasets/upload", files=files, data=data)
    assert resp.status_code == 201
    json_data = resp.json()
    assert json_data["file_format"] == "xlsx"
    assert json_data["row_count"] == 2
    assert json_data["column_count"] == 2


def test_upload_invalid_extension(client):
    """Tests rejecting unsupported file types."""
    files = {"file": ("script.py", io.BytesIO(b"print(1)"), "text/x-python")}
    resp = client.post("/api/datasets/upload", files=files, data={"dataset_name": "Bad File"})
    assert resp.status_code == 400
    assert "Unsupported file format" in resp.json()["detail"]


def test_list_and_get_dataset(client):
    """Tests retrieving dataset list and single dataset metadata."""
    csv_content = b"col1,col2\nval1,val2"
    files = {"file": ("data.csv", io.BytesIO(csv_content), "text/csv")}
    upload_res = client.post("/api/datasets/upload", files=files, data={"dataset_name": "Data 1"}).json()
    dataset_id = upload_res["id"]

    # List
    list_res = client.get("/api/datasets")
    assert list_res.status_code == 200
    assert list_res.json()["total"] >= 1

    # Get by ID
    get_res = client.get(f"/api/datasets/{dataset_id}")
    assert get_res.status_code == 200
    assert get_res.json()["id"] == dataset_id


def test_download_raw_dataset(client):
    """Tests downloading the immutable original raw file."""
    csv_content = b"col1,col2\nval1,val2"
    files = {"file": ("sample.csv", io.BytesIO(csv_content), "text/csv")}
    upload_res = client.post("/api/datasets/upload", files=files, data={"dataset_name": "Sample"}).json()
    dataset_id = upload_res["id"]

    download_res = client.get(f"/api/datasets/{dataset_id}/download/raw")
    assert download_res.status_code == 200
    assert download_res.content == csv_content
